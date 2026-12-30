import { getAttachmentUrl } from "./actions";

/** Files in storage live under "<company id>/<folder>/…"; anything else (the demo's files) has only its own url. */
const STORED = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\//i;

/** The name to show for a storage path: its last part without the random id put in front on upload. */
export function storedFileName(path: string) {
  const last = path.split("/").pop() ?? path;
  return last.replace(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i, "");
}

/** Browsers refuse to open a "data:" address in a tab, so it becomes a blob address first. */
async function openable(url: string) {
  return url.startsWith("data:") ? URL.createObjectURL(await (await fetch(url)).blob()) : url;
}

/**
 * Opens a file in a new tab. Returns null, or the error code to show. The tab opens on the click itself (Safari
 * blocks one opened after an await), then goes to a fresh link: the link in the page expires after 10 minutes.
 */
export async function openStoredFile(file: { path: string; url?: string | null }): Promise<string | null> {
  if (!STORED.test(file.path) && !file.url) return "not_found";
  const win = window.open("", "_blank");
  if (win) win.opener = null;
  const res = STORED.test(file.path) ? await getAttachmentUrl({ path: file.path }).catch(() => null) : null;
  const url = res?.ok ? res.data.url : file.url ? await openable(file.url).catch(() => null) : null;
  if (!url) {
    win?.close();
    return res && !res.ok ? res.error : "server_error";
  }
  if (win) win.location.href = url;
  else window.location.assign(url);
  return null;
}
