import {NextResponse} from 'next/server';
import {requireUser} from '@/lib/auth';
import {route} from '@/lib/api-helpers';
import {checklistAssignees} from '@/lib/checklists';
export const GET=route(async(_req,{params}:{params:Promise<{taskId:string}>})=>{
 await requireUser();
 const members=await checklistAssignees((await params).taskId);
 return NextResponse.json(members.filter(user=>user.loginEnabled).map(({id,name})=>({id,label:name})),{headers:{'Cache-Control':'private, no-store'}});
});
