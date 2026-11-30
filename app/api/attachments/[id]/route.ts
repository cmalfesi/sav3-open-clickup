import {env} from 'cloudflare:workers';import {prisma} from '@/lib/db';import {actor} from '@/lib/access-context';import {commentDeleteAllowed} from '@/lib/comment-model';import {requireRole} from '@/lib/permissions';import {route,ApiError} from '@/lib/api-helpers';
export const DELETE=route(async(_req,{params}:{params:Promise<{id:string}>})=>{
 await requireRole('MEMBER');const {id}=await params;const a=await prisma.attachment.findUnique({where:{id},include:{comment:{select:{userId:true}}}});
 if(!a)throw new ApiError(404,'Adjunto no encontrado.');
 if(a.comment&&!commentDeleteAllowed(actor().user.id,actor().role,a.comment.userId))throw new ApiError(403,'Solo el creador del comentario o el superadmin pueden eliminar este adjunto.');
 await prisma.attachment.delete({where:{id}});if(a.url.startsWith('/api/files/'))await env.BUCKET?.delete(id);return Response.json({ok:true});
});
