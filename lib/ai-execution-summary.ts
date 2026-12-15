import type {AiWorkState} from './ai-work-model';
export type AiExecutionSummary={enabled:boolean;status:'idle'|'running'|'paused'|'completed'|'failed'|'cancelled'|'interrupted';agentName:string|null;leaseUntil:number|null};
type Snapshot={enabled:boolean;runs:Pick<AiWorkState['runs'][number],'status'|'agent'|'leaseUntil'>[];requests:Pick<AiWorkState['requests'][number],'status'>[]};
/** Derived from executions, never a separately writable flag. */
export function aiExecutionSummary(state:Snapshot|undefined,now=Date.now()):AiExecutionSummary{
 const run=state?.runs.at(-1),pending=state?.requests.some(q=>q.status==='queued'||q.status==='paused');
 let status:AiExecutionSummary['status']='idle';
 if(run?.status==='awaiting_input')status='paused';
 else if(run?.status==='running')status=run.leaseUntil>now?'running':'interrupted';
 else if(pending)status=state?.requests.some(q=>q.status==='queued')?'idle':'paused';
 else if(run)status=run.status;
 return {enabled:!!state?.enabled,status,agentName:run?.agent.name??null,leaseUntil:run?.status==='running'?run.leaseUntil:null};
}
/** Only project display metadata; never return prompts, messages or receipts in list rows. */
export async function readAiExecutionSummaries(db:D1Database,ids:string[]){
 const rows=await db.prepare(`SELECT w.taskId,json_extract(w.document,'$.enabled') enabled,
 json_extract(w.document,'$.runs[#-1].status') status,json_extract(w.document,'$.runs[#-1].agent.name') agentName,json_extract(w.document,'$.runs[#-1].leaseUntil') leaseUntil,
 EXISTS(SELECT 1 FROM json_each(w.document,'$.requests') q WHERE json_extract(q.value,'$.status')='queued') queued,
 EXISTS(SELECT 1 FROM json_each(w.document,'$.requests') q WHERE json_extract(q.value,'$.status')='paused') paused
 FROM AiTaskWork w WHERE w.taskId IN(SELECT value FROM json_each(?))`).bind(JSON.stringify(ids)).all<{taskId:string;enabled:number;status:AiWorkState['runs'][number]['status']|null;agentName:string|null;leaseUntil:number|null;queued:number;paused:number}>();
 return new Map(rows.results.map(r=>[r.taskId,aiExecutionSummary({enabled:!!r.enabled,runs:r.status?[{status:r.status,agent:{name:r.agentName??''} as AiWorkState['runs'][number]['agent'],leaseUntil:r.leaseUntil??0}]:[],requests:r.queued?[{status:'queued'}]:r.paused?[{status:'paused'}]:[]})]));
}
