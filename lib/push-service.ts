import {randomUUID,createHash} from 'node:crypto';
import {buildPushPayload} from '@block65/webcrypto-web-push';
import {z} from 'zod';
import {AccessError,type Actor} from './access-context';
import {activeServiceActor} from './automation-service';
import {allowedPushEndpoint,pushDefaults,pushKinds,pushPreferencesSchema,subscriptionSchema,type PushKind} from './push-model';

export type PushEnvironment={VAPID_PUBLIC_KEY?:string;VAPID_PRIVATE_KEY?:string;VAPID_SUBJECT?:string};
export const pushReady=(env:PushEnvironment)=>!!(env.VAPID_PUBLIC_KEY&&env.VAPID_PRIVATE_KEY&&env.VAPID_SUBJECT);
const deviceCookieName=(req:Request)=>new URL(req.url).protocol==='https:'?'__Host-sav3_push_device':'sav3_push_device';
export function pushDevice(req:Request){return req.headers.get('Cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(deviceCookieName(req)+'='))?.slice(deviceCookieName(req).length+1).match(/^[a-f0-9-]{36}$/i)?.[0];}
export async function detachPushDevice(db:D1Database,req:Request,userId:string){const device=pushDevice(req);if(device)await db.prepare('DELETE FROM PushSubscription WHERE deviceId=? AND userId=?').bind(device,userId).run();}
export async function pushPreferences(db:D1Database,userId:string){const r=await db.prepare('SELECT scheduler,watcher,aiClaim,aiUpdate,assigned,mentions FROM PushPreference WHERE userId=?').bind(userId).first<Record<PushKind,number>>();return r?Object.fromEntries(pushKinds.map(k=>[k,!!r[k]])) as Record<PushKind,boolean>:{...pushDefaults};}
async function json(req:Request){if(Number(req.headers.get('Content-Length')??0)>8192)throw new AccessError(413,'Solicitud demasiado grande.');const raw=await req.text();if(raw.length>8192)throw new AccessError(413,'Solicitud demasiado grande.');return JSON.parse(raw);}
export async function pushRoute(req:Request,db:D1Database,a:Actor|null,env:PushEnvironment):Promise<Response|null>{
 const u=new URL(req.url);if(!u.pathname.startsWith('/api/push/'))return null;
 try{
  if(!a)throw new AccessError(401,'Iniciá sesión.');
  if(a.kind==='token')throw new AccessError(403,'Configurá las notificaciones desde el navegador.');
  if(req.method!=='GET'&&req.headers.get('Origin')!==u.origin)throw new AccessError(403,'Origen no permitido.');
  const device=pushDevice(req);
  if(u.pathname==='/api/push/settings'&&req.method==='GET'){
   const current=device?await db.prepare('SELECT id FROM PushSubscription WHERE deviceId=? AND userId=? AND origin=?').bind(device,a.user.id,u.origin).first():null;
   return Response.json({ready:pushReady(env),publicKey:pushReady(env)?env.VAPID_PUBLIC_KEY:null,preferences:await pushPreferences(db,a.user.id),deviceEnabled:!!current});
  }
  if(u.pathname==='/api/push/settings'&&req.method==='PUT'){
   const p=pushPreferencesSchema.parse(await json(req));
   await db.prepare('INSERT INTO PushPreference(userId,scheduler,watcher,aiClaim,aiUpdate,assigned,mentions) VALUES(?,?,?,?,?,?,?) ON CONFLICT(userId) DO UPDATE SET scheduler=excluded.scheduler,watcher=excluded.watcher,aiClaim=excluded.aiClaim,aiUpdate=excluded.aiUpdate,assigned=excluded.assigned,mentions=excluded.mentions').bind(a.user.id,...pushKinds.map(k=>+p[k])).run();return Response.json({ok:true});
  }
  if(u.pathname==='/api/push/subscription'&&req.method==='DELETE'){await detachPushDevice(db,req,a.user.id);return Response.json({ok:true});}
  if(!pushReady(env))throw new AccessError(503,'El envío de escritorio todavía no está configurado.');
  if(u.pathname==='/api/push/subscription'&&req.method==='POST'){
   const p=subscriptionSchema.parse(await json(req)),deviceId=device??randomUUID(),now=Date.now();
   const existing=await db.prepare('SELECT userId,deviceId FROM PushSubscription WHERE endpoint=?').bind(p.endpoint).first<{userId:string;deviceId:string}>();
   if(existing&&existing.deviceId!==deviceId)throw new AccessError(409,'Esta suscripción pertenece a otro registro del navegador. Desactivala y volvé a activar.');
   const count=await db.prepare('SELECT count(*) n FROM PushSubscription WHERE userId=? AND deviceId<>?').bind(a.user.id,deviceId).first<{n:number}>();
   if((count?.n??0)>=8)throw new AccessError(409,'Ya tenés ocho navegadores registrados. Desactivá uno antes de agregar otro.');
   // Rebinding on account switch deletes old queued deliveries through the FK.
   await db.batch([db.prepare('DELETE FROM PushSubscription WHERE deviceId=?').bind(deviceId),db.prepare('INSERT INTO PushSubscription(id,userId,deviceId,sessionId,endpoint,p256dh,auth,origin,createdAt) VALUES(?,?,?,?,?,?,?,?,?)').bind(randomUUID(),a.user.id,deviceId,a.kind==='local'?a.sessionId??null:null,p.endpoint,p.keys.p256dh,p.keys.auth,u.origin,now)]);
   return Response.json({ok:true},{headers:{'Set-Cookie':`${deviceCookieName(req)}=${deviceId}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${u.protocol==='https:'?'; Secure':''}`}});
  }
  if(u.pathname==='/api/push/test'&&req.method==='POST'){
   const reserved=device?await db.prepare('UPDATE PushSubscription SET lastTestAt=? WHERE deviceId=? AND userId=? AND origin=? AND lastTestAt<? RETURNING id').bind(Date.now(),device,a.user.id,u.origin,Date.now()-60000).first<{id:string}>():null;
   if(!reserved)throw new AccessError(429,'Activá este navegador o esperá un minuto entre pruebas.');
   const id='test:'+randomUUID();await db.batch([db.prepare("INSERT INTO PushEvent(id,userId,kind,body,createdAt,expanded) VALUES(?,?,'test','Las notificaciones de este navegador funcionan.',?,1)").bind(id,a.user.id,Date.now()),db.prepare('INSERT INTO PushDelivery(eventId,subscriptionId,nextAt) VALUES(?,?,?)').bind(id,reserved.id,Date.now())]);
   return Response.json({ok:true,queued:true});
  }
  throw new AccessError(405,'Operación no disponible.');
 }catch(e){if(e instanceof AccessError)return Response.json({error:e.message},{status:e.status});if(e instanceof z.ZodError||e instanceof SyntaxError)return Response.json({error:'Revisá la configuración enviada.'},{status:400});console.error('[push] settings failed');return Response.json({error:'No pudimos guardar la configuración.'},{status:500});}
}
type Delivery={eventId:string;subscriptionId:string;attempts:number;userId:string;taskId:string|null;kind:PushKind|'test';body:string;createdAt:number;endpoint:string;p256dh:string;auth:string;origin:string;sessionId:string|null};
/** Transport is at least once. Stable notification tags replace a retry on the device. */
export async function deliverPush(db:D1Database,env:PushEnvironment,now=Date.now(),send:typeof fetch=fetch){
 if(!pushReady(env))return {sent:0,failed:0,skipped:0};
 const events=(await db.prepare('SELECT id FROM PushEvent WHERE expanded=0 ORDER BY createdAt LIMIT 100').all<{id:string}>()).results;
 for(const e of events)await db.batch([
  db.prepare('INSERT OR IGNORE INTO PushDelivery(eventId,subscriptionId,nextAt) SELECT e.id,s.id,? FROM PushEvent e JOIN PushSubscription s ON s.userId=e.userId AND s.createdAt<=e.createdAt WHERE e.id=? AND e.expanded=0 AND e.createdAt>?').bind(now,e.id,now-86400000),
  db.prepare('UPDATE PushEvent SET expanded=1 WHERE id=?').bind(e.id)
 ]);
 const due=(await db.prepare(`SELECT d.eventId,d.subscriptionId,d.attempts,e.userId,e.taskId,e.kind,e.body,e.createdAt,s.endpoint,s.p256dh,s.auth,s.origin,s.sessionId FROM PushDelivery d JOIN PushEvent e ON e.id=d.eventId JOIN PushSubscription s ON s.id=d.subscriptionId WHERE d.done=0 AND d.nextAt<=? AND d.leaseUntil<=? AND d.attempts<6 ORDER BY d.nextAt LIMIT 40`).bind(now,now).all<Delivery>()).results;
 const stats={sent:0,failed:0,skipped:0};
 for(let i=0;i<due.length;i+=4)await Promise.all(due.slice(i,i+4).map(async d=>{
  const claim=randomUUID(),reserved=await db.prepare('UPDATE PushDelivery SET claim=?,leaseUntil=?,attempts=attempts+1 WHERE eventId=? AND subscriptionId=? AND done=0 AND leaseUntil<=? AND nextAt<=? AND attempts<6 RETURNING eventId').bind(claim,now+120000,d.eventId,d.subscriptionId,now,now).first();
  if(!reserved)return;
  const finish=async(status:number,done:boolean)=>{await db.prepare('UPDATE PushDelivery SET done=?,lastStatus=?,nextAt=?,leaseUntil=0 WHERE eventId=? AND subscriptionId=? AND claim=?').bind(+done,status,now+Math.min(3600000,60000*2**d.attempts),d.eventId,d.subscriptionId,claim).run();};
  try{
   const [actor,prefs,registration]=await Promise.all([activeServiceActor(db,d.userId),pushPreferences(db,d.userId),db.prepare('SELECT s.id FROM PushSubscription s WHERE s.id=? AND (s.sessionId IS NULL OR EXISTS(SELECT 1 FROM Session x WHERE x.id=s.sessionId AND x.userId=s.userId AND x.expiresAt>?))').bind(d.subscriptionId,new Date(now).toISOString()).first()]);
   if(!registration||!actor||(d.taskId&&!actor.access.can('TASK',d.taskId))||(d.kind!=='test'&&!prefs[d.kind])||d.createdAt<now-86400000||!allowedPushEndpoint(d.endpoint)){
    await finish(0,true);stats.skipped++;return;
   }
   // Recheck watcher membership after an unfollow; never send a queued watcher alert.
   if(d.kind==='watcher'&&!await db.prepare('SELECT 1 FROM TaskWatcher WHERE taskId=? AND userId=?').bind(d.taskId,d.userId).first()){await finish(0,true);stats.skipped++;return;}
   const task=d.taskId?await db.prepare('SELECT name,listId FROM Task WHERE id=?').bind(d.taskId).first<{name:string;listId:string}>():null;
   const path=task?`/l/${encodeURIComponent(task.listId)}?task=${encodeURIComponent(d.taskId!)}`:'/inbox';
   const payload=await buildPushPayload({data:JSON.stringify({title:task?.name.slice(0,120)??'Notificaciones',body:d.body.slice(0,500),url:path,tag:createHash('sha256').update(d.eventId).digest('hex').slice(0,32)}),options:{ttl:3600}}, {endpoint:d.endpoint,expirationTime:null,keys:{p256dh:d.p256dh,auth:d.auth}}, {subject:env.VAPID_SUBJECT!,publicKey:env.VAPID_PUBLIC_KEY!,privateKey:env.VAPID_PRIVATE_KEY!});
   // Origin is registered by this authenticated browser, never taken from event content.
   const response=await send(d.endpoint,{...payload,redirect:'error',signal:AbortSignal.timeout(10000)});
   await response.body?.cancel();
   if(response.status===404||response.status===410){await db.prepare('DELETE FROM PushSubscription WHERE id=?').bind(d.subscriptionId).run();stats.skipped++;return;}
   const success=response.ok,terminal=success||d.attempts>=5||(response.status>=400&&response.status<500&&response.status!==429);
   await finish(response.status,terminal);if(success)stats.sent++;else stats.failed++;
  }catch{await finish(0,d.attempts>=5);stats.failed++;}
 }));
 // Bounded retention; no endpoint, payload or credentials in logs/history.
 await db.prepare('DELETE FROM PushEvent WHERE id IN(SELECT id FROM PushEvent WHERE createdAt<? LIMIT 500)').bind(now-7*86400000).run();
 return stats;
}
