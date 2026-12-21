"use client";
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {apiGet,apiSend} from '@/lib/api';
import {useWorkspace} from './workspace-context';
import {DesktopNotificationSettings} from './desktop-notifications';
type Pref={mentions:number;assigned:number;comments:number};
export function NotificationPreferences(){
 const {currentUser}=useWorkspace(),qc=useQueryClient();
 const query=useQuery({queryKey:['notification-preferences',currentUser.id],queryFn:()=>apiGet<Pref>('/api/notification-preferences')});
 const mutation=useMutation({mutationFn:(p:Pref)=>apiSend('/api/notification-preferences','PUT',{mentions:!!p.mentions,assigned:!!p.assigned,comments:!!p.comments}),onSuccess:()=>qc.invalidateQueries({queryKey:['notification-preferences',currentUser.id]})});
 return <><DesktopNotificationSettings/><details className="my-3 rounded-lg border border-cu-border p-3 text-sm text-cu-text"><summary className="cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-cu-purple">Preferencias de Inbox</summary><div className="mt-2 flex flex-wrap gap-x-6 gap-y-1">{query.isPending?<p role="status">Cargando…</p>:query.data&&(['mentions','assigned','comments'] as const).map(key=><label key={key} className="flex min-h-11 items-center gap-2"><input type="checkbox" disabled={mutation.isPending} checked={!!query.data[key]} onChange={e=>mutation.mutate({...query.data!,[key]:+e.target.checked})}/>{{mentions:'Menciones',assigned:'Asignaciones',comments:'Comentarios y respuestas'}[key]}</label>)}</div>{(query.isError||mutation.isError)&&<p role="alert" className="text-cu-urgent">No pudimos actualizar las preferencias. Volvé a intentar.</p>}<p className="mt-2 text-xs text-cu-text-secondary">Se aplican a avisos nuevos de tareas a las que tenés acceso.</p></details></>;
}
