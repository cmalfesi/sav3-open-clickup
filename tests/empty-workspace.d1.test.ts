import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
vi.mock("@/lib/instance", () => ({ instance: {name:"Clean workspace",initialization:"empty"}, workspaceId:"90132980889",initializationStateId:"backup-2026-10-30" }));
import { instance } from "@/lib/instance";
import { initializeEmptyWorkspace } from "@/lib/empty-workspace";
import { loadActor } from "@/lib/team-service";
const require = createRequire(import.meta.url);
const {Miniflare} = require(require.resolve("miniflare",{paths:[require.resolve("wrangler")]}));
let mf: InstanceType<typeof Miniflare>, db: D1Database;
const env={CLICKUP_BOOTSTRAP_OWNER_ID:"verified-owner",CLICKUP_BOOTSTRAP_OWNER_EMAIL:"owner@example.test"};
const request=(id="verified-owner",email="owner@example.test") => new Request("https://site.test/api/bootstrap",{headers:{"oai-authenticated-user-id":id,"oai-authenticated-user-email":email}});
beforeAll(async()=>{
  mf=new Miniflare({modules:true,script:"export default {fetch(){return new Response('ok')}}",compatibilityDate:"2026-05-15",d1Databases:{DB:"empty-instance"}});
  db=await mf.getD1Database("DB");
  for(const file of readdirSync("drizzle").filter(f=>f.endsWith(".sql")).sort()) for(const sql of readFileSync("drizzle/"+file,"utf8").split("--> statement-breakpoint")) if(sql.trim())await db.prepare(sql).run();
});
afterAll(async()=>{await mf?.dispose();});
describe("empty instance initialization",()=>{
  it("does not let the first anonymous or unrelated visitor become owner",async()=>{
    for(const req of [new Request("https://site.test/"),request("stranger"),request("verified-owner","wrong@example.test")]) await initializeEmptyWorkspace(db,req,env);
    await initializeEmptyWorkspace(db,request(),{});
    expect(await db.prepare("SELECT id FROM Workspace").first()).toBeNull();
    expect(await db.prepare("SELECT id FROM User").first()).toBeNull();
  });
  it("creates only the pinned administrator and an empty workspace, idempotently",async()=>{
    await initializeEmptyWorkspace(db,request(),env);
    await initializeEmptyWorkspace(db,request(),env);
    const actor=await loadActor(db,request());
    expect(actor?.role).toBe("OWNER");expect(actor?.user.email).toBe("owner@example.test");expect(actor?.access.admin).toBe(true);
    for(const table of ["Workspace","User","WorkspaceMember","AccountAccess","RestoreState"])expect((await db.prepare(`SELECT count(*) count FROM ${table}`).first<{count:number}>())?.count).toBe(1);
    for(const table of ["Space","List","Task","Dashboard","Comment","Attachment","CustomField","Invitation","Session","IntegrationToken"])expect((await db.prepare(`SELECT count(*) count FROM ${table}`).first<{count:number}>())?.count).toBe(0);
    expect(await db.prepare("SELECT passwordHash FROM User").first()).toEqual({passwordHash:null});
    expect(await loadActor(db,request("stranger","stranger@example.test"))).toBeNull();
  });
  it("refuses to take over an existing workspace or overwrite a completed owner",async()=>{
    await db.prepare("UPDATE RestoreState SET ownerKey='other'").run();
    await expect(initializeEmptyWorkspace(db,request(),env)).rejects.toThrow("revisión");
    await db.prepare("DELETE FROM RestoreState").run();
    await expect(initializeEmptyWorkspace(db,request(),env)).rejects.toThrow("existente");
    expect((await db.prepare("SELECT count(*) count FROM User").first<{count:number}>())?.count).toBe(1);
  });
  it("does not initialize deployments configured to restore their original data",async()=>{
    instance.initialization="restore";
    const prepare=vi.fn();
    await initializeEmptyWorkspace({prepare} as unknown as D1Database,request(),env);
    expect(prepare).not.toHaveBeenCalled();instance.initialization="empty";
  });
});
