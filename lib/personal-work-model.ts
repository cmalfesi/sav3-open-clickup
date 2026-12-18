export type PersonalTask = {
 id:string;name:string;listId:string;parentId:string|null;priority:string|null;dueDate:string|null;
 statusId:string;statusName:string;statusColor:string;statusType:string;
 listName:string;spaceId:string;spaceName:string;personalUserId:string|null;
 assigneeIds:string[];hidden:boolean;
};
export type PersonalTaskPage={tasks:PersonalTask[];total:number;nextOffset:number|null;personalListId:string|null;dashboards:{id:string;name:string}[]};
export type PersonalNotification={id:string;body:string;type:string;read:boolean;createdAt:string;actorName:string|null;taskId:string|null;taskName:string|null;listId:string|null;hidden:boolean};
export type PersonalInboxPage={items:PersonalNotification[];unread:number;total:number;nextOffset:number|null};
export const normalizePersonalSearch=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();

export const personalDueGroups=[['overdue','Vencidas'],['today','Hoy'],['upcoming','Próximos 7 días'],['later','Más adelante'],['none','Sin vencimiento'],['done','Completadas']] as const;
export function personalDueGroup(task:Pick<PersonalTask,'statusType'|'dueDate'>,today:string){
 if(['DONE','CLOSED'].includes(task.statusType))return 'done';
 const date=task.dueDate?.slice(0,10);if(!date||!/^\d{4}-\d{2}-\d{2}$/.test(date))return 'none';
 if(date<today)return 'overdue';if(date===today)return 'today';
 const end=new Date(today+'T12:00:00Z');end.setUTCDate(end.getUTCDate()+7);
 return date<=end.toISOString().slice(0,10)?'upcoming':'later';
}
