"use client";

import type { StoredFile } from "@/db/schema";
import { createUploadTarget } from "./actions";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export type UploadFolder = "workflows" | "notes" | "orders" | "contracts" | "approvals" | "ideas" | "briefs";

/**
 * Uploads one file straight to storage: the server checks access and hands out a one-time link, the browser
 * sends the file to it. Returns what to store on the row, or an error code.
 */
export async function uploadFile(
  companyId: string,
  folder: UploadFolder,
  file: File,
  /** The client a brief file belongs to (folder "briefs" only) */
  clientId?: string,
): Promise<{ ok: true; file: StoredFile } | { ok: false; error: string }> {
  if (file.size === 0 || file.size > MAX_FILE_BYTES) return { ok: false, error: "invalid" };
  try {
    const target = await createUploadTarget({ companyId, folder, clientId, name: file.name.slice(-200), size: file.size });
    if (!target.ok) return { ok: false, error: target.error };
    const res = await fetch(target.data.signedUrl, { method: "PUT", body: file, headers: { "content-type": file.type || "application/octet-stream", "x-upsert": "false" } });
    if (!res.ok) return { ok: false, error: "server_error" };
    return { ok: true, file: { path: target.data.path, name: file.name, size: file.size, type: file.type } };
  } catch {
    // The request itself failed (offline, a deploy in between)
    return { ok: false, error: "server_error" };
  }
}

/**
 * Uploads several files, stopping at the first failure. The error is "storage_off" when storage is not set up,
 * or "upload:<file name>" (screens show it with the approvals.notices messages via `uploadErrorText`).
 */
export async function uploadFiles(
  companyId: string,
  folder: UploadFolder,
  files: File[],
  clientId?: string,
): Promise<{ ok: true; files: StoredFile[] } | { ok: false; error: string }> {
  const stored: StoredFile[] = [];
  for (const file of files) {
    const up = await uploadFile(companyId, folder, file, clientId);
    if (!up.ok) return { ok: false, error: up.error === "not_configured" ? "storage_off" : `upload:${file.name}` };
    stored.push(up.file);
  }
  return { ok: true, files: stored };
}

/** The message for an error from uploadFiles, or null when the code is not an upload error. */
export function uploadErrorText(code: string, t: (key: string, values?: Record<string, string>) => string): string | null {
  if (code === "storage_off") return t("notices.storageOff");
  if (code.startsWith("upload:")) return t("notices.uploadFailed", { name: code.slice("upload:".length) });
  return null;
}
