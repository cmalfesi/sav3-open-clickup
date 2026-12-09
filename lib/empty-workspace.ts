import { instance, workspaceId, initializationStateId } from "./instance";

export type BootstrapEnvironment = {
  CLICKUP_BOOTSTRAP_OWNER_ID?: string;
  CLICKUP_BOOTSTRAP_OWNER_EMAIL?: string;
  // Enable only while the Site's platform audience is confirmed owner-only.
  CLICKUP_BOOTSTRAP_OWNER_PRIVATE?: string;
};

/** Sites verifies identity headers. Only the configured owner can initialize. */
export async function initializeEmptyWorkspace(db: D1Database, request: Request, env: BootstrapEnvironment) {
  if (instance.initialization !== "empty") return;
  const pinnedOwner = env.CLICKUP_BOOTSTRAP_OWNER_ID;
  const visitorId = request.headers.get("oai-authenticated-user-id");
  const email = env.CLICKUP_BOOTSTRAP_OWNER_EMAIL?.trim().toLowerCase();
  if (!visitorId || !email ||
      request.headers.get("oai-authenticated-user-email")?.trim().toLowerCase() !== email) return;
  // Native subject IDs are different in every Site. For a newly created,
  // confirmed owner-private Site, enroll the identity admitted by that Site's
  // platform access policy. The configured email is an additional check, not
  // the continuing identity key. Never reuse another Site's subject ID.
  if (pinnedOwner ? visitorId !== pinnedOwner : env.CLICKUP_BOOTSTRAP_OWNER_PRIVATE !== "1") return;
  const owner = pinnedOwner ?? visitorId;
  const state = await db.prepare("SELECT ownerKey,complete FROM RestoreState WHERE id=?")
    .bind(initializationStateId).first<{ownerKey:string;complete:number}>();
  if (state) {
    if (!state.ownerKey || state.complete !== 1 || (pinnedOwner && state.ownerKey !== pinnedOwner)) throw new Error("La instancia requiere revisión del propietario.");
    // Enrollment is one-time. A new subject never replaces the stored owner.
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
