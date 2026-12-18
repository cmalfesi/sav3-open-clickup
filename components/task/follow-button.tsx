"use client";
import {useState} from 'react';
import {useMutation,useQueryClient} from '@tanstack/react-query';
import {Eye} from 'lucide-react';
import {toast} from 'sonner';
import {apiSend} from '@/lib/api';
const iconButton='inline-flex min-h-10 min-w-10 items-center justify-center rounded text-cu-text-secondary hover:bg-cu-hover focus-visible:outline-2 focus-visible:outline-cu-purple disabled:opacity-40';
export function FollowTaskButton({taskId,following}:{taskId:string;following:boolean}){
 const qc=useQueryClient();const [optimistic,setOptimistic]=useState<boolean|null>(null);
 const m=useMutation({mutationFn:(next:boolean)=>apiSend('/api/personal/watch','POST',{taskId,following:next}),onMutate:setOptimistic,onError:e=>{setOptimistic(null);toast.error(e.message);},onSettled:async()=>{await Promise.all([qc.invalidateQueries({queryKey:['task',taskId]}),qc.invalidateQueries({queryKey:['personal-work']})]);setOptimistic(null);}});
 const active=optimistic??following;
 return <button type="button" disabled={m.isPending} aria-label={active?'Dejar de seguir tarea':'Seguir tarea'} aria-pressed={active} title={active?'Dejar de seguir · quitar de Watcher':'Seguir · agregar a Watcher'} onClick={()=>m.mutate(!active)} className={iconButton+(active?' bg-cu-purple-light text-cu-purple':'')}><Eye aria-hidden="true" className="h-4 w-4"/></button>;
}

