// The room registry (src/lib/rooms.ts) agrees with the pages, the translations and the permission catalog,
// and the sidebar rule fails closed.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { canSeeRoom, isClosed, ROOM_VIEW, ROOMS, SWITCHABLE_ROOMS } from "../../src/lib/rooms";
import { PERMISSION_KEYS } from "../../src/modules/permissions/catalog";

const ROOT = "src/app/[locale]/(app)/c/[companySlug]";

test("every room page folder is in the registry, and every room with a page has its folder and a guard", () => {
  const folders = readdirSync(ROOT, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  const keys = ROOMS.map((r) => r.key as string);
  assert.deepEqual(folders.filter((f) => !keys.includes(f)), [], "a page folder missing from src/lib/rooms.ts");
  for (const r of ROOMS) {
    if (!("path" in r) || "partOf" in r) continue;
    assert.ok(existsSync(`${ROOT}/${r.path}/page.tsx`), `${r.key}: no page at ${r.path}`);
    if ("view" in r) assert.match(readFileSync(`${ROOT}/${r.path}/layout.tsx`, "utf8"), new RegExp(`<RoomGuard [^>]*room="${r.key}"`), `${r.key}: no RoomGuard`);
  }
});

test("a room with a page opens with a permission, belongs to another room, or is the owner's", () => {
  for (const r of ROOMS) if ("path" in r) assert.ok("view" in r || "partOf" in r || "ownerOnly" in r, `${r.key}: a page and no rule`);
  for (const key of Object.values(ROOM_VIEW)) assert.ok((PERMISSION_KEYS as readonly string[]).includes(key), `${key} is not in the catalog`);
});

test("every room has a sidebar label in both languages", () => {
  for (const locale of ["ar", "en"]) {
    const nav = JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, "utf8")).app.nav as Record<string, string>;
    for (const r of ROOMS) assert.ok(nav[r.key], `${locale}: app.nav.${r.key}`);
  }
});

test("the sidebar fails closed and keeps the owner's pages to the owner", () => {
  const member = { owner: false, rooms: ["hr", "meetings"], closed: [] };
  assert.equal(canSeeRoom("hr", member), true);
  assert.equal(canSeeRoom("marketing", member), false, "no marketing.view → hidden");
  assert.equal(canSeeRoom("tasks", member), true, "tasks follow meetings");
  assert.equal(canSeeRoom("permissions", member), false);
  assert.equal(canSeeRoom("permissions", { ...member, owner: true }), true);
  assert.equal(canSeeRoom("meetings", { ...member, closed: ["meetings"] }), false, "turned off by the company");
  assert.equal(canSeeRoom("tasks", { ...member, closed: ["meetings"] }), false);
  assert.equal(canSeeRoom("accounts", member), true, "not built yet: «coming soon» for everyone");
  assert.equal(canSeeRoom("unknown-room", null), false, "not in the registry → never shown");
  assert.equal(canSeeRoom("marketing", null), true, "the public demo shows every room");
});

test("«إدارة الأقسام» lists the open rooms first, then the closed ones", () => {
  const firstClosed = SWITCHABLE_ROOMS.findIndex((k) => isClosed(k));
  assert.ok(firstClosed > 0);
  assert.ok(SWITCHABLE_ROOMS.slice(firstClosed).every((k) => isClosed(k)));
  assert.ok(!SWITCHABLE_ROOMS.includes("tasks" as never) && !SWITCHABLE_ROOMS.includes("permissions" as never));
});
