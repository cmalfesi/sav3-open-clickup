"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {useState} from "react";
import {CustomFieldControl} from "./custom-field-control";
import { X, Trash2, Flag } from "lucide-react";
import type { StatusModel, CustomFieldWithOptions, UserLite } from "@/lib/queries";
import { Priority } from "@/lib/enums";
import { PRIORITY_ORDER, PRIORITY_CONFIG } from "@/lib/constants";
import { PriorityFlag } from "@/components/ui/primitives";
import { StatusCircle } from "@/components/menus/status-control";
import { Avatar } from "@/components/ui/avatar";
import { useWorkspace } from "@/components/workspace-context";

export function BulkBar({
  count,
  pending=false,error="",
  statuses,
  onSetStatus,
  onSetPriority,
  onSetAssignees,
  onDelete,
  onClear, fields = [], onField, onArchive, onDueDate,
}: {
  fields?: CustomFieldWithOptions[]; onField?: (fieldId:string,value:unknown)=>void; onArchive?:()=>void; onDueDate?:(value:string|null)=>void;
  count: number;
  pending?:boolean;error?:string;
  statuses: StatusModel[];
  onSetStatus: (statusId: string) => void;
  onSetPriority: (p: Priority | null) => void;
  onSetAssignees: (ids: string[]) => void;
  onDelete: () => void;
  onClear: () => void;
}) {
  const [fieldId,setFieldId]=useState(''),[value,setValue]=useState<unknown>(null);
  const { workspace } = useWorkspace();
  const members = workspace.members.map((m) => m.user);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-40 flex justify-center">
      <div role="group" aria-label="Acciones de las tareas seleccionadas" aria-busy={pending}>
      {pending&&<p role="status" className="mb-2 rounded bg-cu-panel px-3 py-2 text-sm text-cu-text shadow">Guardando cambios en {count} tareas…</p>}
      {error&&<p role="alert" className="mb-2 max-w-[90vw] rounded bg-cu-panel px-3 py-2 text-sm text-cu-urgent shadow">{error}</p>}
      <fieldset disabled={pending} className="pointer-events-auto flex max-w-[96vw] flex-wrap items-center gap-1 rounded-xl border border-black/20 bg-[#23262f] px-2 py-1.5 text-white shadow-2xl">
        <span className="flex items-center gap-1.5 px-2 text-[13px] font-medium">
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-cu-purple px-1.5 text-[11px] font-bold">
            {count}
          </span>
          selected
        </span>
        <span className="mx-1 h-5 w-px bg-white/20" />

        <BarMenu label="Status">
          {statuses.map((s) => (
            <Item key={s.id} onSelect={() => onSetStatus(s.id)}>
              <StatusCircle status={s} size={14} />
              <span className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: s.color }}>{s.name}</span>
            </Item>
          ))}
        </BarMenu>

        <BarMenu label="Priority">
          {PRIORITY_ORDER.map((p) => (
            <Item key={p} onSelect={() => onSetPriority(p)}>
              <PriorityFlag priority={p} /> {PRIORITY_CONFIG[p].label}
            </Item>
          ))}
          <div className="my-1 h-px bg-cu-border" />
          <Item onSelect={() => onSetPriority(null)}>
            <X className="h-3.5 w-3.5" /> Clear
          </Item>
        </BarMenu>

        <BarMenu label="Assign">
          <AssignPicker members={members} onApply={onSetAssignees} />
        </BarMenu>

        {onField && fields.length>0 && <BarMenu label="Campos"><div className="space-y-2 p-2"><select aria-label="Campo a editar en lote" className="w-full rounded border border-cu-border bg-cu-panel p-1 text-xs" value={fieldId} onChange={e=>{setFieldId(e.target.value);setValue(null)}}><option value="">Elegir campo</option>{fields.filter(f=>f.type!=='FORMULA').map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select>{fields.find(f=>f.id===fieldId)&&<CustomFieldControl field={fields.find(f=>f.id===fieldId)!} value={value} onChange={setValue}/>}<button className="rounded bg-cu-purple px-2 py-1 text-xs text-white disabled:opacity-50" disabled={!fieldId} onClick={()=>onField(fieldId,value)}>Aplicar a {count} tareas</button></div></BarMenu>}
        {onDueDate&&<BarMenu label="Fecha"><label className="block p-2 text-xs">Vencimiento<input type="date" className="mt-1 w-full rounded border border-cu-border bg-cu-panel p-2" onChange={e=>onDueDate(e.target.value?new Date(e.target.value+'T12:00:00').toISOString():null)}/></label></BarMenu>}
        {onArchive&&<button className="px-2 text-xs" onClick={onArchive}>Archivar</button>}
        <button
          onClick={onDelete}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] hover:bg-white/10"
        >
          <Trash2 className="h-4 w-4" /> Delete
        </button>

        <span className="mx-1 h-5 w-px bg-white/20" />
        <button onClick={onClear} className="rounded-lg p-1.5 hover:bg-white/10" title="Clear selection">
          <X className="h-4 w-4" />
        </button>
      </fieldset>
      </div>
    </div>
  );
}

function BarMenu({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] hover:bg-white/10">
          {label === "Priority" ? <Flag className="h-4 w-4" /> : null}
          {label}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side="top"
          sideOffset={8}
          className="z-50 max-h-[300px] min-w-[200px] overflow-y-auto rounded-lg border border-cu-border bg-cu-panel p-1 text-cu-text shadow-lg"
        >
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function Item({ children, onSelect }: { children: React.ReactNode; onSelect: () => void }) {
  return (
    <DropdownMenu.Item
      onSelect={onSelect}
      className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-[13px] outline-none hover:bg-cu-hover focus:bg-cu-hover"
    >
      {children}
    </DropdownMenu.Item>
  );
}

function AssignPicker({
  members,
  onApply,
}: {
  members: UserLite[];
  onApply: (ids: string[]) => void;
}) {
  return (
    <>
      <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-cu-text-tertiary">
        Set assignee
      </div>
      {members.map((u) => (
        <DropdownMenu.Item
          key={u.id}
          onSelect={() => onApply([u.id])}
          className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-[13px] outline-none hover:bg-cu-hover focus:bg-cu-hover"
        >
          <Avatar user={u} size="sm" /> {u.name}{u.loginEnabled===false&&<span className="ml-auto text-[11px] text-cu-text-tertiary">Sin acceso</span>}
        </DropdownMenu.Item>
      ))}
      <div className="my-1 h-px bg-cu-border" />
      <DropdownMenu.Item
        onSelect={() => onApply([])}
        className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-[13px] text-cu-text-secondary outline-none hover:bg-cu-hover"
      >
        <X className="h-3.5 w-3.5" /> Unassign all
      </DropdownMenu.Item>
    </>
  );
}
