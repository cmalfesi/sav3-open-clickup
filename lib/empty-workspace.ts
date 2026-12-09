import { instance, workspaceId, initializationStateId } from "./instance";

export type BootstrapEnvironment = {
  CLICKUP_BOOTSTRAP_OWNER_ID?: string;
  CLICKUP_BOOTSTRAP_OWNER_EMAIL?: string;
  // Explicit one-time enrollment for the configured native account email.
  CLICKUP_BOOTSTRAP_OWNER_ENROLL?: string;
};

/** Boolean-only diagnostics: never return account addresses, IDs or secrets. */
export function ownerEnrollmentStatus(request: Request, env: BootstrapEnvironment) {
  const enrollmentEnabled = env.CLICKUP_BOOTSTRAP_OWNER_ENROLL === "1";
  const email = env.CLICKUP_BOOTSTRAP_OWNER_EMAIL?.trim().toLowerCase();
  const nativeEmail = request.headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
  return {
    emptyInstance: instance.initialization === "empty",
    ownerEmailConfigured: !!email,
    enrollmentEnabled,
    subjectPinned: !enrollmentEnabled && !!env.CLICKUP_BOOTSTRAP_OWNER_ID,
    storedSubjectConfigured: !!env.CLICKUP_BOOTSTRAP_OWNER_ID,
    staleSubjectIgnored: enrollmentEnabled && !!env.CLICKUP_BOOTSTRAP_OWNER_ID,
    nativeIdentityPresent: !!request.headers.get("oai-authenticated-user-id") && !!nativeEmail,
    accountMatches: !!email && nativeEmail === email,
    processEmailConfigured: !!process.env.CLICKUP_BOOTSTRAP_OWNER_EMAIL,
    processEnrollmentEnabled: process.env.CLICKUP_BOOTSTRAP_OWNER_ENROLL === "1",
  };
}

/** Sites verifies identity headers. Only the configured owner can initialize. */
export async function initializeEmptyWorkspace(db: D1Database, request: Request, env: BootstrapEnvironment) {
  if (instance.initialization !== "empty") return;
  const enrollmentEnabled = env.CLICKUP_BOOTSTRAP_OWNER_ENROLL === "1";
  // An explicit enrollment mode must not be blocked by an undeleted provider
  // binding from another Site. A completed enrollment remains immutable below.
  const pinnedOwner = enrollmentEnabled ? undefined : env.CLICKUP_BOOTSTRAP_OWNER_ID;
  const visitorId = request.headers.get("oai-authenticated-user-id");
  const email = env.CLICKUP_BOOTSTRAP_OWNER_EMAIL?.trim().toLowerCase();
  if (!visitorId || !email ||
      request.headers.get("oai-authenticated-user-email")?.trim().toLowerCase() !== email) return;
  // Sites authenticates the native identity and supplies its account email.
  // Enrollment is explicitly allowlisted for that account, never the first
  // arbitrary visitor. Persist this Site's subject as the continuing identity;
  // do not use the contact email to replace an already enrolled owner.
  if (pinnedOwner ? visitorId !== pinnedOwner : !enrollmentEnabled) return;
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
