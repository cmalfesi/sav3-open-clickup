"use client";
import {useState,useSyncExternalStore} from 'react';
import {useBulk} from '@/lib/hooks';
import {BulkSelection} from '@/lib/bulk-selection';

export function useBulkSelection(listId:string){
 const mutation=useBulk(listId);
 const [controller]=useState(()=>new BulkSelection(input=>mutation.mutateAsync(input)));
 const state=useSyncExternalStore(controller.subscribe,controller.getSnapshot,controller.getSnapshot);
 return {selected:new Set(state.ids),pending:state.pending,error:state.error,toggle:controller.toggle,clear:controller.clear,apply:controller.apply.bind(controller)};
}
