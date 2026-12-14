import {env} from 'cloudflare:workers';import {prisma} from '@/lib/db';import {actor} from '@/lib/access-context';import {commentDeleteAllowed} from '@/lib/comment-model';import {requireRole} from '@/lib/permissions';import {route,ApiError} from '@/lib/api-helpers';
import {getD1} from '@/lib/db';
export const DELETE=route(async(_req,{params}:{params:Promise<{id:string}>})=>{
 await requireRole('MEMBER');const {id}=await params;const a=await prisma.attachment.findUnique({where:{id},include:{comment:{select:{userId:true}}}});
 if(!a)throw new ApiError(404,'Adjunto no encontrado.');
 const work=await getD1().prepare("SELECT 1 FROM AiTaskWork w,json_each(w.document,'$.artifacts') art,json_each(art.value,'$.versions') v WHERE w.taskId=? AND json_extract(v.value,'$.attachmentId')=? LIMIT 1").bind(a.taskId,id).first();
 const message=await getD1().prepare("SELECT 1 FROM AiTaskWork w,json_each(w.document,'$.messages') m,json_each(m.value,'$.attachmentIds') f WHERE w.taskId=? AND f.value=? LIMIT 1").bind(a.taskId,id).first();
 if(work||message)throw new ApiError(409,'Este archivo forma parte del historial de IA. Conservá el original y agregá una nueva versión.');
 if(a.comment&&!commentDeleteAllowed(actor().user.id,actor().role,a.comment.userId))throw new ApiError(403,'Solo el creador del comentario o el superadmin pueden eliminar este adjunto.');
 await prisma.attachment.delete({where:{id}});if(a.url.startsWith('/api/files/'))await env.BUCKET?.delete(id);return Response.json({ok:true});
});
