import type {Priority} from './enums';
export type BulkAction={patch?:{statusId?:string;priority?:Priority|null;assigneeIds?:string[];tagIds?:string[];dueDate?:string|null;archived?:boolean};customField?:{fieldId:string;value:unknown};delete?:boolean};
export type BulkInput=BulkAction&{ids:string[];expectedStatusIds?:Record<string,string>};
export type BulkResult={operationId?:string;updated?:number;deleted?:number;failed?:{id:string;error:string}[]};
type Snapshot={ids:readonly string[];pending:boolean;error:string};

/** Capture one selection per operation; the lock is synchronous, before React renders. */
export class BulkSelection {
 private state:Snapshot={ids:[],pending:false,error:''};
 private listeners=new Set<()=>void>();
 constructor(private send:(input:BulkInput)=>Promise<BulkResult>){}
 getSnapshot=()=>this.state;
 subscribe=(fn:()=>void)=>{this.listeners.add(fn);return()=>{this.listeners.delete(fn);};};
 private publish(next:Snapshot){this.state=next;this.listeners.forEach(fn=>fn());}
 toggle=(id:string)=>{if(this.state.pending)return;const ids=this.state.ids.includes(id)?this.state.ids.filter(x=>x!==id):[...this.state.ids,id];this.publish({...this.state,ids,error:''});};
 clear=()=>{if(!this.state.pending)this.publish({ids:[],pending:false,error:''});};
 async apply(action:BulkAction):Promise<void>{
  if(this.state.pending||!this.state.ids.length)return;
  const ids=[...this.state.ids];
  // Do not retain a caller's mutable arrays or field value while a request waits.
  const input=structuredClone({...action,ids});
  this.publish({ids,pending:true,error:''});
  try{
   const result=await this.send(input),failed=new Set(result.failed?.map(item=>item.id)??[]);
   this.publish({ids:ids.filter(id=>failed.has(id)),pending:false,error:result.failed?.length?`${result.failed.length} tareas sin guardar: ${result.failed[0].error}`:''});
  }catch(error){this.publish({ids,pending:false,error:error instanceof Error?error.message:'No pudimos confirmar el resultado. Revisá las tareas antes de reintentar.'});}
 }
}

/** Compare only the status the user saw; never infer an old state on the server. */
export function captureBulkStatuses(input:BulkInput,tasks:{id:string;statusId:string;subtasks?:{id:string;statusId:string}[]}[]):BulkInput{
 if(!input.patch?.statusId)return input;
 const statuses=new Map(tasks.flatMap(task=>[task,...(task.subtasks??[])]).map(task=>[task.id,task.statusId]));
 const expectedStatusIds:Record<string,string>={};
 for(const id of input.ids){const status=statuses.get(id);if(!status)throw new Error('La selección cambió. Actualizá la vista y volvé a seleccionar las tareas.');expectedStatusIds[id]=status;}
 return {...input,expectedStatusIds};
}
