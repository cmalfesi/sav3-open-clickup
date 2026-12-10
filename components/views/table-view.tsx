"use client";
import {useColumnVisibility,useGroupCollapsed} from "./personal-view";

import { useMemo, useState } from "react";
import { ChevronRight, ChevronDown, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ListData, TaskWithRelations, StatusModel, CustomFieldWithOptions } from "@/lib/queries";
import { useUpdateTask, useCreateTask, useBulk } from "@/lib/hooks";
import { useWorkspace } from "@/components/workspace-context";
import { groupTasks, type TaskGroup } from "@/lib/grouping";
import type { GroupBy } from "@/lib/view-state";
import { StatusControl } from "@/components/menus/status-control";
import { PriorityControl } from "@/components/menus/priority-control";
import { AssigneeControl } from "@/components/menus/assignee-control";
import { DueDate } from "@/components/ui/primitives";
import { openFieldManager } from "@/components/custom-fields/manager";
import { CustomFieldCell } from "@/components/views/custom-field-cell";
import { BulkBar } from "@/components/views/bulk-bar";
import {CreatedByCell} from './created-by-cell';
import {ColumnPicker} from './column-picker';
import {taskColumns,isTaskColumnVisible} from '@/lib/column-widths';
import {ResizableColumnHeader,useTaskColumnLayout} from './resizable-columns';

const PAGE_SIZE = 50;

export function TableView({
  data,
  onOpenTask,
  groupBy = "status",
  searching=false,
}: {
  data: ListData;
  onOpenTask: (id: string) => void;
  groupBy?: GroupBy;
  searching?:boolean;
}) {
  const { list, tasks } = data;
  const statuses = list.statuses;
  const {hidden}=useColumnVisibility();
  const customFields = list.customFields.filter(f=>isTaskColumnVisible(`field:${f.id}`,hidden));
  const { workspace, authorization } = useWorkspace();
  const members = useMemo(() => workspace.members.map((m) => m.user), [workspace.members]);
  const update = useUpdateTask(list.id);
  const bulk = useBulk(list.id);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const toggleSelect = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const clearSelect = () => setSelected(new Set());

  const groups = useMemo(
    () => groupTasks(tasks, groupBy, { statuses, members, fields: list.customFields }),
    [tasks, groupBy, statuses, members, list.customFields],
  );

  const columns=taskColumns('TABLE',customFields,hidden);
  const layout=useTaskColumnLayout(columns);
  const cols=layout.template;

  return (
    <div className="min-w-0 flex-1 overflow-auto">
      <div style={{width:layout.width,minWidth:'100%'}}>
        {/* header */}
        <div
          className="sticky top-0 z-30 grid h-9 items-stretch border-b border-cu-border bg-cu-bg text-[11px] font-semibold uppercase tracking-wide text-cu-text-tertiary"
          style={{ gridTemplateColumns: cols }}
        >
          {columns.map(column=>{
            const field=customFields.find(f=>column.id===`field:${f.id}`);
            return <ResizableColumnHeader key={column.id} column={column} layout={layout} className={cn('border-r border-cu-border/60 px-2',column.id==='name'&&'pl-9')}>
              {field?<button type="button" disabled={authorization.role==='GUEST'} onClick={()=>openFieldManager({location:{type:'LIST',id:list.id},fieldId:field.id})} className="block max-w-full truncate text-left hover:text-cu-purple" title={'Configurar '+field.name}>{field.name}</button>:column.label}
            </ResizableColumnHeader>;
          })}
          <Cell className="justify-center">
            <ColumnPicker view="TABLE" fields={list.customFields} compact onAddField={authorization.role==='GUEST'?undefined:()=>openFieldManager({location:{type:'LIST',id:list.id}})}/>
          </Cell>
        </div>

        {groups.map((group) => (
          <TableGroup
            key={group.id}
            group={group}
            searching={searching}
            statuses={statuses}
            firstStatusId={statuses[0]?.id}
            tasks={group.tasks}
            customFields={customFields}
            cols={cols}
            listId={list.id}
            selected={selected}
            onToggleSelect={toggleSelect}
            onOpenTask={onOpenTask}
            onUpdate={(taskId, patch) => update.mutate({ taskId, patch })}
          />
        ))}
      </div>

      {selected.size > 0 && (
        <BulkBar
          count={selected.size}
          fields={list.customFields}
          onField={(fieldId,value)=>bulk.mutate({ids:[...selected],customField:{fieldId,value}})}
          onDueDate={dueDate=>bulk.mutate({ids:[...selected],patch:{dueDate}})}
          onArchive={()=>{bulk.mutate({ids:[...selected],patch:{archived:true}});clearSelect();}}
          statuses={statuses}
          onSetStatus={(statusId) => bulk.mutate({ ids: [...selected], patch: { statusId } })}
          onSetPriority={(priority) => bulk.mutate({ ids: [...selected], patch: { priority } })}
          onSetAssignees={(assigneeIds) => bulk.mutate({ ids: [...selected], patch: { assigneeIds } })}
          onDelete={() => {
            bulk.mutate({ ids: [...selected], delete: true });
            clearSelect();
          }}
          onClear={clearSelect}
        />
      )}
    </div>
  );
}

function TableGroup({
  group,
  searching,
  statuses,
  firstStatusId,
  tasks,
  customFields,
  cols,
  listId,
  selected,
  onToggleSelect,
  onOpenTask,
  onUpdate,
}: {
  group: TaskGroup;
  searching: boolean;
  statuses: StatusModel[];
  firstStatusId: string | undefined;
  tasks: TaskWithRelations[];
  customFields: CustomFieldWithOptions[];
  cols: string;
  listId: string;
  selected: Set<string>;
  onToggleSelect: (id: string) => void;
  onOpenTask: (id: string) => void;
  onUpdate: (taskId: string, patch: Record<string, unknown>) => void;
}) {
  const {hidden:columnVisibility}=useColumnVisibility();
  const show=(id:string)=>isTaskColumnVisible(id,columnVisibility);
  const [savedCollapse, setCollapsed] = useGroupCollapsed(group.id);
  const collapsed = !searching && savedCollapse;
  const [visible, setVisible] = useState(PAGE_SIZE);
  const create = useCreateTask(listId);
  const shown = tasks.slice(0, visible);
  const hidden = tasks.length - shown.length;

  return (
    <div>
      <div className="flex items-center gap-2 bg-cu-sidebar/50 px-3 py-1.5">
        <button aria-label={(collapsed?"Expandir ":"Comprimir ")+group.label} aria-expanded={!collapsed} disabled={searching} onClick={() => setCollapsed((c) => !c)} className="text-cu-text-tertiary hover:text-cu-text">
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        <span
          className="inline-flex items-center rounded px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide"
          style={{ color: group.color, backgroundColor: `${group.color}1f` }}
        >
          {group.label}
        </span>
        <span className="text-xs font-medium text-cu-text-tertiary">{tasks.length}</span>
      </div>

      {!collapsed && (
        <>
          {shown.map((task) => {
            const isSelected = selected.has(task.id);
            return (
            <div
              key={task.id}
              className={cn(
                "group/row grid cursor-pointer items-center border-b border-cu-border/60 hover:bg-cu-hover/50",
                isSelected && "bg-cu-purple-light/40",
              )}
              style={{ gridTemplateColumns: cols }}
              onClick={() => onOpenTask(task.id)}
            >
              <Cell className="gap-2 pl-3">
                <input
                  type="checkbox"
                  checked={isSelected}
                  onClick={(e) => e.stopPropagation()}
                  onChange={() => onToggleSelect(task.id)}
                  className={cn(
                    "h-3.5 w-3.5 shrink-0 cursor-pointer accent-cu-purple",
                    !isSelected && "opacity-0 group-hover/row:opacity-100",
                  )}
                />
                <span onClick={(e) => e.stopPropagation()}>
                  <StatusControl current={task.status} statuses={statuses} onChange={(s) => onUpdate(task.id, { statusId: s })} />
                </span>
                <span title={task.name} className="min-w-0 truncate text-[13px]">{task.name}</span>
              </Cell>
              {show('status')&&<Cell onClick={(e) => e.stopPropagation()}>
                <StatusControl current={task.status} statuses={statuses} variant="badge" onChange={(s) => onUpdate(task.id, { statusId: s })} />
              </Cell>}
              {show('assignee')&&<Cell onClick={(e) => e.stopPropagation()}>
                <AssigneeControl assignees={task.assignees.map((a) => a.user)} onChange={(ids) => onUpdate(task.id, { assigneeIds: ids })} />
              </Cell>}
              {show('priority')&&<Cell onClick={(e) => e.stopPropagation()}>
                <PriorityControl value={task.priority} onChange={(p) => onUpdate(task.id, { priority: p })} />
              </Cell>}
              {show('dueDate')&&<Cell className="text-[13px] text-cu-text-secondary">
                {task.dueDate ? <DueDate date={task.dueDate} done={task.status.type === "DONE"} /> : <span className="text-cu-text-tertiary">—</span>}
              </Cell>}
              {show('startDate')&&<Cell className="text-[13px] text-cu-text-secondary">
                {task.startDate ? <DueDate date={task.startDate} /> : <span className="text-cu-text-tertiary">—</span>}
              </Cell>}
              {show('createdBy')&&<Cell><CreatedByCell user={task.createdBy}/></Cell>}
              {customFields.map((f) => (
                <Cell key={f.id} onClick={(e) => e.stopPropagation()}>
                  <CustomFieldCell field={f} values={task.customFieldValues} />
                </Cell>
              ))}
              <Cell />
            </div>
            );
          })}
          {hidden > 0 && (
            <button
              onClick={() => setVisible((v) => v + PAGE_SIZE)}
              className="flex w-full items-center gap-1.5 border-b border-cu-border/60 px-3 py-1.5 pl-9 text-[13px] font-medium text-cu-purple hover:bg-cu-hover/40"
            >
              Show {Math.min(hidden, PAGE_SIZE)} more ({hidden} hidden)
            </button>
          )}
          <button
            disabled={create.isPending}
            aria-label={create.isPending?"Creando tarea…":"Agregar tarea"}
            onClick={() =>
              create.mutate({
                listId,
                name: "New task",
                statusId: group.statusId ?? firstStatusId,
                priority: group.defaults?.priority,
                assigneeIds: group.defaults?.assigneeIds,
              })
            }
            className="flex w-full items-center gap-1.5 border-b border-cu-border/60 px-3 py-1.5 pl-9 text-[13px] text-cu-text-tertiary hover:bg-cu-hover/40"
          >
            <Plus className="h-3.5 w-3.5" /> Add Task
          </button>
        </>
      )}
    </div>
  );
}

function Cell({
  children,
  className,
  onClick,
}: {
  children?: React.ReactNode;
  className?: string;
  onClick?: (e: React.MouseEvent) => void;
}) {
  return (
    <div
      onClick={onClick}
      className={cn("flex h-9 min-w-0 items-center overflow-hidden border-r border-cu-border/60 px-2", className)}
    >
      {children}
    </div>
  );
}
