"use client";
import {useState} from 'react';
import * as Popover from '@radix-ui/react-popover';
import {Columns3,Plus} from 'lucide-react';
import {availableTaskColumns,isTaskColumnVisible} from '@/lib/column-widths';
import {useColumnVisibility} from './personal-view';

type Props={view:'LIST'|'TABLE';fields:{id:string;name:string;type:string}[];compact?:boolean;onAddField?:()=>void};
export function ColumnPicker(props:Props){
 const {hidden,setHidden}=useColumnVisibility();
 return <ColumnPickerControl {...props} hidden={hidden} setHidden={setHidden}/>;
}
export function ColumnPickerControl({view,fields,compact,hidden,setHidden,onAddField}:Props&{hidden:Record<string,boolean>;setHidden:(id:string,value:boolean)=>void}){
 const [search,setSearch]=useState(''),[open,setOpen]=useState(false);
 const aliases:Record<string,string>={createdBy:'Creado por',dueDate:'Fecha límite vencimiento',aiEnabled:'Permitir ejecución con IA',aiExecution:'Estado agente play stop pausa'};
 const columns=availableTaskColumns(view,fields).filter(c=>(c.label+' '+(aliases[c.id]??'')).toLocaleLowerCase().includes(search.toLocaleLowerCase()));
 return <Popover.Root open={open} onOpenChange={value=>{setOpen(value);if(value)setSearch('');}}>
  <Popover.Trigger asChild><button type="button" aria-label="Configurar columnas" title="Configurar columnas" className="flex items-center gap-1.5 rounded px-2 py-1.5 text-[13px] text-cu-text-secondary hover:bg-cu-hover focus-visible:outline-2 focus-visible:outline-cu-purple">
   {compact?<Plus className="h-3.5 w-3.5"/>:<><Columns3 className="h-4 w-4"/><span>Columnas</span></>}
  </button></Popover.Trigger>
  <Popover.Portal><Popover.Content align="end" sideOffset={6} aria-label="Columnas de la vista" className="z-50 w-[min(300px,90vw)] rounded-lg border border-cu-border bg-cu-panel p-3 text-cu-text shadow-lg">
   <h2 className="mb-2 text-sm font-semibold">Columnas de la vista</h2>
   <input aria-label="Buscar columna" placeholder="Buscar campo…" value={search} onChange={e=>setSearch(e.target.value)} className="mb-2 w-full rounded border border-cu-border bg-cu-panel px-2 py-1.5 text-sm outline-none focus:border-cu-purple"/>
   <div className="max-h-64 overflow-y-auto">
    {columns.map(column=><label key={column.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-2 text-sm hover:bg-cu-hover">
     <input type="checkbox" checked={isTaskColumnVisible(column.id,hidden)} disabled={column.id==='name'} onChange={e=>setHidden(column.id,!e.target.checked)} className="h-4 w-4 accent-cu-purple"/>
     <span>{column.id==='createdBy'?'Created by · Creado por':column.label}</span>
    </label>)}
    {!columns.length&&<p className="p-2 text-sm text-cu-text-secondary">Sin resultados.</p>}
   </div>
   {onAddField&&<button type="button" onClick={()=>{setOpen(false);onAddField();}} className="mt-2 flex w-full items-center gap-2 border-t border-cu-border px-2 pt-3 text-sm text-cu-purple"><Plus className="h-4 w-4"/>Agregar campo personalizado</button>}
  </Popover.Content></Popover.Portal>
 </Popover.Root>;
}
