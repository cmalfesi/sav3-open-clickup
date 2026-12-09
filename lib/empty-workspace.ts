import { instance, workspaceId, initializationStateId } from "./instance";

export type BootstrapEnvironment = {
  CLICKUP_BOOTSTRAP_OWNER_ID?: string;
  CLICKUP_BOOTSTRAP_OWNER_EMAIL?: string;
};

/** Sites verifies identity headers. Only the configured owner can initialize. */
export async function initializeEmptyWorkspace(db: D1Database, request: Request, env: BootstrapEnvironment) {
  if (instance.initialization !== "empty") return;
  const owner = env.CLICKUP_BOOTSTRAP_OWNER_ID;
  const email = env.CLICKUP_BOOTSTRAP_OWNER_EMAIL?.trim().toLowerCase();
  if (!owner || !email || request.headers.get("oai-authenticated-user-id") !== owner ||
      request.headers.get("oai-authenticated-user-email")?.trim().toLowerCase() !== email) return;
  const state = await db.prepare("SELECT ownerKey,complete FROM RestoreState WHERE id=?")
    .bind(initializationStateId).first<{ownerKey:string;complete:number}>();
  if (state) {
    if (state.ownerKey !== owner || state.complete !== 1) throw new Error("La instancia requiere revisión del propietario.");
    return;
  }
  const occupied = await db.prepare("SELECT id FROM Workspace LIMIT 1").first();
  if (occupied) throw new Error("No se puede inicializar sobre un espacio existente.");
  const userId = "site_" + owner;
  // D1 batch is transactional. No first-visitor claim and no imported data.
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO Workspace(id,name) VALUES(?,?)").bind(workspaceId, instance.name),
    db.prepare("INSERT OR IGNORE INTO User(id,email,name,color) VALUES(?,?,?,?)").bind(userId,email,email,"#5b4bb7"),
    db.prepare("INSERT OR IGNORE INTO WorkspaceMember(id,workspaceId,userId,role) VALUES(?,?,?,'OWNER')").bind("owner:"+userId,workspaceId,userId),
    db.prepare("INSERT OR IGNORE INTO AccountAccess(userId,enabled,scopeAll) VALUES(?,1,1)").bind(userId),
    db.prepare("INSERT OR IGNORE INTO RestoreState(id,cursor,ownerKey,complete) VALUES(?,0,?,1)").bind(initializationStateId,owner),
  ]);
}
