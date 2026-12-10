import{beforeAll,afterAll,describe,it,expect}from'vitest';import{readFileSync,readdirSync}from'node:fs';import{createRequire}from'node:module';
import type{ListViewPreferences}from'@/lib/view-preference-model';
import{Access,type Actor}from'@/lib/access-context';import{resourceGraph}from'@/lib/team-service';import{viewPreferenceRoute}from'@/lib/view-preference-service';
const require=createRequire(import.meta.url),{Miniflare}=require(require.resolve('miniflare',{paths:[require.resolve('wrangler')]}));let mf:InstanceType<typeof Miniflare>,db:D1Database;
async function actor(id='member'):Promise<Actor>{const role=id==='guest'?'GUEST':'MEMBER';return{user:{id,name:id,email:id+'@test.com',color:'#000000',avatarUrl:null},workspaceId:'w',role,kind:'local',access:new Access(role,false,await resourceGraph(db),[{resourceType:'LIST',resourceId:'l',level:'VIEW'}],[])};}
async function call(method='GET',body?:unknown,id='member',list='l',origin='https://site.test'){return(await viewPreferenceRoute(new Request('https://site.test/api/lists/'+list+'/view-preferences',{method,headers:{Origin:origin,'Content-Type':'application/json'},body:method==='GET'?undefined:JSON.stringify(body)}),db,id==='anonymous'?null:await actor(id)))!;}
beforeAll(async()=>{mf=new Miniflare({modules:true,script:"export default{fetch(){return new Response('ok')}}",compatibilityDate:'2026-05-15',d1Databases:{DB:'personal-preferences'}});db=await mf.getD1Database('DB');for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())for(const sql of readFileSync('drizzle/'+f,'utf8').split('--> statement-breakpoint'))if(sql.trim())await db.prepare(sql).run();await db.batch([db.prepare("INSERT INTO Workspace(id,name) VALUES('w','W')"),db.prepare("INSERT INTO User(id,email,name) VALUES('member','m@test.com','M'),('peer','p@test.com','P'),('guest','g@test.com','G')"),db.prepare("INSERT INTO Space(id,workspaceId,name) VALUES('s','w','S')"),db.prepare("INSERT INTO List(id,spaceId,name) VALUES('l','s','L'),('private','s','Private')"),db.prepare("INSERT INTO View(id,listId,name,type,config) VALUES('v','l','List','LIST','{}'),('board','l','Board','BOARD','{}'),('foreign','private','Foreign','LIST','{}')")]);},30000);
afterAll(async()=>{await mf?.dispose();});
describe('durable user/list/view preferences',()=>{
 it('isolates users and views, restores all flags and remembers the last selected view',async()=>{expect((await call('PATCH',{views:{v:{collapsedGroups:{'status:backlog':true},expandedTasks:{parent:true},viewState:{filters:{priorities:['HIGH'],assignees:[],tags:[]},sort:{field:'name',dir:'desc'},groupBy:'status'}}},activeViewId:'v'})).status).toBe(200);const mine=await(await call()).json() as ListViewPreferences;expect(mine.activeViewId).toBe('v');expect(mine.views.v.collapsedGroups!['status:backlog']).toBe(true);expect(mine.views.v.expandedTasks!.parent).toBe(true);expect(mine.views.v.viewState!.sort.field).toBe('name');expect(mine.views.board).toEqual({});const other=await(await call('GET',undefined,'peer')).json() as ListViewPreferences;expect(other.activeViewId).toBeNull();expect(other.views.v).toEqual({});});
 it('atomically merges different groups and allows explicitly reopening one',async()=>{await Promise.all([call('PATCH',{views:{v:{collapsedGroups:{'status:open':true}}}}),call('PATCH',{views:{v:{collapsedGroups:{'status:done':true}}}})]);await call('PATCH',{views:{v:{collapsedGroups:{'status:backlog':false}}}});const mine=await(await call()).json() as ListViewPreferences;expect(mine.views.v.collapsedGroups).toEqual({'status:backlog':false,'status:open':true,'status:done':true});});
 it('lets a guest keep personal presentation while leaving the shared View untouched',async()=>{expect((await call('PATCH',{views:{v:{collapsedGroups:{backlog:true}}},activeViewId:'board'},'guest')).status).toBe(200);expect((await db.prepare("SELECT config FROM View WHERE id='v'").first<{config:string}>())!.config).toBe('{}');});
 it('rejects anonymous, cross-list, ungranted list, injected user identities and cross-origin writes',async()=>{expect((await call('GET',undefined,'anonymous')).status).toBe(401);expect((await call('GET',undefined,'member','private')).status).toBe(403);expect((await call('PATCH',{views:{foreign:{}}})).status).toBe(403);expect((await call('PATCH',{views:{},activeViewId:'foreign'})).status).toBe(403);expect((await call('PATCH',{views:{},userId:'peer'})).status).toBe(400);expect((await call('PATCH',{views:{v:{}}},'member','l','https://evil.test')).status).toBe(403);});
 it('persists widths independently per user and view, atomically merging individual column changes',async()=>{
  await db.prepare("INSERT INTO View(id,listId,name,type,config) VALUES('table','l','Table','TABLE','{}')").run();
  expect((await call('PATCH',{views:{v:{columnWidths:{name:450,'field:deal':240}},table:{columnWidths:{name:700}}}})).status).toBe(200);
  await Promise.all([call('PATCH',{views:{v:{columnWidths:{name:500}}}}),call('PATCH',{views:{v:{columnWidths:{assignee:160}}}})]);
  const mine=await(await call()).json() as ListViewPreferences;
  expect(mine.views.v.columnWidths).toEqual({name:500,'field:deal':240,assignee:160});expect(mine.views.table.columnWidths).toEqual({name:700});expect(mine.views.v.expandedTasks!.parent).toBe(true);
  expect((await(await call('GET',undefined,'peer')).json() as ListViewPreferences).views.v.columnWidths).toBeUndefined();
  expect((await call('PATCH',{views:{v:{columnWidths:{name:1601}}}})).status).toBe(400);
  expect((await call('PATCH',{views:{v:{columnWidths:{name:550}}}},'guest')).status).toBe(200);
  expect((await(await call('GET',undefined,'guest')).json() as ListViewPreferences).views.v.columnWidths).toEqual({name:550});
  expect((await db.prepare("SELECT config FROM View WHERE id='v'").first<{config:string}>())!.config).toBe('{}');
 });
 it('persists creator selection and column visibility per user and view without changing the shared config',async()=>{
  const viewState={filters:{priorities:[],assignees:[],tags:[],createdBy:['peer'],noCreator:true},sort:{field:null,dir:'asc'},groupBy:'status'};
  expect((await call('PATCH',{views:{v:{hiddenColumns:{createdBy:false},viewState}}})).status).toBe(200);
  await call('PATCH',{views:{v:{hiddenColumns:{priority:true}}}});
  const mine=await(await call()).json() as ListViewPreferences;
  expect(mine.views.v.hiddenColumns).toEqual({createdBy:false,priority:true});expect(mine.views.v.viewState!.filters.createdBy).toEqual(['peer']);expect(mine.views.v.viewState!.filters.noCreator).toBe(true);expect(mine.views.v.viewState!.sort.field).toBeNull();
  expect(mine.views.board.hiddenColumns).toBeUndefined();
  expect((await(await call('GET',undefined,'peer')).json() as ListViewPreferences).views.v.hiddenColumns).toBeUndefined();
  expect((await db.prepare("SELECT config FROM View WHERE id='v'").first<{config:string}>())!.config).toBe('{}');
 });
 it('removes saved view preferences when the underlying view is deleted',async()=>{await db.prepare("DELETE FROM View WHERE id='v'").run();expect(await db.prepare("SELECT count(*) n FROM UserViewPreference WHERE viewId='v'").first()).toEqual({n:0});expect((await db.prepare("SELECT activeViewId FROM UserListPreference WHERE userId='member' AND listId='l'").first<{activeViewId:string|null}>())!.activeViewId).toBeNull();});
});
