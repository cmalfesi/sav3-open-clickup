import {apiSend,mutationSource} from './api';
import {beginWrite} from './write-status';
import {linkifyRichText} from './rich-text-links';
import type {DriveLink} from './comment-model';
export type CommentDraft={body:string;files:File[];drive:DriveLink[];requestId:string};
export async function postComment(taskId:string,draft:CommentDraft,parentId?:string){
 const url=`/api/tasks/${encodeURIComponent(taskId)}/comments`,data={body:linkifyRichText(draft.body),drive:draft.drive,requestId:draft.requestId,parentId};
 if(!draft.files.length)return apiSend(url,'POST',data);
 const form=new FormData();form.set('data',JSON.stringify(data));for(const file of draft.files)form.append('files',file);
 const end=beginWrite();
 try{const response=await fetch(url,{method:'POST',headers:{'X-SAV3-Client':mutationSource()},body:form});
  const body=await response.json().catch(()=>({})) as {error?:string};if(!response.ok)throw new Error(body.error??'No pudimos enviar el comentario.');end();return body;
 }catch(error){const problem=error instanceof TypeError?new Error('Se interrumpió la conexión. Verificá si se publicó el comentario antes de reenviarlo.'):error;end(problem);throw problem;}
}
