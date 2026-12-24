/**
 * In-app tabs, like a browser's: each tab is a URL of the company (/c/<slug>/…). Switching a tab navigates to
 * its URL; navigating inside a tab moves that tab (`follow`). Pure functions, no React.
 */
import { canSeeRoom, isClosed, ROOMS, type NavKey } from "@/lib/rooms";

export type Tab = { id: string; url: string };
export type Tabs = { list: Tab[]; active: string };
/** What a tab shows: a room of the registry, or the main hall. */
export type TabRoom = NavKey | "hall";

export const MAX_TABS = 12;

let counter = 0;
export const newTabId = () => `t${Date.now().toString(36)}${(counter++).toString(36)}`;

export const singleTab = (url: string, id = newTabId()): Tabs => ({ list: [{ id, url }], active: id });

export const activeTab = (tabs: Tabs) => tabs.list.find((t) => t.id === tabs.active) ?? tabs.list[0];

/** A new tab right after the active one, and it becomes active. At the limit nothing changes. */
export function openTab(tabs: Tabs, url: string, id = newTabId()): Tabs {
  if (tabs.list.length >= MAX_TABS) return tabs;
  const at = tabs.list.findIndex((t) => t.id === tabs.active);
  const list = [...tabs.list];
  list.splice(at + 1, 0, { id, url });
  return { list, active: id };
}

/** Closes a tab. Closing the active one activates its neighbour; the last tab stays open. */
export function closeTab(tabs: Tabs, id: string): Tabs {
  if (tabs.list.length <= 1) return tabs;
  const at = tabs.list.findIndex((t) => t.id === id);
  if (at < 0) return tabs;
  const list = tabs.list.filter((t) => t.id !== id);
  const active = tabs.active === id ? (list[at] ?? list[at - 1]).id : tabs.active;
  return { list, active };
}

export const activate = (tabs: Tabs, id: string): Tabs => (tabs.list.some((t) => t.id === id) ? { ...tabs, active: id } : tabs);

/** The page changed inside the active tab (a sidebar click, a link in a page): the tab moves with it. */
export function follow(tabs: Tabs, url: string): Tabs {
  const current = activeTab(tabs);
  if (current.url === url) return tabs;
  return { ...tabs, list: tabs.list.map((t) => (t.id === current.id ? { ...t, url } : t)) };
}

/**
 * The browser's Back / Forward changed the page. If another tab already shows that page, it becomes active
 * (the history went back to it); otherwise the active tab follows, as for any navigation.
 */
export function followHistory(tabs: Tabs, url: string): Tabs {
  const other = tabs.list.find((t) => t.url === url && t.id !== tabs.active);
  return other ? activate(tabs, other.id) : follow(tabs, url);
}

/** Drags the tab at `from` to the place `to`. */
export function moveTab(tabs: Tabs, from: number, to: number): Tabs {
  if (from === to || from < 0 || to < 0 || from >= tabs.list.length || to >= tabs.list.length) return tabs;
  const list = [...tabs.list];
  const [tab] = list.splice(from, 1);
  list.splice(to, 0, tab);
  return { ...tabs, list };
}

/** The room a URL shows: /c/<slug> is the main hall, meetings?tab=tasks is the tasks page, unknown paths the hall. */
export function tabRoom(url: string, slug: string): TabRoom {
  const [path, query = ""] = url.split("?");
  const base = `/c/${slug}`;
  if (!path.startsWith(`${base}/`)) return "hall";
  const segment = path.slice(base.length + 1).split("/")[0];
  if (segment === "meetings" && new URLSearchParams(query).get("tab") === "tasks") return "tasks";
  const room = ROOMS.find((r) => r.key === segment);
  return room ? room.key : "hall";
}

/**
 * Saved tabs as they may come back from the browser: only well-formed tabs of this company, of rooms the member
 * may still open. Null when nothing is left.
 */
export function restoreTabs(raw: unknown, slug: string, access: { owner: boolean; rooms: string[]; closed: string[] } | null): Tabs | null {
  if (!raw || typeof raw !== "object") return null;
  const { list, active } = raw as { list?: unknown; active?: unknown };
  if (!Array.isArray(list)) return null;
  const base = `/c/${slug}`;
  const kept = list
    .filter((t): t is Tab => !!t && typeof t.id === "string" && typeof t.url === "string")
    .filter((t) => t.url === base || t.url.startsWith(`${base}/`) || t.url.startsWith(`${base}?`))
    .filter((t) => {
      const room = tabRoom(t.url, slug);
      return room === "hall" || (canSeeRoom(room, access) && !isClosed(room));
    })
    .slice(0, MAX_TABS);
  if (!kept.length) return null;
  return { list: kept, active: kept.some((t) => t.id === active) ? (active as string) : kept[0].id };
}
