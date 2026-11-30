import {z} from 'zod';
export const COMMENT_MAX_FILES=10,COMMENT_MAX_BYTES=25*1024*1024;
export const DRIVE_MIME='application/vnd.google-apps.link';
export function googleDriveUrl(value:string):string {
 const url=new URL(value.trim());
 if(url.protocol!=='https:'||url.username||url.password||url.port)throw new Error('Usá un enlace HTTPS de Google Drive o Google Docs.');
 const id='[a-zA-Z0-9_-]+';
 const valid=url.hostname==='docs.google.com'?new RegExp(`^/(document|spreadsheets|presentation|drawings|forms)/d/(e/)?${id}(/|$)`).test(url.pathname):url.hostname==='drive.google.com'&&(new RegExp(`^/file/d/${id}(/|$)`).test(url.pathname)||['/open','/uc'].includes(url.pathname)&&new RegExp(`^${id}$`).test(url.searchParams.get('id')??''));
 if(!valid)throw new Error('Pegá el enlace del archivo de Google Drive, no una carpeta u otro sitio.');
 return url.href;
}
export const driveLinkSchema=z.object({name:z.string().trim().max(200).default(''),url:z.string().max(4000).transform((value,ctx)=>{try{return googleDriveUrl(value);}catch{ctx.addIssue({code:'custom',message:'Pegá un enlace válido de un documento de Google Drive.'});return z.NEVER;}})}).strict();
export type DriveLink=z.infer<typeof driveLinkSchema>;
export const commentInputSchema=z.object({body:z.string().trim().max(200000).default(''),parentId:z.string().max(200).nullish(),drive:z.array(driveLinkSchema).max(COMMENT_MAX_FILES).default([]),requestId:z.string().uuid().optional()}).strict();
export function hasCommentText(body:string){return !!body.replace(/<[^>]*>/g,'').replace(/&nbsp;|&#160;|\s/g,'').trim();}
export function commentDeleteAllowed(userId:string,role:string,authorId:string){return role!=='GUEST'&&(role==='OWNER'||userId===authorId);}
