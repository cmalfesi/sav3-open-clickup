"use client";
import type {AnchorHTMLAttributes} from 'react';
import {useSiteRouter} from '@/lib/site-navigation';

// Preserve real anchors and modifier/new-tab behavior while using the mounted
// App Router directly. Vinext Link's dynamic navigation namespace is incomplete
// in this build; its prefetch/import helper must not be used for sidebar links.
export function SiteLink({href,onClick,...props}:AnchorHTMLAttributes<HTMLAnchorElement>&{href:string}){
 const router=useSiteRouter();
 return <a {...props} href={href} onClick={event=>{
  onClick?.(event);
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||props.download!=null||props.target&&props.target!=='_self')return;
  const destination=new URL(href,window.location.href);
  if(destination.origin!==window.location.origin)return;
  event.preventDefault();
  router.push(destination.pathname+destination.search+destination.hash);
 }}/>;
}
