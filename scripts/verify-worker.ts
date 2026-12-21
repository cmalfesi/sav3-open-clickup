import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
const require=createRequire(import.meta.url),{Miniflare}=require(require.resolve('miniflare',{paths:[require.resolve('wrangler')]}));
const legacyImage=new TextEncoder().encode('GIF89a-original-bytes');
const mf=new Miniflare({modules:readdirSync('dist/server',{recursive:true}).filter(f=>String(f).endsWith('.js')||String(f).endsWith('.wasm')).sort((a,b)=>a==='index.js'?-1:b==='index.js'?1:String(a).localeCompare(String(b))).map(f=>({type:String(f).endsWith('.wasm')?'CompiledWasm':'ESModule',path:resolve('dist/server',String(f))})),modulesRoot:resolve('dist/server'),compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],d1Databases:{DB:'smoke'},bindings:{SAV3_JOB_SECRET:'scheduler-smoke-secret-00000000000000000000000000000000'},r2Buckets:['BUCKET'],serviceBindings:{ASSETS:(req:Request)=>new URL(req.url).pathname==='/restored-files/legacy.bin'?new Response(legacyImage):new Response('Not found',{status:404})}});
try{const db=await mf.getD1Database('DB');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())for(const sql of readFileSync('drizzle/'+f,'utf8').split('--> statement-breakpoint'))if(sql.trim())await db.prepare(sql).run();const token='sav3_'+'ab'.repeat(32);await db.batch([
 db.prepare("INSERT INTO User(id,email,name) VALUES('qa','qa@example.test','QA')"),db.prepare("INSERT INTO Workspace(id,name) VALUES('90132980889','QA')"),db.prepare("INSERT INTO WorkspaceMember(id,workspaceId,userId,role) VALUES('m','90132980889','qa','OWNER')"),db.prepare("INSERT INTO AccountAccess(userId,enabled,scopeAll) VALUES('qa',1,1)"),db.prepare("INSERT INTO Space(id,workspaceId,name) VALUES('s','90132980889','Space')"),db.prepare("INSERT INTO List(id,spaceId,name) VALUES('l','s','List')"),db.prepare("INSERT INTO Status(id,listId,name,type) VALUES('st','l','Open','NOT_STARTED')"),db.prepare("INSERT INTO IntegrationToken(id,userId,name,tokenHash,scope,createdAt,expiresAt) VALUES('key','qa','QA',?,'write',?,?)").bind(createHash('sha256').update(token).digest('hex'),Date.now(),Date.now()+3600000)]);
 async function call(path:string,method='GET',body?:unknown,auth=true,key?:string){const r=await mf.dispatchFetch('https://site.test'+path,{method,headers:{...(auth?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json',...(key?{'Idempotency-Key':key}:{})},...(body?{body:JSON.stringify(body)}:{})});const d=await r.json();console.log(method,path,r.status);if(r.status>=400)throw new Error(JSON.stringify(d));return d as {id:string};}
 const anon=await mf.dispatchFetch('https://site.test/api/tasks?listId=l');if(anon.status!==401)throw new Error('Anonymous access '+anon.status);console.log('anonymous ACL',anon.status);
 await call('/api/v1/tasks?listId=l');const first=await call('/api/v1/tasks','POST',{listId:'l',name:'Smoke task'},true,'smoke-create');const second=await call('/api/v1/tasks','POST',{listId:'l',name:'Smoke task'},true,'smoke-create');if(first.id!==second.id)throw new Error('Idempotent create duplicated');await call('/api/v1/search?q=Smoke');await call('/api/custom-fields');// Exercise actual multipart upload and byte-identical delivery through compiled routes.
 const native={'oai-authenticated-user-id':'qa-native','oai-authenticated-user-email':'qa@example.test',Origin:'https://site.test'};
 const taskUrl='/l/l?task='+first.id;
 const sharedRedirect=await mf.dispatchFetch('https://site.test'+taskUrl,{headers:{Accept:'text/html'},redirect:'manual'});
 const loginLocation=sharedRedirect.headers.get('Location');
 if(sharedRedirect.status!==303||!loginLocation||new URL(loginLocation).searchParams.get('return_to')!==taskUrl)throw new Error('Shared task login lost its destination');
 const loginPage=await mf.dispatchFetch(loginLocation),loginHtml=await loginPage.text();
 if(loginPage.status!==200||!loginHtml.includes('/signin-with-chatgpt?return_to='+encodeURIComponent(taskUrl)))throw new Error('Login does not preserve task destination for owner sign-in');
 console.log('Shared task redirects to login with its original destination');
 await db.prepare("INSERT INTO RestoreState(id,ownerKey,complete) VALUES('backup-2026-10-30','qa-native',1)").run();
 const sw=await mf.dispatchFetch('https://site.test/push-sw.js');
 if(sw.status!==200||sw.headers.get('Service-Worker-Allowed')!=='/'||!(await sw.text()).includes("addEventListener('push'"))throw new Error('Public service worker missing');
 const pushAnon=await mf.dispatchFetch('https://site.test/api/push/settings');if(pushAnon.status!==401)throw new Error('Anonymous push settings exposed');
 const pushSettings=await mf.dispatchFetch('https://site.test/api/push/settings',{headers:native});
 if(pushSettings.status!==200||!(await pushSettings.json() as {preferences:{scheduler:boolean}}).preferences.scheduler)throw new Error('Push self settings unavailable');
 const pushPrefs={scheduler:true,watcher:false,aiClaim:true,aiUpdate:true,assigned:true,mentions:true};
 const pushSave=await mf.dispatchFetch('https://site.test/api/push/settings',{method:'PUT',headers:{...native,'Content-Type':'application/json'},body:JSON.stringify(pushPrefs)});
 if(pushSave.status!==200)throw new Error('Push preferences not saved');
 const pushCsrf=await mf.dispatchFetch('https://site.test/api/push/settings',{method:'PUT',headers:{...native,Origin:'https://evil.test','Content-Type':'application/json'},body:JSON.stringify(pushPrefs)});
 if(pushCsrf.status!==403)throw new Error('Push preferences CSRF accepted');
 console.log('Public push worker, private per-user settings and same-origin writes through compiled Worker passed');
 const rejectedJob=await mf.dispatchFetch('https://site.test/api/jobs/run',{method:'POST'});if(rejectedJob.status!==403)throw new Error('Anonymous scheduled writer accepted');
 const schedulerJob=await mf.dispatchFetch('https://site.test/api/jobs/run',{method:'POST',headers:{Authorization:'Bearer scheduler-smoke-secret-00000000000000000000000000000000'}});
 const schedulerResult=await schedulerJob.json() as {push?:{sent:number}};
 if(schedulerJob.status!==200||!schedulerResult.push||!await db.prepare("SELECT updatedAt FROM OperationSetting WHERE key='lastJobRun'").first())throw new Error('Unattended scheduler writer/readback failed');
 const builtCron=JSON.parse(readFileSync('dist/server/wrangler.json','utf8')).triggers?.crons;if(JSON.stringify(builtCron)!==JSON.stringify(['* * * * *']))throw new Error('Minute scheduler configuration missing');
 console.log('Authenticated unattended job invokes reminder/rule/push dispatch, persists health, rejects anonymous calls and retains minute cron');
 const helpPath='/help/ai-work';
 const anonymousHelp=await mf.dispatchFetch('https://site.test'+helpPath,{headers:{Accept:'text/html'},redirect:'manual'});
 if(anonymousHelp.status!==303||new URL(anonymousHelp.headers.get('Location')!).searchParams.get('return_to')!==helpPath)throw new Error('AI help must require sign-in and preserve its destination');
 const help=await mf.dispatchFetch('https://site.test'+helpPath,{headers:native}),helpHtml=await help.text();
 if(help.status!==200||!helpHtml.includes('Trabajo con IA')||!helpHtml.includes('claim_ai_request')||!helpHtml.includes('Usar Claude'))throw new Error('AI help document is unavailable');
 const mutateHelp=await mf.dispatchFetch('https://site.test'+helpPath,{method:'POST',headers:native});
 if(mutateHelp.status!==403)throw new Error('AI help must be read-only');
 console.log('Authenticated AI help route, content, read-only access and login return passed');
 const png=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1kAAAAASUVORK5CYII=','base64'));
 for(const [name,mime,bytes] of [['Más posibilidades.png','application/octet-stream',png],['Contrato.pdf','application/pdf',new TextEncoder().encode('%PDF-1.7\nOriginal attachment')]] as const){
  const form=new FormData();form.append('file',new File([bytes],name,{type:mime}));
  const multipart=new Request('https://site.test',{method:'POST',body:form});
  const uploaded=await mf.dispatchFetch('https://site.test/api/tasks/'+first.id+'/attachments',{method:'POST',headers:{...native,'Content-Type':multipart.headers.get('Content-Type')!},body:new Uint8Array(await multipart.arrayBuffer())});
  if(uploaded.status!==201)throw new Error('Upload failed '+uploaded.status+' '+await uploaded.text());
  const a=await uploaded.json() as {id:string;mime:string};
  if(name.endsWith('.png')&&a.mime!=='image/png')throw new Error('Upload MIME not repaired');
  for(const suffix of ['', '?download=1']){
   const response=await mf.dispatchFetch('https://site.test/api/files/'+a.id+suffix,{headers:native});
   if(response.status!==200)throw new Error('Attachment GET '+response.status+' '+await response.text());
   if(!response.headers.get('Content-Disposition')?.includes('filename*=UTF-8'))throw new Error('Filename missing');
   if((suffix||!name.endsWith('.png'))&&!response.headers.get('Content-Disposition')?.startsWith('attachment;'))throw new Error('Download not forced');
   if(!Buffer.from(await response.arrayBuffer()).equals(Buffer.from(bytes)))throw new Error('Attachment bytes changed');
  }
  const denied=await mf.dispatchFetch('https://site.test/api/files/'+a.id);
  if(denied.status!==401)throw new Error('Anonymous attachment exposed');
 }
 await db.prepare("INSERT INTO Attachment(id,taskId,name,url,size,mime,uploadedById) VALUES('legacy',?,'Importada.gif','/restored-files/legacy.bin',?,'application/octet-stream','qa')").bind(first.id,legacyImage.length).run();
 const imported=await mf.dispatchFetch('https://site.test/api/files/legacy',{headers:native});
 if(imported.status!==200||imported.headers.get('Content-Type')!=='image/gif'||!Buffer.from(await imported.arrayBuffer()).equals(Buffer.from(legacyImage)))throw new Error('Imported attachment delivery failed');
 console.log('Attachment upload, inline image, named download, exact bytes, imported assets and anonymous ACL passed');
 await db.batch([db.prepare("INSERT INTO User(id,email,name) VALUES('recovery-user','recovery@example.test','Recovery test')"),db.prepare("INSERT INTO WorkspaceMember(id,workspaceId,userId,role) VALUES('recovery-member','90132980889','recovery-user','MEMBER')"),db.prepare("INSERT INTO AccountAccess(userId,enabled,scopeAll) VALUES('recovery-user',1,0)")]);
 // Checklist assignment and nested child removal through the real compiled router.
 async function web(path:string,method='GET',body?:unknown,expected=200){
  const r=await mf.dispatchFetch('https://site.test'+path,{method,headers:{...native,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await r.json();if(r.status!==expected)throw new Error(path+' '+r.status+' '+JSON.stringify(data));return data;
 }
 // Personal surfaces use the compiled router and the same ordinary task APIs.
 const personal=await web('/api/personal/space','POST',{}) as {listId:string};
 const personalTask=await web('/api/tasks','POST',{listId:personal.listId,name:'Personal fixture',assigneeIds:['qa']},201) as {id:string};
 const assigned=await web('/api/personal/tasks?mode=assigned') as {tasks:{id:string}[]};
 if(!assigned.tasks.some(t=>t.id===personalTask.id))throw new Error('Assigned view missed a personal assignment');
 await web('/api/personal/home','POST',{taskId:personalTask.id,action:'seen'});
 const home=await web('/api/personal/tasks?mode=home') as typeof assigned;
 if(home.tasks.some(t=>t.id===personalTask.id))throw new Error('Seen task remains in Home');
 const personalStillAssigned=await web('/api/personal/tasks?mode=assigned') as typeof assigned;
 if(!personalStillAssigned.tasks.some(t=>t.id===personalTask.id))throw new Error('Home dismissal changed assignment');
 await web('/api/personal/watch','POST',{taskId:personalTask.id,following:true});
 const watching=await web('/api/personal/tasks?mode=watching') as typeof assigned;
 if(!watching.tasks.some(t=>t.id===personalTask.id))throw new Error('Watcher view missed followed task');
 const inbox=await web('/api/personal/inbox') as {items:unknown[]};if(!Array.isArray(inbox.items))throw new Error('Inbox route missing');
 const anonymousPersonal=await mf.dispatchFetch('https://site.test/api/personal/tasks?mode=assigned');if(anonymousPersonal.status!==401)throw new Error('Personal page exposed anonymously');
 console.log('Compiled personal Space, assignee view, isolated Home dismissal, Watcher and Inbox routes passed');
 // AI work uses real compiled web + authenticated MCP routes, never production records.
 const aiTask=await web('/api/tasks','POST',{listId:'l',name:'AI isolated fixture',description:'Original description'},201) as {id:string};
 await web('/api/tasks/'+aiTask.id,'PATCH',{description:'Original description'});
 const aiPath='/api/tasks/'+aiTask.id+'/ai';
 const aiWrite=(action:string,data:Record<string,unknown>={})=>web(aiPath,'POST',{action,idempotency_key:crypto.randomUUID(),...data});
 await aiWrite('configure',{enabled:true,prompt:'Prepará un documento y dejalo pendiente de revisión.'});
 type AIView={revision:number;taskUpdatedAt:string;requests:{id:string;status:string;target:{sessionId:string}|null}[];runs:{id:string;status:string;review:string;agent:{connectionId:string}}[];artifacts:{id:string;currentVersionId:string|null;versions:{id:string}[]}[];messages:{kind:string}[]};
 const aiRpc=async(name:string,args:Record<string,unknown>,expectError=false)=>{
  const response=await mf.dispatchFetch('https://site.test/api/integrations/mcp',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})});
  const rpc=await response.json() as {result:{isError?:boolean;content:{text:string}[]}};
  if(response.status!==200||!!rpc.result.isError!==expectError)throw new Error('AI MCP '+name+' '+JSON.stringify(rpc));
  return expectError?{}:JSON.parse(rpc.result.content[0].text) as Record<string,unknown>;
 };
 const aiContext=await aiRpc('get_ai_task_context',{task_id:aiTask.id});
 if(Object.keys(aiContext)[0]!=='server_rules'||Object.keys(aiContext)[1]!=='agent_instructions')throw new Error('AI first-read context order missing');
 const aiAgent={id:'qa-agent',name:'QA external client',provider:'QA',model:'Fixture',sessionId:'qa-session',chatUrl:'https://chatgpt.com/c/qa-session',delivery:'poll',canResumeSession:true};
 let aiView=await web(aiPath) as AIView;
 const claimed=await aiRpc('claim_ai_request',{task_id:aiTask.id,requestId:aiView.requests[0].id,expected_revision:aiView.revision,expected_task_updated_at:aiView.taskUpdatedAt,agent:aiAgent,idempotency_key:'qa-ai-claim'});
 const runId=String(claimed.runId);
 const aiTool=(name:string,data:Record<string,unknown>={})=>aiRpc(name,{task_id:aiTask.id,runId,idempotency_key:crypto.randomUUID(),...data});
 await aiTool('ask_ai_question',{body:'¿Qué formato necesitás?'});
 await aiWrite('reply',{runId,body:'Markdown de una página.'});
 const received=await aiTool('get_ai_messages',{cursor:0});
 if(!(received.messages as {kind:string}[]).some(m=>m.kind==='reply'))throw new Error('AI reply not delivered');
 const aiFile=await web('/api/tasks/'+aiTask.id+'/attachments','POST',{drive:{url:'https://docs.google.com/document/d/qa-ai-file/edit',name:'Propuesta QA'}},201) as {id:string};
 const v1=await aiTool('attach_ai_artifact',{attachmentId:aiFile.id,name:'Propuesta QA',changes:'Primera entrega.'});
 const completed={task_id:aiTask.id,runId,summary:'Propuesta lista.',limitations:'Revisar supuestos.',idempotency_key:'qa-ai-complete'};
 await aiRpc('complete_ai_execution',completed);await aiRpc('complete_ai_execution',completed);
 await web('/api/attachments/'+aiFile.id,'DELETE',undefined,409);
 await aiWrite('review',{runId,decision:'approved',markCurrent:true,body:'Correcto.'});
 await aiWrite('request',{baseRunId:runId,body:'Agregá las preguntas abiertas.'});
 aiView=await web(aiPath) as AIView;
 if(aiView.runs.length!==1||aiView.runs[0].agent.connectionId!=='token:key'||aiView.requests[1].target?.sessionId!=='qa-session'||aiView.artifacts[0].currentVersionId!==v1.versionId)throw new Error('AI provenance/version/follow-up mismatch');
 const secondRun=await aiRpc('claim_ai_request',{task_id:aiTask.id,requestId:aiView.requests[1].id,expected_revision:aiView.revision,expected_task_updated_at:aiView.taskUpdatedAt,agent:aiAgent,idempotency_key:'qa-ai-second'});
 await aiRpc('attach_ai_artifact',{task_id:aiTask.id,runId:secondRun.runId,attachmentId:aiFile.id,name:'Propuesta QA',artifactId:v1.artifactId,baseVersionId:v1.versionId,changes:'Preguntas separadas.',idempotency_key:'qa-ai-v2'});
 await aiRpc('complete_ai_execution',{task_id:aiTask.id,runId:secondRun.runId,summary:'Segunda versión.',idempotency_key:'qa-ai-complete2'});
 const aiUntouched=await web('/api/tasks/'+aiTask.id) as {name:string;description:string|null;statusId:string};
 if(aiUntouched.name!=='AI isolated fixture'||aiUntouched.description!=='Original description'||aiUntouched.statusId!=='st')throw new Error('AI result changed task content');
 await aiWrite('configure',{enabled:false,prompt:'Prepará un documento y dejalo pendiente de revisión.'});
 const noAuthAi=await mf.dispatchFetch('https://site.test'+aiPath);if(noAuthAi.status!==401)throw new Error('Anonymous AI history exposed');
 console.log('Compiled AI context, exclusive claim, question/reply, Drive versioning, idempotency, protected history, review, same-agent/session follow-up and preserved task state passed');
 // Bulk status batches preserve intent, reject stale snapshots and retain one operation ID.
 await db.prepare("INSERT INTO Status(id,listId,name,type) VALUES('bulk-done','l','Done','DONE')").run();
 const batchA=await web('/api/tasks','POST',{listId:'l',name:'Bulk A'},201) as {id:string};
 const batchB=await web('/api/tasks','POST',{listId:'l',name:'Bulk B'},201) as {id:string};
 const firstBatch=await web('/api/tasks/bulk','POST',{ids:[batchA.id,batchB.id],patch:{statusId:'bulk-done'},expectedStatusIds:{[batchA.id]:'st',[batchB.id]:'st'}}) as {updated:number;failed:{id:string}[];operationId:string};
 if(firstBatch.updated!==2||firstBatch.failed.length||!firstBatch.operationId)throw new Error('Bulk status batch failed');
 const statusAudit=await db.prepare("SELECT data FROM Activity WHERE taskId=? AND type='status_changed'").bind(batchA.id).first() as {data:string}|null;
 const audit=JSON.parse(statusAudit?.data??'{}');if(audit.operation!=='bulk'||audit.operationId!==firstBatch.operationId||audit.source!=='web')throw new Error('Bulk audit provenance missing');
 const secondBatch=await web('/api/tasks/bulk','POST',{ids:[batchA.id],patch:{statusId:'st'},expectedStatusIds:{[batchA.id]:'bulk-done'}}) as {updated:number};
 if(secondBatch.updated!==1)throw new Error('Second bulk selection failed');
 const partial=await web('/api/tasks/bulk','POST',{ids:[batchA.id,batchB.id],patch:{statusId:'bulk-done'},expectedStatusIds:{[batchA.id]:'st',[batchB.id]:'st'}}) as {updated:number;failed:{id:string}[]};
 if(partial.updated!==1||partial.failed.length!==1||partial.failed[0].id!==batchB.id)throw new Error('Stale bulk selection was not rejected per task');
 if(((await db.prepare('SELECT statusId FROM Task WHERE id=?').bind(batchB.id).first()) as {statusId:string}|null)?.statusId!=='bulk-done')throw new Error('Stale batch changed a finished task');
 await web('/api/tasks/bulk','POST',{ids:[batchA.id],patch:{statusId:'st'},expectedStatusIds:{}},400);
 const noAuthBulk=await mf.dispatchFetch('https://site.test/api/tasks/bulk',{method:'POST',headers:{Origin:'https://site.test','Content-Type':'application/json'},body:JSON.stringify({ids:[batchA.id],patch:{statusId:'st'}})});
 if(noAuthBulk.status!==401)throw new Error('Anonymous bulk write allowed');
 console.log('Bulk status snapshot, partial conflict, batch audit, validation and anonymous ACL passed');
 // User administration and inactive assignment through the compiled router (isolated fixtures only).
 const planned=await web('/api/team/users','POST',{name:'Planning Person',email:'planning@example.test',role:'MEMBER',scopeAll:false,grants:[]},201) as {id:string};
 await web('/api/team/users','PATCH',{userId:planned.id,name:'Planning Person Updated',role:'GUEST'});
 const directory=await web('/api/bootstrap') as {workspace:{members:{user:{id:string;name:string;loginEnabled:boolean}}[]}};
 const plannedUser=directory.workspace.members.find(m=>m.user.id===planned.id)?.user;
 if(plannedUser?.name!=='Planning Person Updated'||plannedUser.loginEnabled!==false)throw new Error('Inactive user missing from assignment directory');
 await web('/api/tasks/'+first.id,'PATCH',{assigneeIds:[planned.id]});
 const plannedTask=await web('/api/tasks/'+first.id) as {assignees:{user:{id:string}}[]};
 if(!plannedTask.assignees.some(x=>x.user.id===planned.id))throw new Error('Inactive task assignment missing');
 const plannedChecklist=await web('/api/tasks/'+first.id+'/checklists','POST',{},201) as {id:string};
 const plannedCandidates=await web('/api/tasks/'+first.id+'/checklist-assignees') as {id:string;loginEnabled:boolean}[];
 if(!plannedCandidates.some(u=>u.id===planned.id&&!u.loginEnabled))throw new Error('Inactive checklist candidate missing');
 const mentionPath='/api/tasks/'+first.id+'/mentions';
 const mentionResponse=await mf.dispatchFetch('https://site.test'+mentionPath,{headers:native});
 const mentionCandidates=await mentionResponse.json() as {id:string;label:string}[];
 if(mentionResponse.status!==200||!mentionResponse.headers.get('Cache-Control')?.includes('no-store')||!mentionCandidates.some(u=>u.id==='qa')||mentionCandidates.some(u=>u.id===planned.id))throw new Error('Mention directory includes an inactive account or is cached');
 if(Object.keys(mentionCandidates[0]).sort().join(',')!=='canReadTask,id,label')throw new Error('Mention directory leaked account data');
 const nonReaderMention=mentionCandidates.find(u=>u.id==='recovery-user') as {id:string;canReadTask:boolean}|undefined;if(!nonReaderMention||nonReaderMention.canReadTask)throw new Error('Active member without task access is absent or incorrectly marked');
 const anonymousMentions=await mf.dispatchFetch('https://site.test'+mentionPath);if(anonymousMentions.status!==401)throw new Error('Anonymous mention directory is public');

 await web('/api/checklists/'+plannedChecklist.id+'/items','POST',{name:'Planning only',assigneeId:planned.id},201);
 if(await db.prepare('SELECT id FROM Notification WHERE userId=?').bind(planned.id).first())throw new Error('Inactive recipient was notified');
 if(await db.prepare('SELECT id FROM Session WHERE userId=?').bind(planned.id).first())throw new Error('Inactive member received a session');
 if(await db.prepare('SELECT id FROM Invitation WHERE userId=?').bind(planned.id).first())throw new Error('Inactive create sent an invitation');
 const disabled=await db.prepare('SELECT enabled FROM AccountAccess WHERE userId=?').bind(planned.id).first() as {enabled:number}|null;
 if(disabled?.enabled!==0)throw new Error('Editing an inactive role enabled login');
 const inactiveLogin=await mf.dispatchFetch('https://site.test/api/auth/login',{method:'POST',headers:{Origin:'https://site.test','Content-Type':'application/json'},body:JSON.stringify({email:'planning@example.test',password:'No-credential-123'})});
 if(inactiveLogin.status!==401)throw new Error('Inactive user authenticated');
 console.log('User profile/global role editing and inactive task/checklist assignments preserve disabled authentication');
 await db.prepare("INSERT INTO ResourceGrant(userId,resourceType,resourceId,level) VALUES('recovery-user','LIST','l','EDIT')").run();
 const activeMentions=await web(mentionPath) as {id:string}[];if(!activeMentions.some(u=>u.id==='recovery-user'))throw new Error('Active task reader absent from mentions');
 await web('/api/team/users','PATCH',{userId:'recovery-user',enabled:false});
 if((await web(mentionPath) as {id:string}[]).some(u=>u.id==='recovery-user'))throw new Error('Revoked person still appears in mentions');
 const stillAssigned=await web('/api/tasks/'+first.id) as {assignees:{userId:string}[]};if(!stillAssigned.assignees.some(u=>u.userId===planned.id))throw new Error('Mention filtering removed assignment history');
 await db.prepare("UPDATE AccountAccess SET enabled=1 WHERE userId='recovery-user'").run();
 console.log('Fresh task-scoped mentions exclude revoked and planning-only accounts; assignment history retained');

 // Comment documents are scoped to their comment; authors and OWNER control deletion.
 const commentRaw='cc'.repeat(32);
 await db.prepare('INSERT INTO Session(id,userId,expiresAt) VALUES(?,?,?)').bind(createHash('sha256').update(commentRaw).digest('hex'),'recovery-user',new Date(Date.now()+3600000).toISOString()).run();
 const commentHeaders={Cookie:'cu_session='+commentRaw,Origin:'https://site.test'};
 // Use the actual cookie name instead of assuming a display/login name.
 const {cookieName:commentCookieName}=await import('../lib/session-policy');commentHeaders.Cookie=commentCookieName(new Request('https://site.test'))+'='+commentRaw;
 const commentData={body:'Documentos del comentario',requestId:crypto.randomUUID(),drive:[{name:'Plan de Drive',url:'https://docs.google.com/document/d/smoke_123/edit'}]};
 async function sendComment(){const form=new FormData();form.set('data',JSON.stringify(commentData));form.append('files',new File([png],'Documento original.png',{type:'image/png'}));const req=new Request('https://site.test',{method:'POST',body:form});return mf.dispatchFetch('https://site.test/api/tasks/'+first.id+'/comments',{method:'POST',headers:{...commentHeaders,'Content-Type':req.headers.get('Content-Type')!},body:new Uint8Array(await req.arrayBuffer())});}
 const posted=await sendComment();if(posted.status!==201)throw new Error('Comment upload '+posted.status+' '+await posted.text());
 const postedComment=await posted.json() as {id:string;attachments:{id:string;mime:string}[]};if(postedComment.attachments.length!==2)throw new Error('Comment documents absent');
 const repeated=await sendComment();if(repeated.status!==201||(await repeated.json() as {id:string}).id!==postedComment.id)throw new Error('Multipart retry duplicated comment');
 const commentFile=postedComment.attachments.find(a=>a.mime==='image/png')!;
 const commentDownload=await mf.dispatchFetch('https://site.test/api/files/'+commentFile.id+'?download=1',{headers:commentHeaders});if(commentDownload.status!==200||!commentDownload.headers.get('Content-Disposition')?.includes('.png')||!Buffer.from(await commentDownload.arrayBuffer()).equals(Buffer.from(png)))throw new Error('Comment download changed the original');
 const commentAnon=await mf.dispatchFetch('https://site.test/api/files/'+commentFile.id);if(commentAnon.status!==401)throw new Error('Comment file is public');
 const ownerReply=await web('/api/tasks/'+first.id+'/comments','POST',{body:'Respuesta que debe conservarse',parentId:postedComment.id},201) as {id:string};
 const forbiddenDelete=await mf.dispatchFetch('https://site.test/api/comments/'+ownerReply.id,{method:'DELETE',headers:commentHeaders});if(forbiddenDelete.status!==403)throw new Error('Author deleted another author comment');
 const removed=await mf.dispatchFetch('https://site.test/api/comments/'+postedComment.id,{method:'DELETE',headers:commentHeaders});if(removed.status!==200)throw new Error('Author could not delete own comment');
 const goneFile=await mf.dispatchFetch('https://site.test/api/files/'+commentFile.id,{headers:commentHeaders});if(goneFile.status!==404)throw new Error('Deleted comment file still accessible');
 const afterDeletion=await web('/api/tasks/'+first.id) as {comments:{id:string;body:string;deletedAt:string|null}[]};
 if(!afterDeletion.comments.some(c=>c.id===postedComment.id&&c.deletedAt&&c.body==='')||!afterDeletion.comments.some(c=>c.id===ownerReply.id&&!c.deletedAt))throw new Error('Comment deletion erased replies');
 const another=await mf.dispatchFetch('https://site.test/api/tasks/'+first.id+'/comments',{method:'POST',headers:{...commentHeaders,'Content-Type':'application/json'},body:JSON.stringify({drive:[{name:'Only Drive',url:'https://drive.google.com/file/d/only_drive/view'}]})});if(another.status!==201)throw new Error('Attachment-only comment failed');
 await web('/api/comments/'+(await another.json() as {id:string}).id,'DELETE');
 console.log('Compiled comment upload/Drive, idempotent retry, named original download, author/OWNER deletion, preserved replies and private files passed');
 const cl=await web('/api/tasks/'+first.id+'/checklists','POST',{},201) as {id:string};
 const ci=await web('/api/checklists/'+cl.id+'/items','POST',{name:'Assigned checklist item',assigneeId:'recovery-user'},201) as {id:string;assignee:{id:string}};
 if(ci.assignee?.id!=='recovery-user')throw new Error('Checklist assignee missing');
 await web('/api/checklist-items/'+ci.id,'PATCH',{resolved:true});
 const detail=await web('/api/tasks/'+first.id) as {checklists:{id:string;items:{id:string;assigneeId:string;resolved:boolean}[]}[]};
 if(!detail.checklists.find(c=>c.id===cl.id)?.items.some(i=>i.id===ci.id&&i.assigneeId==='recovery-user'&&i.resolved))throw new Error('Checklist assignment not persisted');
 if(!(await db.prepare("SELECT id FROM Notification WHERE userId='recovery-user' AND type='assigned'").first()))throw new Error('Checklist assignment notification missing');
 await web('/api/checklist-items/'+ci.id,'PATCH',{assigneeId:null});
 await web('/api/checklist-items/'+ci.id,'PATCH',{assigneeId:'missing'},400);
 const nestedParent=await web('/api/tasks','POST',{listId:'l',name:'Subtask',parentId:first.id},201) as {id:string};
 const nestedChild=await web('/api/tasks','POST',{listId:'l',name:'Nested child',parentId:nestedParent.id},201) as {id:string};
 const childDetail=await web('/api/tasks/'+nestedChild.id) as {parent:{id:string;name:string;listId:string}|null};
 if(childDetail.parent?.id!==nestedParent.id||childDetail.parent.name!=='Subtask'||childDetail.parent.listId!=='l')throw new Error('Nested parent navigation metadata missing');
 const rootDetail=await web('/api/tasks/'+first.id) as {parent:unknown};if(rootDetail.parent!==null)throw new Error('Root task has a parent');
 const creatorList=await web('/api/lists/l') as {tasks:{id:string;createdBy:{id:string;name:string}|null;subtasks:{id:string;createdBy:{id:string}|null}[]}[]};
 const creatorTask=creatorList.tasks.find(t=>t.id===first.id);
 if(creatorTask?.createdBy?.id!=='qa'||creatorTask.createdBy.name!=='QA'||creatorTask.subtasks.find(t=>t.id===nestedParent.id)?.createdBy?.id!=='qa')throw new Error('Recorded creators missing from compiled List task/child response');
 console.log('Recorded task/subtask creators available in compiled List responses');
 console.log('Nested subtask exposes its immediate parent; root task has no parent');
 const parentDetail=await web('/api/tasks/'+nestedParent.id) as {subtasks:{id:string}[]};
 if(!parentDetail.subtasks.some(t=>t.id===nestedChild.id))throw new Error('Nested child not shown');
 await web('/api/tasks/'+nestedChild.id,'DELETE');
 const parentAfter=await web('/api/tasks/'+nestedParent.id) as {subtasks:{id:string}[]};
 if(parentAfter.subtasks.some(t=>t.id===nestedChild.id))throw new Error('Deleted child still visible');
 if(!(await db.prepare('SELECT entityId FROM TrashEntity WHERE entityId=?').bind(nestedChild.id).first()))throw new Error('Nested child not recoverable');
 const unauthed=await mf.dispatchFetch('https://site.test/api/checklist-items/'+ci.id,{method:'PATCH',headers:{Origin:'https://site.test','Content-Type':'application/json'},body:'{"resolved":false}'});if(unauthed.status!==401)throw new Error('Anonymous checklist write allowed');
 console.log('Checklist assignment, notification, persistent state, anonymous ACL and nested subtask trash passed');
 const reset=await mf.dispatchFetch('https://site.test/api/team/users/reset-password',{method:'POST',headers:{...native,'Content-Type':'application/json'},body:JSON.stringify({userId:'recovery-user'})});
 if(reset.status!==200)throw new Error('Owner password reset failed '+reset.status);
 const generated=await reset.json() as {password:string};
 const logged=await mf.dispatchFetch('https://site.test/api/auth/login',{method:'POST',headers:{Origin:'https://site.test','Content-Type':'application/json'},body:JSON.stringify({email:'recovery@example.test',password:generated.password})});
 if(logged.status!==200)throw new Error('Generated password login failed '+logged.status);
 console.log('Owner-generated password accepted by compiled login');
 await db.batch([
  db.prepare("INSERT INTO CustomField(id,listId,name,type,config) VALUES('progress-imported','l','KR Confidence','PROGRESS',?)").bind(JSON.stringify({start:0,end:100})),
  db.prepare('INSERT INTO CustomFieldValue(id,taskId,customFieldId,value) VALUES(?,?,?,?)').bind('progress-imported-value',first.id,'progress-imported',JSON.stringify(JSON.stringify({current:70,percent_complete:70}))),
 ]);
 const progressTask=await web('/api/tasks/'+first.id) as {customFieldValues:{customFieldId:string;value:unknown}[]};
 if(progressTask.customFieldValues.find(v=>v.customFieldId==='progress-imported')?.value!==70)throw new Error('Imported progress is not numeric in task details');
 const progressList=await web('/api/lists/l') as {tasks:{id:string;customFieldValues:{customFieldId:string;value:unknown}[]}[]};
 if(progressList.tasks.find(t=>t.id===first.id)?.customFieldValues.find(v=>v.customFieldId==='progress-imported')?.value!==70)throw new Error('Imported progress is not numeric in list data');
 await web('/api/tasks/'+first.id+'/fields/progress-imported','PUT',{value:0});
 const zeroProgress=await web('/api/tasks/'+first.id) as {customFieldValues:{customFieldId:string;value:unknown}[]};
 if(zeroProgress.customFieldValues.find(v=>v.customFieldId==='progress-imported')?.value!==0)throw new Error('Zero progress was lost');
 const invalidProgress=await mf.dispatchFetch('https://site.test/api/tasks/'+first.id+'/fields/progress-imported',{method:'PUT',headers:{...native,'Content-Type':'application/json'},body:JSON.stringify({value:101})});if(invalidProgress.status!==400)throw new Error('Out-of-range progress accepted');
 console.log('Imported progress normalized in task/list responses, zero editable and validation retained');

 const cookie=logged.headers.get('Set-Cookie')!.split(';')[0];
 // Exercise the same cookie and renewal header through the compiled Worker.
 if(!logged.headers.get('Set-Cookie')?.includes('Max-Age=432000'))throw new Error('Login cookie does not last five days');
 const browserSessionId=createHash('sha256').update(cookie.split('=')[1]).digest('hex');
 const legacyDeadline=new Date(Date.now()+3600000).toISOString();
 await db.prepare('UPDATE Session SET expiresAt=? WHERE id=?').bind(legacyDeadline,browserSessionId).run();
 const idleSignal={clientId:'550e8400-e29b-41d4-a716-446655440002',visible:false,idleMs:0,resources:[]};
 const idleResponse=await mf.dispatchFetch('https://site.test/api/presence',{method:'POST',headers:{Cookie:cookie,Origin:'https://site.test','Content-Type':'application/json'},body:JSON.stringify(idleSignal)});
 if(idleResponse.status!==200||idleResponse.headers.has('Set-Cookie'))throw new Error('Hidden tab renewed session');
 const unchanged=await db.prepare('SELECT expiresAt FROM Session WHERE id=?').bind(browserSessionId).first() as {expiresAt:string}|null;if(unchanged?.expiresAt!==legacyDeadline)throw new Error('Hidden tab changed expiry');
 const presenceBody={clientId:'550e8400-e29b-41d4-a716-446655440000',visible:true,idleMs:0,resources:[]};
 async function ping(){return mf.dispatchFetch('https://site.test/api/presence',{method:'POST',headers:{Cookie:cookie,Origin:'https://site.test','Content-Type':'application/json'},body:JSON.stringify(presenceBody)})}
 const before=await ping();if(before.status!==200)throw new Error('Presence '+before.status);const initial=await before.json() as {revision:string};
 if(!before.headers.get('Set-Cookie')?.includes('Max-Age=432000'))throw new Error('Active presence failed to renew browser cookie');
 const renewed=await db.prepare('SELECT expiresAt FROM Session WHERE id=?').bind(browserSessionId).first() as {expiresAt:string}|null;if(!renewed||Date.parse(renewed.expiresAt)<Date.now()+4.99*86400000)throw new Error('Session deadline was not renewed');
 console.log('Five-day persistent login, idle exclusion and renewal headers through compiled Worker passed');
 const edit=await mf.dispatchFetch('https://site.test/api/team/users',{method:'PATCH',headers:{...native,'Content-Type':'application/json'},body:JSON.stringify({userId:'recovery-user',enabled:true,role:'GUEST',scopeAll:false,grants:[{resourceType:'LIST',resourceId:'l',level:'VIEW'}]})});
 if(edit.status!==200)throw new Error('Permission edit '+edit.status);
 const after=await ping();if(after.status!==200)throw new Error('Permission edit logged out user');const current=await after.json() as {revision:string};if(current.revision===initial.revision)throw new Error('Permission revision did not change');
 const overview=await mf.dispatchFetch('https://site.test/api/team/presence',{headers:native});if(overview.status!==200)throw new Error('Presence overview '+overview.status);const overviewBody=await overview.json() as {users:{id:string;state:string}[]};if(overviewBody.users.find(u=>u.id==='recovery-user')?.state!=='active')throw new Error('Active member absent');
 const privateOverview=await mf.dispatchFetch('https://site.test/api/team/presence',{headers:{Cookie:cookie}});if(privateOverview.status!==403)throw new Error('Presence overview exposed');
 const guestChecklist=await mf.dispatchFetch('https://site.test/api/checklist-items/'+ci.id,{method:'PATCH',headers:{Cookie:cookie,Origin:'https://site.test','Content-Type':'application/json'},body:'{"resolved":false}'});if(guestChecklist.status!==403)throw new Error('Guest checklist write allowed');
 console.log('Same-session permission change, revision update and owner-only presence passed');
 const guestDetail=await mf.dispatchFetch('https://site.test/api/tasks/'+first.id,{headers:{Cookie:cookie}});
 const guestTask=await guestDetail.json() as {menuPermissions:{canEdit:boolean;canDelete:boolean;canDuplicate:boolean;canSaveTemplate:boolean}};
 if(guestDetail.status!==200||guestTask.menuPermissions.canEdit||guestTask.menuPermissions.canDelete||guestTask.menuPermissions.canDuplicate||guestTask.menuPermissions.canSaveTemplate)throw new Error('Guest task menu permits mutations');
 await db.batch([db.prepare("INSERT INTO List(id,spaceId,name) VALUES('private-link-list','s','Private')"),db.prepare("INSERT INTO Status(id,listId,name,type) VALUES('private-link-status','private-link-list','Open','NOT_STARTED')"),db.prepare("INSERT INTO Task(id,listId,statusId,name,updatedAt) VALUES('private-link-task','private-link-list','private-link-status','Hidden',?)").bind(new Date().toISOString())]);
 const deniedLink=await mf.dispatchFetch('https://site.test/api/tasks/private-link-task',{headers:{Cookie:cookie}});if(deniedLink.status!==403)throw new Error('A task link granted access to a private task');
 console.log('Task menu reflects guest permissions; sharing a link does not grant private task access');
 // Personal widths use the compiled self-preference route, including read-only users.
 await db.prepare("INSERT INTO View(id,listId,name,type,config) VALUES('width-list','l','List','LIST','{}'),('width-table','l','Table','TABLE','{}')").run();
 async function preferenceWrite(body:unknown,expected=200){
  const r=await mf.dispatchFetch('https://site.test/api/lists/l/view-preferences',{method:'PATCH',headers:{Cookie:cookie,Origin:'https://site.test','Content-Type':'application/json'},body:JSON.stringify(body)});
  if(r.status!==expected)throw new Error('Column preference write '+r.status+' '+await r.text());
 }
 await preferenceWrite({views:{'width-list':{columnWidths:{name:450}},'width-table':{columnWidths:{name:700}}}});
 await preferenceWrite({views:{'width-list':{columnWidths:{assignee:160}}}});
 await preferenceWrite({views:{'width-list':{columnWidths:{name:1601}}}},400);
 const savedWidths=await mf.dispatchFetch('https://site.test/api/lists/l/view-preferences',{headers:{Cookie:cookie}});
 const savedBody=await savedWidths.json() as {views:Record<string,{columnWidths?:Record<string,number>}>};
 if(savedWidths.status!==200||savedBody.views['width-list'].columnWidths?.name!==450||savedBody.views['width-list'].columnWidths?.assignee!==160||savedBody.views['width-table'].columnWidths?.name!==700)throw new Error('Personal column widths did not round-trip');
 const ownerWidths=await web('/api/lists/l/view-preferences') as {views:Record<string,{columnWidths?:Record<string,number>}>};
 if(ownerWidths.views['width-list'].columnWidths)throw new Error('Column widths leaked between users');
 const anonymousWidths=await mf.dispatchFetch('https://site.test/api/lists/l/view-preferences');if(anonymousWidths.status!==401)throw new Error('Anonymous preferences allowed');
 await preferenceWrite({views:{'width-list':{hiddenColumns:{createdBy:false},viewState:{filters:{priorities:[],assignees:[],tags:[],createdBy:['qa']},sort:{field:null,dir:'asc'},groupBy:'status'}}}});
 await preferenceWrite({views:{'width-list':{hiddenColumns:{priority:true}}}});
 const savedCreator=await mf.dispatchFetch('https://site.test/api/lists/l/view-preferences',{headers:{Cookie:cookie}});
 const creatorPrefs=await savedCreator.json() as {views:Record<string,{hiddenColumns?:Record<string,boolean>;viewState?:{filters:{createdBy?:string[]};sort:{field:string|null}}}>};
 const creatorState=creatorPrefs.views['width-list'];
 if(savedCreator.status!==200||creatorState.hiddenColumns?.createdBy!==false||creatorState.hiddenColumns?.priority!==true||creatorState.viewState?.filters.createdBy?.[0]!=='qa'||creatorState.viewState.sort.field!==null||creatorPrefs.views['width-table'].hiddenColumns)throw new Error('Creator presentation/filter did not round-trip');
 const ownerCreators=await web('/api/lists/l/view-preferences') as typeof creatorPrefs;
 if(ownerCreators.views['width-list'].hiddenColumns)throw new Error('Creator column preferences leaked between users');
 console.log('Personal creator visibility/filter, null sort and per-user/view isolation passed');
 console.log('Personal column widths round-trip, partial merge, per-view/user isolation, guest presentation and validation passed');
 await db.prepare('UPDATE Session SET expiresAt=? WHERE id=?').bind(new Date(Date.now()-1000).toISOString(),browserSessionId).run();
 const expiredPresence=await ping();if(expiredPresence.status!==401||expiredPresence.headers.has('Set-Cookie'))throw new Error('Expired session was revived');
 console.log('Expired browser session rejected without renewal');

 await call('/api/tasks/'+first.id,'DELETE');const tombstone=await db.prepare('SELECT entityId FROM TrashEntity WHERE entityId=?').bind(first.id).first();if(!tombstone)throw new Error('Trash missing');console.log('Compiled Worker smoke passed');}finally{await mf.dispose();}
