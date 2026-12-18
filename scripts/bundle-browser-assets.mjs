import {readFileSync,readdirSync,renameSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

// Only generated public browser modules/styles. Never include uploads, restored
// files, source maps, manifests, runtime configuration or any customer content.
const root=resolve('dist/client');
const assets={};
for(const file of readdirSync(resolve(root,'_next/static'),{recursive:true})){
 const name=String(file).replaceAll('\\','/');
 if(!/\.(js|css)$/.test(name))continue;
 const path='/_next/static/'+name;
 assets[path]=[name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8',readFileSync(resolve(root,'_next/static',name)).toString('base64')];
}
if(!Object.keys(assets).length)throw new Error('No public browser assets were built.');
writeFileSync('dist/server/bundled-browser-assets.js','export default '+JSON.stringify(assets)+';\n');
renameSync('dist/server/index.js','dist/server/app-worker.js');
writeFileSync('dist/server/index.js',`import worker from './app-worker.js';
import assets from './bundled-browser-assets.js';
export * from './app-worker.js';
const decoded=new Map();
export default {...worker,async fetch(request,env,ctx){
 const response=await worker.fetch(request,env,ctx);
 const path=new URL(request.url).pathname;
 const entry=Object.hasOwn(assets,path)?assets[path]:null;
 if(response.status!==404||!entry||!['GET','HEAD'].includes(request.method))return response;
 let bytes=decoded.get(path);
 if(!bytes){bytes=Uint8Array.from(atob(entry[1]),c=>c.charCodeAt(0));decoded.set(path,bytes);}
 return new Response(request.method==='HEAD'?null:bytes,{headers:{'Content-Type':entry[0],'Content-Length':String(bytes.byteLength),'Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff','X-Static-Source':'bundled-fallback'}});
}};
`);
console.log('Bundled '+Object.keys(assets).length+' public browser modules/styles for static-service fallback.');
