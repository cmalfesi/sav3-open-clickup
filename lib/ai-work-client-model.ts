import type {AiRun} from './ai-work-model';
export type AiDraftTarget={runId:string|null;reply:boolean};
/** Incoming runs must neither discard a draft nor silently redirect its instruction. */
export function keepAiDraftTarget(previous:AiDraftTarget|null,run:Pick<AiRun,'id'|'status'>|undefined,text:string):AiDraftTarget|null{
  if(!text.trim())return null;
  return previous??{runId:run?.id??null,reply:run?.status==='awaiting_input'};
}
