import {createHash} from 'node:crypto';
import {z} from 'zod';
import {AccessError,type Actor} from './access-context';
import {readDashboard} from './dashboard-service';
import type {PersonalTask,PersonalTaskPage,PersonalInboxPage,PersonalNotification} from './personal-work-model';
import {normalizePersonalSearch as norm} from './personal-work-model';

/** A regular Space/List, with one durable owner mapping. Never claim an existing unrelated Space. */
export async function ensurePersonalSpace(db:D1Database,a:Actor){
 if(a.role==='GUEST'||a.tokenScope==='read')throw new AccessError(403,'Los invitados no pueden crear tareas personales.');
 const prior=await db.prepare('SELECT spaceId,listId FROM PersonalSpace WHERE userId=?').bind(a.user.id).first<{spaceId:string;listId:string|null}>();if(prior?.listId)return {spaceId:prior.spaceId,listId:prior.listId};
 const key=createHash('sha256').update(a.user.id).digest('hex').slice(0,32),spaceId='personal-space-'+key,listId='personal-list-'+key;
 if(await db.prepare('SELECT id FROM Space WHERE id=? AND NOT EXISTS(SELECT 1 FROM PersonalSpace WHERE spaceId=Space.id)').bind(spaceId).first())throw new AccessError(409,'La ubicación personal requiere revisión administrativa.');
 await db.batch([
  db.prepare('INSERT OR IGNORE INTO Space(id,workspaceId,name,color,private,position) VALUES(?,?,?, ?,1,1000000)').bind(spaceId,a.workspaceId,'Personal · '+a.user.name,'#7b68ee'),
  db.prepare("INSERT OR IGNORE INTO List(id,spaceId,name,position) VALUES(?,?,'Lista Personal',0)").bind(listId,spaceId),
  ...[['Pendiente','NOT_STARTED','#87909e'],['En curso','ACTIVE','#5b9fff'],['Hecha','DONE','#6bc950']].map(([name,type,color],i)=>db.prepare('INSERT OR IGNORE INTO Status(id,listId,name,type,color,position) VALUES(?,?,?,?,?,?)').bind(listId+'-status-'+i,listId,name,type,color,i)),
  db.prepare("INSERT OR IGNORE INTO View(id,listId,name,type,position) VALUES(?,?,'Lista','LIST',0)").bind(listId+'-view',listId),
  db.prepare('INSERT INTO PersonalSpace(userId,spaceId,listId) VALUES(?,?,?) ON CONFLICT(userId) DO UPDATE SET listId=excluded.listId').bind(a.user.id,spaceId,listId),
 ]);
 return {spaceId,listId};
}

export async function personalTasks(db:D1Database,a:Actor,url:URL):Promise<PersonalTaskPage>{
 const mode=z.enum(['home','assigned','watching','personal']).parse(url.searchParams.get('mode')??'assigned');
 const q=norm((url.searchParams.get('q')??'').trim());if(q.length>200)throw new AccessError(400,'La búsqueda admite hasta 200 caracteres.');
 const offset=z.coerce.number().int().min(0).max(1000000).parse(url.searchParams.get('offset')??0);
 const mine=await db.prepare('SELECT listId FROM PersonalSpace WHERE userId=?').bind(a.user.id).first<{listId:string}>();
 const ids=a.access.resources('TASK').filter(t=>a.access.can('TASK',t.id)).map(t=>t.id);
 const conditions=["t.archived=0","t.id IN(SELECT value FROM json_each(?))"],args:(string|number)[]=[JSON.stringify(ids)];
 if(mode==='assigned'){conditions.push('EXISTS(SELECT 1 FROM TaskAssignee WHERE taskId=t.id AND userId=?)');args.push(a.user.id);}
 if(mode==='watching'){conditions.push('EXISTS(SELECT 1 FROM TaskWatcher WHERE taskId=t.id AND userId=?)');args.push(a.user.id);}
 if(mode==='personal'){conditions.push('t.listId=?');args.push(mine?.listId??'');}
 if(mode==='home'){conditions.push('coalesce(h.hidden,0)=?');args.push(url.searchParams.get('hidden')==='1'?1:0);}
 for(const [key,column] of [['space','l.spaceId'],['list','t.listId']] as const)if(url.searchParams.get(key)){conditions.push(column+'=?');args.push(url.searchParams.get(key)!);}
 if(url.searchParams.get('assignee')){conditions.push('EXISTS(SELECT 1 FROM TaskAssignee WHERE taskId=t.id AND userId=?)');args.push(url.searchParams.get('assignee')!);}
 const rs=await db.batch([
 db.prepare(`SELECT t.id,t.name,${q?'t.description':'NULL'} description,t.listId,t.parentId,t.priority,t.dueDate,t.statusId,s.name statusName,s.color statusColor,s.type statusType,l.name listName,l.spaceId,p.name spaceName,ps.userId personalUserId,coalesce(h.hidden,0) hidden,
 (SELECT json_group_array(userId) FROM TaskAssignee WHERE taskId=t.id) assignees,
 EXISTS(SELECT 1 FROM TaskWatcher WHERE taskId=t.id AND userId=?) watching
 FROM Task t JOIN Status s ON s.id=t.statusId JOIN List l ON l.id=t.listId JOIN Space p ON p.id=l.spaceId LEFT JOIN PersonalSpace ps ON ps.spaceId=p.id LEFT JOIN PersonalTaskState h ON h.taskId=t.id AND h.userId=?
 WHERE ${conditions.join(' AND ')} ORDER BY CASE WHEN t.dueDate IS NULL THEN 1 ELSE 0 END,t.dueDate,t.createdAt DESC,t.id`).bind(a.user.id,a.user.id,...args),
 db.prepare('SELECT id,name FROM Dashboard WHERE NOT EXISTS(SELECT 1 FROM TrashEntity e WHERE e.kind=\'DASHBOARD\' AND e.entityId=Dashboard.id) ORDER BY name'),
 ]);
 const dashboards=(rs[1].results as {id:string;name:string}[]).filter(d=>a.access.can('DASHBOARD',d.id));
 let sourceLists:string[]|undefined;const dashboard=url.searchParams.get('dashboard');if(dashboard){const d=await readDashboard(db,a,dashboard);sourceLists=d.config.sources;}
 type Row=Omit<PersonalTask,'assigneeIds'|'hidden'> & {description:string|null;assignees:string;watching:number;hidden:number};
 const rows=(rs[0].results as Row[]).map(r=>({...r,assigneeIds:JSON.parse(r.assignees) as string[]})).filter(t=>{
  if(mode==='assigned'&&!t.assigneeIds.includes(a.user.id))return false;
  if(mode==='watching'&&!t.watching)return false;
  if(mode==='personal'&&t.listId!==mine?.listId)return false;
  if(mode==='home'&&!!t.hidden!==(url.searchParams.get('hidden')==='1'))return false;
  if(sourceLists?.length&&!sourceLists.includes(t.listId))return false;
  if(url.searchParams.get('space')&&t.spaceId!==url.searchParams.get('space'))return false;
  if(url.searchParams.get('list')&&t.listId!==url.searchParams.get('list'))return false;
  if(url.searchParams.get('assignee')&&!t.assigneeIds.includes(url.searchParams.get('assignee')!))return false;
  if(url.searchParams.get('status')==='open'&&['DONE','CLOSED'].includes(t.statusType))return false;
  if(url.searchParams.get('status')==='done'&&!['DONE','CLOSED'].includes(t.statusType))return false;
  return !q||norm(t.name+' '+(t.description??'').replace(/<[^>]*>/g,' ')).includes(q);
 });
 return {tasks:rows.slice(offset,offset+50).map(t=>({id:t.id,name:t.name,listId:t.listId,parentId:t.parentId,priority:t.priority,dueDate:t.dueDate,statusId:t.statusId,statusName:t.statusName,statusColor:t.statusColor,statusType:t.statusType,listName:t.listName,spaceId:t.spaceId,spaceName:t.spaceName,personalUserId:t.personalUserId,assigneeIds:t.assigneeIds,hidden:!!t.hidden})),total:rows.length,nextOffset:offset+50<rows.length?offset+50:null,personalListId:mine?.listId??null,dashboards};
}

export async function personalInbox(db:D1Database,a:Actor,url:URL):Promise<PersonalInboxPage>{
 const tab=z.enum(['unread','all','hidden']).parse(url.searchParams.get('tab')??'unread');
 const offset=z.coerce.number().int().min(0).max(1000000).parse(url.searchParams.get('offset')??0),q=norm(url.searchParams.get('q')??'');if(q.length>200)throw new AccessError(400,'Búsqueda demasiado larga.');
 const rows=(await db.prepare(`SELECT n.id,n.body,n.type,n.read,n.createdAt,u.name actorName,n.taskId,t.name taskName,t.listId,coalesce(h.hidden,0) hidden FROM Notification n LEFT JOIN User u ON u.id=n.actorId LEFT JOIN Task t ON t.id=n.taskId LEFT JOIN NotificationState h ON h.notificationId=n.id WHERE n.userId=? ORDER BY n.createdAt DESC,n.id`).bind(a.user.id).all<Omit<PersonalNotification,'read'|'hidden'>&{read:number;hidden:number}>()).results.filter(n=>!n.taskId||a.access.can('TASK',n.taskId));
 const unread=rows.filter(n=>!n.read&&!n.hidden).length;
 const items=rows.filter(n=>tab==='hidden'?!!n.hidden:!n.hidden&&(tab!=='unread'||!n.read)).filter(n=>!url.searchParams.get('type')||n.type===url.searchParams.get('type')).filter(n=>!q||norm(n.body+' '+(n.taskName??'')+' '+(n.actorName??'')).includes(q));
 return {items:items.slice(offset,offset+50).map(n=>({...n,read:!!n.read,hidden:!!n.hidden})),unread,total:items.length,nextOffset:offset+50<items.length?offset+50:null};
}

export async function personalWorkRoute(req:Request,db:D1Database,a:Actor|null):Promise<Response|null>{
 const url=new URL(req.url),path=url.pathname;if(!path.startsWith('/api/personal/'))return null;
 try{
  if(!a)throw new AccessError(401,'Iniciá sesión.');
  if(a.kind==='token')throw new AccessError(403,'Estas preferencias corresponden al uso personal de la web.');
  if(req.method!=='GET'&&req.headers.get('Origin')!==url.origin&&!(a.kind==='native'&&!req.headers.get('Origin')))throw new AccessError(403,'Origen no permitido.');
  if(Number(req.headers.get('Content-Length')??0)>16384)throw new AccessError(413,'Solicitud demasiado grande.');
  if(path==='/api/personal/tasks'&&req.method==='GET')return Response.json(await personalTasks(db,a,url));
  if(path==='/api/personal/inbox'&&req.method==='GET')return Response.json(await personalInbox(db,a,url));
  if(path==='/api/personal/space'&&req.method==='POST')return Response.json(await ensurePersonalSpace(db,a));
  if(req.method!=='POST')throw new AccessError(405,'Método no permitido.');
  const raw=await req.text();if(raw.length>16384)throw new AccessError(413,'Solicitud demasiado grande.');const body:unknown=JSON.parse(raw);
  if(path==='/api/personal/home'){
   const p=z.object({taskId:z.string().min(1).max(200),action:z.enum(['seen','hide','restore'])}).parse(body);a.access.assert('TASK',p.taskId);
   await db.prepare('INSERT INTO PersonalTaskState(userId,taskId,hidden,seenAt) VALUES(?,?,?,?) ON CONFLICT(userId,taskId) DO UPDATE SET hidden=excluded.hidden,seenAt=coalesce(excluded.seenAt,PersonalTaskState.seenAt)').bind(a.user.id,p.taskId,p.action==='restore'?0:1,p.action==='seen'?new Date().toISOString():null).run();return Response.json({ok:true});
  }
  if(path==='/api/personal/watch'){
   const p=z.object({taskId:z.string().min(1).max(200),following:z.boolean()}).parse(body);a.access.assert('TASK',p.taskId);
   if(p.following)await db.prepare('INSERT OR IGNORE INTO TaskWatcher(taskId,userId) VALUES(?,?)').bind(p.taskId,a.user.id).run();else await db.prepare('DELETE FROM TaskWatcher WHERE taskId=? AND userId=?').bind(p.taskId,a.user.id).run();
   return Response.json({ok:true,following:p.following});
  }
  if(path==='/api/personal/inbox/actions'){
   const p=z.object({ids:z.array(z.string().min(1).max(200)).min(1).max(100),action:z.enum(['read','unread','hide','restore'])}).parse(body);
   const rows=(await db.prepare('SELECT id,taskId FROM Notification WHERE userId=? AND id IN(SELECT value FROM json_each(?))').bind(a.user.id,JSON.stringify(p.ids)).all<{id:string;taskId:string|null}>()).results;
   if(new Set(p.ids).size!==rows.length||rows.some(n=>n.taskId&&!a.access.can('TASK',n.taskId)))throw new AccessError(404,'Notificación no disponible.');
   if(p.action==='read'||p.action==='unread')await db.prepare('UPDATE Notification SET read=? WHERE userId=? AND id IN(SELECT value FROM json_each(?))').bind(p.action==='read'?1:0,a.user.id,JSON.stringify(p.ids)).run();
   else await db.batch(rows.map(n=>db.prepare('INSERT INTO NotificationState(notificationId,hidden) VALUES(?,?) ON CONFLICT(notificationId) DO UPDATE SET hidden=excluded.hidden').bind(n.id,p.action==='hide'?1:0)));
   return Response.json({ok:true});
  }
  throw new AccessError(404,'Operación no disponible.');
 }catch(e){if(e instanceof AccessError)return Response.json({error:e.message},{status:e.status});if(e instanceof z.ZodError||e instanceof SyntaxError)return Response.json({error:'Solicitud inválida.'},{status:400});console.error('[personal-work]',e instanceof Error?e.message:'error');return Response.json({error:'No pudimos guardar el cambio.'},{status:500});}
}
