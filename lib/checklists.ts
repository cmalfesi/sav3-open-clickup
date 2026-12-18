import {z} from "zod";
import {prisma,getD1} from "./db";
import {actor,Access,AccessError,type Grant,type Role} from "./access-context";
import {userSelect} from "./queries";
import {createNotifications} from "./notifications";

export const checklistItemInput = z.object({
  name:z.string().trim().min(1).max(2000),
  assigneeId:z.string().min(1).max(200).nullable().optional(),
});
export const checklistItemPatch = checklistItemInput.partial().extend({resolved:z.boolean().optional()}).strict();
export const checklistItemInclude = {assignee:{select:userSelect}};

async function validateAssignee(taskId:string,userId:string|null|undefined) {
  if(!userId)return;
  const a=actor(),db=getD1();
  const [members,grants,policies]=await db.batch([
    db.prepare("SELECT m.role,coalesce(a.enabled,0) enabled,coalesce(a.scopeAll,0) scopeAll FROM WorkspaceMember m LEFT JOIN AccountAccess a ON a.userId=m.userId WHERE m.workspaceId=? AND m.userId=?").bind(a.workspaceId,userId),
    db.prepare("SELECT resourceType,resourceId,level FROM ResourceGrant WHERE userId=?").bind(userId),
    db.prepare("SELECT resourceType,resourceId FROM ResourcePolicy WHERE restricted=1"),
  ]);
  const member=members.results[0] as {role:Role;scopeAll:number;enabled:number}|undefined;
  const resources=(['SPACE','LIST','TASK','DASHBOARD'] as const).flatMap(type=>a.access.resources(type));
  if(!member||(!!member.enabled&&!new Access(member.role,!!member.scopeAll,resources,grants.results as Grant[],(policies.results as {resourceType:string;resourceId:string}[]).map(p=>`${p.resourceType}:${p.resourceId}`),userId).can('TASK',taskId)))
    throw new AccessError(400,'Elegí un miembro del equipo. Si tiene acceso habilitado, también debe poder ver esta tarea.');
}
export async function addChecklistItem(checklistId:string,input:z.infer<typeof checklistItemInput>) {
  const a=actor();
  const cl=await prisma.checklist.findUnique({where:{id:checklistId},select:{taskId:true}});
  if(!cl)throw new AccessError(404,'Checklist no encontrado.');
  a.access.assert('TASK',cl.taskId,'EDIT');
  await validateAssignee(cl.taskId,input.assigneeId);
  const last=await prisma.checklistItem.findFirst({where:{checklistId},orderBy:{position:'desc'},select:{position:true}});
  const saved=await prisma.checklistItem.create({data:{...input,checklistId,position:(last?.position??0)+1000},include:checklistItemInclude});
  if(saved.assigneeId)await createNotifications({recipientIds:[saved.assigneeId],actorId:a.user.id,taskId:cl.taskId,type:'assigned',body:'te asignó un ítem de checklist'});
  return saved;
}
export async function updateChecklistItem(itemId:string,input:z.infer<typeof checklistItemPatch>) {
  const a=actor();
  const previous=await prisma.checklistItem.findUnique({where:{id:itemId},include:{checklist:{select:{taskId:true}}}});
  if(!previous)throw new AccessError(404,'Ítem no encontrado.');
  a.access.assert('TASK',previous.checklist.taskId,'EDIT');
  await validateAssignee(previous.checklist.taskId,input.assigneeId);
  const saved=await prisma.checklistItem.update({where:{id:itemId},data:input,include:checklistItemInclude});
  if(saved.assigneeId&&saved.assigneeId!==previous.assigneeId)await createNotifications({recipientIds:[saved.assigneeId],actorId:a.user.id,taskId:previous.checklist.taskId,type:'assigned',body:'te asignó un ítem de checklist'});
  return saved;
}

/** Shared directory: account state and task access are independent. */
async function taskPeople(taskId:string){
 const a=actor();a.access.assert('TASK',taskId);
 const [members,grants,policies]=await getD1().batch([
  getD1().prepare('SELECT u.id,u.name,u.email,u.color,u.avatarUrl,m.role,coalesce(a.enabled,0) enabled,coalesce(a.scopeAll,0) scopeAll FROM User u LEFT JOIN AccountAccess a ON a.userId=u.id JOIN WorkspaceMember m ON m.userId=u.id AND m.workspaceId=? ORDER BY u.name,u.id').bind(a.workspaceId),
  getD1().prepare('SELECT userId,resourceType,resourceId,level FROM ResourceGrant'),
  getD1().prepare('SELECT resourceType,resourceId FROM ResourcePolicy WHERE restricted=1'),
 ]);
 const resources=(['SPACE','LIST','TASK','DASHBOARD'] as const).flatMap(type=>a.access.resources(type));
 const restricted=(policies.results as {resourceType:string;resourceId:string}[]).map(p=>`${p.resourceType}:${p.resourceId}`);
 return (members.results as (import('./queries').UserLite&{role:Role;scopeAll:number;enabled:number})[]).map(user=>({...user,canReadTask:new Access(user.role,!!user.scopeAll,resources,(grants.results as (Grant&{userId:string})[]).filter(g=>g.userId===user.id),restricted,user.id).can('TASK',taskId)}));
}
/** Inactive workspace members can receive planning assignments without gaining access. */
export async function checklistAssignees(taskId:string){
 return (await taskPeople(taskId)).filter(user=>!user.enabled||user.canReadTask).map(({id,name,email,color,avatarUrl,enabled})=>({id,name,email,color,avatarUrl,loginEnabled:!!enabled}));
}
/** Mentioning someone never grants access; notification delivery checks task access separately. */
export async function taskMentionCandidates(taskId:string){
 return (await taskPeople(taskId)).filter(user=>!!user.enabled).map(({id,name,canReadTask})=>({id,label:name,canReadTask}));
}
