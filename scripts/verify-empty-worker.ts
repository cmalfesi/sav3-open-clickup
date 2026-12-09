import {createRequire} from "node:module";
import {readFileSync,readdirSync} from "node:fs";
import {resolve} from "node:path";
const require=createRequire(import.meta.url);
const {Miniflare}=require(require.resolve("miniflare",{paths:[require.resolve("wrangler")]}));
const mf=new Miniflare({modules:readdirSync("dist/server",{recursive:true}).filter(f=>String(f).endsWith(".js")||String(f).endsWith(".wasm")).sort((a,b)=>a==="index.js"?-1:b==="index.js"?1:String(a).localeCompare(String(b))).map(f=>({type:String(f).endsWith(".wasm")?"CompiledWasm":"ESModule",path:resolve("dist/server",String(f))})),modulesRoot:resolve("dist/server"),compatibilityDate:"2026-05-15",compatibilityFlags:["nodejs_compat"],d1Databases:{DB:"clean-smoke"},r2Buckets:["BUCKET"],bindings:{CLICKUP_BOOTSTRAP_OWNER_ENROLL:"1",CLICKUP_BOOTSTRAP_OWNER_EMAIL:"clean@example.test",CLICKUP_BOOTSTRAP_OWNER_ID:"retained-alkan-subject"},serviceBindings:{ASSETS:()=>new Response("Not found",{status:404})}});
try {
 const db=await mf.getD1Database("DB");
 for(const file of readdirSync("drizzle").filter(f=>f.endsWith(".sql")).sort())for(const sql of readFileSync("drizzle/"+file,"utf8").split("--> statement-breakpoint"))if(sql.trim())await db.prepare(sql).run();
 const count=async(table:string)=>(await db.prepare(`SELECT count(*) count FROM ${table}`).first() as {count:number}).count;
 const native={"oai-authenticated-user-id":"clean-owner","oai-authenticated-user-email":"clean@example.test",Origin:"https://site.test"};
 const diagnosis=await mf.dispatchFetch("https://site.test/api/auth/owner-status");const flags=await diagnosis.json() as Record<string,unknown>;
 if(diagnosis.status!==200||flags.subjectPinned!==false||flags.staleSubjectIgnored!==true||!Object.values(flags).every(v=>typeof v==='boolean'))throw new Error("Retained owner subject diagnostics failed");
 for(const headers of [{},{...native,"oai-authenticated-user-id":"stranger","oai-authenticated-user-email":"stranger@example.test"},{...native,"oai-authenticated-user-email":"wrong@example.test"}]){
  const r=await mf.dispatchFetch("https://site.test/api/bootstrap",{headers});if(r.status!==401)throw new Error("Unexpected bootstrap access "+r.status);
 }
 if(await count("Workspace")||await count("User"))throw new Error("Untrusted visitor initialized the instance");
 async function web(path:string,method="GET",body?:unknown,status=200){const response=await mf.dispatchFetch("https://site.test"+path,{method,headers:{...native,"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})});const data=await response.json();if(response.status!==status)throw new Error(path+" "+response.status+" "+JSON.stringify(data));return data;}
 // The first owner request must open Home even with zero Spaces.
 const home=await mf.dispatchFetch("https://site.test/home",{headers:{...native,Accept:"text/html"},redirect:"manual"});
 if(home.status!==200)throw new Error("Empty Home redirected or failed: "+home.status+" "+home.headers.get("Location"));
 const login=await mf.dispatchFetch("https://site.test/login?return_to=%2Fsettings",{headers:{...native,Accept:"text/html"},redirect:"manual"});
 if(![303,307].includes(login.status)||new URL(login.headers.get("Location")!,"https://site.test").pathname!=="/settings")throw new Error("Signed-in login did not preserve destination: "+login.status);
 const differentSubject=await mf.dispatchFetch("https://site.test/api/bootstrap",{headers:{...native,"oai-authenticated-user-id":"second-subject"}});
 if(differentSubject.status!==401)throw new Error("Same-email second subject claimed ownership");
 const initial=await web("/api/bootstrap") as {workspace:{name:string;spaces:unknown[];members:unknown[]};authorization:{role:string};currentUser:{email:string}};
 if(initial.workspace.name!=="Simplestate Clickup"||initial.workspace.spaces.length||initial.workspace.members.length!==1||initial.authorization.role!=="OWNER"||initial.currentUser.email!=="clean@example.test")throw new Error("Clean bootstrap returned unexpected data");
 for(const table of ["Space","List","Task","Dashboard","Comment","Attachment","CustomField","Invitation","IntegrationToken","Session"])if(await count(table))throw new Error("Unexpected initial records: "+table);
 await web("/api/bootstrap");await web("/api/restore","POST");
 if(await count("User")!==1||await count("Workspace")!==1||await count("Task"))throw new Error("Repeated initialization imported data");
 const mcp=await web("/mcp","POST",{jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"prepare_workspace",arguments:{}}});if(JSON.stringify(mcp).includes('"isError":true')||await count("Dashboard"))throw new Error("MCP initialized an imported dashboard");
 const bucket=await mf.getR2Bucket("BUCKET");if((await bucket.list()).objects.length)throw new Error("Imported object storage");
 const space=await web("/api/spaces","POST",{name:"Manual configuration"},201) as {id:string};
 const list=await web("/api/lists","POST",{spaceId:space.id,name:"Manual list"},201) as {id:string};
 const task=await web("/api/tasks","POST",{listId:list.id,name:"Fresh task"},201) as {id:string};
 const form=new FormData();form.append("file",new File(["New instance attachment"],"Documento.txt",{type:"text/plain"}));
 const multipart=new Request("https://site.test",{method:"POST",body:form});
 const uploaded=await mf.dispatchFetch("https://site.test/api/tasks/"+task.id+"/attachments",{method:"POST",headers:{...native,"Content-Type":multipart.headers.get("Content-Type")!},body:new Uint8Array(await multipart.arrayBuffer())});if(uploaded.status!==201)throw new Error("New instance attachment failed: "+await uploaded.text());
 console.log("Empty instance: pinned owner, empty records/storage, idempotent initialization, MCP, manual hierarchy creation and task attachment upload passed");
} finally {await mf.dispose();}
