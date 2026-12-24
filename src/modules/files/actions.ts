"use server";

import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { action } from "@/server/action";
import { AppError } from "@/server/errors";
import { withUser } from "@/server/session";
import { assertCanAccess } from "./access";
import { id } from "@/server/validation";

/**
 * One private bucket, files under "<company_id>/<folder>/…" (client brief files under
 * "<company_id>/briefs/<client_id>/…"). Signed-in users are Clerk users, which Supabase Storage does
 * not know, so the server checks access in the database (as the user, with RLS helpers) and then
 * talks to Storage with the secret key. Needs SUPABASE_SECRET_KEY.
 */
const BUCKET = "attachments";
const MAX_BYTES = 10 * 1024 * 1024;

function storage() {
  const admin = createAdminClient();
  if (!admin) throw new AppError("not_configured");
  return admin.storage.from(BUCKET);
}

const safeName = (name: string) => name.replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(-80);

/**
 * Uploads a file (FormData field "file") and returns its storage path and metadata.
 * - Company files (workflow attachments, client contracts, ...): { companyId, folder: "workflows" | "contracts" | ... }
 * - Client portal brief attachments: { companyId, folder: "briefs", clientId }
 */
export const uploadAttachment = action(
  z.object({
    companyId: id,
    folder: z.enum(["workflows", "briefs", "notes", "orders", "contracts", "approvals"]),
    clientId: id.optional(),
    file: z.instanceof(File),
  }),
  async (input) => {
    if (input.file.size === 0 || input.file.size > MAX_BYTES) throw new AppError("invalid");
    if (input.folder === "briefs" && !input.clientId) throw new AppError("invalid");
    const dir = input.folder === "briefs" ? `${input.companyId}/briefs/${input.clientId}` : `${input.companyId}/${input.folder}`;
    const path = `${dir}/${crypto.randomUUID()}-${safeName(input.file.name)}`;
    await withUser((ctx) => assertCanAccess(ctx, path, "upload"));

    const { error } = await storage().upload(path, input.file, { contentType: input.file.type || undefined });
    if (error) throw new AppError("server_error", error.message);
    return { id: crypto.randomUUID(), path, name: input.file.name, size: input.file.size, type: input.file.type };
  },
);

/**
 * Direct upload from the browser (no size limit from the server in between, unlike uploadAttachment on Vercel):
 * checks access, then returns a one-time signed upload link for a new path. Use uploadFile() in files/upload.ts.
 */
export const createUploadTarget = action(
  z.object({
    companyId: id,
    folder: z.enum(["workflows", "notes", "orders", "contracts", "approvals"]),
    name: z.string().min(1).max(200),
    size: z.number().int().min(1).max(MAX_BYTES),
  }),
  async (input) => {
    const path = `${input.companyId}/${input.folder}/${crypto.randomUUID()}-${safeName(input.name)}`;
    await withUser((ctx) => assertCanAccess(ctx, path, "upload"));
    const { data, error } = await storage().createSignedUploadUrl(path);
    if (error || !data) throw new AppError("server_error", error?.message);
    return { path, signedUrl: data.signedUrl };
  },
);

/** Short-lived link to open a stored file (only if the caller may read it). */
export const getAttachmentUrl = action(z.object({ path: z.string().min(3).max(400) }), async ({ path }) => {
  await withUser((ctx) => assertCanAccess(ctx, path, "read"));
  const { data, error } = await storage().createSignedUrl(path, 60 * 10);
  if (error || !data) throw new AppError("not_found");
  return { url: data.signedUrl };
});

export const deleteAttachment = action(z.object({ path: z.string().min(3).max(400) }), async ({ path }) => {
  await withUser((ctx) => assertCanAccess(ctx, path, "delete"));
  const { error } = await storage().remove([path]);
  if (error) throw new AppError("server_error", error.message);
  return { deleted: true };
});
