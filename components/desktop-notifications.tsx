"use client";
import {useEffect,useRef,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {apiGet,apiSend} from '@/lib/api';
import {pushKinds,pushLabels,type PushKind} from '@/lib/push-model';
import {useWorkspace} from './workspace-context';
type Settings={lastSchedulerRun:number|null;schedulerHealthy:boolean;ready:boolean;publicKey:string|null;preferences:Record<PushKind,boolean>;deviceEnabled:boolean};
const control='min-h-11 rounded-md border border-cu-border bg-cu-panel px-3 text-sm text-cu-text focus-visible:outline-2 focus-visible:outline-cu-purple disabled:opacity-50';
export function DesktopNotificationSettings(){
 const {currentUser}=useWorkspace(),qc=useQueryClient(),lock=useRef(false);
 const key=['desktop-notifications',currentUser.id];
 const query=useQuery({queryKey:key,queryFn:()=>apiGet<Settings>('/api/push/settings')});
 const [supported,setSupported]=useState<boolean|null>(null),[permission,setPermission]=useState<NotificationPermission>('default'),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 useEffect(()=>{const update=()=>{const ok=window.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;setSupported(ok);if(ok)setPermission(Notification.permission);};update();window.addEventListener('focus',update);return()=>window.removeEventListener('focus',update);},[]);
 async function run(fn:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(true);setError('');setMessage('');try{await fn();await qc.invalidateQueries({queryKey:key});}catch(e){setError(e instanceof Error?e.message:'No pudimos completar la operación.');}finally{setBusy(false);lock.current=false;}}
 async function enable(){
  // Start the permission request synchronously from the user's button click.
  const requested=Notification.permission==='granted'?Promise.resolve('granted' as NotificationPermission):Notification.requestPermission();
  await run(async()=>{
   const result=await requested;setPermission(result);if(result!=='granted')throw Error('No se activaron los avisos. Podés permitirlos desde la configuración de este sitio en tu navegador.');
   const registration=await navigator.serviceWorker.register('/push-sw.js',{scope:'/',updateViaCache:'none'});
   await navigator.serviceWorker.ready;
   let subscription=await registration.pushManager.getSubscription();
   if(subscription&&!query.data?.deviceEnabled){await subscription.unsubscribe();subscription=null;}
   const raw=atob(query.data!.publicKey!.replace(/-/g,'+').replace(/_/g,'/'));
   subscription??=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))});
   await apiSend('/api/push/subscription','POST',subscription.toJSON());setMessage('Este navegador ya está activado. Enviá una prueba para verificar el aviso de escritorio.');
  });
 }
 return <section aria-labelledby="desktop-notifications-heading" className="my-4 rounded-lg border border-cu-border bg-cu-panel p-4 text-sm text-cu-text">
  <h2 id="desktop-notifications-heading" className="font-semibold">Notificaciones de escritorio</h2>
  <p className="mt-1 text-cu-text-secondary">Tus preferencias se guardan en esta instancia. Activá cada navegador donde quieras recibir avisos, incluso sin una pestaña abierta.</p>
  {query.isPending?<p className="mt-3" role="status">Cargando configuración…</p>:query.isError?<button className={control+' mt-3'} onClick={()=>query.refetch()}>Reintentar cargar configuración</button>:query.data&&<>
   <p className="my-3" role="status">{!query.data.ready?'El envío de escritorio requiere configuración del administrador.':supported===false?'Este navegador no admite Web Push en este contexto.':permission==='denied'?'Permiso bloqueado. Habilitalo en la configuración del navegador.':query.data.deviceEnabled&&permission==='granted'?'Activado en este navegador.':'Desactivado en este navegador.'}</p>
   <div className="flex flex-wrap gap-2">
    <button type="button" className={control} disabled={busy||!supported||!query.data.ready||permission==='denied'} onClick={enable}>{busy?'Procesando…':query.data.deviceEnabled?'Reconectar navegador':'Activar en este navegador'}</button>
    <button type="button" className={control} disabled={busy||!query.data.deviceEnabled||permission!=='granted'} onClick={()=>run(async()=>{await apiSend('/api/push/test','POST',{});setMessage('Prueba encolada. Si no aparece, revisá los permisos del navegador y las notificaciones del sistema operativo.');})}>Enviar prueba</button>
    <button type="button" className={control} disabled={busy||!query.data.deviceEnabled} onClick={()=>run(async()=>{await apiSend('/api/push/subscription','DELETE',{});const registration=supported?await navigator.serviceWorker.getRegistration('/push-sw.js'):null;await (await registration?.pushManager.getSubscription())?.unsubscribe();setMessage('Avisos desactivados en este navegador.');})}>Desactivar este navegador</button>
   </div>
   <fieldset disabled={busy} className="mt-4 grid gap-x-6 sm:grid-cols-2"><legend className="mb-2 font-medium">Qué quiero recibir en el escritorio</legend>{pushKinds.map(kind=><label key={kind} className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={query.data!.preferences[kind]} onChange={e=>{const preferences={...query.data!.preferences,[kind]:e.target.checked};void run(async()=>{await apiSend('/api/push/settings','PUT',preferences);setMessage('Preferencias guardadas.');});}}/>{pushLabels[kind]}</label>)}</fieldset>
   <p className="mt-3" role="status">{query.data.schedulerHealthy?"Scheduler activo: última ejecución "+new Date(query.data.lastSchedulerRun!).toLocaleString():"Recordatorios automáticos pendientes de verificación. Contactá al administrador si no recibís tus recordatorios programados."}</p>
   <p className="mt-3 text-xs leading-relaxed text-cu-text-secondary">Los recordatorios requieren el scheduler activo, configurado cada minuto. Los avisos requieren acceso vigente a la tarea. Watcher depende del ojo de seguimiento; la campanita agenda recordatorios. Cerrar sesión desactiva este navegador. El sistema operativo puede silenciar o demorar los avisos.</p>
  </>}
  {message&&<p role="status" className="mt-3">{message}</p>}{error&&<p role="alert" className="mt-3 text-cu-urgent">{error}</p>}
 </section>;
}
