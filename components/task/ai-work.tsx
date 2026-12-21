"use client";
import {LinkedText} from "@/components/ui/linked-text";
import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Sparkles, LoaderCircle, ExternalLink, Paperclip } from 'lucide-react';
import { apiGet, apiSend, mutationSource } from '@/lib/api';
import type { AiWorkView } from '@/lib/ai-work-service';
import type { AiCommand } from '@/lib/ai-work-model';
import {keepAiDraftTarget,type AiDraftTarget} from '@/lib/ai-work-client-model';
import { googleDriveUrl } from '@/lib/comment-model';
import { useWorkspace } from '@/components/workspace-context';
import { AttachmentCard } from './attachments';
import type { TaskDetail } from '@/lib/queries';
import { AiWorkHelpLink } from './ai-work-help-link';
import {AiExecutionIndicator} from './ai-execution-indicator';
import {aiExecutionSummary} from '@/lib/ai-execution-summary';

type Command = AiCommand extends infer C ? C extends AiCommand ? Omit<C, 'idempotency_key' | 'expected_revision'> : never : never;
const input = 'w-full rounded-md border border-cu-border bg-cu-panel px-3 py-2 text-sm text-cu-text focus-visible:outline-2 focus-visible:outline-cu-purple disabled:opacity-50';
const button = 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md border border-cu-border px-3 py-1.5 text-xs text-cu-text hover:bg-cu-hover disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-cu-purple';
const primary = button + ' border-transparent bg-cu-purple text-white hover:bg-cu-purple-dark';
const statusNames: Record<string, string> = { queued: 'Pendiente de entrega', paused: 'Pausado', claimed: 'Recibido por el agente', done: 'Finalizado', cancelled: 'Cancelado', running: 'En curso', awaiting_input: 'Requiere tu respuesta', completed: 'Finalizada', failed: 'Fallida', interrupted: 'Interrumpida', pending: 'Por revisar', approved: 'Aprobada', changes_requested: 'Cambios solicitados', rejected: 'Rechazada', draft: 'Borrador' };
const actionNames: Record<string, string> = { configure: 'Configuración de IA', request: 'Nuevo pedido', reply: 'Respuesta al agente', claim: 'Pedido tomado', progress: 'Avance informado', question: 'Consulta del agente', messages: 'Recepción de mensajes', artifact: 'Nueva versión de entregable', complete: 'Resultado entregado', fail: 'Error de ejecución', cancel: 'Cancelación solicitada', ack_cancel: 'Cancelación confirmada', review: 'Revisión humana', current: 'Versión vigente seleccionada', reassign: 'Pedido reasignado', manual: 'Resultado registrado manualmente', chat_request: 'Seguimiento desde chat externo' };
const date = (n: number) => new Date(n).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
const textContent = (s: string) => typeof DOMParser === 'undefined' ? s : new DOMParser().parseFromString(s, 'text/html').body.textContent ?? s;

export function useTaskAi(taskId: string) {
  const qc = useQueryClient(), lock = useRef(false), uncertain = useRef<{ intent: string; payload: AiCommand } | null>(null);
  const query = useQuery({ queryKey: ['task-ai', taskId], queryFn: ({ signal }) => apiGet<AiWorkView>(`/api/tasks/${taskId}/ai`, signal), refetchInterval: 15000 });
  const mutation = useMutation({
    retry: false,
    mutationFn: async (command: Command) => {
      const current = qc.getQueryData<AiWorkView>(['task-ai', taskId]);
      if (!current) throw new Error('Esperá a que cargue la configuración.');
      const intent = taskId+':'+JSON.stringify(command);
      const payload = uncertain.current?.intent === intent ? uncertain.current.payload : { ...command, idempotency_key: crypto.randomUUID(), expected_revision: current.revision } as AiCommand;
      uncertain.current = { intent, payload };
      try { return await apiSend(`/api/tasks/${taskId}/ai`, 'POST', payload); }
      catch (e) { if (e instanceof Error && !/conexión|confirmado|estado antes/i.test(e.message)) uncertain.current = null; throw e; }
    },
    onSuccess: () => { uncertain.current = null; },
    onSettled: async () => { await Promise.all([qc.invalidateQueries({ queryKey: ['task-ai', taskId] }), qc.invalidateQueries({ queryKey: ['task', taskId] }), qc.invalidateQueries({queryKey:['list']}), qc.invalidateQueries({ queryKey: ['notifications'] })]); },
  });
  async function send(command: Command) {
    if (lock.current) throw new Error('Hay un cambio de IA en progreso.');
    lock.current = true;
    try { return await mutation.mutateAsync(command); } finally { lock.current = false; }
  }
  return { ...query, send, busy: mutation.isPending, error: mutation.error, taskId };
}
export type AiController = ReturnType<typeof useTaskAi>;

export function AiPrompt({ controller }: { controller: AiController }) {
  if (!controller.data) return controller.isError ? <p role="alert" className="mb-3 text-sm text-cu-urgent">No pudimos cargar Trabajo con IA. <button type="button" className={button} onClick={() => void controller.refetch()}>Reintentar</button></p> : <p className="mb-3 text-xs text-cu-text-tertiary">Cargando configuración de IA…</p>;
  return <AiPromptEditor key={controller.taskId} controller={controller} data={controller.data} />;
}
function AiPromptEditor({ controller: c, data }: { controller: AiController; data: AiWorkView }) {
  const { workspace } = useWorkspace();
  const [draft, setDraft] = useState<{ text: string; baseRevision: number } | null>(null), [focused, setFocused] = useState(false), [localError, setLocalError] = useState('');
  const value = draft?.text ?? data.prompt, dirty = draft !== null && value !== data.prompt, suggestion = focused && !value;
  async function save(enabled = data.enabled, reviewerId: string | null = data.reviewerId) {
    setLocalError('');
    try { await c.send({ action: 'configure', enabled, prompt: value, reviewerId, expected_prompt_revision: draft?.baseRevision ?? data.promptRevision }); setDraft(null); }
    catch (e) { setLocalError((e as Error).message); }
  }
  return <section aria-label="Instrucciones de IA" className="mb-3 border-b border-cu-border pb-3">
    <div className="flex min-h-10 items-center justify-between gap-3 text-sm font-medium"><span className="flex items-center gap-2"><label htmlFor={`ai-enabled-${c.taskId}`} className="flex items-center gap-2"><Sparkles className="h-4 w-4 shrink-0 text-cu-purple"/>Permitir ejecución por IA</label><AiWorkHelpLink/></span><input id={`ai-enabled-${c.taskId}`} type="checkbox" role="switch" aria-label="Permitir ejecución por IA" aria-controls={`ai-prompt-${c.taskId}`} checked={data.enabled} disabled={!data.canEdit || c.busy} onChange={e => void save(e.target.checked)} className="h-4 w-4 shrink-0 accent-cu-purple"/></div>
    {data.enabled && <div className="my-2"><AiExecutionIndicator summary={aiExecutionSummary(data,data.serverNow)} details/></div>}
    {data.enabled && <div id={`ai-prompt-${c.taskId}`} className="mt-2">
      <label htmlFor={`ai-prompt-input-${c.taskId}`} className="mb-1 block text-xs font-semibold text-cu-purple">Prompt para IA · Leer primero</label>
      <div className="relative">
        <textarea id={`ai-prompt-input-${c.taskId}`} rows={4} value={value} disabled={!data.canEdit || c.busy} aria-describedby={`ai-prompt-help-${c.taskId}`} placeholder={data.defaultPrompt} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} onChange={e => setDraft({ text: e.target.value, baseRevision: draft?.baseRevision ?? data.promptRevision })} onKeyDown={e => { if (e.key === 'Tab' && !e.shiftKey && !e.nativeEvent.isComposing && suggestion) { e.preventDefault(); setDraft({ text: data.defaultPrompt, baseRevision: data.promptRevision }); } }} className={input + ' min-h-28 resize-y placeholder:text-cu-text-tertiary'} />
      </div>
      <p id={`ai-prompt-help-${c.taskId}`} className="mt-1 text-xs text-cu-text-secondary">El agente recibe estas instrucciones antes del título y la descripción. {!value ? 'Tab para aceptar la sugerencia; escribir usa tu propio prompt.' : 'Guardá el prompt para habilitar el pedido.'}</p>
      {draft && draft.baseRevision !== data.promptRevision && dirty && <p role="status" className="mt-1 text-xs text-cu-urgent">Hubo cambios remotos mientras escribías. Tu borrador se conserva; revisá el prompt guardado antes de reemplazarlo.</p>}
      {data.canEdit && <div className="mt-2 flex flex-wrap items-center gap-2">
        {!value && <button type="button" className={button} disabled={c.busy} onClick={() => setDraft({ text: data.defaultPrompt, baseRevision: data.promptRevision })}>Usar sugerencia</button>}
        {dirty && <><button type="button" className={primary} disabled={c.busy} onClick={() => void save()}>{c.busy ? 'Guardando…' : 'Guardar prompt'}</button><button type="button" className={button} disabled={c.busy} onClick={() => setDraft(null)}>Descartar borrador</button></>}
        <label className="flex items-center gap-2 text-xs text-cu-text-secondary">Revisor<select aria-label="Revisor de resultados IA" value={data.reviewerId ?? ''} disabled={c.busy} onChange={e => void save(data.enabled, e.target.value || null)} className="max-w-48 rounded border border-cu-border bg-cu-panel px-2 py-1.5 text-cu-text"><option value="">Quien habilita IA</option>{workspace.members.filter(m => m.user.loginEnabled && m.role !== 'GUEST').map(m => <option key={m.userId} value={m.userId}>{m.user.name}</option>)}</select></label>
      </div>}
      <p role="status" className="mt-2 text-xs text-cu-text-secondary">{!data.prompt.trim() ? 'Falta guardar un prompt para que un agente pueda tomar la tarea.' : 'La ejecución requiere una LLM externa conectada. Activar este permiso no inicia un modelo dentro de la app.'}</p>
    </div>}
    {(localError || c.error) && <p role="alert" className="mt-2 text-sm text-cu-urgent">{localError || c.error?.message}</p>}
  </section>;
}

export function AiWorkPanel({ controller: c }: { controller: AiController }) {
  const [tab, setTab] = useState('runs'), [selectedId, setSelectedId] = useState<string | null>(null), [manual, setManual] = useState(false);
  const d = c.data;
  if (!d || ((!d.enabled || !d.prompt.trim()) && !d.runs.length && !d.requests.length)) return null;
  const selected = d.runs.find(r => r.id === selectedId) ?? d.runs.at(-1), pending = d.requests.filter(r => ['queued', 'paused'].includes(r.status));
  return <section className="mt-6" aria-label="Trabajo con IA">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-1.5 text-sm font-semibold"><Sparkles className="h-4 w-4 text-cu-purple"/>Trabajo con IA</h3>{c.busy && <span role="status" className="flex items-center gap-1 text-xs text-cu-text-secondary"><LoaderCircle className="h-3 w-3 animate-spin motion-reduce:animate-none"/>Guardando…</span>}</div>
    {!d.enabled && <p className="mt-2 text-xs text-cu-text-secondary">IA deshabilitada. El historial se conserva.</p>}
    <div className="mt-2 flex flex-wrap gap-4 border-b border-cu-border" aria-label="Secciones de Trabajo con IA">{[['runs', 'Ejecuciones y conversación'], ['files', 'Entregables'], ['history', 'Historial']].map(([id, label]) => <button type="button" key={id} aria-pressed={tab === id} onClick={() => setTab(id)} className={`min-h-10 border-b-2 py-2 text-xs focus-visible:outline-2 focus-visible:outline-cu-purple ${tab === id ? 'border-cu-purple font-semibold text-cu-purple' : 'border-transparent text-cu-text-secondary'}`}>{label}</button>)}</div>
    {tab === 'runs' && <div className="mt-3 space-y-3">
      {pending.map(q => <div key={q.id} className="rounded-md border border-cu-border p-3 text-xs"><p className="font-semibold">{statusNames[q.status]} · {q.kind === 'initial' ? 'Pedido inicial' : 'Seguimiento'}</p><p className="mt-1 whitespace-pre-wrap break-words text-cu-text-secondary"><LinkedText text={q.prompt}/></p><p className="mt-2 text-cu-text-secondary">Destino: {q.target ? `${q.target.name} · ${q.target.sessionId ?? 'Nueva sesión autorizada'}` : 'Próximo agente autorizado que tome el pedido'}</p>{q.target?.delivery === 'manual' && <p className="mt-1 text-cu-text-secondary">Abrí el chat y pedile que continúe; las nuevas instrucciones están disponibles en esta tarea.</p>}<ChatLink url={q.target?.chatUrl ?? null}/>{d.canEdit && <div className="mt-2 flex flex-wrap gap-2"><ActionButton c={c} command={{ action: 'cancel', requestId: q.id }}>Cancelar pedido</ActionButton>{d.enabled && <><ActionButton c={c} command={{ action: 'reassign', requestId: q.id, agentRunId: null }}>Permitir otro agente</ActionButton>{q.target && <ActionButton c={c} command={{ action: 'reassign', requestId: q.id, agentRunId: q.baseRunId }}>Mismo agente, nueva sesión</ActionButton>}</>}</div>}</div>)}
      {!d.runs.length && <p className="text-sm text-cu-text-secondary">Todavía no hay ejecuciones. Un agente conectado por MCP/API puede consultar y tomar el pedido.</p>}
      {!!d.runs.length && <label className="block text-xs text-cu-text-secondary">Ejecución<select className={input + ' mt-1'} value={selected?.id ?? ''} onChange={e => setSelectedId(e.target.value)}>{[...d.runs].reverse().map(r => <option key={r.id} value={r.id}>#{r.number} · {r.agent.name} · {statusNames[r.status]}</option>)}</select></label>}
      {selected && <AiRunDetail run={selected} c={c}/>}
      {d.canEdit && <>
        <AiFollowupComposer key={c.taskId} c={c} run={selected}/>
        <button type="button" className={button} disabled={!d.enabled} aria-expanded={manual} onClick={() => setManual(v => !v)}>Registrar un resultado externo manualmente</button>
        {manual && <ManualResult c={c} onDone={() => setManual(false)}/>}
      </>}
    </div>}
    {tab === 'files' && <div className="mt-3 space-y-4">{!d.artifacts.length && <p className="text-sm text-cu-text-secondary">Todavía no hay entregables registrados.</p>}{d.artifacts.map(a => <div key={a.id}><h4 className="text-sm font-semibold">{a.name}</h4>{[...a.versions].reverse().map(v => { const file = d.attachments.find(f => f.id === v.attachmentId); return <div key={v.id} className="mt-2 rounded-md border border-cu-border p-3"><p className="mb-2 text-xs font-medium">v{v.number} · {statusNames[v.review]}{a.currentVersionId === v.id ? ' · Vigente' : ''}</p>{file ? <AttachmentCard attachment={file as TaskDetail['attachments'][number]}/> : <p className="text-xs text-cu-urgent">El adjunto no está disponible.</p>}{file?.mime==='application/vnd.google-apps.link'&&<p className="mt-2 text-xs text-cu-text-secondary">Referencia de Google Drive: el documento externo puede cambiar; esta versión registra el enlace, no una copia inmutable de su contenido.</p>}<p className="mt-2 whitespace-pre-wrap break-words text-xs text-cu-text-secondary"><LinkedText text={v.changes}/></p><p className="mt-1 text-xs text-cu-text-tertiary">{date(v.createdAt)} · Ejecución #{d.runs.find(r => r.id === v.runId)?.number}{v.baseVersionId ? ` · Basada en v${a.versions.find(x => x.id === v.baseVersionId)?.number ?? '?'}` : ''}</p>{v.reviewedBy && <p className="mt-1 text-xs text-cu-text-secondary">Revisión: {d.runs.find(r => r.id === v.runId)?.reviewedBy === v.reviewedBy ? 'Revisor autorizado' : v.reviewedBy} · {v.reviewedAt ? date(v.reviewedAt) : ''}</p>}{d.canReview && v.review === 'approved' && a.currentVersionId !== v.id && <div className="mt-2"><ActionButton c={c} command={{ action: 'current', artifactId: a.id, versionId: v.id }}>Marcar como vigente</ActionButton></div>}</div>; })}</div>)}</div>}
    {tab === 'history' && <ol className="mt-3 space-y-3">{[...d.events].reverse().map(e => <li key={e.id} className="border-l-2 border-cu-border pl-3 text-xs"><p className="font-medium">{actionNames[e.action] ?? e.action}</p><p className="text-cu-text-secondary">{e.actorName} · {e.channel} · {date(e.at)}</p><p className="break-words text-cu-text-tertiary">{e.detail}</p></li>)}</ol>}
    {c.error && <p role="alert" className="mt-2 text-sm text-cu-urgent">{c.error.message}</p>}
  </section>;
}
function ChatLink({ url }: { url: string | null }) { return url ? <a href={url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-9 items-center gap-1 text-xs text-cu-purple underline"><ExternalLink className="h-3 w-3"/>Abrir chat del agente</a> : null; }
function ActionButton({ c, command, children }: { c: AiController; command: Command; children: React.ReactNode }) { return <button type="button" disabled={c.busy} className={button} onClick={() => void c.send(command).catch(() => {})}>{children}</button>; }
function AiRunDetail({ run: r, c }: { run: AiWorkView['runs'][number]; c: AiController }) {
  const [review, setReview] = useState(''); const d = c.data!;
  const messages = d.messages.filter(m => m.runId === r.id || m.requestId === r.requestId);
  return <div className="rounded-lg border border-cu-border p-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-sm font-semibold">Ejecución #{r.number}</h4><span className="rounded bg-cu-purple-light px-2 py-1 text-xs text-cu-purple">{statusNames[r.status]}</span></div>
    <dl className="mt-3 grid grid-cols-[90px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-xs"><dt className="text-cu-text-secondary">Agente</dt><dd className="break-words">{r.agent.name} · {r.source === 'manual' ? 'Registro manual' : 'Integración autenticada'}</dd><dt className="text-cu-text-secondary">Modelo</dt><dd className="break-words">{r.agent.provider} / {r.agent.model} · informado por el ejecutor</dd><dt className="text-cu-text-secondary">Conexión</dt><dd className="break-all">{r.agent.ownerName} · {r.agent.connectionId}</dd><dt className="text-cu-text-secondary">Sesión</dt><dd className="break-all">{r.agent.sessionId ?? 'No informada'}</dd><dt className="text-cu-text-secondary">Inicio</dt><dd>{date(r.startedAt)}</dd><dt className="text-cu-text-secondary">Última señal</dt><dd>{date(r.heartbeatAt)}</dd><dt className="text-cu-text-secondary">Revisión</dt><dd>{statusNames[r.review]}</dd></dl>
    <ChatLink url={r.agent.chatUrl}/>{!r.agent.chatUrl && <p className="mt-2 text-xs text-cu-text-tertiary">Chat no disponible para esta sesión.</p>}
    {r.contextChanged && <p role="status" className="mt-2 text-xs text-cu-urgent">La tarea cambió después de iniciar esta ejecución. El resultado utiliza el contexto anterior.</p>}
    <details className="mt-3 text-xs"><summary className="min-h-8 py-1 font-medium">Instrucciones y contexto usados</summary><p className="mt-2 whitespace-pre-wrap break-words text-cu-text-secondary"><LinkedText text={r.prompt}/></p><p className="mt-1 text-cu-text-tertiary">Prompt revisión {r.promptRevision} · Base: {String(r.context.title ?? '')}</p></details>
    {!!r.summary && <div className="mt-3 border-t border-cu-border pt-3"><h4 className="text-xs font-semibold">Resultado</h4><p className="mt-1 whitespace-pre-wrap break-words text-sm"><LinkedText text={r.summary}/></p>{r.limitations && <p className="mt-2 whitespace-pre-wrap text-xs text-cu-text-secondary">Pendientes y limitaciones: <LinkedText text={r.limitations}/></p>}</div>}
    {r.status === 'cancelled' && <p className="mt-2 text-xs text-cu-text-secondary">{r.cancelConfirmedAt ? `Cancelación confirmada por el agente: ${date(r.cancelConfirmedAt)}` : 'Nuevas escrituras bloqueadas. El agente todavía no confirmó que se detuvo el proceso externo.'}</p>}
    {d.canEdit && ['running', 'awaiting_input'].includes(r.status) && <div className="mt-2"><ActionButton c={c} command={{ action: 'cancel', runId: r.id }}>Solicitar cancelación</ActionButton></div>}
    <ol aria-label="Conversación de IA" className="mt-4 space-y-3">{messages.map(m => <li key={m.id} className="border-l-2 border-cu-border pl-3"><p className="text-xs font-medium">{m.authorName} · {m.actorType === 'agent' ? 'Agente' : m.actorType === 'manual' ? 'Registro manual' : 'Persona'} <span className="font-normal text-cu-text-tertiary">· {date(m.createdAt)}</span></p><p className="mt-1 whitespace-pre-wrap break-words text-sm"><LinkedText text={m.body}/></p>{m.attachmentIds.map(id => { const f = d.attachments.find(f => f.id === id); return f ? <div key={id} className="mt-2"><AttachmentCard attachment={f as TaskDetail['attachments'][number]}/></div> : null; })}</li>)}</ol>
    {d.canReview && r.status === 'completed' && <fieldset disabled={c.busy} className="mt-4 border-t border-cu-border pt-3"><legend className="sr-only">Revisar resultado</legend><label className="block text-xs font-medium">Comentarios de revisión<textarea value={review} onChange={e => setReview(e.target.value)} rows={2} className={input + ' mt-1'} placeholder="Indicá cambios o una observación…"/></label><div className="mt-2 flex flex-wrap gap-2"><ActionButton c={c} command={{ action: 'review', runId: r.id, decision: 'approved', body: review, markCurrent: true }}>Aprobar y marcar entregables vigentes</ActionButton><button type="button" disabled={!review.trim() || !d.enabled || c.busy} className={button} onClick={() => void c.send({ action: 'review', runId: r.id, decision: 'changes_requested', body: review, markCurrent: false }).then(() => setReview('')).catch(() => {})}>Solicitar cambios a la IA</button><ActionButton c={c} command={{ action: 'review', runId: r.id, decision: 'rejected', body: review, markCurrent: false }}>Rechazar</ActionButton></div><p className="mt-2 text-xs text-cu-text-secondary">Aprobar conserva el estado actual de la tarea.</p></fieldset>}
  </div>;
}
function AiFollowupComposer({ c, run }: { c: AiController; run?: AiWorkView['runs'][number] }) {
  const [target,setTarget]=useState<AiDraftTarget|null>(null);
  const [body, setBody] = useState(''), [files, setFiles] = useState<File[]>([]), [drive, setDrive] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [progress, setProgress] = useState('');
  const uploaded = useRef(new Map<File, string>()), driveUploads = useRef(new Map<string, string>()), lock = useRef(false);
  const destination=target?c.data?.runs.find(r=>r.id===target.runId):run;
  const reply = target?.reply??run?.status === 'awaiting_input';
  async function send() {
    if (lock.current || !body.trim()) return; if(!c.data?.enabled){setError('Activá IA para enviar este borrador.');return;} lock.current = true; setBusy(true); setError('');
    try {
      const ids: string[] = [];
      for (const [index, file] of files.entries()) {
        if (!file.size || file.size > 25 * 1024 * 1024) throw new Error('Cada archivo debe tener entre 1 byte y 25 MB.');
        let id = uploaded.current.get(file);
        if (!id) { setProgress(`Subiendo ${index + 1}/${files.length}: ${file.name}`); const form = new FormData(); form.set('file', file); const response = await fetch(`/api/tasks/${c.taskId}/attachments`, { method: 'POST', headers: { 'X-SAV3-Client': mutationSource() }, body: form }); const data = await response.json() as { id: string; error?: string }; if (!response.ok) throw new Error(data.error ?? 'No pudimos adjuntar el archivo.'); id = data.id; uploaded.current.set(file, id); }
        ids.push(id);
      }
      if (drive.trim()) { const url = googleDriveUrl(drive); let id = driveUploads.current.get(url); if (!id) { const file = await apiSend<{ id: string }>(`/api/tasks/${c.taskId}/attachments`, 'POST', { drive: { url, name: 'Documento de Google Drive' } }); id = file.id; driveUploads.current.set(url, id); } ids.push(id); }
      setProgress('Guardando pedido…');
      await c.send(reply && destination ? { action: 'reply', runId: destination.id, body, attachmentIds: ids } : { action: 'request', body, baseRunId: destination?.id ?? null, attachmentIds: ids });
      setBody(''); setTarget(null); setFiles([]); setDrive(''); uploaded.current.clear(); driveUploads.current.clear();
    } catch (e) { setError((e as Error).message); } finally { lock.current = false; setBusy(false); setProgress(''); }
  }
  return <form aria-busy={busy || c.busy} className="rounded-lg border border-cu-border p-3" onSubmit={e => { e.preventDefault(); void send(); }}><label className="block text-sm font-medium">{reply ? 'Responder la consulta de la IA' : 'Responder a la IA / Pedir cambios'}<textarea value={body} disabled={busy || c.busy} onChange={e => {setBody(e.target.value);setTarget(prev=>keepAiDraftTarget(prev,run,e.target.value));}} rows={3} maxLength={30000} className={input + ' mt-2'} placeholder={reply ? 'La IA espera esta información…' : 'Escribí nuevas instrucciones para el agente…'}/></label><p className="mt-2 text-xs text-cu-text-secondary">Destino: {destination?.source === 'integration' ? `${destination.agent.name} · ${destination.agent.sessionId ?? 'Sesión no informada'}` : 'Próximo agente autorizado'}{destination?.agent.delivery === 'manual' ? '. Después de enviar, abrí el chat y pedile que continúe.' : ''}</p>{target&&target.runId!==(run?.id??null)&&<p className="mt-2 text-xs text-cu-text-secondary">Tu borrador conserva su destino original. <button type="button" disabled={busy||c.busy} className={button} onClick={()=>setTarget({runId:run?.id??null,reply:run?.status==='awaiting_input'})}>Usar ejecución seleccionada</button></p>}{!c.data?.enabled&&<p className="mt-2 text-xs text-cu-text-secondary">Borrador conservado. Activá IA para enviarlo.</p>}<label className="mt-3 flex flex-col gap-1 text-xs text-cu-text-secondary"><span className="flex items-center gap-1"><Paperclip className="h-3 w-3"/>Adjuntar archivos (hasta 10)</span><input type="file" multiple disabled={busy || c.busy} className="min-w-0 max-w-full text-xs" onChange={e => { const selected = Array.from(e.currentTarget.files ?? []); e.currentTarget.value = ''; if (selected.length > 10) { setError('Adjuntá hasta 10 archivos.'); return; } setFiles(selected); }}/></label>{files.length > 0 && <p className="mt-1 break-words text-xs text-cu-text-secondary">{files.map(f => f.name).join(', ')}</p>}<label className="mt-2 block text-xs text-cu-text-secondary">Documento de Google Drive (opcional)<input type="url" disabled={busy || c.busy} value={drive} onChange={e => setDrive(e.target.value)} className={input + ' mt-1'} placeholder="https://docs.google.com/document/d/…"/></label><div className="mt-3 flex flex-wrap items-center gap-2"><button disabled={!body.trim() || busy || c.busy || !c.data?.enabled} className={primary}>{busy || c.busy ? <><LoaderCircle className="h-3 w-3 animate-spin motion-reduce:animate-none"/>{progress || 'Guardando…'}</> : 'Enviar a la IA'}</button></div>{error && <p role="alert" className="mt-2 text-sm text-cu-urgent">{error}</p>}</form>;
}
function ManualResult({ c, onDone }: { c: AiController; onDone: () => void }) {
  const [agentName, setAgentName] = useState(''), [model, setModel] = useState(''), [url, setUrl] = useState(''), [summary, setSummary] = useState(''), [selected, setSelected] = useState<string[]>([]), [error, setError] = useState('');
  return <form className="space-y-2 rounded-lg border border-cu-border p-3" onSubmit={e => { e.preventDefault(); setError(''); void c.send({ action: 'manual', agent: { id: 'manual', name: agentName, model: model || 'No informado', provider: 'No informado', sessionId: null, chatUrl: url || null, delivery: 'manual', canResumeSession: false }, summary, limitations: 'Resultado cargado por una persona; ejecución externa no verificada automáticamente.', attachmentIds: selected }).then(onDone).catch(e => setError(e.message)); }}><p className="text-xs text-cu-text-secondary">Quedará identificado como registro manual.</p><label className="block text-xs">Agente<input required value={agentName} maxLength={100} onChange={e => setAgentName(e.target.value)} className={input}/></label><label className="block text-xs">Modelo (si lo conocés)<input value={model} maxLength={100} onChange={e => setModel(e.target.value)} className={input}/></label><label className="block text-xs">Enlace al chat (opcional)<input type="url" value={url} onChange={e => setUrl(e.target.value)} className={input}/></label><label className="block text-xs">Resultado<textarea required value={summary} maxLength={30000} onChange={e => setSummary(e.target.value)} className={input}/></label>{!!c.data?.attachments.length && <fieldset><legend className="text-xs">Adjuntos de la tarea</legend>{c.data.attachments.map(f => <label key={f.id} className="flex min-h-8 items-center gap-2 text-xs"><input type="checkbox" checked={selected.includes(f.id)} onChange={e => setSelected(prev => e.target.checked ? [...prev, f.id] : prev.filter(id => id !== f.id))}/><span className="break-words">{textContent(f.name)}</span></label>)}</fieldset>}<button disabled={c.busy || !c.data?.enabled || !agentName.trim() || !summary.trim()} className={primary}>Registrar resultado para revisión</button>{error && <p role="alert" className="text-sm text-cu-urgent">{error}</p>}</form>;
}
