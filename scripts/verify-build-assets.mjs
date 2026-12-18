import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {readFileSync,readdirSync} from 'node:fs';

// Exercise the compiled Worker's real static binding as well as its API smoke.
// An API-only fixture cannot detect a missing browser chunk after a build.
const require=createRequire(import.meta.url);
const {Miniflare}=require(require.resolve('miniflare',{paths:[require.resolve('wrangler')]}));
const modules=readdirSync('dist/server',{recursive:true})
 .filter(f=>String(f).endsWith('.js')||String(f).endsWith('.wasm'))
 .sort((a,b)=>a==='index.js'?-1:b==='index.js'?1:String(a).localeCompare(String(b)))
 .map(f=>({type:String(f).endsWith('.wasm')?'CompiledWasm':'ESModule',path:resolve('dist/server',String(f))}));
const mf=new Miniflare({modules,modulesRoot:resolve('dist/server'),compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],assets:{directory:resolve('dist/client'),binding:'ASSETS',routerConfig:{has_user_worker:true,invoke_user_worker_ahead_of_assets:true}}});
try {
 const manifest=JSON.parse(readFileSync('dist/client/.vite/manifest.json','utf8'));
 const paths=[...new Set(Object.values(manifest).flatMap(entry=>[entry.file,...entry.css??[]]))];
 if(!paths.length)throw new Error('The browser asset manifest is empty.');
 for(const asset of paths){
  const response=await mf.dispatchFetch('https://site.test/'+asset);
  if(response.status!==200)throw new Error('Browser asset '+asset+' returned '+response.status);
  if(!Buffer.from(await response.arrayBuffer()).equals(readFileSync(resolve('dist/client',asset))))throw new Error('Browser asset bytes differ: '+asset);
 }
 console.log('Compiled static binding: '+paths.length+' browser assets return 200 with exact bytes.');
} finally {await mf.dispose();}
