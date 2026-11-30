import {readFileSync,readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {randomUUID} from 'node:crypto';
import {beforeAll,afterAll,describe,it,expect,vi} from 'vitest';
import {PrismaD1} from '@prisma/adapter-d1';
import {PrismaClient} from '@/lib/generated/prisma/client';
import {Access,withActor,type Actor} from '@/lib/access-context';
const holder=vi.hoisted(()=>({db:null as D1Database|null,client:null as PrismaClient|null}));
vi.mock('@/lib/generated/prisma/internal/query_compiler_fast_bg.wasm?module',async()=>({default:new WebAssembly.Module((await import('node:fs')).readFileSync('lib/generated/prisma/internal/query_compiler_fast_bg.wasm'))}));
vi.mock('@/lib/db',()=>({getD1:()=>holder.db!,prisma:new Proxy({},{get:(_,key)=>Reflect.get(holder.client!,key)})}));
import {createComment,deleteComment} from '@/lib/comments';
import {getTaskDetail,getListData} from '@/lib/queries';
import {googleDriveUrl,DRIVE_MIME,COMMENT_MAX_BYTES} from '@/lib/comment-model';
import {makeBackup,validateBackup,restoreBackup} from '@/lib/backup-service';
import {authorizeResourceRequest} from '@/lib/request-access';
const require=createRequire(import.meta.url),{Miniflare}=require(require.resolve('miniflare',{paths:[require.resolve('wrangler')]}));
let mf:InstanceType<typeof Miniflare>,bucket:R2Bucket;
const workspaceId='90132980889';
const resources=[{type:'SPACE' as const,id:'s'},{type:'LIST' as const,id:'l',parentId:'s',parentType:'SPACE' as const},{type:'TASK' as const,id:'t',parentId:'l',parentType:'LIST' as const,listId:'l'},{type:'TASK' as const,id:'other-task',parentId:'l',parentType:'LIST' as const,listId:'l'}];
function actor(id='author',role:Actor['role']='MEMBER',level:'VIEW'|'COMMENT'|'EDIT'='COMMENT'):Actor{return {user:{id,name:id,email:id+'@test.invalid',color:'#000000',avatarUrl:null},role,workspaceId,kind:'local',access:new Access(role,false,resources,[{resourceType:'LIST',resourceId:'l',level}])};}
async function migrate(db:D1Database){for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())for(const sql of readFileSync('drizzle/'+f,'utf8').split('--> statement-breakpoint'))if(sql.trim())await db.prepare(sql).run();}
beforeAll(async()=>{
 mf=new Miniflare({modules:true,script:"export default {fetch(){return new Response('ok')}}",compatibilityDate:'2026-05-15',d1Databases:{DB:'comments',RESTORED:'comments-restore'},r2Buckets:['BUCKET','RESTORED_FILES']});holder.db=await mf.getD1Database('DB');const rawBucket=await mf.getR2Bucket('BUCKET') as R2Bucket;
 // Node File streams lack workerd's known-length metadata; only the bridge needs buffering.
 bucket=new Proxy(rawBucket,{get(target,key){if(key==='put')return async(name:string,value:ReadableStream<Uint8Array>,options:R2PutOptions)=>target.put(name,await new Response(value).arrayBuffer(),options);const v=Reflect.get(target,key);return typeof v==='function'?v.bind(target):v;}});
await migrate(holder.db!);holder.client=new PrismaClient({adapter:new PrismaD1(holder.db!)});
 await holder.db!.batch([
 holder.db!.prepare("INSERT INTO Workspace(id,name) VALUES('90132980889','Test')"),
 ...['author','other','owner','admin','guest'].map(id=>holder.db!.prepare('INSERT INTO User(id,email,name) VALUES(?,?,?)').bind(id,id+'@test.invalid',id)),
 holder.db!.prepare("INSERT INTO Space(id,workspaceId,name) VALUES('s','90132980889','S')"),holder.db!.prepare("INSERT INTO List(id,spaceId,name) VALUES('l','s','L')"),holder.db!.prepare("INSERT INTO Status(id,listId,name,type) VALUES('st','l','Open','NOT_STARTED')"),holder.db!.prepare("INSERT INTO Task(id,listId,statusId,name,updatedAt) VALUES('t','l','st','Task',CURRENT_TIMESTAMP),('other-task','l','st','Other',CURRENT_TIMESTAMP)"),
 ]);
},30000);
afterAll(async()=>{await holder.client?.$disconnect();await mf?.dispose();});
describe('comment documents and deletion',()=>{
 it('atomically stores a file and a Drive link on their comment and exposes them in task detail',async()=>withActor(actor(),async()=>{
  const file=new File(['%PDF-original'],'Plan.pdf',{type:'application/pdf'});
  const c=await createComment('t','',null,{bucket,files:[file],drive:[{name:'Roadmap',url:'https://docs.google.com/document/d/abc_123/edit'}]});
  expect(c.attachments).toHaveLength(2);const local=c.attachments.find(a=>a.mime!=='application/vnd.google-apps.link')!;
  expect(await (await bucket.get(local.id))?.text()).toBe('%PDF-original');expect(local.name).toBe('Plan.pdf');expect(local.commentId).toBe(c.id);
  const detail=await getTaskDetail('t');expect(detail?.comments.find(x=>x.id===c.id)?.attachments.map(a=>a.name)).toEqual(expect.arrayContaining(['Plan.pdf','Roadmap']));expect(detail?.attachments.map(a=>a.id)).not.toContain(local.id);
 }));
 it('deduplicates identical sends by draft id, and rejects changed content with the same id',async()=>withActor(actor(),async()=>{
  const options={requestId:randomUUID(),bucket,files:[new File(['same bytes'],'same.txt',{type:'text/plain'})]};
  const first=await createComment('t','Test',null,options),second=await createComment('t','Test',null,options);expect(second.id).toBe(first.id);expect(second.attachments.map(a=>a.id)).toEqual(first.attachments.map(a=>a.id));
  await expect(createComment('t','Different',null,options)).rejects.toMatchObject({status:409});
 }));
 it('requires storage, bounds uploads and rejects empty comments, invalid links and cross-task replies',async()=>withActor(actor(),async()=>{
  await expect(createComment('t','<p></p>')).rejects.toMatchObject({status:400});
  await expect(createComment('t','',null,{files:[new File(['x'],'a.txt')]})).rejects.toMatchObject({status:503});
  await expect(createComment('t','',null,{bucket,files:[new File([new Uint8Array(COMMENT_MAX_BYTES+1)],'large.bin')]})).rejects.toMatchObject({status:413});
  await expect(createComment('t','',null,{drive:[{name:'x',url:'https://evil.test/drive'}]})).rejects.toMatchObject({status:400});
  const parent=await createComment('other-task','Elsewhere');await expect(createComment('t','Reply',parent.id)).rejects.toMatchObject({status:400});
 }));
 it('cleans uploaded objects if another file fails before the database commit',async()=>withActor(actor(),async()=>{
  const keys:string[]=[],removed:string[]=[];let writes=0;
  const fake={put:async(key:string)=>{keys.push(key);if(++writes===2)throw new Error('Storage failed');},delete:async(key:string)=>{removed.push(key);}} as unknown as R2Bucket;
  const before=await holder.client!.comment.count();await expect(createComment('t','Rollback',null,{bucket:fake,files:[new File(['a'],'a.txt'),new File(['b'],'b.txt')]})).rejects.toThrow('Storage failed');
  expect(removed).toEqual(keys);expect(await holder.client!.comment.count()).toBe(before);
 }));
 it('allows only the author and OWNER to delete, preserving replies and denying old file URLs',async()=>{
  const c=await withActor(actor(),()=>createComment('t','Parent',null,{bucket,files:[new File(['secret'],'private.txt')]}));
  const reply=await withActor(actor('other'),()=>createComment('t','Preserved reply',c.id,{drive:[{name:'Reply doc',url:'https://drive.google.com/file/d/reply_123/view'}]}));
  await expect(withActor(actor('other'),()=>deleteComment(c.id,bucket))).rejects.toMatchObject({status:403});
  await expect(withActor(actor('admin','ADMIN'),()=>deleteComment(c.id,bucket))).rejects.toMatchObject({status:403});
  const authorView=actor('author','MEMBER','VIEW');await authorizeResourceRequest(new Request('https://test/api/comments/'+c.id,{method:'DELETE',headers:{Origin:'https://test'}}),holder.db!,authorView);
  await withActor(authorView,()=>deleteComment(c.id,bucket));expect((await holder.client!.comment.findUniqueOrThrow({where:{id:c.id}})).body).toBe('');expect(await holder.client!.attachment.findUnique({where:{id:c.attachments[0].id}})).toBeNull();expect(await bucket.get(c.attachments[0].id)).toBeNull();
  expect((await holder.client!.comment.findUniqueOrThrow({where:{id:reply.id}})).body).toBe('Preserved reply');expect(await holder.client!.attachment.count({where:{commentId:reply.id}})).toBe(1);
  await expect(authorizeResourceRequest(new Request('https://test/api/files/'+c.attachments[0].id),holder.db!,authorView)).rejects.toMatchObject({status:404});
  await withActor(actor('owner','OWNER'),()=>deleteComment(reply.id,bucket));expect((await holder.client!.comment.findUniqueOrThrow({where:{id:reply.id}})).deletedAt).toBeTruthy();
  await expect(withActor(actor(),()=>createComment('t','Late reply',c.id))).rejects.toMatchObject({status:410});
 });
 it('does not allow readers, guests or unrelated users to create documents or delete comments',async()=>{
  await expect(withActor(actor('other','MEMBER','VIEW'),()=>createComment('t','Blocked'))).rejects.toMatchObject({status:403});
  await expect(withActor(actor('guest','GUEST'),()=>createComment('t','Blocked'))).rejects.toMatchObject({status:403});
  const c=await withActor(actor(),()=>createComment('t','Only author'));await expect(withActor(actor('guest','GUEST'),()=>deleteComment(c.id,bucket))).rejects.toMatchObject({status:403});
 });
 it('counts only undeleted comments in list rows and preserves Drive links through backup/restore',async()=>{
  const current=await holder.client!.comment.count({where:{taskId:'t',deletedAt:null}});
  await withActor(actor('owner','OWNER'),async()=>expect((await getListData('l'))?.tasks.find(t=>t.id==='t')?._count.comments).toBe(current));
  await withActor(actor(),()=>createComment('t','Backup',null,{drive:[{name:'Google doc',url:'https://docs.google.com/spreadsheets/d/sheet_123/edit'}]}));
  const localPointer=await withActor(actor(),()=>createComment('t','Local pointer',null,{bucket,files:[new File(['local original'],'Local.gdoc',{type:DRIVE_MIME})]}));
  const backup=await makeBackup(holder.db!,bucket);expect(backup.files.some(f=>f.key===localPointer.attachments[0].id)).toBe(true);expect(validateBackup(backup).tables.Attachment.some(a=>a.mime===DRIVE_MIME&&String(a.url).startsWith('https://'))).toBe(true);
  const target:D1Database=await mf.getD1Database('RESTORED');await migrate(target);await restoreBackup(target,backup,await mf.getR2Bucket('RESTORED_FILES'));
  expect((await target.prepare("SELECT url FROM Attachment WHERE mime=? AND name='Google doc'").bind(DRIVE_MIME).all<{url:string}>()).results.every(a=>a.url.startsWith('https://'))).toBe(true);
 });
 it('accepts Google document/file URLs and rejects misleading hosts, redirects and folders',()=>{
  expect(googleDriveUrl('https://drive.google.com/open?id=ABC_123')).toContain('id=ABC_123');
  for(const url of ['javascript:alert(1)','https://drive.google.com.evil.test/file/d/x','https://docs.google.com/url?q=https://evil.test','https://drive.google.com/drive/folders/folder','https://user:pass@drive.google.com/file/d/x'])expect(()=>googleDriveUrl(url)).toThrow();
 });
});
