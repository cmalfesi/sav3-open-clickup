import {NextResponse} from 'next/server';
import {requireUser} from '@/lib/auth';
import {route} from '@/lib/api-helpers';
import {taskMentionCandidates} from '@/lib/checklists';
export const GET=route(async(_req,{params}:{params:Promise<{taskId:string}>})=>{
 await requireUser();
 const members=await taskMentionCandidates((await params).taskId);
 return NextResponse.json(members,{headers:{'Cache-Control':'private, no-store'}});
});
