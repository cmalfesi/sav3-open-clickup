'use client';
import {useEffect,useState} from 'react';
import {Pause,Play,Square} from 'lucide-react';
import type {AiExecutionSummary} from '@/lib/ai-execution-summary';
export function AiExecutionIndicator({summary,details=false}:{summary?:AiExecutionSummary;details?:boolean}){
 const [now,setNow]=useState(()=>Date.now());
 useEffect(()=>{if(summary?.status!=='running')return;const timer=setInterval(()=>setNow(Date.now()),10000);return()=>clearInterval(timer);},[summary?.status]);
 if(!summary?.enabled)return null;
 const status=summary.status==='running'&&(summary.leaseUntil??0)<=now?'interrupted':summary.status;
 const label={idle:'IA pendiente de tomar',running:'IA trabajando',paused:'IA en pausa · requiere atención',completed:'IA finalizada · revisar resultado',failed:'IA fallida',cancelled:'IA cancelada',interrupted:'IA sin señal · reserva vencida'}[status];
 const Icon=status==='running'?Play:['paused','interrupted'].includes(status)?Pause:Square;
 const color=['running','completed'].includes(status)?'text-green-600 dark:text-green-400':status==='failed'?'text-cu-urgent':['paused','interrupted'].includes(status)?'text-amber-700 dark:text-amber-400':'text-black dark:text-white';
 return <span role="img" aria-label={label} title={label+(summary.agentName?' · '+summary.agentName:'')} data-ai-state={status} className={'inline-flex items-center gap-1.5 text-xs '+color}><Icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" fill="currentColor"/>{details&&<span>{label}{summary.agentName?' · '+summary.agentName:''}</span>}</span>;
}
