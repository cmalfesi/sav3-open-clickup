import { describe, it, expect } from "vitest";
import {vi} from "vitest";
import {createMentionSuggestion,type MentionItem} from "@/lib/mention-suggestion";
import type {SuggestionProps} from "@tiptap/suggestion";
import { extractMentionIds } from "@/lib/mentions";

describe("extractMentionIds", () => {
  it("extracts a single mention id", () => {
    const html = '<p>hey <span class="mention" data-id="u1" data-type="mention">@Maya</span></p>';
    expect(extractMentionIds(html)).toEqual(["u1"]);
  });

  it("extracts multiple mentions", () => {
    const html =
      '<p><span class="mention" data-id="u1">@A</span> and <span class="mention" data-id="u2">@B</span></p>';
    expect(extractMentionIds(html)).toEqual(["u1", "u2"]);
  });

  it("dedupes repeated mentions of the same user", () => {
    const html =
      '<span class="mention" data-id="u1">@A</span><span class="mention" data-id="u1">@A</span>';
    expect(extractMentionIds(html)).toEqual(["u1"]);
  });

  it("ignores non-mention spans", () => {
    const html = '<span class="highlight" data-id="x1">not a mention</span>';
    expect(extractMentionIds(html)).toEqual([]);
  });

  it("returns empty for plain text / no mentions", () => {
    expect(extractMentionIds("<p>just a comment</p>")).toEqual([]);
    expect(extractMentionIds("")).toEqual([]);
  });

  it("handles attribute order variations", () => {
    const html = '<span data-id="u9" data-type="mention" class="mention">@Z</span>';
    expect(extractMentionIds(html)).toEqual(["u9"]);
  });
});


describe('mention suggestion directory',()=>{
 it('keeps every matching person available beyond the first six and filters names locally',async()=>{
  const people=Array.from({length:30},(_,i)=>({id:String(i),label:'Persona '+String(i).padStart(2,'0')}));
  const refresh=vi.fn().mockResolvedValue(people),suggestion=createMentionSuggestion(()=>[],refresh);
  const items=suggestion.items as (props:{query:string})=>Promise<MentionItem[]>;
  expect(await items({query:''})).toHaveLength(30);
  expect(await items({query:'PERSONA 29'})).toEqual([people[29]]);
  expect(refresh).toHaveBeenCalledTimes(1);
 });
 it('refreshes eligibility on the next opening rather than retaining a revoked person',async()=>{
  const refresh=vi.fn().mockResolvedValueOnce([{id:'former',label:'Former'}]).mockResolvedValueOnce([]);
  const suggestion=createMentionSuggestion(()=>[{id:'former',label:'Stale bootstrap'}],refresh);
  const items=suggestion.items as (props:{query:string})=>Promise<MentionItem[]>;
  expect(await items({query:''})).toHaveLength(1);
  suggestion.render!().onExit?.({} as SuggestionProps<MentionItem>);
  expect(await items({query:''})).toEqual([]);expect(refresh).toHaveBeenCalledTimes(2);
 });
 it('does not offer a stale bootstrap directory if eligibility lookup fails',async()=>{
  const suggestion=createMentionSuggestion(()=>[{id:'former',label:'Former'}],async()=>{throw new Error('offline');});
  const items=suggestion.items as (props:{query:string})=>Promise<MentionItem[]>;
  expect(await items({query:''})).toEqual([]);
 });
});
