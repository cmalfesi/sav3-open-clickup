import {runInNewContext} from 'node:vm';
import {beforeAll,afterAll,it,expect,vi} from 'vitest';
import {readFileSync,readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {generateKeyPairSync,randomBytes} from 'node:crypto';
import {pushRoute,deliverPush,detachPushDevice,type PushEnvironment} from '@/lib/push-service';
import {pushDefaults,allowedPushEndpoint} from '@/lib/push-model';
import {loadActor} from '@/lib/team-service';
import {pushWorkerSource,pushWorkerResponse} from '@/lib/push-worker';
import type {Actor} from '@/lib/access-context';
import {runReminders} from '@/lib/automation-service';
import {backupTables} from '@/lib/backup-service';
const require=createRequire(import.meta.url),{Miniflare}=require(require.resolve('miniflare',{paths:[require.resolve('wrangler')]}));
let mf:InstanceType<typeof Miniflare>,db:D1Database;
const origin='https://test.local';
const jwk=generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey.export({format:'jwk'});
const publicKey=Buffer.concat([Buffer.from([4]),Buffer.from(jwk.x!,'base64url'),Buffer.from(jwk.y!,'base64url')]).toString('base64url');
const env:PushEnvironment={VAPID_PUBLIC_KEY:publicKey,VAPID_PRIVATE_KEY:jwk.d!,VAPID_SUBJECT:'mailto:ops@example.test'};
const device='00000000-0000-4000-8000-000000000000';
const cookie='__Host-sav3_push_device='+device;
const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/qa',expirationTime:null,keys:{p256dh:publicKey,auth:randomBytes(16).toString('base64url')}};
const actor=async(id='owner')=>(await loadActor(db,new Request(origin+'/inbox',{headers:{'oai-authenticated-user-id':id,'oai-authenticated-user-email':id+'@example.test'}})))!;
const call=(a:Actor|null,path:string,method='GET',body?:unknown,extra:Record<string,string>={})=>pushRoute(new Request(origin+path,{method,headers:{Origin:origin,Cookie:cookie,...extra},...(body?{body:JSON.stringify(body)}:{})}),db,a,env);
const event=async(id:string,kind='scheduler',userId='owner')=>db.prepare('INSERT INTO PushEvent(id,userId,taskId,kind,body,createdAt) VALUES(?,?,?,?,?,?)').bind(id,userId,'t',kind,'QA message',Date.now()+5).run();
const send=vi.fn<typeof fetch>(async()=>new Response(null,{status:201}));
beforeAll(async()=>{
 mf=new Miniflare({modules:true,script:"export default {fetch(){return new Response('ok')}}",compatibilityDate:'2026-05-15',d1Databases:{DB:'push'}});db=await mf.getD1Database('DB');
 for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())for(const sql of readFileSync('drizzle/'+f,'utf8').split('--> statement-breakpoint'))if(sql.trim())await db.prepare(sql).run();
 await db.prepare("INSERT INTO Workspace(id,name) VALUES('90132980889','QA')").run();
 for(const id of ['owner','alice'])await db.batch([db.prepare('INSERT INTO User(id,email,name,passwordHash) VALUES(?,?,?,?)').bind(id,id+'@example.test',id,'active'),db.prepare('INSERT INTO WorkspaceMember(id,workspaceId,userId,role) VALUES(?,?,?,?)').bind('m-'+id,'90132980889',id,id==='owner'?'OWNER':'MEMBER'),db.prepare('INSERT INTO AccountAccess(userId,enabled,scopeAll) VALUES(?,1,1)').bind(id)]);
 await db.prepare("INSERT INTO RestoreState(id,ownerKey,complete) VALUES('backup-2026-10-30','owner',1)").run();
 await db.batch([db.prepare("INSERT INTO Space(id,workspaceId,name) VALUES('s','90132980889','QA')"),db.prepare("INSERT INTO List(id,spaceId,name) VALUES('l','s','QA')"),db.prepare("INSERT INTO Status(id,listId,name) VALUES('st','l','Open')"),db.prepare("INSERT INTO Task(id,listId,statusId,name,updatedAt) VALUES('t','l','st','Test task',?)").bind(new Date().toISOString())]);
},30000);
afterAll(async()=>mf?.dispose());
it('exposes only a standalone no-cache push worker without an app cache',()=>{expect(pushWorkerResponse('GET').headers.get('Service-Worker-Allowed')).toBe('/');expect(pushWorkerResponse('HEAD').body).toBeNull();expect(pushWorkerSource).not.toContain("addEventListener('fetch'");expect(pushWorkerSource).toContain('target.origin');expect(backupTables.some(t=>t.startsWith('Push'))).toBe(false);});
it('requires browser auth, same origin and server-owned recipient IDs',async()=>{
 const a=await actor();expect((await call(null,'/api/push/settings'))?.status).toBe(401);expect((await call({...a,kind:'token'},'/api/push/settings'))?.status).toBe(403);
 expect((await call(a,'/api/push/settings','PUT',pushDefaults,{Origin:'https://foreign.test'}))?.status).toBe(403);
 expect((await call(a,'/api/push/settings','PUT',{...pushDefaults,userId:'alice'}))?.status).toBe(400);
 expect((await call(a,'/api/push/settings','PUT',{...pushDefaults,watcher:false}))?.status).toBe(200);
 const other=await (await call(await actor('alice'),'/api/push/settings'))!.json() as {preferences:Record<string,boolean>};expect(other.preferences.watcher).toBe(true);
});
it('rejects SSRF endpoints and invalid payloads before registration',async()=>{
 for(const endpoint of ['http://fcm.googleapis.com/a','https://fcm.googleapis.com.evil.test/a','https://127.0.0.1/a','https://fcm.googleapis.com:8443/a','https://user@fcm.googleapis.com/a','https://evil.test/a']){expect(allowedPushEndpoint(endpoint)).toBe(false);expect((await call(await actor(),'/api/push/subscription','POST',{...subscription,endpoint}))?.status).toBe(400);}
 expect((await call(await actor(),'/api/push/subscription','POST',{...subscription,userId:'alice'}))?.status).toBe(400);
});
it('does not backfill history, sends encrypted payloads and claims overlapping cron attempts',async()=>{
 await event('old');await new Promise(r=>setTimeout(r,12));expect((await call(await actor(),'/api/push/subscription','POST',subscription))?.status).toBe(200);
 await event('once');await Promise.all([deliverPush(db,env,Date.now()+100,send),deliverPush(db,env,Date.now()+100,send)]);
 expect(send).toHaveBeenCalledTimes(1);const args=send.mock.calls[0][1]!;expect(new Headers(args.headers).get('Content-Encoding')).toBe('aes128gcm');expect(new Headers(args.headers).get('Authorization')).toMatch(/^vapid /);expect(args.redirect).toBe('error');
 await deliverPush(db,env,Date.now()+100,send);expect(send).toHaveBeenCalledTimes(1);
});
it('respects category opt-out and current watcher membership',async()=>{
 await event('muted','watcher');await deliverPush(db,env,Date.now()+100,send);expect(send).toHaveBeenCalledTimes(1);
 await call(await actor(),'/api/push/settings','PUT',pushDefaults);await event('not-watching','watcher');await deliverPush(db,env,Date.now()+100,send);expect(send).toHaveBeenCalledTimes(1);
});
it('checks revoked access and account state again at dispatch',async()=>{
 await event('noaccess','assigned','alice');await db.prepare("UPDATE PushSubscription SET userId='alice'").run();await db.prepare("UPDATE AccountAccess SET enabled=0 WHERE userId='alice'").run();await deliverPush(db,env,Date.now()+100,send);expect(send).toHaveBeenCalledTimes(1);
 await db.prepare("UPDATE AccountAccess SET enabled=1 WHERE userId='alice'").run();await db.prepare("UPDATE PushSubscription SET userId='owner'").run();
});
it('retries provider errors and prunes expired subscriptions',async()=>{
 const failing=vi.fn<typeof fetch>(async()=>new Response(null,{status:503}));await event('retry');await deliverPush(db,env,Date.now()+100,failing);expect(failing).toHaveBeenCalledTimes(1);
 await deliverPush(db,env,Date.now()+500,failing);expect(failing).toHaveBeenCalledTimes(1);
 await deliverPush(db,env,Date.now()+61000,send);expect(send).toHaveBeenCalledTimes(2);
 await event('gone');await deliverPush(db,env,Date.now()+100,async()=>new Response(null,{status:410}));expect(await db.prepare('SELECT count(*) n FROM PushSubscription').first()).toEqual({n:0});
});
it('binds a browser to one account and detaches on logout',async()=>{
 await call(await actor(),'/api/push/subscription','POST',subscription);await call(await actor('alice'),'/api/push/subscription','POST',subscription);expect(await db.prepare('SELECT userId FROM PushSubscription').first()).toEqual({userId:'alice'});
 await detachPushDevice(db,new Request(origin,{headers:{Cookie:cookie}}),'owner');expect(await db.prepare('SELECT count(*) n FROM PushSubscription').first()).toEqual({n:1});
 await detachPushDevice(db,new Request(origin,{headers:{Cookie:cookie}}),'alice');expect(await db.prepare('SELECT count(*) n FROM PushSubscription').first()).toEqual({n:0});
});
it('emits all six supported kinds transactionally without replay on retries',async()=>{
 await db.prepare('DELETE FROM PushEvent').run();
 await db.batch([db.prepare("INSERT INTO TaskWatcher(taskId,userId) VALUES('t','alice')"),db.prepare("INSERT INTO Reminder(id,userId,taskId,dueAt,body) VALUES('r','owner','t',?,'Reminder')").bind(Date.now()-1000)]);
 await runReminders(db);await runReminders(db);
 await db.prepare("INSERT INTO Notification(id,userId,taskId,type,body) VALUES('assign','alice','t','assigned','Assigned'),('mention','alice','t','mention','Mention')").run();
 await db.prepare("INSERT INTO ChangeEvent(taskId,listId,actorId,createdAt) VALUES('t','l','owner',?)").bind(Date.now()).run();
 await db.prepare("INSERT INTO AiTaskWork(taskId,document,revision,writeKey,updatedAt) VALUES('t',?,1,'qa',?)").bind(JSON.stringify({reviewerId:'alice',requests:[]}),Date.now()).run();
 for(const action of ['claim','progress','complete'])await db.prepare("INSERT INTO Activity(id,taskId,userId,type,data) VALUES(?,'t','owner','ai_work',?)").bind(action,JSON.stringify({operation:'ai.'+action,actorKind:'agent'})).run();
 const kinds=(await db.prepare('SELECT kind,count(*) n FROM PushEvent GROUP BY kind').all<{kind:string;n:number}>()).results;
 expect(kinds.map(k=>k.kind).sort()).toEqual(['aiClaim','aiUpdate','assigned','mentions','scheduler','watcher']);expect(kinds.find(k=>k.kind==='scheduler')?.n).toBe(1);
});

it('drops queued deliveries after task access or the local session expires',async()=>{
 await db.prepare('DELETE FROM PushEvent').run();await call(await actor('alice'),'/api/push/subscription','POST',subscription);
 await event('restricted','assigned','alice');await db.prepare("UPDATE AccountAccess SET scopeAll=0 WHERE userId='alice'").run();
 const blocked=vi.fn<typeof fetch>(async()=>new Response(null,{status:201}));await deliverPush(db,env,Date.now()+100,blocked);expect(blocked).not.toHaveBeenCalled();
 await db.prepare("UPDATE AccountAccess SET scopeAll=1 WHERE userId='alice'").run();await db.prepare("UPDATE PushSubscription SET sessionId='expired'").run();await event('expired-session','assigned','alice');await deliverPush(db,env,Date.now()+100,blocked);expect(blocked).not.toHaveBeenCalled();
 await db.prepare('DELETE FROM PushSubscription').run();
});
it('service worker displays the message and restricts notification clicks to internal task routes',async()=>{
 const handlers:Record<string,(event:unknown)=>void>={},shown=vi.fn(),opened=vi.fn(),closed=vi.fn();let pending:Promise<unknown>=Promise.resolve();
 runInNewContext(pushWorkerSource,{URL,self:{location:{origin},addEventListener:(name:string,fn:(event:unknown)=>void)=>{handlers[name]=fn;},registration:{showNotification:shown},clients:{matchAll:async()=>[],openWindow:opened}}});
 handlers.push({data:{json:()=>({title:'Task',body:'Reminder',url:'https://evil.test/phishing',tag:'stable'})},waitUntil:(p:Promise<unknown>)=>{pending=p;}});await pending;
 expect(shown).toHaveBeenCalledWith('Task',expect.objectContaining({body:'Reminder',tag:'stable',data:{url:'/inbox'}}));
 handlers.notificationclick({notification:{close:closed,data:{url:'/l/list?task=task'}},waitUntil:(p:Promise<unknown>)=>{pending=p;}});await pending;expect(opened).toHaveBeenCalledWith(origin+'/l/list?task=task');expect(closed).toHaveBeenCalled();
});
it('reports actual scheduler health rather than assuming a configured cron is active',async()=>{
 await db.prepare("DELETE FROM OperationSetting WHERE key='lastJobRun'").run();
 const missing=await (await call(await actor(),'/api/push/settings'))!.json() as {schedulerHealthy:boolean;lastSchedulerRun:number|null};expect(missing.schedulerHealthy).toBe(false);expect(missing.lastSchedulerRun).toBeNull();
 await db.prepare("INSERT INTO OperationSetting(key,value,updatedAt,updatedBy) VALUES('lastJobRun','{}',?,'scheduler')").bind(Date.now()).run();
 const active=await (await call(await actor(),'/api/push/settings'))!.json() as {schedulerHealthy:boolean};expect(active.schedulerHealthy).toBe(true);
});
