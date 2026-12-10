"use client";
import {Avatar} from '@/components/ui/avatar';
import type {UserLite} from '@/lib/queries';

export function CreatedByCell({user}:{user:UserLite|null|undefined}){
 return user?<span className="flex min-w-0 items-center gap-2 text-[13px] text-cu-text-secondary" title={user.name}>
  <Avatar user={user} size="sm"/><span className="truncate">{user.name}</span>
 </span>:<span className="text-[13px] text-cu-text-tertiary" title="Sin creador registrado">—</span>;
}
