import {describe,it,expect,vi} from 'vitest';
import {BulkSelection,captureBulkStatuses,type BulkInput,type BulkResult} from '@/lib/bulk-selection';
function deferred(){let resolve!:(result:BulkResult)=>void;let reject!:(error:Error)=>void;const promise=new Promise<BulkResult>((yes,no)=>{resolve=yes;reject=no;});return{promise,resolve,reject};}
describe('bulk selection isolation',()=>{
 it('clears the completed selection before a subsequent batch so A is never included with B',async()=>{
  const send=vi.fn(async(_input:BulkInput)=>({updated:1}));const selection=new BulkSelection(send);
  selection.toggle('A');await selection.apply({patch:{statusId:'in-progress'}});
  expect(selection.getSnapshot().ids).toEqual([]);
  selection.toggle('B');await selection.apply({patch:{statusId:'done'}});
  expect(send.mock.calls.map(([input])=>input.ids)).toEqual([['A'],['B']]);
 });
 it('locks synchronously against rapid mouse/Enter events and selection edits until completion',async()=>{
  const save=deferred(),send=vi.fn((_input:BulkInput)=>save.promise),selection=new BulkSelection(send);
  selection.toggle('A');const first=selection.apply({patch:{statusId:'done'}});
  expect(selection.getSnapshot().pending).toBe(true);
  selection.toggle('B');selection.clear();await selection.apply({patch:{statusId:'today'}});
  expect(send).toHaveBeenCalledTimes(1);expect(selection.getSnapshot().ids).toEqual(['A']);
  save.resolve({updated:1});await first;expect(selection.getSnapshot()).toEqual({ids:[],pending:false,error:''});
 });
 it('keeps only failed IDs selected after a partial response, and preserves the whole selection after connection failure',async()=>{
  const send=vi.fn().mockResolvedValueOnce({updated:1,failed:[{id:'B',error:'Conflict'}]}).mockRejectedValueOnce(new Error('Connection lost')).mockResolvedValueOnce({updated:1});
  const selection=new BulkSelection(send);selection.toggle('A');selection.toggle('B');await selection.apply({patch:{statusId:'done'}});
  expect(selection.getSnapshot().ids).toEqual(['B']);expect(selection.getSnapshot().error).toContain('Conflict');
  await selection.apply({patch:{statusId:'done'}});expect(selection.getSnapshot().ids).toEqual(['B']);expect(selection.getSnapshot().pending).toBe(false);
  await selection.apply({patch:{statusId:'done'}});expect(selection.getSnapshot().ids).toEqual([]);
  expect(send.mock.calls.map(([input])=>input.ids)).toEqual([['A','B'],['B'],['B']]);
 });
 it('captures payload arrays/values, ignores empty submissions and resets after clearing',async()=>{
  const save=deferred(),send=vi.fn((_input:BulkInput)=>save.promise),selection=new BulkSelection(send);await selection.apply({delete:true});expect(send).not.toHaveBeenCalled();
  selection.toggle('A');const assigneeIds=['u'];const request=selection.apply({patch:{assigneeIds}});assigneeIds.push('other');
  expect(send.mock.calls[0][0].patch?.assigneeIds).toEqual(['u']);save.resolve({updated:1});await request;
  selection.toggle('A');selection.clear();expect(selection.getSnapshot().ids).toEqual([]);
 });
 it('captures current parent and child status IDs and rejects disappeared tasks without sending',()=>{
  const input:BulkInput={ids:['A','child'],patch:{statusId:'done'}};
  expect(captureBulkStatuses(input,[{id:'A',statusId:'today',subtasks:[{id:'child',statusId:'open'}]}]).expectedStatusIds).toEqual({A:'today',child:'open'});
  expect(()=>captureBulkStatuses(input,[])).toThrow('selección cambió');
  expect(captureBulkStatuses({ids:['A'],patch:{priority:'HIGH'}},[])).toEqual({ids:['A'],patch:{priority:'HIGH'}});
 });
});
