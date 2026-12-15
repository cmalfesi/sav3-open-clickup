import {describe,it,expect} from 'vitest';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {aiExecutionSummary} from '@/lib/ai-execution-summary';
import {AiExecutionIndicator} from '@/components/task/ai-execution-indicator';
import {emptyAiWork,type AiRun} from '@/lib/ai-work-model';
import {availableTaskColumns,taskColumns} from '@/lib/column-widths';
import {applyViewState,EMPTY_VIEW_STATE} from '@/lib/view-state';
import type {TaskWithRelations} from '@/lib/queries';
const run=(status:AiRun['status'],leaseUntil=Date.now()+60000)=>({status,leaseUntil,agent:{name:'Claude'}} as AiRun);
describe('AI execution display',()=>{
 it('hides disabled work and distinguishes idle, running, pause and completion',()=>{
  const state=emptyAiWork();expect(renderToStaticMarkup(createElement(AiExecutionIndicator,{summary:aiExecutionSummary(state)}))).toBe('');
  state.enabled=true;expect(aiExecutionSummary(state).status).toBe('idle');
  for(const [status,expected]of [['running','running'],['awaiting_input','paused'],['completed','completed'],['failed','failed'],['cancelled','cancelled']] as const){state.runs=[run(status)];const summary=aiExecutionSummary(state);expect(summary.status).toBe(expected);expect(renderToStaticMarkup(createElement(AiExecutionIndicator,{summary}))).toContain('data-ai-state="'+expected+'"');}
 });
 it('does not show expired leases or errors as green completion, and new requests reset completed work to idle',()=>{
  const state={...emptyAiWork(),enabled:true,runs:[run('running',100)]};expect(aiExecutionSummary(state,101).status).toBe('interrupted');
  state.runs=[run('completed')];state.requests=[{status:'queued'} as typeof state.requests[number]];expect(aiExecutionSummary(state).status).toBe('idle');
 });
 it('offers both native columns without changing existing visibility, and filters on actual state',()=>{
  expect(availableTaskColumns('LIST',[]).map(c=>c.id)).toEqual(expect.arrayContaining(['dueDate','aiEnabled','aiExecution']));
  expect(taskColumns('LIST',[]).some(c=>c.id==='aiExecution')).toBe(false);
  const rows=[{id:'off'},{id:'on',aiExecution:{enabled:true,status:'running'}}] as TaskWithRelations[];
  expect(applyViewState(rows,{...EMPTY_VIEW_STATE,filters:{...EMPTY_VIEW_STATE.filters,aiEnabled:false}}).map(t=>t.id)).toEqual(['off']);
  expect(applyViewState(rows,{...EMPTY_VIEW_STATE,filters:{...EMPTY_VIEW_STATE.filters,aiExecution:['running']}}).map(t=>t.id)).toEqual(['on']);
 });
});
