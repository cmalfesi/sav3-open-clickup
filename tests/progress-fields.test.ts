import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,it,expect} from 'vitest';
import {progressPercent} from '@/lib/progress-field';
import {decorateFieldValues} from '@/lib/field-runtime';
import {Access,type Actor} from '@/lib/access-context';
import {WorkspaceProvider} from '@/components/workspace-context';
import {CustomFieldControl} from '@/components/views/custom-field-control';
import type {Bootstrap} from '@/lib/hooks';
import type {CustomFieldWithOptions} from '@/lib/queries';
const actor:Actor={user:{id:'reader',name:'Reader',email:'reader@example.test',color:'#123456',avatarUrl:null},workspaceId:'w',role:'MEMBER',kind:'local',access:new Access('MEMBER',false,[],[])};
describe('imported progress fields',()=>{
 it('reads numeric and serialized ClickUp values, including zero and decimal percentages',()=>{
  for(const input of [70,'70',{current:70,percent_complete:70},'{"current":70,"percent_complete":70}'])expect(progressPercent(input)).toBe(70);
  expect(progressPercent({current:70,percent_complete:0})).toBe(0);
  expect(progressPercent('{"current":0,"percent_complete":0}')).toBe(0);
  expect(progressPercent(33.333333)).toBe(33.33);
 });
 it('uses the imported field range only when percent_complete is absent',()=>{
  expect(progressPercent({current:15},{start:10,end:20})).toBe(50);
  expect(progressPercent('{"current":15}','{"start":10,"end":20}')).toBe(50);
  expect(progressPercent({current:15,percent_complete:80},{start:10,end:20})).toBe(80);
  expect(progressPercent(15,{start:10,end:20})).toBe(15);
 });
 it('keeps empty, malformed and out-of-range data unavailable instead of inventing a percentage',()=>{
  for(const value of [null,undefined,'',true,[],{},'not JSON',-1,101,Infinity,{current:'bad'},{percent_complete:120},{current:2}]){
   if(value&&typeof value==='object'&&'current' in value&&value.current===2)expect(progressPercent(value,{start:1,end:1})).toBeNull();else expect(progressPercent(value)).toBeNull();
  }
 });
 it('normalizes progress before formulas, respects private fields, and never rewrites source values or text fields',()=>{
  const original=[{id:'v',customFieldId:'p',value:'{"current":70,"percent_complete":70}'},{id:'text',customFieldId:'text',value:'{"current":15,"percent_complete":15}'},{id:'private',customFieldId:'private',value:'{"current":99,"percent_complete":99}'}];
  const snapshot=JSON.stringify(original);
  const result=decorateFieldValues(actor,[{id:'p',type:'PROGRESS',config:{}},{id:'text',type:'TEXT',config:{}},{id:'private',type:'PROGRESS',config:{adminOnly:true}},{id:'formula',type:'FORMULA',config:{formula:'{{p}} / 2'}}],original,'task');
  expect(result.find(v=>v.customFieldId==='p')?.value).toBe(70);expect(result.find(v=>v.customFieldId==='formula')?.value).toBe(35);
  expect(result.find(v=>v.customFieldId==='text')?.value).toBe(original[1].value);expect(result.some(v=>v.customFieldId==='private')).toBe(false);expect(JSON.stringify(original)).toBe(snapshot);
 });
 it('renders a percentage and bar for editable and readonly accounts without exposing the serialized payload',()=>{
  const field={id:'p',name:'KR Confidence',type:'PROGRESS',config:{start:0,end:100},options:[]} as unknown as CustomFieldWithOptions;
  for(const role of ['MEMBER','GUEST']){
   const props={data:{currentUser:{id:'reader'},authorization:{role},workspace:{members:[]}} as unknown as Bootstrap,children:createElement(CustomFieldControl,{field,value:'{"current":70,"percent_complete":70}',onChange:()=>{}})};
   const html=renderToStaticMarkup(createElement(WorkspaceProvider,props));expect(html).toContain('70%');expect(html).toContain('aria-valuenow="70"');expect(html).not.toContain('percent_complete');if(role==='GUEST')expect(html).not.toContain('<button');
  }
 });
});
