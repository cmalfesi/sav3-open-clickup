import {detachPushDevice} from './push-service';
import {SESSION_IDLE_SECONDS,cookieToken,sessionCookie} from "./session-policy";
export {cookieName,sessionCookie} from "./session-policy";
import {nextUserColor} from "./user-colors";
import {sendTransactionalMail,type MailEnvironment} from "./mail-service";
import { dashboardRoute } from "./dashboard-service";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { Access, AccessError, type Actor, type Grant, type Resource, type Role } from "./access-context";
import { hashPassword, verifyPassword } from "./password";
const WORKSPACE = "90132980889";
export const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const token = () => randomBytes(32).toString("hex");
const userColumns = "u.id,u.email,u.name,u.color,u.avatarUrl";
type User = Actor["user"];
async function rows<T>(db: D1Database, sql: string, ...args: (string | number)[]) { return (await db.prepare(sql).bind(...args).all<T>()).results; }
function graphStatements(db: D1Database) {
    return [
        db.prepare('SELECT s.id,s.name,p.userId personalUserId FROM Space s LEFT JOIN PersonalSpace p ON p.spaceId=s.id'),
        db.prepare('SELECT l.id,l.name,l.spaceId,p.userId personalUserId FROM List l LEFT JOIN PersonalSpace p ON p.spaceId=l.spaceId'),
        db.prepare("SELECT t.id,t.name,t.listId,t.parentId,p.userId personalUserId FROM Task t JOIN List l ON l.id=t.listId LEFT JOIN PersonalSpace p ON p.spaceId=l.spaceId WHERE NOT EXISTS(SELECT 1 FROM TrashEntity e WHERE e.kind='TASK' AND e.entityId=t.id)"),
        db.prepare("SELECT id,name FROM Dashboard WHERE NOT EXISTS(SELECT 1 FROM TrashEntity e WHERE e.kind='DASHBOARD' AND e.entityId=Dashboard.id)"),
    ];
}
function graphFromResults(results: D1Result[]): Resource[] {
    const spaces = results[0].results as {id:string;name:string}[];
    const lists = results[1].results as {id:string;name:string;spaceId:string}[];
    const tasks = results[2].results as {id:string;name:string;listId:string;parentId:string|null}[];
    const dashboards = results[3].results as {id:string;name:string}[];
    return [...spaces.map(r=>({...r,type:"SPACE" as const})),
        ...lists.map(r=>({...r,type:"LIST" as const,parentId:r.spaceId,parentType:"SPACE" as const})),
        ...tasks.map(r=>({...r,type:"TASK" as const,parentId:r.parentId??r.listId,parentType:r.parentId?"TASK" as const:"LIST" as const})),
        ...dashboards.map(r=>({...r,type:"DASHBOARD" as const}))];
}
export async function resourceGraph(db: D1Database): Promise<Resource[]> {
    return graphFromResults(await db.batch(graphStatements(db)));
}
export async function loadActor(db: D1Database, req: Request): Promise<Actor | null> {
    let user: User | null = null, role: Role = "GUEST", scopeAll = false, kind: Actor["kind"] = "native", sessionId: string | undefined;
    let tokenScope: Actor["tokenScope"], integrationId: string | undefined;
    const authorization = req.headers.get("Authorization");
    if(authorization) {
        const path=new URL(req.url).pathname;
        if(!(path==='/mcp'||path==='/api/integrations/mcp'||/^\/api\/(tasks|comments|lists|search|custom-fields|views|reminders|historical|workflows|dashboards)(\/|$)/.test(path)))return null;
        const bearer = /^Bearer (sav3_[a-f0-9]{64})$/.exec(authorization)?.[1];
        if(!bearer)return null;
        const linked=await db.prepare(`SELECT ${userColumns},m.role,a.scopeAll,t.scope,t.id integrationId FROM IntegrationToken t JOIN User u ON u.id=t.userId JOIN AccountAccess a ON a.userId=u.id AND a.enabled=1 JOIN WorkspaceMember m ON m.userId=u.id AND m.workspaceId=? WHERE t.tokenHash=? AND t.revoked=0 AND t.expiresAt>?`).bind(WORKSPACE,digest(bearer),Date.now()).first<User & {role:Role;scopeAll:number;scope:"read"|"write";integrationId:string}>();
        if(!linked)return null;
        user=linked;role=linked.role;scopeAll=!!linked.scopeAll;kind="token";tokenScope=linked.scope;integrationId=linked.integrationId;
    }
    const raw = !user ? cookieToken(req) : undefined;
    if (raw && /^[a-f0-9]{64}$/.test(raw)) {
        sessionId = digest(raw);
        const local = await db.prepare(`SELECT ${userColumns},m.role,a.scopeAll FROM Session s JOIN User u ON u.id=s.userId JOIN AccountAccess a ON a.userId=u.id JOIN WorkspaceMember m ON m.userId=u.id AND m.workspaceId=? WHERE s.id=? AND s.expiresAt>? AND a.enabled=1`).bind(WORKSPACE, sessionId, new Date().toISOString()).first<User & {
            role: Role;
            scopeAll: number;
        }>();
        if (local) {
            user = local;
            role = local.role;
            scopeAll = !!local.scopeAll;
            kind = "local";
        }
    }
    if (!user) {
        const id = req.headers.get("oai-authenticated-user-id"), email = req.headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
        if (!id || !email)
            return null;
        const state = await db.prepare('SELECT ownerKey,complete FROM RestoreState WHERE id=?').bind('backup-2026-10-30').first<{
            ownerKey: string;
            complete: number;
        }>();
        if (!state?.complete)return null;
        if(state.ownerKey!==id) {
            const linked=await db.prepare(`SELECT ${userColumns},m.role,a.scopeAll FROM User u JOIN AccountAccess a ON a.userId=u.id AND a.enabled=1 JOIN WorkspaceMember m ON m.userId=u.id AND m.workspaceId=? WHERE lower(u.email)=? AND u.passwordHash IS NOT NULL`).bind(WORKSPACE,email).first<User & {role:Role;scopeAll:number}>();
            if(!linked || linked.role==="OWNER")return null;
            user=linked;role=linked.role;scopeAll=!!linked.scopeAll;
        }
        if(!user) {
        // The existing Site owner is the only native identity that can bootstrap.
        user = await db.prepare(`SELECT ${userColumns},a.enabled,a.scopeAll FROM User u JOIN WorkspaceMember m ON m.userId=u.id LEFT JOIN AccountAccess a ON a.userId=u.id WHERE m.workspaceId=? AND m.role='OWNER' AND lower(u.email)=?`).bind(WORKSPACE, email).first<User & {enabled:number|null;scopeAll:number|null}>();
        if (!user) {
            const userId = "site_" + id;
            await db.batch([
                db.prepare('INSERT OR IGNORE INTO User (id,email,name,color) VALUES (?,?,?,?)').bind(userId, email, email, await nextUserColor(db)),
                db.prepare("INSERT INTO WorkspaceMember (id,workspaceId,userId,role) VALUES (?,?,(SELECT id FROM User WHERE lower(email)=?),'OWNER') ON CONFLICT(workspaceId,userId) DO UPDATE SET role='OWNER'").bind(randomUUID(), WORKSPACE, email)
            ]);
            user = await db.prepare(`SELECT ${userColumns} FROM User u WHERE lower(email)=?`).bind(email).first<User>();
        }
        role = "OWNER";
        scopeAll = true;
        sessionId = undefined;
        if ((user as User & {enabled?:number;scopeAll?:number}).enabled !== 1 || (user as User & {scopeAll?:number}).scopeAll !== 1) await db.prepare('INSERT INTO AccountAccess (userId,enabled,scopeAll) VALUES (?,1,1) ON CONFLICT(userId) DO UPDATE SET enabled=1,scopeAll=1').bind(user!.id).run();
        }
    }
    // Fresh authorization snapshot in one round trip; never cache grants across requests.
    const accessRows = await db.batch([...graphStatements(db),
        db.prepare('SELECT resourceType,resourceId,level FROM ResourceGrant WHERE userId=? ORDER BY resourceType,resourceId').bind(user!.id),
        db.prepare('SELECT resourceType,resourceId FROM ResourcePolicy WHERE restricted=1 ORDER BY resourceType,resourceId'),
        db.prepare("SELECT id,json_extract(CASE WHEN json_valid(config) THEN config ELSE '{}' END,'$.adminOnly') adminOnly,json_extract(CASE WHEN json_valid(config) THEN config ELSE '{}' END,'$.readerIds') readers,json_extract(CASE WHEN json_valid(config) THEN config ELSE '{}' END,'$.editorIds') editors FROM CustomField ORDER BY id"),
    ]);
    const resources = graphFromResults(accessRows);
    const grants = accessRows[4].results as Grant[];
    const policies = accessRows[5].results as {resourceType:string;resourceId:string}[];
    const safeUser = { id: user!.id, email: user!.email, name: user!.name, color: user!.color, avatarUrl: user!.avatarUrl };
    const clientId = req.headers.get("x-sav3-client") ?? "";
    return { permissionRevision:digest(JSON.stringify({role,scopeAll,grants,policies,profile:safeUser,fields:accessRows[6].results})), integrationId, tokenScope, clientId: /^[a-f0-9-]{36}$/i.test(clientId) ? clientId : undefined, user: safeUser, role, workspaceId: WORKSPACE, kind, sessionId, access: new Access(role, scopeAll, resources, grants, policies.map(p => `${p.resourceType}:${p.resourceId}`),safeUser.id) };
}
async function audit(db: D1Database, a: Actor, action: string, target: string) { await db.prepare('INSERT INTO AccessAudit (id,actorId,action,targetId,createdAt) VALUES (?,?,?,?,?)').bind(randomUUID(), a.user.id, action, target, Date.now()).run(); }
export async function throttle(db: D1Database, key: string, limit = 12) {
    const now = Date.now();
    const row = await db.prepare('INSERT INTO AuthThrottle (key,count,resetAt) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN resetAt<? THEN 1 ELSE count+1 END,resetAt=CASE WHEN resetAt<? THEN ? ELSE resetAt END RETURNING count').bind(digest(key), now + 900000, now, now, now + 900000).first<{
        count: number;
    }>();
    if ((row?.count ?? 100) > limit)
        throw new AccessError(429, "Demasiados intentos. Volvé a probar en 15 minutos.");
}
const nameSchema = z.string().trim().min(1, "Ingresá nombre y apellido.").max(80);
const passwordSchema = z.string().min(12, "La contraseña debe tener al menos 12 caracteres.").max(128);
const grantSchema = z.object({ resourceType: z.enum(["SPACE", "LIST", "TASK", "DASHBOARD"]), resourceId: z.string().min(1), level: z.enum(["NONE", "VIEW", "COMMENT", "EDIT"]) });
const accessSchema = z.object({ role: z.enum(["ADMIN", "MEMBER", "GUEST"]), scopeAll: z.boolean(), grants: z.array(grantSchema).max(200) });
function validate<T>(schema: z.ZodType<T>, value: unknown): T { const result = schema.safeParse(value); if (!result.success)
    throw new AccessError(400, result.error.issues.map(i => i.message).join(" ")); return result.data; }
function manage(a: Actor) { if (!a.access.admin)
    throw new AccessError(403, "Solo administradores y propietario pueden gestionar usuarios."); }
function validateAccess(a: Actor, data: z.infer<typeof accessSchema>) {
    if (data.role === "ADMIN" && a.role !== "OWNER")
        throw new AccessError(403, "Solo el propietario puede designar administradores.");
    const seen = new Set<string>();
    for (const g of data.grants) {
        const k = g.resourceType + ":" + g.resourceId;
        if (seen.has(k) || !a.access.resources(g.resourceType).some(r => r.id === g.resourceId))
            throw new AccessError(400, "Recurso inexistente o permiso duplicado.");
        seen.add(k);
    }
}
export async function newSession(db: D1Database, req: Request, userId: string) {
    const raw = token();
    await db.prepare('INSERT INTO Session (id,userId,expiresAt) VALUES (?,?,?)').bind(digest(raw), userId, new Date(Date.now() + SESSION_IDLE_SECONDS * 1000).toISOString()).run();
    return Response.json({ ok: true }, { headers: { "Set-Cookie": sessionCookie(req, raw) } });
}
const publicEndpoints = new Set(["/api/auth/login", "/api/auth/invitation", "/api/auth/activate"]);
export const isPublicAuth = (path: string) => publicEndpoints.has(path);
export async function teamRoute(req: Request, db: D1Database, a: Actor | null, mailEnv:MailEnvironment={}): Promise<Response | null> {
    const path = new URL(req.url).pathname;
    if(path==='/api/dashboards')return dashboardRoute(req,db,a);
    if (!isPublicAuth(path) && !path.startsWith('/api/team') && path !== '/api/auth/logout' && path !== '/api/account/password' && path !== '/api/dashboards')
        return null;
    try {
        if (req.method !== "GET" && req.method !== "HEAD") {
            const origin = req.headers.get("Origin");
            if (origin !== new URL(req.url).origin && !(a?.kind === "native" && !origin && !isPublicAuth(path)))
                throw new AccessError(403, "Origen de la solicitud no permitido.");
            if (Number(req.headers.get('Content-Length') ?? 0) > 100000)
                throw new AccessError(413, "Solicitud demasiado grande.");
        }
        const body = req.method === "GET" ? {} : await req.json().catch(() => { throw new AccessError(400, "Solicitud inválida."); });
        if (isPublicAuth(path)) {
            if (req.method !== "POST")
                throw new AccessError(405, "Método no permitido.");
            const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown';
            await throttle(db, 'ip:' + ip, 60);
            if (path === '/api/auth/login') {
                const { email, password } = validate(z.object({ email: z.string().email().max(254), password: z.string().max(128) }), body);
                await throttle(db, 'email:' + email.trim().toLowerCase());
                const user = await db.prepare('SELECT u.id,u.passwordHash FROM User u JOIN AccountAccess a ON a.userId=u.id AND a.enabled=1 JOIN WorkspaceMember m ON m.userId=u.id AND m.workspaceId=? WHERE lower(u.email)=?').bind(WORKSPACE, email.trim().toLowerCase()).first<{
                    id: string;
                    passwordHash: string | null;
                }>();
                // Equal work for unknown and disabled accounts.
                const fallback = "00000000000000000000000000000000:" + "00".repeat(64);
                const ok = verifyPassword(password, user?.passwordHash ?? fallback);
                if (!user || !ok)
                    throw new AccessError(401, "Email o contraseña incorrectos.");
                return newSession(db, req, user.id);
            }
            const data = validate(z.object({ token: z.string().regex(/^[a-f0-9]{64}$/), password: passwordSchema.optional(), name: z.string().trim().min(1).max(80).optional() }), body);
            const invite = await db.prepare('SELECT * FROM Invitation WHERE tokenHash=? AND revoked=0 AND accepted IS NULL AND expiresAt>?').bind(digest(data.token), Date.now()).first<{
                id: string;
                userId: string;
                email: string;
                role: Role;
                scopeAll: number;
                grants: string;
            }>();
            if (!invite)
                throw new AccessError(410, "La invitación venció, fue revocada o ya se utilizó. Pedile una nueva al administrador.");
            if (path === '/api/auth/invitation')
                return Response.json({ email: invite.email });
            if (!data.password || !data.name)
                throw new AccessError(400, "Completá tu nombre y elegí tu contraseña.");
            const hash = hashPassword(data.password), nonce = token(), sid = token();
            const condition = 'EXISTS(SELECT 1 FROM Invitation WHERE id=? AND accepted=?)';
            const writes = [
                db.prepare('UPDATE Invitation SET accepted=? WHERE id=? AND accepted IS NULL AND revoked=0 AND expiresAt>?').bind(nonce, invite.id, Date.now()),
                db.prepare(`UPDATE User SET passwordHash=?,name=? WHERE id=? AND ${condition}`).bind(hash, data.name, invite.userId, invite.id, nonce),
                db.prepare(`INSERT INTO WorkspaceMember (id,workspaceId,userId,role) SELECT ?,?,?,? WHERE ${condition} ON CONFLICT(workspaceId,userId) DO UPDATE SET role=excluded.role`).bind(randomUUID(), WORKSPACE, invite.userId, invite.role, invite.id, nonce),
                db.prepare(`INSERT INTO AccountAccess (userId,enabled,scopeAll) SELECT ?,1,? WHERE ${condition} ON CONFLICT(userId) DO UPDATE SET enabled=1,scopeAll=excluded.scopeAll`).bind(invite.userId, invite.scopeAll, invite.id, nonce),
                db.prepare(`DELETE FROM ResourceGrant WHERE userId=? AND ${condition}`).bind(invite.userId, invite.id, nonce),
                db.prepare(`DELETE FROM Session WHERE userId=? AND ${condition}`).bind(invite.userId, invite.id, nonce),
            ];
            for (const g of JSON.parse(invite.grants) as Grant[])
                writes.push(db.prepare(`INSERT INTO ResourceGrant (userId,resourceType,resourceId,level) SELECT ?,?,?,? WHERE ${condition}`).bind(invite.userId, g.resourceType, g.resourceId, g.level, invite.id, nonce));
            writes.push(db.prepare(`INSERT INTO Session (id,userId,expiresAt) SELECT ?,?,? WHERE ${condition}`).bind(digest(sid), invite.userId, new Date(Date.now() + SESSION_IDLE_SECONDS * 1000).toISOString(), invite.id, nonce));
            const result = await db.batch(writes);
            if (!result[0].meta.changes)
                throw new AccessError(410, "Esta invitación ya no está disponible.");
            return Response.json({ ok: true }, { headers: { 'Set-Cookie': sessionCookie(req, sid) } });
        }
        if (!a)
            throw new AccessError(401, "Iniciá sesión.");
        if (path === '/api/auth/logout') {
            if (req.method !== "POST")
                throw new AccessError(405, "Método no permitido.");
            await detachPushDevice(db,req,a.user.id);
            if (a.sessionId)
                await db.prepare('DELETE FROM Session WHERE id=?').bind(a.sessionId).run();
            return Response.json({ ok: true, redirectTo: a.kind === 'native' ? '/signout-with-chatgpt?return_to=%2Flogin' : '/login' }, { headers: { 'Set-Cookie': sessionCookie(req, '', 0) } });
        }
        if (path === '/api/account/password') {
            if (req.method !== "POST")
                throw new AccessError(405, "Método no permitido.");
            const data = validate(z.object({ password: passwordSchema, currentPassword: z.string().max(128).optional() }), body);
            const current = await db.prepare('SELECT passwordHash FROM User WHERE id=?').bind(a.user.id).first<{
                passwordHash: string | null;
            }>();
            if (current?.passwordHash && !verifyPassword(data.currentPassword ?? '', current.passwordHash))
                throw new AccessError(400, "La contraseña actual no coincide.");
            await db.batch([db.prepare('UPDATE User SET passwordHash=? WHERE id=?').bind(hashPassword(data.password), a.user.id), db.prepare('DELETE FROM Session WHERE userId=?').bind(a.user.id)]);
            return newSession(db, req, a.user.id);
        }
        if (path === '/api/team/me')
            return Response.json({ role: a.role, admin: a.access.admin, kind: a.kind });
        manage(a);
        if (path === '/api/team' && req.method === 'GET') {
            const [users, invitations, grants, policies] = await Promise.all([
                rows(db, `SELECT ${userColumns},m.role,coalesce(a.enabled,0) enabled,coalesce(a.scopeAll,0) scopeAll FROM User u LEFT JOIN WorkspaceMember m ON m.userId=u.id AND m.workspaceId=? LEFT JOIN AccountAccess a ON a.userId=u.id ORDER BY u.name`, WORKSPACE),
                rows(db, 'SELECT id,email,role,expiresAt,revoked,accepted IS NOT NULL accepted FROM Invitation ORDER BY createdAt DESC'), rows(db, 'SELECT * FROM ResourceGrant'), rows(db, 'SELECT * FROM ResourcePolicy')
            ]);
            return Response.json({ role: a.role, currentUserId: a.user.id, users, invitations, grants, policies, resources: await resourceGraph(db), now: Date.now() });
        }
        if (path === '/api/team/users/reset-password') {
            if(req.method!=='POST')throw new AccessError(405,'Solo POST.');
            if(a.role!=='OWNER'||a.kind==='token')throw new AccessError(403,'Solo el propietario/superadmin puede generar contraseñas.');
            const {userId}=validate(z.object({userId:z.string().min(1).max(200)}),body);
            const target=await db.prepare('SELECT u.id FROM User u JOIN WorkspaceMember m ON m.userId=u.id AND m.workspaceId=? JOIN AccountAccess x ON x.userId=u.id AND x.enabled=1 WHERE u.id=?').bind(WORKSPACE,userId).first();
            if(!target)throw new AccessError(404,'La cuenta no está activa en este espacio. Usá una invitación para habilitarla.');
            await throttle(db,'admin-password:'+a.user.id,20);
            const password=randomBytes(18).toString('base64url'),now=Date.now();
            await db.batch([
                db.prepare('UPDATE User SET passwordHash=? WHERE id=?').bind(hashPassword(password),userId),
                db.prepare('DELETE FROM Session WHERE userId=?').bind(userId),
                db.prepare('UPDATE IntegrationToken SET revoked=1 WHERE userId=?').bind(userId),
                db.prepare('UPDATE PasswordRecovery SET usedAt=? WHERE userId=? AND usedAt IS NULL').bind(now,userId),
                db.prepare('UPDATE Invitation SET revoked=1 WHERE userId=? AND accepted IS NULL').bind(userId),
                db.prepare('INSERT INTO AccessAudit(id,actorId,action,targetId,createdAt) VALUES(?,?,?,?,?)').bind(randomUUID(),a.user.id,'user.password.reset',userId,now)
            ]);
            return Response.json({password},{headers:{'Cache-Control':'private, no-store'}});
        }
        if (path === '/api/team/invitations' && req.method === 'POST') {
            const data = validate(accessSchema.extend({ email: z.string().trim().email().max(254), name:nameSchema.optional() }), body);
            validateAccess(a, data);
            const email = data.email.toLowerCase();
            const existing = await db.prepare('SELECT u.id,coalesce(a.enabled,0) enabled,m.role FROM User u LEFT JOIN AccountAccess a ON a.userId=u.id LEFT JOIN WorkspaceMember m ON m.userId=u.id AND m.workspaceId=? WHERE lower(u.email)=?').bind(WORKSPACE, email).first<{
                id: string;
                enabled: number;
                role: string;
            }>();
            if (existing?.enabled || existing?.role === 'OWNER' || (existing?.role === 'ADMIN' && a.role !== 'OWNER'))
                throw new AccessError(409, "Esta cuenta ya tiene acceso. Modificala desde Usuarios. Para reactivar una cuenta, usá una nueva invitación.");
            const uid = existing?.id ?? randomUUID(), id = randomUUID(), raw = token(), expiresAt = Date.now() + 7 * 86400000;
            await db.batch([
                db.prepare('INSERT OR IGNORE INTO User (id,email,name,color) VALUES (?,?,?,?)').bind(uid, email, email, await nextUserColor(db)),
                ...(data.name ? [db.prepare('UPDATE User SET name=? WHERE id=?').bind(data.name,uid)] : []),
                db.prepare('INSERT INTO WorkspaceMember(id,workspaceId,userId,role) VALUES(?,?,?,?) ON CONFLICT(workspaceId,userId) DO UPDATE SET role=excluded.role').bind(randomUUID(),WORKSPACE,uid,data.role),
                db.prepare('INSERT INTO AccountAccess(userId,enabled,scopeAll) VALUES(?,0,?) ON CONFLICT(userId) DO UPDATE SET enabled=0,scopeAll=excluded.scopeAll').bind(uid,data.scopeAll?1:0),
                db.prepare('DELETE FROM ResourceGrant WHERE userId=?').bind(uid),
                ...data.grants.map(g=>db.prepare('INSERT INTO ResourceGrant(userId,resourceType,resourceId,level) VALUES(?,?,?,?)').bind(uid,g.resourceType,g.resourceId,g.level)),
                db.prepare('DELETE FROM Session WHERE userId=?').bind(uid),
                db.prepare('UPDATE Invitation SET revoked=1 WHERE userId=? AND accepted IS NULL').bind(uid),
                db.prepare('INSERT INTO Invitation (id,tokenHash,userId,email,role,scopeAll,grants,expiresAt,createdAt,createdBy) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(id, digest(raw), uid, email, data.role, data.scopeAll ? 1 : 0, JSON.stringify(data.grants), expiresAt, Date.now(), a.user.id)
            ]);
            await audit(db, a, 'invitation.create', id);
            const inviteUrl=new URL('/activate',req.url).href+'#token='+raw;
            const delivery=await sendTransactionalMail(mailEnv,email,'Tu invitación al espacio de trabajo','Abrí el enlace y elegí tu contraseña. Vence en 7 días y se usa una sola vez:\n\n'+inviteUrl,'invitation:'+id);
            return Response.json({id,url:inviteUrl,email,expiresAt,...delivery});
        }
        if (path === '/api/team/invitations/revoke' && req.method === 'POST') {
            const { id } = validate(z.object({ id: z.string() }), body);
            if (a.role !== 'OWNER') {
                const invitation = await db.prepare('SELECT role FROM Invitation WHERE id=?').bind(id).first<{
                    role: string;
                }>();
                if (invitation?.role === 'ADMIN')
                    throw new AccessError(403, 'Solo el propietario puede revocar esta invitación.');
            }
            await db.prepare('UPDATE Invitation SET revoked=1 WHERE id=? AND accepted IS NULL').bind(id).run();
            await audit(db, a, 'invitation.revoke', id);
            return Response.json({ ok: true });
        }
        if (path === '/api/team/users' && req.method === 'POST') {
            const data=validate(accessSchema.extend({email:z.string().trim().email().max(254),name:nameSchema}).strict(),body);
            validateAccess(a,data);
            const email=data.email.toLowerCase();
            if(await db.prepare('SELECT id FROM User WHERE lower(email)=?').bind(email).first())
                throw new AccessError(409,'Esta persona ya figura en Usuarios. Editá su registro para conservar sus asignaciones.');
            const id=randomUUID();
            await db.batch([
                db.prepare('INSERT INTO User(id,email,name,color) VALUES(?,?,?,?)').bind(id,email,data.name,await nextUserColor(db)),
                db.prepare('INSERT INTO WorkspaceMember(id,workspaceId,userId,role) VALUES(?,?,?,?)').bind(randomUUID(),WORKSPACE,id,data.role),
                db.prepare('INSERT INTO AccountAccess(userId,enabled,scopeAll) VALUES(?,0,?)').bind(id,data.scopeAll?1:0),
                ...data.grants.map(g=>db.prepare('INSERT INTO ResourceGrant(userId,resourceType,resourceId,level) VALUES(?,?,?,?)').bind(id,g.resourceType,g.resourceId,g.level)),
                db.prepare('INSERT INTO AccessAudit(id,actorId,action,targetId,createdAt) VALUES(?,?,?,?,?)').bind(randomUUID(),a.user.id,'user.create.inactive',id,Date.now()),
            ]);
            return Response.json({id},{status:201});
        }
        if (path === '/api/team/users' && req.method === 'PATCH') {
            const data=validate(accessSchema.partial().extend({userId:z.string().min(1),name:nameSchema.optional(),enabled:z.boolean().optional()}).strict(),body);
            if(Object.keys(data).length===1)throw new AccessError(400,'No hay cambios para guardar.');
            const target=await db.prepare('SELECT u.id,u.name,m.role,coalesce(x.enabled,0) enabled,coalesce(x.scopeAll,0) scopeAll FROM User u LEFT JOIN WorkspaceMember m ON m.userId=u.id AND m.workspaceId=? LEFT JOIN AccountAccess x ON x.userId=u.id WHERE u.id=?').bind(WORKSPACE,data.userId).first<{id:string;name:string;role:Role|null;enabled:number;scopeAll:number}>();
            if(!target)throw new AccessError(404,'Usuario no encontrado.');
            // Profile updates never touch credentials, pending invitations or permissions.
            if(target.role==='ADMIN'&&a.role!=='OWNER'&&target.id!==a.user.id)
                throw new AccessError(403,'Solo el propietario puede modificar otra cuenta administradora.');
            if(target.role==='OWNER'&&target.id!==a.user.id&&a.role!=='OWNER')
                throw new AccessError(403,'No podés modificar esta cuenta.');
            const accessEdit=data.role!==undefined||data.scopeAll!==undefined||data.grants!==undefined||data.enabled!==undefined;
            const writes:D1PreparedStatement[]=[];
            if(accessEdit){
                if(target.role==='OWNER'||target.id===a.user.id)throw new AccessError(403,'No podés modificar los permisos de esta cuenta.');
                const enabled=data.enabled??!!target.enabled;
                if(enabled&&!target.enabled)throw new AccessError(400,'Para habilitar el ingreso, enviá una invitación.');
                const currentGrants=await rows<Grant>(db,'SELECT resourceType,resourceId,level FROM ResourceGrant WHERE userId=?',target.id);
                const next={role:data.role??(target.role as 'ADMIN'|'MEMBER'|'GUEST'|null)??'MEMBER',scopeAll:data.scopeAll??!!target.scopeAll,grants:data.grants??currentGrants};
                validateAccess(a,next);
                const accessChanged=!target.role||next.role!==target.role||next.scopeAll!==!!target.scopeAll||enabled!==!!target.enabled||JSON.stringify([...next.grants].sort((x,y)=>(x.resourceType+x.resourceId).localeCompare(y.resourceType+y.resourceId)))!==JSON.stringify([...currentGrants].sort((x,y)=>(x.resourceType+x.resourceId).localeCompare(y.resourceType+y.resourceId)));
                if(accessChanged){
                    writes.push(db.prepare('INSERT INTO WorkspaceMember(id,workspaceId,userId,role) VALUES(?,?,?,?) ON CONFLICT(workspaceId,userId) DO UPDATE SET role=excluded.role').bind(randomUUID(),WORKSPACE,target.id,next.role),
                        db.prepare('INSERT INTO AccountAccess(userId,enabled,scopeAll) VALUES(?,?,?) ON CONFLICT(userId) DO UPDATE SET enabled=excluded.enabled,scopeAll=excluded.scopeAll').bind(target.id,enabled?1:0,next.scopeAll?1:0),
                        db.prepare('DELETE FROM ResourceGrant WHERE userId=?').bind(target.id),
                        db.prepare('UPDATE Invitation SET revoked=1 WHERE userId=? AND accepted IS NULL').bind(target.id));
                    for(const g of next.grants)writes.push(db.prepare('INSERT INTO ResourceGrant(userId,resourceType,resourceId,level) VALUES(?,?,?,?)').bind(target.id,g.resourceType,g.resourceId,g.level));
                    if(!enabled)writes.push(db.prepare('DELETE FROM Session WHERE userId=?').bind(target.id));
                    writes.push(db.prepare('INSERT INTO AccessAudit(id,actorId,action,targetId,createdAt) VALUES(?,?,?,?,?)').bind(randomUUID(),a.user.id,'user.access',target.id,Date.now()));
                }
            }
            if(data.name!==undefined&&data.name!==target.name)writes.push(
                db.prepare('UPDATE User SET name=? WHERE id=?').bind(data.name,target.id),
                db.prepare('INSERT INTO AccessAudit(id,actorId,action,targetId,createdAt) VALUES(?,?,?,?,?)').bind(randomUUID(),a.user.id,'user.profile',target.id,Date.now()));
            if(writes.length)await db.batch(writes);
            return Response.json({ok:true});
        }
        if (path === '/api/team/policy' && req.method === 'POST') {
            const data = validate(z.object({ resourceType: grantSchema.shape.resourceType, resourceId: z.string(), restricted: z.boolean() }), body);
            a.access.assert(data.resourceType, data.resourceId);
            await db.prepare('INSERT INTO ResourcePolicy (resourceType,resourceId,restricted) VALUES (?,?,?) ON CONFLICT(resourceType,resourceId) DO UPDATE SET restricted=excluded.restricted').bind(data.resourceType, data.resourceId, data.restricted ? 1 : 0).run();
            await audit(db, a, 'resource.privacy', data.resourceType + ':' + data.resourceId);
            return Response.json({ ok: true });
        }
        throw new AccessError(404, "Ruta no disponible.");
    }
    catch (e) {
        if (e instanceof AccessError)
            return Response.json({ error: e.message }, { status: e.status });
        console.error('[team] request failed', e instanceof Error ? e.name : 'unknown');
        return Response.json({ error: 'No pudimos completar la operación.' }, { status: 500 });
    }
}
