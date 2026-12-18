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
