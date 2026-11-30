import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {afterEach,describe,it,expect,vi} from 'vitest';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {WorkspaceProvider} from '@/components/workspace-context';
import type {Bootstrap} from '@/lib/hooks';
import type {TaskDetail} from '@/lib/queries';
import {CommentItem} from '@/components/task/task-modal';
import {AttachmentCard} from '@/components/task/attachments';
import {DRIVE_MIME} from '@/lib/comment-model';
import {postComment} from '@/lib/comment-client';
vi.mock('@/lib/rich-text-links',async original=>({...await original<typeof import('@/lib/rich-text-links')>(),linkifyRichText:(html:string)=>html}));
const comment={id:'c',taskId:'t',userId:'author',user:{id:'author',name:'Author',color:'#000000',avatarUrl:null},body:'Original',createdAt:new Date('2026-11-30T12:00:00Z'),deletedAt:null,resolved:false,attachments:[],reactions:[]} as unknown as TaskDetail['comments'][number];
function render(userId:string,role:string,item=comment){
 const qc=new QueryClient();
 try{
  const content=createElement(CommentItem,{comment:item,taskId:'t',currentUserId:userId,mentions:[],onChange:()=>{}});
  const props={data:{currentUser:{id:userId},workspace:{members:[]},authorization:{role,admin:role==='OWNER'||role==='ADMIN'}} as unknown as Bootstrap,children:content};
  const provider=createElement(WorkspaceProvider,props);
  return renderToStaticMarkup(createElement(QueryClientProvider,{client:qc},provider));
 }finally{qc.clear();}
}

afterEach(()=>vi.unstubAllGlobals());
describe('comment controls and transport',()=>{
 it('shows deletion only for the creator or superadmin, not a peer administrator or guest',()=>{
  expect(render('author','MEMBER')).toContain('aria-label="Eliminar comentario"');expect(render('owner','OWNER')).toContain('aria-label="Eliminar comentario"');
  expect(render('other','MEMBER')).not.toContain('aria-label="Eliminar comentario"');expect(render('admin','ADMIN')).not.toContain('aria-label="Eliminar comentario"');expect(render('author','GUEST')).not.toContain('aria-label="Eliminar comentario"');
 });
 it('does not render the deleted content or deletion controls on tombstones',()=>{
  const html=render('author','MEMBER',{...comment,deletedAt:new Date()} as typeof comment);expect(html).toContain('Comentario eliminado');expect(html).not.toContain('Original');expect(html).not.toContain('aria-label="Eliminar comentario"');
  const localFile={id:'file',name:'Local.gdoc',mime:DRIVE_MIME,url:'/api/files/file',size:12} as TaskDetail['attachments'][number];
  const card=renderToStaticMarkup(createElement(AttachmentCard,{attachment:localFile}));expect(card).toContain('Descargar Local.gdoc');expect(card).not.toContain('Google Drive · requiere acceso');
 });
 it('sends files and Drive metadata together in one multipart request without setting its boundary manually',async()=>{
  const fetcher=vi.fn().mockResolvedValue(Response.json({id:'comment'}));vi.stubGlobal('fetch',fetcher);
  const file=new File(['original bytes'],'Documento.pdf',{type:'application/pdf'}),requestId=crypto.randomUUID();
  await postComment('task',{body:'Texto',files:[file],drive:[{name:'Plan',url:'https://docs.google.com/document/d/abc/edit'}],requestId},'parent');
  const [url,options]=fetcher.mock.calls[0];expect(url).toBe('/api/tasks/task/comments');expect(options.body).toBeInstanceOf(FormData);expect(options.headers['Content-Type']).toBeUndefined();expect(options.body.getAll('files')[0].name).toBe('Documento.pdf');expect(JSON.parse(options.body.get('data'))).toMatchObject({parentId:'parent',requestId,drive:[{name:'Plan'}]});
 });
});
