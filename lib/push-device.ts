export const deviceCookieName=(req:Request)=>new URL(req.url).protocol==='https:'?'__Host-sav3_push_device':'sav3_push_device';
export function pushDevice(req:Request){return req.headers.get('Cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(deviceCookieName(req)+'='))?.slice(deviceCookieName(req).length+1).match(/^[a-f0-9-]{36}$/i)?.[0];}
export async function detachPushDevice(db:D1Database,req:Request,userId:string){const device=pushDevice(req);if(device)await db.prepare('DELETE FROM PushSubscription WHERE deviceId=? AND userId=?').bind(device,userId).run();}
