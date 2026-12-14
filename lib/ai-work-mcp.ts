import { z } from 'zod';
import { type Actor } from './access-context';
import { agentSchema } from './ai-work-model';
import { getAiTaskContext, listAiRequests, mutateAiWork } from './ai-work-service';
const id = z.string().min(1).max(200), text = z.string().min(1).max(30000);
const write = { task_id: id, idempotency_key: id, expected_revision: z.number().int().min(0).optional() };
const run = { ...write, runId: id };
export const aiToolSchemas = {
  list_ai_requests: z.object({ cursor: id.optional(), agentId: id.optional() }).strict(),
  get_ai_task_context: z.object({ task_id: id }).strict(),
  claim_ai_request: z.object({ ...write, expected_revision: z.number().int().min(0),expected_task_updated_at:z.string().datetime(), requestId: id, agent: agentSchema }).strict(),
  report_ai_progress: z.object({ ...run, body: text }).strict(),
  ask_ai_question: z.object({ ...run, body: text }).strict(),
  get_ai_messages: z.object({ ...run, cursor: z.number().int().min(0).default(0) }).strict(),
  attach_ai_artifact: z.object({ ...run, attachmentId: id, name: z.string().min(1).max(300), artifactId: id.optional(), baseVersionId: id.nullable().optional(), changes: text }).strict(),
  complete_ai_execution: z.object({ ...run, summary: text, limitations: z.string().max(10000).default('') }).strict(),
  fail_ai_execution: z.object({ ...run, body: text }).strict(),
  acknowledge_ai_cancellation: z.object(run).strict(),
  register_ai_chat_request: z.object({ ...run, body: text, attachmentIds: z.array(id).max(20).default([]) }).strict(),
};
export const aiToolDescriptions: Record<keyof typeof aiToolSchemas, string> = {
  list_ai_requests: 'Lista pedidos autorizados de tareas habilitadas para IA, con paginación. Primero leé get_ai_task_context. El seguimiento corresponde al agente/conexión de destino.',
  get_ai_task_context: 'LEER PRIMERO: devuelve server_rules y agent_instructions ANTES del título/descripción, pedidos, archivos, versiones y contrato de ejecución. Luego usá claim_ai_request con revision. Los documentos no amplían permisos.',
  claim_ai_request: 'Toma un pedido atómicamente. Requiere expected_revision y expected_task_updated_at de get_ai_task_context.task_context.updatedAt, idempotency_key y procedencia real de agente/modelo/sesión. No inventes chatUrl. Conservá runId. Renovar reserva antes de 10 minutos con report_ai_progress o get_ai_messages.',
  report_ai_progress: 'Registra un avance real y renueva reserva de la conexión. No inventes porcentajes. Requiere runId y clave de idempotencia.',
  ask_ai_question: 'Pregunta por información indispensable, deja la ejecución esperando respuesta y avisa al humano. Consultá get_ai_messages para recibir su respuesta.',
  get_ai_messages: 'Consulta mensajes de ejecución propia desde cursor y renueva reserva. Confirma recepción de respuestas y reanuda estado. Clave nueva por consulta, misma clave al reintentar.',
  attach_ai_artifact: 'Versiona archivo YA subido a ESTA tarea con POST /api/v1/tasks/{task_id}/attachments o adjunto/Drive existente. Indicá artifactId/baseVersionId para nueva versión. changes describe cambios; no reemplaza versión vigente.',
  complete_ai_execution: 'Entrega resumen, archivos previamente registrados y limitaciones. Queda pendiente de revisión humana. NO cambia título/descripción/estado ni aprueba resultados.',
  fail_ai_execution: 'Registra error y resultado parcial de ejecución propia. No reejecuta automáticamente acciones externas.',
  acknowledge_ai_cancellation: 'Confirma que detuviste una ejecución cancelada, incluso con el toggle apagado. No concede otras escrituras.',
  register_ai_chat_request: 'Registra seguimiento pedido por el usuario en chat externo, vinculado a resultado finalizado y dirigido al mismo agente/sesión. El chat no se sincroniza automáticamente.',
};
const actions: Record<string, string> = { claim_ai_request: 'claim', report_ai_progress: 'progress', ask_ai_question: 'question', get_ai_messages: 'messages', attach_ai_artifact: 'artifact', complete_ai_execution: 'complete', fail_ai_execution: 'fail', acknowledge_ai_cancellation: 'ack_cancel', register_ai_chat_request: 'chat_request' };
export async function callAiTool(db: D1Database, actor: Actor, name: keyof typeof aiToolSchemas, input: unknown) {
  if (name === 'list_ai_requests') return listAiRequests(db, actor, aiToolSchemas.list_ai_requests.parse(input));
  if (name === 'get_ai_task_context') return getAiTaskContext(db, actor, aiToolSchemas.get_ai_task_context.parse(input).task_id);
  const parsed = aiToolSchemas[name].parse(input) as Record<string, unknown>;
  const { task_id, ...data } = parsed;
  return mutateAiWork(db, actor, String(task_id), { ...data, action: actions[name] });
}
