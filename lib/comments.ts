import {randomUUID,createHash} from 'node:crypto';
import {actor,AccessError} from './access-context';
import {prisma,getD1} from './db';
import {userSelect} from './queries';
import {createNotifications,extractMentionIds} from './notifications';
import {publish} from './events';
import {runIdempotent} from './idempotency';
import {imageMime} from './attachment-content';
import {COMMENT_MAX_BYTES,COMMENT_MAX_FILES,DRIVE_MIME,commentInputSchema,hasCommentText,commentDeleteAllowed,type DriveLink} from './comment-model';
export const commentInclude={user:{select:userSelect},reactions:true,attachments:{orderBy:{createdAt:'asc' as const}}};
type Options={files?:File[];drive?:DriveLink[];requestId?:string;bucket?:R2Bucket};
async function fileHash(file:File){const hash=createHash('sha256'),reader=file.stream().getReader();try{for(;;){const r=await reader.read();if(r.done)break;hash.update(r.value);}}finally{reader.releaseLock();}return hash.digest('hex');}
export async function createComment(taskId:string,body:string,parentId?:string|null,options:Options={}) {
 const a=actor(),db=getD1();a.access.assert('TASK',taskId,'COMMENT');
 if(a.role==='GUEST')throw new AccessError(403,'Los invitados solo pueden leer.');
 const parsed=commentInputSchema.safeParse({body,parentId,drive:options.drive??[],requestId:options.requestId});
 if(!parsed.success)throw new AccessError(400,'El comentario o los enlaces no son válidos.');
 const data=parsed.data,files=options.files??[];
 if(files.length+data.drive.length>COMMENT_MAX_FILES)throw new AccessError(400,'Adjuntá hasta 10 documentos por comentario.');
 if(files.some(f=>!f.size||f.size>COMMENT_MAX_BYTES||f.name.length>255)||files.reduce((n,f)=>n+f.size,0)>COMMENT_MAX_BYTES)throw new AccessError(413,'Los archivos del comentario deben pesar hasta 25 MB en total.');
 if(!hasCommentText(data.body)&&!files.length&&!data.drive.length)throw new AccessError(400,'Escribí un comentario o adjuntá un documento.');
 if(files.length&&!options.bucket)throw new AccessError(503,'El almacenamiento de archivos no está disponible.');
 if(parentId){const parent=await prisma.comment.findUnique({where:{id:parentId},select:{taskId:true,deletedAt:true}});if(parent?.taskId!==taskId)throw new AccessError(400,'El comentario pertenece a otra tarea.');if(parent.deletedAt)throw new AccessError(410,'No se puede responder a un comentario eliminado.');}
 const task=await prisma.task.findUniqueOrThrow({where:{id:taskId},select:{listId:true,assignees:true,watchers:true}});
 const fingerprint=JSON.stringify({taskId,...data,files:await Promise.all(files.map(async f=>({name:f.name,size:f.size,type:f.type,hash:await fileHash(f)})))});
 const result=await runIdempotent(db,a,data.requestId?'comment:'+taskId+':'+data.requestId:undefined,fingerprint,async()=>{
  const id=randomUUID(),now=new Date().toISOString(),uploaded:string[]=[];let databaseAttempted=false;
  const attachments:{id:string;name:string;url:string;size:number;mime:string}[]=[];
  try{
   for(const file of files){const attachmentId=randomUUID(),mime=imageMime(new Uint8Array(await file.slice(0,12).arrayBuffer()))||file.type||'application/octet-stream';uploaded.push(attachmentId);await options.bucket!.put(attachmentId,file.stream(),{httpMetadata:{contentType:mime}});attachments.push({id:attachmentId,name:file.name,url:'/api/files/'+attachmentId,size:file.size,mime});}
   for(const link of data.drive)attachments.push({id:randomUUID(),name:link.name||'Documento de Google Drive',url:link.url,size:0,mime:DRIVE_MIME});
   databaseAttempted=true;
   await db.batch([
    db.prepare('INSERT INTO Comment(id,taskId,userId,body,parentId,createdAt,updatedAt) VALUES(?,?,?,?,?,?,?)').bind(id,taskId,a.user.id,data.body,parentId??null,now,now),
    ...attachments.map(f=>db.prepare('INSERT INTO Attachment(id,taskId,commentId,name,url,size,mime,uploadedById,createdAt) VALUES(?,?,?,?,?,?,?,?,?)').bind(f.id,taskId,id,f.name,f.url,f.size,f.mime,a.user.id,now)),
    db.prepare("INSERT INTO Activity(id,taskId,userId,type,data,createdAt) VALUES(?,?,?,'commented',?,?)").bind(randomUUID(),taskId,a.user.id,JSON.stringify({commentId:id,source:a.channel??'web'}),now),
   ]);
  }catch(error){
   // Preserve bytes if a database acknowledgment was lost after a successful commit.
   // If even the verification read fails, leave the uncertain request reserved.
   const committed=databaseAttempted?await db.prepare('SELECT id FROM Comment WHERE id=?').bind(id).first():null;
   if(!committed){await Promise.allSettled(uploaded.map(key=>options.bucket!.delete(key)));throw error;}
  }
  // Delivery failures must not turn a committed comment into a failed/duplicated send.
  try{const mentions=extractMentionIds(data.body);await createNotifications({recipientIds:mentions,actorId:a.user.id,taskId,type:'mention',body:'te mencionó en un comentario'});
   const parent=parentId?await prisma.comment.findUnique({where:{id:parentId},select:{userId:true}}):null;
   await createNotifications({recipientIds:[...task.assignees,...task.watchers,...(parent?[parent]:[])].map(x=>x.userId).filter(uid=>!mentions.includes(uid)),actorId:a.user.id,taskId,type:'comment',body:parentId?'respondió en una tarea que seguís':'comentó una tarea que seguís'});
  }catch{console.error('[comments] Notification delivery failed after commit');}
  publish({type:'list',listId:task.listId,clientId:a.clientId});return {id};
 });
 const comment=await prisma.comment.findUnique({where:{id:result.value.id},include:commentInclude});
 if(!comment||comment.deletedAt)throw new AccessError(410,'El comentario enviado ya fue eliminado.');
 return comment;
}
export async function deleteComment(commentId:string,bucket?:R2Bucket){
 const a=actor(),db=getD1();
 const existing=await prisma.comment.findUnique({where:{id:commentId},include:{task:{select:{listId:true}},attachments:true}});
 if(!existing)throw new AccessError(404,'Comentario no encontrado.');
 a.access.assert('TASK',existing.taskId,'VIEW');
 if(!commentDeleteAllowed(a.user.id,a.role,existing.userId))throw new AccessError(403,'Solo el creador del comentario o el superadmin pueden eliminarlo.');
 if(existing.deletedAt)return {ok:true};
 const now=new Date().toISOString();
 await db.batch([
  db.prepare("UPDATE Comment SET body='',deletedAt=?,updatedAt=? WHERE id=? AND deletedAt IS NULL").bind(now,now,commentId),
  db.prepare('DELETE FROM Attachment WHERE commentId=?').bind(commentId),
  db.prepare('DELETE FROM CommentReaction WHERE commentId=?').bind(commentId),
  db.prepare("INSERT OR IGNORE INTO Activity(id,taskId,userId,type,data,createdAt) VALUES(?,?,?,'comment_deleted',?,?)").bind('comment-deleted:'+commentId,existing.taskId,a.user.id,JSON.stringify({commentId,source:a.channel??'web'}),now),
 ]);
 if(bucket)await Promise.allSettled(existing.attachments.filter(f=>f.url.startsWith('/api/files/')).map(f=>bucket.delete(f.id)));
 publish({type:'list',listId:existing.task.listId,clientId:a.clientId});return {ok:true};
}
