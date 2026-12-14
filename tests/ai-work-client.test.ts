import {describe,it,expect} from 'vitest';
import {keepAiDraftTarget} from '@/lib/ai-work-client-model';
describe('follow-up draft continuity',()=>{
 it('keeps a written follow-up on its original result when a new run arrives',()=>{const first=keepAiDraftTarget(null,{id:'r1',status:'completed'},'Review this');expect(keepAiDraftTarget(first,{id:'r2',status:'running'},'Review this with more detail')).toEqual({runId:'r1',reply:false});});
 it('preserves the clarification destination until the user clears or explicitly changes it',()=>{const first=keepAiDraftTarget(null,{id:'r1',status:'awaiting_input'},'The answer');expect(keepAiDraftTarget(first,{id:'r2',status:'completed'},'The answer is 3')).toEqual({runId:'r1',reply:true});expect(keepAiDraftTarget(first,undefined,'')).toBeNull();});
 it('binds new text to the newly selected run after a draft was cleared',()=>{const clear=keepAiDraftTarget({runId:'r1',reply:false},{id:'r2',status:'completed'},' ');expect(keepAiDraftTarget(clear,{id:'r2',status:'completed'},'New instruction')).toEqual({runId:'r2',reply:false});});
});
