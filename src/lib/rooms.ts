import type { PermissionKey } from "@/modules/permissions/catalog";

/**
 * Every room of the HQ, in sidebar order: the one place to add, open or close a room.
 * The sidebar, the page guards, «إدارة الأقسام», the client owners and the proxy all read this list.
 *
 * - `path`: its page under /c/<slug>/. Missing = not built yet (the sidebar shows "coming soon").
 * - `view`: the permission that opens it. A room with a page and no `view` is the owner's only.
 * - `soon`: built, but closed to everyone for now. Opening it = deleting `soon: true`.
 * - `locked`: always on («إدارة الأقسام» lives in HR, so turning HR off would leave no way back).
 * - `partOf`: a page of another room. It shares that room's permission and on/off switch.
 * - `ownerOnly`: only the company owner sees it (the public demo too).
 */
type RoomDef = {
  key: string;
  path?: string;
  view?: PermissionKey;
  soon?: boolean;
  locked?: boolean;
  partOf?: string;
  ownerOnly?: boolean;
};

export const ROOMS = [
  { key: "hr", path: "hr", view: "hr.view", locked: true },
  { key: "documents", path: "hr/documents", partOf: "hr" },
  { key: "clients", path: "clients", view: "clients.view" },
  { key: "operations", path: "operations", view: "operations.view" },
  { key: "automation", path: "automation", view: "automation.view" },
  { key: "accounts" },
  { key: "sales", path: "sales", view: "sales.view", soon: true },
  { key: "marketing", path: "marketing", view: "marketing.view" },
  { key: "analytics", path: "analytics", view: "analytics.view" },
  { key: "agents", path: "agents", view: "agents.view", soon: true },
  { key: "archive" },
  { key: "meetings", path: "meetings", view: "operations.view" },
  { key: "tasks", path: "meetings?tab=tasks", partOf: "meetings" },
  { key: "permissions", path: "permissions", ownerOnly: true },
] as const satisfies readonly RoomDef[];

type Room = (typeof ROOMS)[number];
export type NavKey = Room["key"];

/** Rooms with their own on/off switch in «إدارة الأقسام» (not sub-pages, not the owner's pages). */
type Switchable = Exclude<Room, { partOf: string } | { ownerOnly: true }>;
export type RoomKey = Switchable["key"];

/** Rooms that open with a permission (the page guards and the member's access). */
export type GuardedRoom = Extract<Room, { view: PermissionKey }>["key"];

const def = (key: string): RoomDef | undefined => ROOMS.find((r) => r.key === key);

/** Closed to everyone: not built yet, or built and marked `soon`. */
export const isClosed = (key: string) => {
  const r = def(key);
  return !r?.path || Boolean(r.soon);
};

/** Built but marked `soon`: its URL goes back to the main hall. */
export const isComingSoon = (key: string) => Boolean(def(key)?.soon);

const switchable = ROOMS.filter((r): r is Switchable => !("partOf" in r) && !("ownerOnly" in r));

/** The rooms of «إدارة الأقسام»: the open ones first, then the closed ones, each in sidebar order. */
export const SWITCHABLE_ROOMS: readonly RoomKey[] = [...switchable.filter((r) => !isClosed(r.key)), ...switchable.filter((r) => isClosed(r.key))].map((r) => r.key);
export const isLocked = (key: string) => Boolean(def(key)?.locked);

/** Room → the permission that opens it. */
export const ROOM_VIEW = Object.fromEntries(ROOMS.flatMap((r) => ("view" in r ? [[r.key, r.view]] : []))) as Record<GuardedRoom, PermissionKey>;

/** The room whose permission and switch a page follows (tasks → meetings). */
export const roomOf = (key: string) => {
  const r = def(key);
  return r && "partOf" in r && r.partOf ? r.partOf : key;
};

/** The page of a room under /c/<slug>, or undefined while it is closed. */
export const roomHref = (base: string, key: string) => {
  const r = def(key);
  return r?.path && !isClosed(key) ? `${base}/${r.path}` : undefined;
};

/**
 * Whether a member sees a room in the sidebar. Fails closed: a room with a page and no rule is hidden.
 * `access` null = the public demo (everything shows).
 */
export function canSeeRoom(key: string, access: { owner: boolean; rooms: string[]; closed: string[] } | null) {
  const r = def(key);
  if (!r) return false;
  if (!access) return true;
  if (r.ownerOnly) return access.owner;
  const room = roomOf(key);
  if (access.closed.includes(room)) return false;
  if (!r.path) return true; // not built yet: shown as "coming soon" to everyone
  return access.rooms.includes(room);
}

/** /c/<slug>/<room>… (with an optional /en): matches the URL of a room marked `soon`. */
export const comingSoonPath = (pathname: string) => {
  const m = pathname.match(/^(\/en)?\/c\/([^/]+)\/([^/]+)(\/.*)?$/);
  return m && isComingSoon(m[3]) ? { locale: m[1] ?? "", slug: m[2] } : null;
};
