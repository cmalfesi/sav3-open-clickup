import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, afterAll, describe, expect, it, vi } from 'vitest';
import { PrismaD1 } from '@prisma/adapter-d1';
import { PrismaClient } from '@/lib/generated/prisma/client';
import { withActor, type Actor } from '@/lib/access-context';
vi.mock('cloudflare:workers', () => ({ env: {} }));
const holder = vi.hoisted(() => ({ db: null as D1Database | null, client: null as PrismaClient | null }));
vi.mock('@/lib/generated/prisma/internal/query_compiler_fast_bg.wasm?module', async () => ({ default: new WebAssembly.Module((await import('node:fs')).readFileSync('lib/generated/prisma/internal/query_compiler_fast_bg.wasm')) }));
vi.mock('@/lib/db', () => ({ getD1: () => holder.db!, prisma: new Proxy({}, { get: (_, key) => Reflect.get(holder.client!, key) }) }));
import { loadActor } from '@/lib/team-service';
import { getAiWork, getAiTaskContext, listAiRequests, mutateAiWork, getAiSettings, saveAiSettings } from '@/lib/ai-work-service';
import { aiWorkRoute } from '@/lib/ai-work-route';
import { callTool, POST as mcp } from '@/app/mcp/route';
const require = createRequire(import.meta.url), { Miniflare } = require(require.resolve('miniflare', { paths: [require.resolve('wrangler')] }));
let mf: InstanceType<typeof Miniflare>, web: Actor, agent: Actor, taskId: string;
const native = { 'oai-authenticated-user-id': 'owner-native', 'oai-authenticated-user-email': 'owner@example.test' };
const agentInfo = { id: 'docs-agent', name: 'Agente documentación', provider: 'Proveedor informado', model: 'Modelo informado', sessionId: 'chat-123', chatUrl: 'https://chatgpt.com/c/chat-123', delivery: 'poll', canResumeSession: true };
const command = (action: string, rest: Record<string, unknown> = {}) => ({ action, idempotency_key: randomUUID(), ...rest });
const change = (actor: Actor, body: unknown) => mutateAiWork(holder.db!, actor, taskId, body);
async function enable() { await change(web, command('configure', { enabled: true, prompt: 'Prepará un documento y dejalo para revisión.' })); }
async function claim() { const d = await getAiWork(holder.db!, agent, taskId); const result=await change(agent, command('claim', { requestId: d.requests.find(q => q.status === 'queued')!.id, expected_revision: d.revision, expected_task_updated_at:d.taskUpdatedAt, agent: agentInfo })); if(typeof result.runId!=='string')throw new Error('Missing execution ID'); return {runId:result.runId,revision:result.revision}; }
beforeAll(async () => {
  mf = new Miniflare({ modules: true, script: "export default {fetch(){return new Response('ok')}}", compatibilityDate: '2026-05-15', d1Databases: { DB: 'ai-work' } });
  holder.db = await mf.getD1Database('DB');
  for (const f of readdirSync('drizzle').filter(f => f.endsWith('.sql')).sort()) for (const sql of readFileSync('drizzle/' + f, 'utf8').split('--> statement-breakpoint')) if (sql.trim()) await holder.db!.prepare(sql).run();
  holder.client = new PrismaClient({ adapter: new PrismaD1(holder.db!) });
  await holder.client.workspace.create({ data: { id: '90132980889', name: 'Test' } });
  for (const id of ['owner', 'member']) { await holder.client.user.create({ data: { id, name: id, email: id + '@example.test', passwordHash: 'active' } }); await holder.client.workspaceMember.create({ data: { userId: id, workspaceId: '90132980889', role: id === 'owner' ? 'OWNER' : 'MEMBER' } }); await holder.db!.prepare('INSERT INTO AccountAccess(userId,enabled,scopeAll) VALUES(?,1,?)').bind(id, id === 'owner' ? 1 : 0).run(); }
  await holder.db!.prepare("INSERT INTO RestoreState(id,ownerKey,complete) VALUES('backup-2026-10-30','owner-native',1)").run();
  await holder.client.space.create({ data: { id: 's', workspaceId: '90132980889', name: 'Space' } });
  await holder.client.list.create({ data: { id: 'l', spaceId: 's', name: 'List' } });
  await holder.client.status.create({ data: { id: 'open', listId: 'l', name: 'Hoy' } });
}, 30000);
beforeEach(async () => {
  taskId = randomUUID(); await holder.client!.task.create({ data: { id: taskId, listId: 'l', statusId: 'open', name: 'Título original', description: 'Descripción original' } });
  web = { ...(await loadActor(holder.db!, new Request('https://site.test/mcp', { headers: native })))!, channel: 'web' };
  agent = { ...web, channel: 'mcp' };
});
afterAll(async () => { await holder.client?.$disconnect(); await mf?.dispose(); });
describe('Trabajo con IA: persistence and real MCP contract', () => {
  it('defaults off, persists an incomplete toggle and creates one request only after a real prompt', async () => {
    expect((await getAiWork(holder.db!, web, taskId)).enabled).toBe(false);
    await change(web, command('configure', { enabled: true, prompt: '' }));
    expect((await getAiWork(holder.db!, web, taskId)).requests).toHaveLength(0);
    await enable(); await enable(); const d = await getAiWork(holder.db!, web, taskId);
    expect(d.requests).toHaveLength(1); expect(d.reviewerId).toBe('owner'); expect(d.prompt).not.toBe(d.defaultPrompt);
    const context = await getAiTaskContext(holder.db!, agent, taskId);
    expect(Object.keys(context).slice(0, 3)).toEqual(['server_rules', 'agent_instructions', 'requests']);
    expect(context.agent_instructions.read_first).toBe(true);
    expect((await listAiRequests(holder.db!, agent)).items.some(i => i.taskId === taskId)).toBe(true);
    const rpc = await mcp(new Request('https://site.test/mcp', { method: 'POST', body: JSON.stringify({ id: 1, method: 'tools/list' }) }));
    const tools = (await rpc.json() as { result: { tools: { name: string }[] } }).result.tools;
    expect(tools.some(t => t.name === 'claim_ai_request')).toBe(true);
    const task = await withActor(agent, () => callTool('get_task', { task_id: taskId })) as { agent_instructions: { prompt: string }; name: string };
    expect(task.agent_instructions.prompt).toBe(d.prompt); expect(task.name).toBe('Título original');
  }, 15000);
  it('requires context revision and only one concurrent agent can claim, with durable replay', async () => {
    await enable(); const d = await getAiWork(holder.db!, web, taskId);
    await expect(change(agent, command('claim', { requestId: d.requests[0].id, expected_task_updated_at:d.taskUpdatedAt, agent: agentInfo }))).rejects.toMatchObject({ status: 400 });
    const c = command('claim', { requestId: d.requests[0].id, expected_revision: d.revision, expected_task_updated_at:d.taskUpdatedAt, agent: agentInfo });
    const responses = await Promise.allSettled([change(agent, c), change(agent, { ...c, idempotency_key: randomUUID() })]);
    expect(responses.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    const success = responses.find(r => r.status === 'fulfilled') as PromiseFulfilledResult<Record<string, unknown>>;
    const v = await getAiWork(holder.db!, web, taskId); expect(v.runs).toHaveLength(1); expect(v.runs[0].contextChanged).toBe(false); expect(v.runs[0].agent.ownerId).toBe('owner');
    // Replay the winning request exactly; either racing payload may have won.
    const receipt = JSON.parse((await holder.db!.prepare('SELECT document FROM AiTaskWork WHERE taskId=?').bind(taskId).first<{ document: string }>())!.document).receipts.at(-1) as { key: string };
    const winning = { ...c, idempotency_key: receipt.key.split(':').at(-1) };
    const replay = await change(agent, winning); expect(replay.replayed).toBe(true); expect(replay.runId).toBe(success.value.runId);
  }, 15000);
  it('supports question/reply, artifact, human review and a second execution on the same agent/session', async () => {
    await enable(); const run = await claim();
    await withActor(agent, () => callTool('ask_ai_question', { task_id: taskId, runId: run.runId, body: '¿Qué formato necesitás?', idempotency_key: randomUUID() }));
    expect((await getAiWork(holder.db!, web, taskId)).runs[0].status).toBe('awaiting_input');
    await change(web, command('reply', { runId: run.runId, body: 'Markdown de una página.' }));
    const replies = await change(agent, command('messages', { runId: run.runId, cursor: 0 }));
    expect((replies.messages as { kind: string }[]).some(m => m.kind === 'reply')).toBe(true);
    const file = await holder.client!.attachment.create({ data: { taskId, name: 'propuesta.md', url: '/api/files/f1', size: 30, mime: 'text/markdown', uploadedById: 'owner' } });
    const artifact = await change(agent, command('artifact', { runId: run.runId, attachmentId: file.id, name: file.name, changes: 'Primera versión.' }));
    await expect(holder.db!.prepare('DELETE FROM Attachment WHERE id=?').bind(file.id).run()).rejects.toThrow(/AI_HISTORY_ATTACHMENT/);
    const finish = command('complete', { runId: run.runId, summary: 'Documento listo.', limitations: 'Falta confirmar responsable técnico.' });
    await change(agent, finish); const notices = await holder.client!.notification.count({ where: { taskId } });
    await change(agent, finish); expect(await holder.client!.notification.count({ where: { taskId } })).toBe(notices);
    await expect(change(agent, command('review', { runId: run.runId, decision: 'approved', markCurrent: true }))).rejects.toMatchObject({ status: 403 });
    await change(web, command('review', { runId: run.runId, decision: 'approved', markCurrent: true }));
    expect((await getAiWork(holder.db!, web, taskId)).artifacts[0].currentVersionId).toBe(artifact.versionId);
    await change(web, command('request', { body: 'Separá las preguntas abiertas.', baseRunId: run.runId }));
    let d = await getAiWork(holder.db!, web, taskId); const q = d.requests.at(-1)!;
    expect(q.target?.sessionId).toBe('chat-123');
    await expect(change({ ...agent, integrationId: 'other-connection' }, command('claim', { requestId: q.id, expected_revision: d.revision, expected_task_updated_at:d.taskUpdatedAt, agent: agentInfo }))).rejects.toMatchObject({ status: 403 });
    await expect(change(agent, command('claim', { requestId: q.id, expected_revision: d.revision, expected_task_updated_at:d.taskUpdatedAt, agent: { ...agentInfo, sessionId: 'new-session' } }))).rejects.toMatchObject({ status: 409 });
    const second = await claim();
    await change(agent, command('artifact', { runId: second.runId, attachmentId: file.id, name: file.name, artifactId: artifact.artifactId, baseVersionId: artifact.versionId, changes: 'Preguntas separadas.' }));
    await change(agent, command('complete', { runId: second.runId, summary: 'Versión 2 lista.' }));
    d = await getAiWork(holder.db!, web, taskId); expect(d.artifacts[0].versions).toHaveLength(2); expect(d.artifacts[0].currentVersionId).toBe(artifact.versionId);
    const untouched = await holder.client!.task.findUniqueOrThrow({ where: { id: taskId } });
    expect(untouched).toMatchObject({ name: 'Título original', description: 'Descripción original', statusId: 'open' });
  }, 20000);
  it('blocks cross-task attachments, stale writes, unauthorized users, read-only tokens and forged review', async () => {
    await enable(); const d = await getAiWork(holder.db!, web, taskId); await claim();
    await expect(change(web, command('configure', { enabled: false, prompt: d.prompt, expected_revision: d.revision }))).rejects.toMatchObject({ status: 409 });
    const run = (await getAiWork(holder.db!, web, taskId)).runs[0];
    await expect(change(agent, command('artifact', { runId: run.id, attachmentId: 'foreign', name: 'Secret', changes: 'Bad' }))).rejects.toMatchObject({ status: 400 });
    await expect(change({ ...agent, tokenScope: 'read' }, command('progress', { runId: run.id, body: 'Bad' }))).rejects.toMatchObject({ status: 403 });
    const member = (await loadActor(holder.db!, new Request('https://site.test/mcp', { headers: { 'oai-authenticated-user-id': 'member-native', 'oai-authenticated-user-email': 'member@example.test' } })))!;
    await expect(getAiWork(holder.db!, member, taskId)).rejects.toMatchObject({ status: 403 });
    const route = await aiWorkRoute(new Request(`https://site.test/api/tasks/${taskId}/ai`), holder.db!, null); expect(route!.status).toBe(401);
    const csrf = await aiWorkRoute(new Request(`https://site.test/api/tasks/${taskId}/ai`, { method: 'POST', headers: { Origin: 'https://other.test' }, body: '{}' }), holder.db!, web); expect(csrf!.status).toBe(403);
  }, 15000);
  it('requires a fresh task-context timestamp when a human changed the task before claim',async()=>{await enable();const d=await getAiWork(holder.db!,web,taskId);await holder.client!.task.update({where:{id:taskId},data:{description:'New content',updatedAt:new Date(Date.now()+1000)}});await expect(change(agent,command('claim',{requestId:d.requests[0].id,expected_revision:d.revision,expected_task_updated_at:d.taskUpdatedAt,agent:agentInfo}))).rejects.toMatchObject({status:409});expect((await getAiWork(holder.db!,web,taskId)).runs).toHaveLength(0);await claim();const fresh=await getAiWork(holder.db!,web,taskId);expect(fresh.runs[0].contextChanged).toBe(false);expect(fresh.runs[0].context.description).toBe('New content');},15000);
  it('preserves history and prompt when disabled and rejects new writes but permits cancellation acknowledgement', async () => {
    await enable(); const run = await claim(); await change(web, command('configure', { enabled: false, prompt: 'Preservado' }));
    let d = await getAiWork(holder.db!, web, taskId); expect(d.runs[0].status).toBe('cancelled'); expect(d.prompt).toBe('Preservado');
    await expect(change(agent, command('complete', { runId: run.runId, summary: 'Late' }))).rejects.toMatchObject({ status: 409 });
    await change(agent, command('ack_cancel', { runId: run.runId }));
    await change(web, command('configure', { enabled: true, prompt: 'Preservado' }));
    d = await getAiWork(holder.db!, web, taskId); expect(d.runs[0].cancelConfirmedAt).not.toBeNull(); expect(d.requests.filter(q => q.status === 'queued')).toHaveLength(0);
  }, 15000);
  it('creates one follow-up when requesting changes and supports explicit reassign/new-session recovery', async () => {
    await enable(); const run = await claim(); await change(agent, command('complete', { runId: run.runId, summary: 'Resultado.' }));
    const review = command('review', { runId: run.runId, decision: 'changes_requested', body: 'Acortá la propuesta.' });
    await change(web, review); await change(web, review); let d = await getAiWork(holder.db!, web, taskId);
    expect(d.requests).toHaveLength(2); const q = d.requests[1];
    await change(web, command('reassign', { requestId: q.id, agentRunId: run.runId }));
    d = await getAiWork(holder.db!, web, taskId); expect(d.requests[1].target?.id).toBe(agentInfo.id); expect(d.requests[1].target?.sessionId).toBeNull();
    await change(web, command('reassign', { requestId: q.id, agentRunId: null }));
    expect((await getAiWork(holder.db!, web, taskId)).requests[1].target).toBeNull();
  }, 15000);
  it('keeps task-specific prompts when admin changes defaults and rejects secret/invalid chat links', async () => {
    await enable(); const settings = await getAiSettings(holder.db!, web);
    await saveAiSettings(holder.db!, web, { ...settings.settings, defaultPrompt: 'Nuevo predeterminado.' }, settings.revision);
    const d = await getAiWork(holder.db!, web, taskId); expect(d.defaultPrompt).toBe('Nuevo predeterminado.'); expect(d.prompt).not.toBe(d.defaultPrompt);
    const again = await getAiSettings(holder.db!, web); await saveAiSettings(holder.db!, web, again.settings, again.revision);
    await expect(change(agent, command('claim', { requestId: d.requests[0].id, expected_revision: d.revision, expected_task_updated_at:d.taskUpdatedAt, agent: { ...agentInfo, chatUrl: 'https://chatgpt.com/c/x?token=secret' } }))).rejects.toMatchObject({ status: 400 });
    await expect(saveAiSettings(holder.db!, agent, settings.settings, again.revision)).rejects.toMatchObject({ status: 403 });
    const manual = await change(web, command('manual', { agent: agentInfo, summary: 'Registrado manualmente.', attachmentIds: [] }));
    expect((await getAiWork(holder.db!, web, taskId)).runs.find(r => r.id === manual.runId)?.source).toBe('manual');
  }, 15000);
});
