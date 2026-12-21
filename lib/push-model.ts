import {z} from 'zod';

export const pushKinds=['scheduler','watcher','aiClaim','aiUpdate','assigned','mentions'] as const;
export type PushKind=typeof pushKinds[number];
export const pushLabels:Record<PushKind,string>={scheduler:'Recordatorios del scheduler',watcher:'Cambios en tareas que sigo (Watcher)',aiClaim:'La IA toma una tarea',aiUpdate:'La IA actualiza o completa una tarea',assigned:'Me asignan una tarea',mentions:'Me mencionan directamente en un comentario'};
export const pushDefaults=Object.fromEntries(pushKinds.map(k=>[k,true])) as Record<PushKind,boolean>;
export const pushPreferencesSchema=z.object({scheduler:z.boolean(),watcher:z.boolean(),aiClaim:z.boolean(),aiUpdate:z.boolean(),assigned:z.boolean(),mentions:z.boolean()}).strict();
// Fixed browser-provider hosts: never send a request to a user-selected server.
export function allowedPushEndpoint(raw:string){
 try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&
  (u.hostname==='fcm.googleapis.com'||u.hostname==='updates.push.services.mozilla.com'||u.hostname==='web.push.apple.com'||u.hostname==='wns.windows.com'||u.hostname.endsWith('.notify.windows.com'));}catch{return false;}
}
export const subscriptionSchema=z.object({endpoint:z.string().max(2048).refine(allowedPushEndpoint),expirationTime:z.number().nullable().optional(),keys:z.object({p256dh:z.string().regex(/^[A-Za-z0-9_-]{87}$/),auth:z.string().regex(/^[A-Za-z0-9_-]{22}$/)}).strict()}).strict();
