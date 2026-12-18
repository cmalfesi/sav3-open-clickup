"use client";
import {SiteLink as Link} from "@/components/site-link";
import {Inbox} from 'lucide-react';
import {usePathname} from 'next/navigation';
import {useQuery} from '@tanstack/react-query';
import {apiGet} from '@/lib/api';
import {useWorkspace} from '../workspace-context';
import type {PersonalInboxPage} from '@/lib/personal-work-model';
export function InboxButton(){const path=usePathname(),{currentUser}=useWorkspace();const {data}=useQuery({queryKey:['personal-work','inbox-count',currentUser.id],queryFn:()=>apiGet<PersonalInboxPage>('/api/personal/inbox'),refetchInterval:30000});return <Link href="/inbox" aria-current={path==='/inbox'?'page':undefined} className={'flex min-h-10 w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-cu-hover-strong '+(path==='/inbox'?'bg-cu-purple-light text-cu-purple':'text-cu-text')}><Inbox className="h-4 w-4"/><span>Inbox</span>{!!data?.unread&&<span className="ml-auto rounded-full bg-cu-purple px-2 text-xs text-white">{data.unread}</span>}</Link>;}
