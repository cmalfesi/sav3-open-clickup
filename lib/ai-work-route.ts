import { z } from 'zod';
import { AccessError, withActor, type Actor } from './access-context';
import { requireRole } from './permissions';
import { aiErrorResponse, getAiSettings, saveAiSettings, getAiWork, mutateAiWork, listAiRequests, getAiTaskContext } from './ai-work-service';

export async function aiWorkRoute(req: Request, db: D1Database, a: Actor | null): Promise<Response | null> {
  const u = new URL(req.url), taskId = /^\/api\/tasks\/([^/]+)\/ai$/.exec(u.pathname)?.[1];
  if (!taskId && !['/api/ai-work/settings', '/api/tasks/ai-requests', '/api/tasks/ai-context'].includes(u.pathname)) return null;
  try {
    if (!a) throw new AccessError(401, 'Iniciá sesión.');
    const mutation = !['GET', 'HEAD'].includes(req.method);
    if (mutation) {
      if (req.headers.get('Origin') !== u.origin && !(['native', 'token'].includes(a.kind) && !req.headers.get('Origin'))) throw new AccessError(403, 'Origen no permitido.');
      await withActor(a, () => requireRole('MEMBER'));
      if (a.tokenScope === 'read') throw new AccessError(403, 'Conexión de solo lectura.');
    }
    if (u.pathname === '/api/ai-work/settings') {
      if (req.method === 'GET') return Response.json(await getAiSettings(db, a));
      if (req.method === 'PUT') { const p = z.object({ settings: z.unknown(), revision: z.number().int().min(0) }).strict().parse(await req.json()); return Response.json(await saveAiSettings(db, a, p.settings, p.revision)); }
    } else if (u.pathname === '/api/tasks/ai-requests' && req.method === 'GET') return Response.json(await listAiRequests(db, a, { cursor: u.searchParams.get('cursor') ?? undefined, agentId: u.searchParams.get('agent_id') ?? undefined }));
    else if (u.pathname === '/api/tasks/ai-context' && req.method === 'GET') return Response.json(await getAiTaskContext(db, a, u.searchParams.get('task_id') ?? ''));
    else if (taskId) {
      if (req.method === 'GET') return Response.json(await getAiWork(db, a, decodeURIComponent(taskId)));
      if (req.method === 'POST') return Response.json(await mutateAiWork(db, a, decodeURIComponent(taskId), await req.json()));
    }
    throw new AccessError(405, 'Método no permitido.');
  } catch (e) { return aiErrorResponse(e); }
}
