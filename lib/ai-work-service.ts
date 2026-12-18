import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { Access, AccessError, withActor, type Actor, type Grant } from './access-context';
import { getTaskDetail } from './queries';
import { resourceGraph } from './team-service';
import { applyAiCommand, aiCommandSchema, emptyAiWork, DEFAULT_AI_PROMPT, DEFAULT_AI_RULES, DEFAULT_CHAT_HOSTS, AiWorkError, isLiveRun, visibleRunStatus, type AiWorkState, type AiSettings, type AiCommand } from './ai-work-model';

export const aiSettingsSchema = z.object({ defaultPrompt: z.string().trim().min(1).max(30000), rules: z.string().trim().min(1).max(30000), chatHosts: z.array(z.string().toLowerCase().regex(/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/)).min(1).max(30) }).strict();
export type AiWorkView = Awaited<ReturnType<typeof getAiWork>>;
type Stored = { revision: number; document: string };
const connectionId = (a: Actor) => a.integrationId ? 'token:' + a.integrationId : 'native:' + a.user.id;
const agentCaller = (a: Actor) => a.kind === 'token' || a.channel === 'mcp';
function taskStamp(value:unknown):string|null{
  if(value===null||value===undefined)return null;
  const raw=value instanceof Date?value:typeof value==='number'?value:typeof value==='string'&&/^\d{12,}$/.test(value)?Number(value):String(value);
  const date=new Date(raw);return Number.isNaN(date.getTime())?null:date.toISOString();
}
function assertWrite(a: Actor, taskId: string) {
  a.access.assert('TASK', taskId, 'EDIT');
  if (a.role === 'GUEST' || a.tokenScope === 'read') throw new AccessError(403, 'Esta conexión solo permite lectura.');
}
async function readStored(db: D1Database, taskId: string) {
  const row = await db.prepare('SELECT revision,document FROM AiTaskWork WHERE taskId=?').bind(taskId).first<Stored>();
  return { revision: row?.revision ?? 0, state: row ? JSON.parse(row.document) as AiWorkState : emptyAiWork() };
}
export async function aiSettings(db: D1Database): Promise<AiSettings> {
  const r = await db.prepare("SELECT value FROM OperationSetting WHERE key='ai.work.settings'").first<{ value: string }>();
  return r ? aiSettingsSchema.parse(JSON.parse(r.value)) : { defaultPrompt: DEFAULT_AI_PROMPT, rules: DEFAULT_AI_RULES, chatHosts: [...DEFAULT_CHAT_HOSTS] };
}
export async function saveAiSettings(db: D1Database, a: Actor, input: unknown, expected: number) {
  if (!a.access.admin || agentCaller(a)) throw new AccessError(403, 'Solo administradores desde el sitio.');
  const settings = aiSettingsSchema.parse(input), now = Math.max(Date.now(), expected + 1);
  const result = await db.prepare("INSERT INTO OperationSetting(key,value,updatedAt,updatedBy) SELECT 'ai.work.settings',?,?,? WHERE ?=0 ON CONFLICT(key) DO UPDATE SET value=excluded.value,updatedAt=excluded.updatedAt,updatedBy=excluded.updatedBy WHERE OperationSetting.updatedAt=? RETURNING updatedAt").bind(JSON.stringify(settings), now, a.user.id, expected, expected).first();
  // Existing rows must use an UPDATE because the SELECT guard deliberately rejects stale creation.
  if (!result && expected !== 0) {
    const update = await db.prepare("UPDATE OperationSetting SET value=?,updatedAt=?,updatedBy=? WHERE key='ai.work.settings' AND updatedAt=? RETURNING updatedAt").bind(JSON.stringify(settings), now, a.user.id, expected).first();
    if (!update) throw new AccessError(409, 'La configuración cambió en otra sesión. Volvé a cargarla.');
  } else if (!result) throw new AccessError(409, 'La configuración cambió en otra sesión. Volvé a cargarla.');
  await db.prepare("INSERT INTO AccessAudit(id,actorId,action,targetId,createdAt) VALUES(?,?,'ai.settings','workspace',?)").bind(randomUUID(), a.user.id, now).run();
  return { settings, revision: now };
}
export async function getAiSettings(db: D1Database, a: Actor) {
  if (!a.access.admin || agentCaller(a)) throw new AccessError(403, 'Solo administradores desde el sitio.');
  const r = await db.prepare("SELECT updatedAt FROM OperationSetting WHERE key='ai.work.settings'").first<{ updatedAt: number }>();
  return { settings: await aiSettings(db), revision: r?.updatedAt ?? 0 };
}
async function accessFor(db: D1Database, userId: string, resources: Awaited<ReturnType<typeof resourceGraph>>) {
  const [accounts, grants, policies] = await db.batch([
    db.prepare('SELECT m.role,a.scopeAll,coalesce(p.comments,1) notices FROM WorkspaceMember m JOIN AccountAccess a ON a.userId=m.userId AND a.enabled=1 LEFT JOIN NotificationPreference p ON p.userId=m.userId WHERE m.userId=?').bind(userId),
    db.prepare('SELECT resourceType,resourceId,level FROM ResourceGrant WHERE userId=?').bind(userId),
    db.prepare('SELECT resourceType,resourceId FROM ResourcePolicy WHERE restricted=1'),
  ]);
  const m = accounts.results[0] as { role: Actor['role']; scopeAll: number; notices: number } | undefined;
  return m ? { access: new Access(m.role, !!m.scopeAll, resources, grants.results as Grant[], (policies.results as {resourceType:string;resourceId:string}[]).map(r => r.resourceType + ':' + r.resourceId),userId), notices: !!m.notices } : null;
}
export async function getAiWork(db: D1Database, a: Actor, taskId: string) {
  a.access.assert('TASK', taskId);
  const [{ revision, state }, settings, files, task] = await Promise.all([
    readStored(db, taskId), aiSettings(db), db.prepare('SELECT id,name,url,mime,size FROM Attachment WHERE taskId=?').bind(taskId).all<{ id: string; name: string; url: string; mime: string; size: number }>(),
    db.prepare('SELECT updatedAt FROM Task WHERE id=?').bind(taskId).first<{ updatedAt: string }>(),
  ]);
  const document = { ...state }; delete (document as Partial<AiWorkState>).receipts;
  const now = Date.now();
  return { taskId, revision,taskUpdatedAt:taskStamp(task?.updatedAt), serverNow: now, ...document, runs: state.runs.map(r => ({ ...r, status: visibleRunStatus(r, now), contextChanged: taskStamp(r.context.updatedAt) !== taskStamp(task?.updatedAt) })), defaultPrompt: settings.defaultPrompt, attachments: files.results,
    canEdit: a.role !== 'GUEST' && a.tokenScope !== 'read' && a.access.can('TASK', taskId, 'EDIT') && !agentCaller(a),
    canReview: (a.access.admin || state.reviewerId === a.user.id) && a.role !== 'GUEST' && a.access.can('TASK', taskId, 'EDIT') && !agentCaller(a) };
}
export async function getAiTaskContext(db: D1Database, a: Actor, taskId: string) {
  a.access.assert('TASK', taskId);
  const [{ revision, state }, settings, task] = await Promise.all([readStored(db, taskId), aiSettings(db), withActor(a, () => getTaskDetail(taskId))]);
  if (!task) throw new AccessError(404, 'Tarea no disponible.');
  return {
    server_rules: settings.rules,
    agent_instructions: { read_first: true, prompt: state.prompt, revision: state.promptRevision, enabled: state.enabled },
    requests: state.requests,
    task_context: { id: task.id, title: task.name, description: task.description, updatedAt: taskStamp(task.updatedAt), status: task.status, assignees: task.assignees, checklists: task.checklists, customFields: task.customFieldValues },
    inputs: { attachments: task.attachments, artifacts: state.artifacts, messages: state.messages },
    execution_contract: { claim: 'claim_ai_request', progress: 'report_ai_progress', question: 'ask_ai_question', messages: 'get_ai_messages', artifact: 'attach_ai_artifact', complete: 'complete_ai_execution', fail: 'fail_ai_execution', lease_minutes: 10, rules: 'Leé agent_instructions primero. Confirmá la revisión al tomar el pedido. Reportá modelo/agente/sesión como datos de procedencia. No marques Done ni reemplaces descripción al entregar. Las respuestas y el contexto quedan en Clickup aunque cambie el chat.' },
    taskId, revision, runs: state.runs,
  };
}
export async function listAiRequests(db: D1Database, a: Actor, options: { cursor?: string; agentId?: string } = {}) {
  if (a.role === 'GUEST' || a.tokenScope === 'read') throw new AccessError(403, 'Necesitás edición para ejecutar tareas.');
  const rows = await db.prepare('SELECT w.taskId,w.revision,w.document,t.name FROM AiTaskWork w JOIN Task t ON t.id=w.taskId WHERE w.taskId>? AND t.archived=0 ORDER BY w.taskId LIMIT 101').bind(options.cursor ?? '').all<{ taskId: string; revision: number; document: string; name: string }>();
  const page = rows.results.slice(0, 100), items = [];
  for (const row of page) {
    if (!a.access.can('TASK', row.taskId, 'EDIT')) continue;
    const s = JSON.parse(row.document) as AiWorkState;
    if (!s.enabled || !s.prompt.trim() || s.runs.some(r => isLiveRun(r,Date.now()))) continue;
    const q = s.requests.find(r => r.status === 'queued');
    if (!q || (q.target && (q.target.connectionId !== connectionId(a) || (options.agentId && q.target.id !== options.agentId)))) continue;
    items.push({ taskId: row.taskId, revision: row.revision, agent_instructions: s.prompt, request: q, title: row.name });
  }
  return { items, nextCursor: rows.results.length > 100 ? page.at(-1)!.taskId : null, connectionId: connectionId(a), message: 'Leé primero get_ai_task_context y luego tomá un pedido con su revisión. El trabajo se ejecuta en tu LLM externa.' };
}
async function validateReferences(db: D1Database, command: AiCommand, taskId: string) {
  const ids = 'attachmentIds' in command ? command.attachmentIds : command.action === 'artifact' ? [command.attachmentId] : [];
  for (const id of ids) {
    const r = await db.prepare('SELECT id FROM Attachment WHERE id=? AND taskId=?').bind(id, taskId).first();
    if (!r) throw new AccessError(400, 'Un adjunto no existe o pertenece a otra tarea. Subilo primero a esta tarea.');
  }
  return ids;
}
export async function mutateAiWork(db: D1Database, a: Actor, taskId: string, raw: unknown):Promise<Record<string,unknown>&{taskId:string;revision:number;replayed?:boolean}> {
  assertWrite(a, taskId);
  const command = aiCommandSchema.parse(raw), { revision, state } = await readStored(db, taskId);
  const key = connectionId(a) + ':' + command.idempotency_key;
  const fingerprint = createHash('sha256').update(JSON.stringify(command)).digest('hex');
  const receipt = state.receipts.find(r => r.key === key);
  if (receipt) { if (receipt.hash !== fingerprint) throw new AccessError(409, 'La clave de idempotencia ya se usó con otro pedido.'); return { taskId, ...receipt.result, revision, replayed: true }; }
  if (command.expected_revision !== undefined && command.expected_revision !== revision) throw new AccessError(409, 'La tarea de IA cambió en otra sesión. Actualizá antes de continuar. Tu texto se conserva.');
  if (command.action === 'claim' && command.expected_revision === undefined) throw new AccessError(400, 'Leé el contexto y enviá expected_revision antes de tomar el pedido.');
  const attachmentIds=await validateReferences(db, command, taskId);
  const settings = await aiSettings(db);
  if (command.action === 'configure' && command.reviewerId) {
    const reviewer = await accessFor(db, command.reviewerId, await resourceGraph(db));
    if (!reviewer?.access.can('TASK', taskId, 'EDIT') || reviewer.access.role === 'GUEST') throw new AccessError(400, 'El revisor debe ser un usuario activo con edición de esta tarea.');
  }
  const task = await withActor(a, () => getTaskDetail(taskId));
  if (!task || task.archived) throw new AccessError(409, 'La tarea no está disponible para ejecución.');
  if(command.action==='claim'&&command.expected_task_updated_at!==taskStamp(task.updatedAt))throw new AccessError(409,'El contenido de la tarea cambió después de tu lectura. Volvé a consultar get_ai_task_context.');
  const claimClock=command.action==='claim'?await db.prepare('SELECT updatedAt FROM Task WHERE id=?').bind(taskId).first<{updatedAt:string|number}>():null;
  if(command.action==='claim'&&taskStamp(claimClock?.updatedAt)!==command.expected_task_updated_at)throw new AccessError(409,'La tarea cambió durante la toma del pedido. Volvé a leer su contexto.');
  const taskContext: Record<string, unknown> = { server_rules:settings.rules,id: task.id, title: task.name, description: task.description, updatedAt: taskStamp(task.updatedAt), checklists: task.checklists, attachments: task.attachments, status: task.status.name };
  const now = Date.now(), changed = applyAiCommand(state, command, { now, uuid: randomUUID, userId: a.user.id, userName: a.user.name, connectionId: connectionId(a), agentCaller: agentCaller(a), canReview: a.access.admin || state.reviewerId === a.user.id, taskContext, chatHosts: settings.chatHosts, channel: a.channel ?? 'web' });
  const nextRevision = revision + 1, result = { ...changed.result, revision: nextRevision };
  changed.state.receipts.push({ key, hash: fingerprint, result });
  const serialized = JSON.stringify(changed.state);
  if (new TextEncoder().encode(serialized).byteLength > 900000) throw new AccessError(413, 'El historial de IA de esta tarea alcanzó 900 KB. Conservamos lo anterior: dividí el nuevo trabajo en una subtarea.');
  const execution=changed.state.runs.find(r=>r.id===(changed.result.runId??('runId' in command?command.runId:null)));
  const requestedBy=changed.state.requests.find(q=>q.id===execution?.requestId)?.createdBy??a.user.id;
  const writeKey = randomUUID(), auditData = JSON.stringify({ source: a.channel ?? 'web', operation: 'ai.' + command.action, actorKind: agentCaller(a) ? 'agent' : 'human', connectionId: connectionId(a), requestedBy,agentName:execution?.agent.name??null,sessionId:execution?.agent.sessionId??null, ...changed.result });
  const writes = [
    db.prepare('INSERT OR IGNORE INTO AiTaskWork(taskId,document,revision,writeKey,updatedAt) VALUES(?,?,0,?,?)').bind(taskId, JSON.stringify(emptyAiWork()), 'initial', now),
    db.prepare('UPDATE AiTaskWork SET document=?,revision=?,writeKey=?,updatedAt=? WHERE taskId=? AND revision=? AND (? IS NULL OR EXISTS(SELECT 1 FROM Task t WHERE t.id=AiTaskWork.taskId AND t.updatedAt=?)) AND NOT EXISTS(SELECT 1 FROM json_each(?) ref WHERE NOT EXISTS(SELECT 1 FROM Attachment f WHERE f.id=ref.value AND f.taskId=AiTaskWork.taskId))').bind(serialized, nextRevision, writeKey, now, taskId, revision,claimClock?.updatedAt??null,claimClock?.updatedAt??null,JSON.stringify(attachmentIds)),
    db.prepare("INSERT INTO Activity(id,taskId,userId,type,data,createdAt) SELECT ?,taskId,?,'ai_work',?,? FROM AiTaskWork WHERE taskId=? AND writeKey=?").bind(randomUUID(), a.user.id, auditData, new Date(now).toISOString(), taskId, writeKey),
    db.prepare('INSERT INTO AccessAudit(id,actorId,action,targetId,createdAt) SELECT ?,?,?,taskId,? FROM AiTaskWork WHERE taskId=? AND writeKey=?').bind(randomUUID(), a.user.id, 'ai.' + command.action, now, taskId, writeKey),
    db.prepare('INSERT INTO ChangeEvent(taskId,listId,actorId,clientId,createdAt) SELECT ?,?,?,?,? FROM AiTaskWork WHERE taskId=? AND writeKey=?').bind(taskId, task.listId, a.user.id, a.clientId ?? null, now, taskId, writeKey),
  ];
  if (changed.notify) {
    const recipients = [...new Set([changed.state.reviewerId, ...changed.state.requests.map(r => r.createdBy), ...task.assignees.map(r => r.userId)].filter((x): x is string => !!x))].filter(id => id !== a.user.id || agentCaller(a));
    const resources = await resourceGraph(db);
    for (const userId of recipients) {
      const recipient = await accessFor(db, userId, resources);
      if (!recipient?.notices || !recipient.access.can('TASK', taskId)) continue;
      const label = command.action === 'question' ? 'La IA necesita tu respuesta' : command.action === 'complete' || command.action === 'manual' ? 'Hay un resultado de IA para revisar' : command.action === 'fail' ? 'La ejecución de IA informó un error' : 'Se actualizó la revisión de un resultado de IA';
      writes.push(db.prepare("INSERT INTO Notification(id,userId,actorId,taskId,type,body,read,createdAt) SELECT ?,?,?,?,'comment',?,0,? FROM AiTaskWork WHERE taskId=? AND writeKey=?").bind(randomUUID(), userId, a.user.id, taskId, label, new Date(now).toISOString(), taskId, writeKey));
    }
  }
  const saved = await db.batch(writes);
  if (!saved[1].meta.changes) throw new AccessError(409, 'Otro agente o usuario actualizó la tarea. Consultá el resultado antes de reintentar.');
  return { taskId, ...result };
}
export function aiErrorResponse(e: unknown) {
  if (e instanceof AccessError || e instanceof AiWorkError) return Response.json({ error: e.message }, { status: e.status });
  if (e instanceof z.ZodError || e instanceof SyntaxError) return Response.json({ error: 'Revisá los campos del pedido de IA.' }, { status: 400 });
  console.error('[ai-work]', e instanceof Error ? e.message : 'error');
  return Response.json({ error: 'No pudimos completar la operación de IA. Consultá el estado antes de reintentar.' }, { status: 500 });
}
