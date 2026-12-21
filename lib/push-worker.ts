// Public, standalone worker: push handlers only; never intercept app fetches or cache sessions.
export const pushWorkerSource=`
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 event.waitUntil((async()=>{
  let data={};try{data=event.data?.json()||{};}catch{}
  let url='/inbox';
  try{const target=new URL(data.url,self.location.origin);if(target.origin===self.location.origin&&(target.pathname==='/inbox'||/^\\/l\\/[^/]+$/.test(target.pathname)))url=target.pathname+target.search;}catch{}
  await self.registration.showNotification(String(data.title||'Nueva notificación').slice(0,120),{body:String(data.body||'Tenés un aviso nuevo.').slice(0,500),tag:String(data.tag||'clickup-push'),data:{url},icon:'/favicon.ico'});
 })());
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  let target=new URL('/inbox',self.location.origin);
  try{const value=new URL(event.notification.data?.url,self.location.origin);if(value.origin===target.origin&&(value.pathname==='/inbox'||/^\\/l\\/[^/]+$/.test(value.pathname)))target=value;}catch{}
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const client of windows){if(new URL(client.url).origin===target.origin){await client.navigate(target.href);await client.focus();return;}}
  await self.clients.openWindow(target.href);
 })());
});
`;
export function pushWorkerResponse(method:string){return new Response(method==='HEAD'?null:pushWorkerSource,{headers:{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'no-store','Service-Worker-Allowed':'/','X-Content-Type-Options':'nosniff'}});}
