"use client";
import {Fragment} from 'react';
import {find} from 'linkifyjs';
import {isRichTextLink} from '@/lib/rich-text-links';

/** Link plain text without interpreting model output as HTML. */
export function LinkedText({text}:{text:string}){
 const links=find(text,'url',{defaultProtocol:'https'}).filter(link=>isRichTextLink(link.href));
 const nodes=links.map((link,index)=>{
  const before=text.slice(index?links[index-1].end:0,link.start);
  return <Fragment key={link.start}>{before}<a href={link.href} target="_blank" rel="noopener noreferrer nofollow" className="break-words text-cu-purple underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-cu-purple" onClick={e=>e.stopPropagation()}>{link.value}</a></Fragment>;
 });
 return <>{nodes}{text.slice(links.at(-1)?.end??0)}</>;
}
