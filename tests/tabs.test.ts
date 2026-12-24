// In-app tabs (src/components/layout/tabs/model.ts): pure rules, no browser.
import assert from "node:assert/strict";
import { test } from "node:test";
import { activate, closeTab, follow, followHistory, MAX_TABS, moveTab, openTab, restoreTabs, singleTab, tabRoom, type Tabs } from "../src/components/layout/tabs/model";

const urls = (t: Tabs) => t.list.map((x) => x.url);
const activeUrl = (t: Tabs) => t.list.find((x) => x.id === t.active)!.url;

test("a new tab opens right after the active one and becomes active", () => {
  let t = singleTab("/c/acme", "a");
  t = openTab(t, "/c/acme/hr", "b");
  t = activate(t, "a");
  t = openTab(t, "/c/acme/marketing", "c");
  assert.deepEqual(urls(t), ["/c/acme", "/c/acme/marketing", "/c/acme/hr"]);
  assert.equal(t.active, "c");
});

test("at most 12 tabs", () => {
  let t = singleTab("/c/acme", "0");
  for (let i = 1; i < MAX_TABS + 3; i++) t = openTab(t, `/c/acme/hr?i=${i}`, String(i));
  assert.equal(t.list.length, MAX_TABS);
});

test("closing the active tab opens its neighbour; the last tab stays", () => {
  let t = openTab(openTab(singleTab("/c/acme", "a"), "/c/acme/hr", "b"), "/c/acme/marketing", "c");
  t = activate(t, "b");
  t = closeTab(t, "b");
  assert.deepEqual([urls(t), t.active], [["/c/acme", "/c/acme/marketing"], "c"], "the next tab");
  t = closeTab(t, "c");
  assert.equal(t.active, "a", "the previous one when it was the last");
  assert.equal(closeTab(t, "a"), t, "the last tab cannot close");
  const inactive = closeTab(openTab(t, "/c/acme/hr", "d"), "a");
  assert.equal(inactive.active, "d", "closing another tab keeps the active one");
});

test("navigating inside a tab moves that tab only", () => {
  let t = openTab(singleTab("/c/acme", "a"), "/c/acme/hr", "b");
  t = follow(t, "/c/acme/hr/leave");
  assert.deepEqual(urls(t), ["/c/acme", "/c/acme/hr/leave"]);
  assert.equal(follow(t, "/c/acme/hr/leave"), t, "same URL: nothing changes");
});

test("Back / Forward to another tab's page activates that tab instead of copying the page", () => {
  // HR open, switch to the marketing tab, then Back: the URL is HR's again
  let t = openTab(singleTab("/c/acme/hr", "a"), "/c/acme/marketing", "b");
  t = followHistory(t, "/c/acme/hr");
  assert.deepEqual([urls(t), t.active], [["/c/acme/hr", "/c/acme/marketing"], "a"]);
  // Back to a page no tab shows: the active tab follows it
  t = followHistory(t, "/c/acme/hr/leave");
  assert.deepEqual([urls(t), t.active], [["/c/acme/hr/leave", "/c/acme/marketing"], "a"]);
});

test("dragging reorders without changing the active tab", () => {
  let t = openTab(openTab(singleTab("/c/acme", "a"), "/c/acme/hr", "b"), "/c/acme/marketing", "c");
  t = moveTab(t, 2, 0);
  assert.deepEqual(urls(t), ["/c/acme/marketing", "/c/acme", "/c/acme/hr"]);
  assert.equal(activeUrl(t), "/c/acme/marketing");
  assert.equal(moveTab(t, 0, 9), t);
});

test("a tab's room comes from its URL", () => {
  assert.equal(tabRoom("/c/acme", "acme"), "hall");
  assert.equal(tabRoom("/c/acme/marketing", "acme"), "marketing");
  assert.equal(tabRoom("/c/acme/meetings?tab=tasks", "acme"), "tasks");
  assert.equal(tabRoom("/c/acme/meetings", "acme"), "meetings");
  assert.equal(tabRoom("/c/acme/hr/leave", "acme"), "hr");
  assert.equal(tabRoom("/c/acme/nowhere", "acme"), "hall");
});

test("saved tabs come back without other companies' pages, closed rooms or rooms the member lost", () => {
  const member = { owner: false, rooms: ["hr"], closed: [] };
  const saved = {
    list: [
      { id: "a", url: "/c/acme" },
      { id: "b", url: "/c/acme/hr/leave" },
      { id: "c", url: "/c/acme/marketing" },
      { id: "d", url: "/c/other/hr" },
      { id: "e", url: "/c/acme/sales" },
      { bad: true },
    ],
    active: "c",
  };
  const back = restoreTabs(saved, "acme", member)!;
  assert.deepEqual(urls(back), ["/c/acme", "/c/acme/hr/leave"]);
  assert.equal(back.active, "a", "the active tab was dropped: the first one");
  assert.equal(restoreTabs("junk", "acme", member), null);
  assert.equal(restoreTabs({ list: [{ id: "x", url: "/c/other" }], active: "x" }, "acme", member), null);
});
