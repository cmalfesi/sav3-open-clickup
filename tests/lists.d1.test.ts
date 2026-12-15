import { Access,withActor,type Actor, type Grant } from "@/lib/access-context";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import { PrismaD1 } from "@prisma/adapter-d1";
import { PrismaClient } from "@/lib/generated/prisma/client";

const holder = vi.hoisted(() => ({ client: null as PrismaClient | null, db: null as D1Database | null }));
vi.mock("@/lib/generated/prisma/internal/query_compiler_fast_bg.wasm?module", async () => {
  const { readFileSync } = await import("node:fs");
  return { default: new WebAssembly.Module(readFileSync("lib/generated/prisma/internal/query_compiler_fast_bg.wasm")) };
});
vi.mock("@/lib/db", () => ({
  getD1: () => holder.db!,
  prisma: new Proxy({}, { get: (_target, key) => Reflect.get(holder.client!, key) }),
}));
import {addChecklistItem,updateChecklistItem,checklistAssignees} from "@/lib/checklists";
import {availableUserColor} from "@/lib/user-colors";
import { createTask, updateTask } from "@/lib/tasks";
import { readTaskRelations } from "@/lib/list-task-reader";
import { getListData,getTaskDetail,getWorkspaceTree,taskInclude } from "@/lib/queries";

// Use Wrangler's own D1 emulator rather than mocking Prisma query results.
const require = createRequire(import.meta.url);
const { Miniflare } = require(require.resolve("miniflare", {
  paths: [require.resolve("wrangler")],
}));
let emulator: InstanceType<typeof Miniflare>;

beforeAll(async () => {
  emulator = new Miniflare({
    modules: true,
    script: "export default { fetch() { return new Response('ok'); } }",
    compatibilityDate: "2026-05-15",
    d1Databases: { DB: "test-lists" },
  });
  const db = await emulator.getD1Database("DB");
  holder.db = db;
  const schema = readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort().map(f=>readFileSync('drizzle/'+f,'utf8')).join('\n--> statement-breakpoint\n');
  for (const sql of schema.split("--> statement-breakpoint")) {
    if (sql.trim()) await db.prepare(sql).run();
  }
  holder.client = new PrismaClient({ adapter: new PrismaD1(db) });
  const p = holder.client;
  await p.workspace.create({ data: { id: "test-workspace", name: "Test" } });
  await p.space.create({ data: { id: "test-space", workspaceId: "test-workspace", name: "Test" } });
  await p.list.create({ data: { id: "test-list", spaceId: "test-space", name: "Large list" } });
  await p.status.create({ data: { id: "test-status", listId: "test-list", name: "Open", type: "NOT_STARTED" } });
  for (let i = 0; i < 130; i++) {
    await p.task.create({ data: { id: `task-${i}`, name: `Task ${i}`, listId: "test-list", statusId: "test-status", position: i } });
  }
  await p.user.create({data:{id:"relation-user",email:"relation@example.com",name:"Relation User"}});
  await p.taskAssignee.create({data:{taskId:"task-0",userId:"relation-user"}});
  await p.tag.create({data:{id:"tag",spaceId:"test-space",name:"Tag"}});
  await p.taskTag.create({data:{taskId:"task-0",tagId:"tag"}});
  await p.customField.create({data:{id:"field",listId:"test-list",name:"Field",type:"TEXT"}});
  await p.customFieldValue.create({data:{taskId:"task-0",customFieldId:"field",value:["one",2,false]}});
  await p.comment.create({data:{taskId:"task-0",userId:"relation-user",body:"Comment"}});
  await p.checklist.create({data:{taskId:"task-0",name:"Checklist"}});
  await p.task.update({where:{id:"task-0"},data:{createdById:"relation-user",dueDate:new Date("2026-11-20T12:00:00Z")}});
  await p.task.create({data:{id:"private-sub",name:"Hidden subtask",listId:"test-list",statusId:"test-status",parentId:"task-0",createdById:"relation-user"}});
  await p.tag.create({data:{id:"sub-tag",spaceId:"test-space",name:"KR1.1"}});
  await p.taskTag.create({data:{taskId:"private-sub",tagId:"sub-tag"}});
  await p.taskDependency.create({ data: { blockerId: "task-0", blockedId: "task-129" } });
}, 30_000);

afterAll(async () => {
  await holder.client?.$disconnect();
  await emulator?.dispose();
});

const nodes=[{id:"test-space",type:"SPACE" as const},{id:"test-list",type:"LIST" as const,parentId:"test-space",parentType:"SPACE" as const},...Array.from({length:130},(_,i)=>({id:`task-${i}`,type:"TASK" as const,listId:"test-list",parentId:"test-list",parentType:"LIST" as const})),{id:"private-sub",type:"TASK" as const,listId:"test-list",parentId:"task-0",parentType:"TASK" as const}];
function member(grants:Grant[]):Actor {return {user:{id:"test",name:"Test",email:"test@example.com",color:"#000000",avatarUrl:null},role:"MEMBER",workspaceId:"test-workspace",kind:"local",access:new Access("MEMBER",false,nodes,grants)};}
describe("large lists on D1", () => {
  it("assigns inactive members for planning, preserves active access checks and supports unassignment",async()=>{
    const db=holder.db!,p=holder.client!;
    await db.batch([
      db.prepare("INSERT INTO User(id,email,name) VALUES('cl-actor','actor@example.test','Actor'),('cl-no-access','none@example.test','No access'),('cl-disabled','disabled@example.test','Disabled')"),
      db.prepare("INSERT INTO WorkspaceMember(id,workspaceId,userId,role) VALUES('cl-member','test-workspace','relation-user','MEMBER'),('cl-none','test-workspace','cl-no-access','MEMBER'),('cl-disabled','test-workspace','cl-disabled','MEMBER')"),
      db.prepare("INSERT INTO AccountAccess(userId,enabled,scopeAll) VALUES('relation-user',1,1),('cl-no-access',1,0),('cl-disabled',0,1)"),
    ]);
    const a={...member([]),user:{id:'cl-actor',name:'Actor',email:'actor@example.test',color:'#000',avatarUrl:null},role:'OWNER' as const,access:new Access('OWNER',true,nodes,[])};
    await withActor(a,async()=>{
      const cl=await p.checklist.findFirstOrThrow({where:{taskId:'task-0'}});
      const eligible=await checklistAssignees('task-0');expect(eligible.map(u=>u.id)).toEqual(['cl-disabled','relation-user']);expect(eligible.find(u=>u.id==='cl-disabled')?.loginEnabled).toBe(false);
      for(const id of ['cl-no-access','missing'])await expect(addChecklistItem(cl.id,{name:'No',assigneeId:id})).rejects.toMatchObject({status:400});
      const inactive=await addChecklistItem(cl.id,{name:'Planning only',assigneeId:'cl-disabled'});expect(inactive.assigneeId).toBe('cl-disabled');expect(await db.prepare("SELECT count(*) n FROM Notification WHERE userId='cl-disabled'").first()).toEqual({n:0});await p.checklistItem.delete({where:{id:inactive.id}});
      const saved=await addChecklistItem(cl.id,{name:'Assigned item',assigneeId:'relation-user'});expect(saved.assignee?.name).toBe('Relation User');
      expect((await getTaskDetail('task-0'))?.checklists.find(c=>c.id===cl.id)?.items[0].assigneeId).toBe('relation-user');
      const completed=await updateChecklistItem(saved.id,{resolved:true});expect(completed.resolved).toBe(true);expect(completed.assigneeId).toBe('relation-user');
      expect((await updateChecklistItem(saved.id,{assigneeId:null})).assignee).toBeNull();
      await expect(withActor(member([{resourceType:'TASK',resourceId:'task-0',level:'VIEW'}]),()=>updateChecklistItem(saved.id,{name:'Denied'}))).rejects.toMatchObject({status:403});
      await p.checklistItem.delete({where:{id:saved.id}});
    });
  });
  it('exposes inactive workspace members to regular teammates without granting task access',async()=>{
    await withActor(member([{resourceType:'LIST',resourceId:'test-list',level:'EDIT'}]),async()=>{
      const tree=await getWorkspaceTree();expect(tree?.members.find(m=>m.userId==='cl-disabled')?.user.loginEnabled).toBe(false);
      expect(tree?.members.find(m=>m.userId==='relation-user')?.user.loginEnabled).toBe(true);
    });
  });
  it("assigns distinct colors to pre-existing users without dropping attachment/checklist data",async()=>{
    // Re-run just the one-time color migration against a populated isolated database.
    const sql=readFileSync('drizzle/0012_fancy_microchip.sql','utf8').split('--> statement-breakpoint')[1];await holder.db!.prepare(sql).run();
    const users=await holder.client!.user.findMany();expect(new Set(users.map(u=>u.color)).size).toBe(users.length);expect(users.map(u=>u.color)).not.toContain(availableUserColor(users.map(u=>u.color)));
  });
  it("loads inherited fields through normal List and task detail queries", async () => {
    const a = { ...member([]), role: "OWNER" as const, access: new Access("OWNER", true, nodes, []) };
    const p = holder.client!;
    await p.customField.create({ data: { id: "space-field", name: "Shared", type: "TEXT" } });
    await holder.db!.prepare("INSERT INTO CustomFieldLocation(customFieldId,spaceId) VALUES ('space-field','test-space')").run();
    await withActor(a, async () => {
      expect((await getListData("test-list"))!.list.customFields.some(f => f.id === "space-field")).toBe(true);
      expect((await getTaskDetail("task-0"))!.list.customFields.some(f => f.id === "space-field")).toBe(true);
    });
    await p.customField.delete({ where: { id: "space-field" } });
  });
  it("preserves relations on create/update and returns archived tasks after a successful write",async()=>{
    const a={...member([]),role:"OWNER" as const,access:new Access("OWNER",true,nodes,[])};
    await withActor(a,async()=>{
      const created=await createTask({listId:"test-list",name:"Temporary mutation test",createdById:"relation-user",assigneeIds:["relation-user"]});
      expect(created.assignees[0].user.name).toBe("Relation User");
      expect(created.createdBy?.id).toBe("relation-user");
      const saved=await updateTask(created.id,{priority:"HIGH",archived:true},"relation-user");
      expect(saved.createdBy?.id).toBe("relation-user");expect(saved.priority).toBe("HIGH");expect(saved.archived).toBe(true);
      expect(saved.assignees[0].user.email).toBe("relation@example.com");
      expect(await holder.client!.activity.count({where:{taskId:created.id}})).toBe(3);
      await holder.client!.task.delete({where:{id:created.id}});
    });
  });
  it('rejects stale bulk status snapshots and attributes accepted changes to one batch',async()=>{
    const a={...member([]),role:'OWNER' as const,access:new Access('OWNER',true,nodes,[]),operation:{kind:'bulk' as const,id:'batch-test'}};
    await withActor(a,async()=>{
      const created=await createTask({listId:'test-list',name:'Status concurrency test',createdById:'relation-user'});
      await expect(updateTask(created.id,{statusId:'test-status',expectedStatusId:'stale'},'relation-user')).rejects.toMatchObject({status:409});
      expect((await holder.client!.task.findUniqueOrThrow({where:{id:created.id}})).statusId).toBe('test-status');
      await holder.client!.status.create({data:{id:'bulk-done',name:'Done',type:'DONE',listId:'test-list'}});
      await updateTask(created.id,{statusId:'bulk-done',expectedStatusId:'test-status'},'relation-user');
      const activity=await holder.client!.activity.findFirstOrThrow({where:{taskId:created.id,type:'status_changed'}});
      expect(activity.data).toMatchObject({fromId:'test-status',toId:'bulk-done',operation:'bulk',operationId:'batch-test'});
      await expect(updateTask(created.id,{statusId:'test-status',expectedStatusId:'test-status'},'relation-user')).rejects.toMatchObject({status:409});
      expect((await holder.client!.task.findUniqueOrThrow({where:{id:created.id}})).statusId).toBe('bulk-done');
      await holder.client!.task.delete({where:{id:created.id}});
    });
  });
  it("matches Prisma relations in a single D1 batch",async()=>{
    const batch=vi.fn((statements:D1PreparedStatement[])=>holder.db!.batch(statements));
    const database={prepare:(sql:string)=>holder.db!.prepare(sql),batch} as unknown as D1Database;
    const actual=await readTaskRelations(database,"task-0");
    expect(batch).toHaveBeenCalledTimes(1);
    const expected=await holder.client!.task.findUniqueOrThrow({where:{id:"task-0"},include:taskInclude});
    expect(actual).toEqual(expected);
    expect(actual.createdBy?.name).toBe("Relation User");expect(actual.subtasks[0].createdBy?.id).toBe("relation-user");
    expect((await readTaskRelations(database,"task-1")).createdBy).toBeNull();
  });

  it('loads child-specific fields in list, detail and mutation responses with the same visibility and calculations',async()=>{
    const p=holder.client!,ids=['child-owner','child-progress','child-formula','child-private'];
    await p.customField.createMany({data:[
      {id:ids[0],listId:'test-list',name:'Owner',type:'TEXT'},
      {id:ids[1],listId:'test-list',name:'Progress',type:'PROGRESS'},
      {id:ids[2],listId:'test-list',name:'Half',type:'FORMULA',config:{formula:'{{child-progress}} / 2'}},
      {id:ids[3],listId:'test-list',name:'Restricted',type:'TEXT',config:{adminOnly:true}},
    ]});
    await p.customFieldValue.createMany({data:[
      {taskId:'task-0',customFieldId:ids[0],value:'Parent Owner'},
      {taskId:'private-sub',customFieldId:ids[0],value:'Child Owner'},
      {taskId:'private-sub',customFieldId:ids[1],value:{current:70,percent_complete:70}},
      {taskId:'private-sub',customFieldId:ids[3],value:'Do not disclose'},
    ]});
    const a=member([{resourceType:'SPACE',resourceId:'test-space',level:'EDIT'}]);
    try{await withActor(a,async()=>{
      const list=await getListData('test-list'),detail=await getTaskDetail('task-0');
      const saved=await updateTask('task-0',{priority:'LOW'},'relation-user');
      const parent=list!.tasks.find(t=>t.id==='task-0')!;
      expect(parent.customFieldValues.find(v=>v.customFieldId===ids[0])?.value).toBe('Parent Owner');
      for(const child of [parent.subtasks[0],detail!.subtasks[0],saved.subtasks[0]]){
        expect(child.customFieldValues.find(v=>v.customFieldId===ids[0])?.value).toBe('Child Owner');
        expect(child.customFieldValues.find(v=>v.customFieldId===ids[1])?.value).toBe(70);
        expect(child.customFieldValues.find(v=>v.customFieldId===ids[2])?.value).toBe(35);
        expect(child.customFieldValues.some(v=>v.customFieldId===ids[3])).toBe(false);
      }
    });}finally{await p.customField.deleteMany({where:{id:{in:ids}}});await p.task.update({where:{id:'task-0'},data:{priority:null}});}
  });

  it("projects only a directly shared task, including search/navigation counts and dependencies",async()=>{
    const a=member([{resourceType:"TASK",resourceId:"task-0",level:"VIEW"},{resourceType:"TASK",resourceId:"private-sub",level:"NONE"}]);
    await withActor(a,async()=>{const list=await getListData("test-list");expect(list?.tasks.map(t=>t.id)).toEqual(["task-0"]);expect(list?.tasks[0].subtasks).toEqual([]);expect(list?.dependencies).toEqual([]);const task=await getTaskDetail("task-0");expect(task?.subtasks).toEqual([]);expect(task?.blocking).toEqual([]);expect(task?._count.subtasks).toBe(0);const tree=await getWorkspaceTree();expect(tree?.spaces[0].lists[0]._count.tasks).toBe(1);await expect(getTaskDetail("task-129")).rejects.toMatchObject({status:403});});
  });
  it('returns task-specific menu capabilities rather than treating every member as an editor',async()=>{
    const readonly=await withActor(member([{resourceType:'TASK',resourceId:'task-0',level:'VIEW'}]),()=>getTaskDetail('task-0'));
    expect(readonly?.menuPermissions).toMatchObject({canEdit:false,canDelete:false,canMove:false,canSaveTemplate:false,canManageFields:false});
    const scoped=await withActor(member([{resourceType:'TASK',resourceId:'task-0',level:'EDIT'}]),()=>getTaskDetail('task-0'));
    expect(scoped?.menuPermissions).toMatchObject({canEdit:true,canDelete:true,canDuplicate:false,canManageFields:false});
  });
  it("returns the immediate parent for an authorized subtask and no parent for root tasks",async()=>{
    const a={...member([]),role:'OWNER' as const,access:new Access('OWNER',true,nodes,[])};
    await withActor(a,async()=>{
      const child=await getTaskDetail('private-sub');
      expect(child?.parent).toEqual({id:'task-0',name:'Task 0',listId:'test-list'});
      const parent=await getTaskDetail('task-0');
      expect(parent?.parent).toBeNull();
      expect(parent?.subtasks[0]?.tags[0]?.tag.name).toBe('KR1.1');
      const list=await getListData('test-list');
      expect(list?.tasks.find(t=>t.id==='task-0')?.subtasks[0]?.tags[0]?.tag.name).toBe('KR1.1');
    });
  });
  it("makes a directly shared subtask discoverable without revealing its parent or siblings",async()=>{
    await withActor(member([{resourceType:"TASK",resourceId:"private-sub",level:"VIEW"}]),async()=>{const list=await getListData("test-list");expect(list?.tasks.map(t=>t.id)).toEqual(["private-sub"]);expect((await getTaskDetail("private-sub"))?.parent).toBeNull();expect(await getListData("other-list")).toBeNull();});
  });
  it("returns all 130 tasks, their relations and dependencies", async () => {
    const result = await withActor({user:{id:"test",name:"Test",email:"test@example.com",color:"#000000",avatarUrl:null},role:"OWNER",workspaceId:"test-workspace",kind:"native",access:new Access("OWNER",true,[{id:"test-list",type:"LIST"},...Array.from({length:130},(_,i)=>({id:`task-${i}`,type:"TASK" as const,listId:"test-list"}))],[])} satisfies Actor,()=>getListData("test-list"));
    expect(result?.tasks).toHaveLength(130);
    expect(result?.tasks[0].status.name).toBe("Open");
    const reference=await holder.client!.task.findUniqueOrThrow({where:{id:"task-0"},include:taskInclude});
    // The owner fixture intentionally has no access node for the hidden child.
    expect(result?.tasks[0]).toEqual({...reference,subtasks:[],_count:{...reference._count,subtasks:0}});
    expect(result?.tasks[0].customFieldValues[0].value).toEqual(["one",2,false]);
    expect(result?.tasks[129].id).toBe("task-129");
    expect(result?.dependencies).toEqual([
      expect.objectContaining({ blockerId: "task-0", blockedId: "task-129" }),
    ]);
  });
});
