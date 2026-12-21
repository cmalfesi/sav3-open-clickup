import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {describe,it,expect,beforeEach,afterEach,vi} from 'vitest';
import {WorkspaceProvider} from '@/components/workspace-context';
import {ListView} from '@/components/views/list-view';
import type {Bootstrap} from '@/lib/hooks';
import type {ListData} from '@/lib/queries';
vi.mock('@/components/views/personal-view',()=>({useGroupCollapsed:()=>[false,()=>{}],useTaskExpanded:()=>[true,()=>{}],useColumnVisibility:()=>({hidden:{},setHidden:()=>{}}),useColumnWidths:()=>({widths:{},setWidth:()=>{}})}));
const status={id:'open',listId:'l',name:'Open',type:'NOT_STARTED',color:'#87909e',position:0,wipLimit:null};
const sub={id:'child',listId:'l',parentId:'parent',name:'Child meeting',statusId:'open',status,priority:'HIGH',dueDate:new Date('2026-12-20T12:00:00Z'),customFieldValues:[{id:'cv',taskId:'child',customFieldId:'owner',value:'Child Owner'}],assignees:[{userId:'u',user:{id:'u',name:'Child Assignee',color:'#16a34a'}}],
 tags:[{taskId:'child',tagId:'kr',tag:{id:'kr',name:'KR1.1',color:'#5f55ee',spaceId:'s'}}]};
const task={id:'parent',listId:'l',parentId:null,name:'Weekly meeting',statusId:'open',status,assignees:[],tags:[],priority:null,dueDate:null,customFieldValues:[],subtasks:[sub],_count:{subtasks:1,comments:0,checklists:0}};
function render(role:'MEMBER'|'GUEST'){
 const client=new QueryClient();
 const workspace={currentUser:{id:'u',name:'User'},workspace:{members:[]},authorization:{role,admin:false}} as unknown as Bootstrap;
 const data={list:{id:'l',statuses:[status],customFields:[{id:'owner',name:'Owner',type:'TEXT',options:[],config:null}],views:[]},tasks:[task],dependencies:[]} as unknown as ListData;
 const html=renderToStaticMarkup(createElement(QueryClientProvider,{client},WorkspaceProvider({data:workspace,children:createElement(ListView,{data,onOpenTask:()=>{},sorting:true})})));
 client.clear();return html;
}
describe('expanded subtask list',()=>{
 beforeEach(()=>{vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));});
 afterEach(()=>vi.useRealTimers());
 it('places Add Subtask after the child rows, distinct from the root Add Task action',()=>{
  const html=render('MEMBER');
  expect(html).toContain('Child meeting');expect(html).toContain('Add Subtask');expect(html).toContain('Add Task');
  expect(html.indexOf('aria-label="Add Subtask"')).toBeGreaterThan(html.indexOf('Child meeting'));
 });
 it('does not expose the new subtask composer to read-only guests',()=>{
  const html=render('GUEST');expect(html).toContain('Child meeting');expect(html).not.toContain('Add Subtask');
 });
 it('shows the stored tag alongside the expanded subtask title',()=>{
  expect(render('MEMBER')).toMatch(/Child meeting<\/span>.*aria-label="Ver la etiqueta de la tarea".*KR1\.1/);
 });
 it('renders the child own values under the same column tracks as its parent',()=>{
  const html=render('MEMBER'),child=html.slice(html.indexOf('title="Child meeting"'),html.indexOf('aria-label="Add Subtask"'));
  expect(child).toContain('Child Owner');expect(child).toContain('Child Assignee');expect(child).toContain('Dec 20');expect(child).toContain('title="High"');
  const tracks=[...html.matchAll(/grid-template-columns:([^";]+)/g)].map(m=>m[1]);
  expect(tracks.length).toBeGreaterThanOrEqual(3);expect(new Set(tracks).size).toBe(1);
 });
});
