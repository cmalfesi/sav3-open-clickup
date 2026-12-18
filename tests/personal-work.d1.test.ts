import {beforeAll,afterAll,describe,it,expect} from 'vitest';
import {readFileSync,readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {personalDueGroup} from '@/lib/personal-work-model';
import {ensurePersonalSpace,personalWorkRoute,personalTasks,personalInbox} from '@/lib/personal-work-service';
import {loadActor,resourceGraph} from '@/lib/team-service';
import {Access,type Actor} from '@/lib/access-context';
import {authorizeResourceRequest} from '@/lib/request-access';
import {searchWorkspace} from '@/lib/search-service';
import {makeBackup,validateBackup,restoreBackup} from '@/lib/backup-service';
const require=createRequire(import.meta.url),{Miniflare}=require(require.resolve('miniflare',{paths:[require.resolve('wrangler')]}));
let mf:InstanceType<typeof Miniflare>,db:D1Database,target:D1Database;
const origin='https://test.local';
const actor=async(id:string)=>{const a=await loadActor(db,new Request(origin+'/home',{headers:{'oai-authenticated-user-id':id,'oai-authenticated-user-email':id+'@example.test'}}));if(!a)throw Error('Missing actor');return a;};
const post=(a:Actor|null,path:string,body:unknown,headers:Record<string,string>={Origin:origin})=>personalWorkRoute(new Request(origin+path,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)}),db,a);
const tasks=(a:Actor,query:string)=>personalTasks(db,a,new URL(origin+'/api/personal/tasks?'+query));
beforeAll(async()=>{
 mf=new Miniflare({modules:true,script:"export default {fetch(){return new Response('ok')}}",compatibilityDate:'2026-05-15',d1Databases:{DB:'personal',TARGET:'target'}});db=await mf.getD1Database('DB');target=await mf.getD1Database('TARGET');
 for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())for(const sql of readFileSync('drizzle/'+file,'utf8').split('--> statement-breakpoint'))if(sql.trim()){await db.prepare(sql).run();await target.prepare(sql).run();}
 await db.prepare("INSERT INTO Workspace(id,name) VALUES('90132980889','QA')").run();
 for(const id of ['owner','alice','bob','guest'])await db.batch([db.prepare('INSERT INTO User(id,email,name,passwordHash) VALUES(?,?,?,?)').bind(id,id+'@example.test',id,'active'),db.prepare('INSERT INTO WorkspaceMember(id,workspaceId,userId,role) VALUES(?,?,?,?)').bind('m-'+id,'90132980889',id,id==='owner'?'OWNER':id==='guest'?'GUEST':'MEMBER'),db.prepare('INSERT INTO AccountAccess(userId,enabled,scopeAll) VALUES(?,1,1)').bind(id)]);
 await db.prepare("INSERT INTO RestoreState(id,ownerKey,complete) VALUES('backup-2026-10-30','owner',1)").run();
 await db.batch([db.prepare("INSERT INTO Space(id,workspaceId,name) VALUES('s','90132980889','Space')"),db.prepare("INSERT INTO List(id,spaceId,name) VALUES('l','s','List'),('l2','s','Other')"),db.prepare("INSERT INTO Status(id,listId,name) VALUES('st','l','Open'),('st2','l2','Open')")]);
 for(const [id,list,name,parent,description] of [['t','l','Tarea común',null,'<p>Descripción árbol</p>'],['child','l','Subtarea','t',null],['t2','l2','Owner solo texto',null,null]] as const)await db.prepare('INSERT INTO Task(id,listId,statusId,name,parentId,description,updatedAt) VALUES(?,?,?,?,?,?,?)').bind(id,list,list==='l'?'st':'st2',name,parent,description,new Date().toISOString()).run();
 await db.batch([db.prepare("INSERT INTO TaskAssignee(taskId,userId) VALUES('t','alice'),('child','alice'),('t','bob')"),db.prepare("INSERT INTO TaskWatcher(taskId,userId) VALUES('t','bob')")]);
},30000);
afterAll(async()=>{await mf?.dispose();});
describe('personal work isolation and navigation data',()=>{
 it('preserves Home due-date groups, including completed and undated work',()=>{
  const group=(dueDate:string|null,statusType='ACTIVE')=>personalDueGroup({dueDate,statusType},'2026-12-18');
  expect(group('2026-12-17T00:00:00Z')).toBe('overdue');expect(group('2026-12-18T00:00:00Z')).toBe('today');expect(group('2026-12-25T00:00:00Z')).toBe('upcoming');expect(group('2026-12-26T00:00:00Z')).toBe('later');expect(group(null)).toBe('none');expect(group('2026-12-17T00:00:00Z','DONE')).toBe('done');
 });
 it('preserves Space/List/Task structure and provisions one personal location under concurrent retries',async()=>{
  const a=await actor('alice');const [x,y]=await Promise.all([ensurePersonalSpace(db,a),ensurePersonalSpace(db,a)]);expect(x).toEqual(y);expect(await db.prepare("SELECT count(*) n FROM PersonalSpace WHERE userId='alice'").first()).toEqual({n:1});
  expect(await db.prepare('SELECT spaceId FROM List WHERE id=?').bind(x.listId).first()).toEqual({spaceId:x.spaceId});
  await db.prepare('INSERT INTO Task(id,listId,statusId,name,updatedAt) VALUES(?,?,?,?,?)').bind('private',x.listId,x.listId+'-status-0','Private secret',new Date().toISOString()).run();
  await db.prepare("INSERT INTO TaskAssignee(taskId,userId) VALUES('private','alice')").run();
 });
 it('allows the titular and global admins, denies scopeAll and even explicit foreign task grants',async()=>{
  const alice=await actor('alice'),owner=await actor('owner'),bob=await actor('bob');expect(alice.access.can('TASK','private','EDIT')).toBe(true);expect(owner.access.can('TASK','private','EDIT')).toBe(true);expect(bob.access.can('TASK','private')).toBe(false);
  const nodes=await resourceGraph(db);const forged=new Access('MEMBER',true,nodes,[{resourceType:'TASK',resourceId:'private',level:'EDIT'}],[],'bob');expect(forged.can('TASK','private')).toBe(false);
  expect((await searchWorkspace(db,bob,'Private secret')).tasks).toHaveLength(0);expect((await searchWorkspace(db,alice,'Private secret')).tasks.map(t=>t.id)).toContain('private');
 });
 it('enforces the same privacy on attachment and comment URLs',async()=>{
  await db.prepare("INSERT INTO Attachment(id,taskId,name,url,size,mime) VALUES('private-file','private','secret.pdf','/api/files/private-file',4,'application/pdf')").run();
  await expect(authorizeResourceRequest(new Request(origin+'/api/files/private-file'),db,await actor('bob'))).rejects.toMatchObject({status:403});
  await expect(authorizeResourceRequest(new Request(origin+'/api/tasks/private/comments'),db,await actor('bob'))).rejects.toMatchObject({status:403});
  await expect(authorizeResourceRequest(new Request(origin+'/api/files/private-file'),db,await actor('alice'))).resolves.toBeUndefined();
  await db.prepare("DELETE FROM Attachment WHERE id='private-file'").run();
 });
 it('assigned includes roots and children across locations, ignores creator and Owner text, and searches descriptions with accents',async()=>{
  const a=await actor('alice');const all=await tasks(a,'mode=assigned');expect(all.tasks.map(t=>t.id).sort()).toEqual(['child','private','t']);expect(all.tasks.map(t=>t.id)).not.toContain('t2');
  expect((await tasks(a,'mode=assigned&q=ARBOL')).tasks.map(t=>t.id)).toEqual(['t']);expect((await tasks(a,'mode=assigned&list=l')).tasks.map(t=>t.id).sort()).toEqual(['child','t']);
  expect(all.tasks[0]).not.toHaveProperty('description');
 });
 it('Home seen/hide is personal, reversible and never deletes or unassigns a task',async()=>{
  const a=await actor('alice');expect((await post(a,'/api/personal/home',{taskId:'t',action:'seen'}))?.status).toBe(200);
  expect((await tasks(a,'mode=home')).tasks.map(t=>t.id)).not.toContain('t');expect((await tasks(a,'mode=home&hidden=1')).tasks.map(t=>t.id)).toContain('t');expect((await tasks(await actor('bob'),'mode=home')).tasks.map(t=>t.id)).toContain('t');
  expect((await tasks(a,'mode=assigned')).tasks.map(t=>t.id)).toContain('t');await post(a,'/api/personal/home',{taskId:'t',action:'restore'});expect((await tasks(a,'mode=home')).tasks.map(t=>t.id)).toContain('t');
  expect(await db.prepare("SELECT count(*) n FROM TaskAssignee WHERE taskId='t'").first()).toEqual({n:2});
 });
 it('follow/unfollow mutates only the caller, is idempotent and follows existing watchers',async()=>{
  const a=await actor('alice');await post(a,'/api/personal/watch',{taskId:'t',following:true});await post(a,'/api/personal/watch',{taskId:'t',following:true});expect((await tasks(a,'mode=watching')).tasks.map(t=>t.id)).toEqual(['t']);
  await post(a,'/api/personal/watch',{taskId:'t',following:false});expect((await tasks(a,'mode=watching')).tasks).toHaveLength(0);expect(await db.prepare("SELECT userId FROM TaskWatcher WHERE taskId='t'").first()).toEqual({userId:'bob'});
 });
 it('notifications are personal: read/unread, hide/restore, counter and forged IDs',async()=>{
  await db.prepare("INSERT INTO Notification(id,userId,taskId,type,body) VALUES('na','alice','t','comment','Comentario'),('nb','bob','t','comment','Otro')").run();const a=await actor('alice');
  expect((await personalInbox(db,a,new URL(origin))).unread).toBe(1);
  await post(a,'/api/personal/inbox/actions',{ids:['na'],action:'read'});expect((await personalInbox(db,a,new URL(origin))).items).toHaveLength(0);expect((await personalInbox(db,a,new URL(origin+'?tab=all'))).items).toHaveLength(1);
  await post(a,'/api/personal/inbox/actions',{ids:['na'],action:'hide'});expect((await personalInbox(db,a,new URL(origin+'?tab=all'))).items).toHaveLength(0);expect((await personalInbox(db,a,new URL(origin+'?tab=hidden'))).items).toHaveLength(1);
  await post(a,'/api/personal/inbox/actions',{ids:['na'],action:'restore'});await post(a,'/api/personal/inbox/actions',{ids:['na'],action:'unread'});expect((await personalInbox(db,a,new URL(origin))).unread).toBe(1);
  expect((await post(a,'/api/personal/inbox/actions',{ids:['nb'],action:'hide'}))?.status).toBe(404);expect((await personalInbox(db,await actor('bob'),new URL(origin))).unread).toBe(1);
 });
 it('rejects unauthenticated, cross-origin, token preference writes and guest provisioning',async()=>{
  expect((await post(null,'/api/personal/home',{taskId:'t',action:'hide'}))?.status).toBe(401);
  const a=await actor('alice');expect((await post(a,'/api/personal/home',{taskId:'t',action:'hide'},{Origin:'https://other.test'}))?.status).toBe(403);
  expect((await post({...a,kind:'token',tokenScope:'write'},'/api/personal/watch',{taskId:'t',following:true}))?.status).toBe(403);
  expect((await post(await actor('guest'),'/api/personal/space',{}))?.status).toBe(403);
  expect((await post(await actor('bob'),'/api/personal/home',{taskId:'private',action:'hide'}))?.status).toBe(403);
 });
 it('paginates beyond 200 notifications without returning another recipient records',async()=>{
  await db.batch(Array.from({length:205},(_,i)=>db.prepare('INSERT INTO Notification(id,userId,type,body) VALUES(?,?,?,?)').bind('page-'+i,'alice','comment','Page')));const a=await actor('alice');let offset=0,count=0;
  do{const page=await personalInbox(db,a,new URL(origin+'?offset='+offset));count+=page.items.length;offset=page.nextOffset??-1;}while(offset>=0);expect(count).toBe(206);
 });
 it('retains Space ownership if the initial personal List is removed and recreates it safely',async()=>{
  const a=await actor('alice'),p=await ensurePersonalSpace(db,a);
  await db.prepare("INSERT INTO List(id,spaceId,name) VALUES('personal-extra',?,'Extra')").bind(p.spaceId).run();
  await db.prepare('DELETE FROM List WHERE id=?').bind(p.listId).run();
  expect(await db.prepare("SELECT userId,listId FROM PersonalSpace WHERE userId='alice'").first()).toEqual({userId:'alice',listId:null});
  expect((await actor('bob')).access.can('LIST','personal-extra')).toBe(false);
  expect(await ensurePersonalSpace(db,await actor('alice'))).toEqual(p);
 });
 it('exports personal mappings in backup v2, rejects missing mappings and restores ACL metadata',async()=>{
  const backup=await makeBackup(db);expect(backup.schema).toBe(2);expect(backup.tables.PersonalSpace).toHaveLength(1);const missing=structuredClone(backup);delete missing.tables.PersonalSpace;delete missing.checksums.PersonalSpace;expect(()=>validateBackup(missing)).toThrow('faltante');
  const old=structuredClone(backup);old.schema=1;for(const n of ['PersonalSpace','PersonalTaskState','NotificationState']){delete old.tables[n];delete old.checksums[n];}expect(validateBackup(old).tables.PersonalSpace).toEqual([]);
  await restoreBackup(target,backup);expect(await target.prepare('SELECT userId FROM PersonalSpace').first()).toEqual({userId:'alice'});expect((await target.prepare('PRAGMA foreign_key_check').all()).results).toEqual([]);
 });
});
