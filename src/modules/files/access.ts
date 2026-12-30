import { sql } from "drizzle-orm";
import { rowsOf, type Ctx } from "@/server/context";
import { AppError } from "@/server/errors";
import { hasPermission } from "@/server/permissions";
import type { PermissionKey } from "@/modules/permissions/catalog";

/** Who may reach a stored file. Kept out of actions.ts: every export of a "use server" file becomes a callable action. */

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The permissions that open each company folder (the rooms its files show in); any one of them is enough. */
const FOLDER_PERMISSIONS: Record<string, PermissionKey[]> = {
  workflows: ["automation.view"],
  notes: ["operations.view"],
  orders: ["sales.view"],
  contracts: ["clients.view"],
  briefs: ["marketing.view", "clients.view"],
  ideas: ["marketing.view"],
};

/**
 * Who may reach a file: a member with the permission of its folder's room; approval files only the requester,
 * the approver and the owner (the request's RLS); the client's own portal users for its brief folder and, to
 * read only, the files of what was sent to them for approval.
 * `upload`: a new file in the folder (any member may attach to their own approval request).
 */
export async function assertCanAccess(ctx: Ctx, path: string, mode: "read" | "upload" | "delete") {
  const [companyId, folder, clientId] = path.split("/");
  if (!uuid.test(companyId ?? "") || path.includes("..")) throw new AppError("not_found");
  const denied = new AppError(mode === "read" ? "not_found" : "forbidden");
  const [membership] = rowsOf<{ member: boolean }>(await ctx.tx.execute(sql`select private.is_member(${companyId}::uuid) as member`));
  if (membership?.member) {
    if (folder === "approvals") {
      if (mode === "upload") return;
      const [request] = rowsOf<{ id: string }>(
        await ctx.tx.execute(
          sql`select id from public.approval_requests where company_id = ${companyId}::uuid and attachments @> ${JSON.stringify([{ path }])}::jsonb limit 1`,
        ),
      );
      if (request) return;
      throw denied;
    }
    for (const key of FOLDER_PERMISSIONS[folder ?? ""] ?? []) {
      if (await hasPermission(ctx, companyId, key)) return;
    }
    throw denied;
  }
  if (folder === "briefs" && uuid.test(clientId ?? "")) {
    const [portal] = rowsOf<{ ok: boolean }>(
      await ctx.tx.execute(sql`select private.is_client_user(${clientId}::uuid) and private.client_company_id(${clientId}::uuid) = ${companyId}::uuid as ok`),
    );
    if (portal?.ok) return;
  }
  if (folder === "ideas" && mode === "read") {
    const [sent] = rowsOf<{ ok: boolean }>(await ctx.tx.execute(sql`select private.portal_delivery_file(${companyId}::uuid, ${path}) as ok`));
    if (sent?.ok) return;
  }
  throw denied;
}
