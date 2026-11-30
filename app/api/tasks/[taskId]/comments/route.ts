import {env} from 'cloudflare:workers';
import {route,readJson,ApiError} from '@/lib/api-helpers';
import {requireRole} from '@/lib/permissions';
import {createComment} from '@/lib/comments';
import {commentInputSchema,COMMENT_MAX_BYTES} from '@/lib/comment-model';
export const POST=route(async(req,{params}:{params:Promise<{taskId:string}>})=>{
 await requireRole('MEMBER');const {taskId}=await params;
 let data,files:File[]=[];
 if(req.headers.get('Content-Type')?.includes('multipart/form-data')){
  if(Number(req.headers.get('Content-Length')??0)>COMMENT_MAX_BYTES+500000)throw new ApiError(413,'El comentario supera 25 MB.');
  const form=await req.formData();
  try{data=commentInputSchema.parse(JSON.parse(String(form.get('data')??'{}')));}catch{throw new ApiError(400,'Comentario inválido.');}
  const values=form.getAll('files');if(values.some(f=>!(f instanceof File)))throw new ApiError(400,'Adjunto inválido.');files=values as File[];
 }else data=await readJson(req,commentInputSchema);
 return Response.json(await createComment(taskId,data.body,data.parentId,{files,drive:data.drive,requestId:data.requestId,bucket:env.BUCKET}),{status:201});
});
