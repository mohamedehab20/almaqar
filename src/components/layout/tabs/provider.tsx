"use client";

import { createContext, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { RoomAccess } from "../app-sidebar";
import { activate, activeTab, closeTab, follow, followHistory, MAX_TABS, moveTab, openTab, restoreTabs, singleTab, type Tabs } from "./model";

type TabsApi = {
  tabs: Tabs;
  companySlug: string;
  /** A new tab (the main hall unless a URL is given), opened at once. False at the limit. */
  newTab: (url?: string) => boolean;
  switchTo: (id: string) => void;
  close: (id: string) => void;
  move: (from: number, to: number) => void;
  atLimit: boolean;
};

const TabsContext = createContext<TabsApi | null>(null);

/** The tabs of the company layout, or null outside it. */
export const useTabs = () => useContext(TabsContext);

/** One key per company and person: two people signing in on one browser never get each other's tabs. */
const storageKey = (slug: string, memberId = "guest") => `almaqr-tabs:${slug}:${memberId}`;

function readSaved(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function writeSaved(key: string, tabs: Tabs) {
  try {
    localStorage.setItem(key, JSON.stringify(tabs));
  } catch {
    // no storage (private window, blocked): the tabs last until the page closes
  }
}

/** The element the page scrolls in (each screen scrolls its own container, not the window). */
const scroller = () => document.querySelector<HTMLElement>("[data-tab-content] .overflow-y-auto") ?? document.querySelector<HTMLElement>("[data-tab-content]");

/** Reports the URL with its query. Kept apart so useSearchParams sits in its own Suspense boundary. */
function UrlWatcher({ onUrl }: { onUrl: (url: string) => void }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => onUrl(search ? `${pathname}?${search}` : pathname), [pathname, search, onUrl]);
  return null;
}

/**
 * Holds the open tabs of one company. They follow the URL, so a sidebar click or a link moves the active tab;
 * they are kept per company in this browser and come back after a reload.
 */
export function TabsProvider({ companySlug, memberId, access, children }: { companySlug: string; memberId?: string; access: RoomAccess; children: React.ReactNode }) {
  const key = storageKey(companySlug, memberId);
  const router = useRouter();
  const pathname = usePathname();
  // A fixed id for the first tab, so the server and the browser draw the same strip (new tabs get their own ids)
  const [tabs, setTabs] = useState<Tabs>(() => singleTab(pathname, "first"));
  const restored = useRef(false);
  const scrollOf = useRef(new Map<string, number>());
  const pendingScroll = useRef<{ id: string; top: number } | null>(null);
  const accessRef = useRef(access);
  // The next URL change comes from the browser's Back / Forward
  const fromHistory = useRef(false);
  useEffect(() => {
    const onPop = () => {
      fromHistory.current = true;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // The URL changed: on the first report bring back the saved tabs, then the active tab follows the page
  const onUrl = useCallback(
    (url: string) => {
      const saved = restored.current ? null : restoreTabs(readSaved(key), companySlug, accessRef.current);
      restored.current = true;
      if (saved) {
        const open = saved.list.find((t) => t.url === url);
        setTabs(open ? activate(saved, open.id) : saved.list.length < MAX_TABS ? openTab(saved, url) : follow(saved, url));
      } else if (fromHistory.current) {
        // Back / Forward to another tab's page: that tab becomes active (not two tabs on one page)
        setTabs((current) => followHistory(current, url));
      } else setTabs((current) => follow(current, url));
      fromHistory.current = false;
      // Back on a tab: its scroll position once the page has drawn
      const pending = pendingScroll.current;
      if (pending) {
        pendingScroll.current = null;
        // The page may still be drawing (or be replaced as its data arrives): retry for up to 3 s until it stays
        let tries = 0;
        let steady = 0;
        const restore = () => {
          const el = scroller();
          if (el) {
            if (Math.abs(el.scrollTop - pending.top) < 2) steady++;
            else {
              steady = 0;
              el.scrollTop = pending.top;
            }
          }
          if (steady < 3 && tries++ < 30) setTimeout(restore, 100);
        };
        setTimeout(restore, 50);
      }
    },
    [companySlug, key],
  );

  useEffect(() => {
    if (restored.current) writeSaved(key, tabs);
  }, [key, tabs]);

  const rememberScroll = useCallback(() => {
    scrollOf.current.set(tabs.active, scroller()?.scrollTop ?? 0);
  }, [tabs.active]);

  const api = useMemo<TabsApi>(() => {
    const go = (url: string) => router.push(url, { scroll: false });
    return {
      tabs,
      companySlug,
      atLimit: tabs.list.length >= MAX_TABS,
      newTab: (url = `/c/${companySlug}`) => {
        if (tabs.list.length >= MAX_TABS) return false;
        rememberScroll();
        setTabs((t) => openTab(t, url));
        go(url);
        return true;
      },
      switchTo: (id) => {
        if (id === tabs.active) return;
        const target = tabs.list.find((t) => t.id === id);
        if (!target) return;
        rememberScroll();
        pendingScroll.current = { id, top: scrollOf.current.get(id) ?? 0 };
        setTabs((t) => activate(t, id));
        go(target.url);
      },
      close: (id) => {
        const next = closeTab(tabs, id);
        if (next === tabs) return;
        scrollOf.current.delete(id);
        setTabs(next);
        if (next.active !== tabs.active) {
          pendingScroll.current = { id: next.active, top: scrollOf.current.get(next.active) ?? 0 };
          go(activeTab(next).url);
        }
      },
      move: (from, to) => setTabs((t) => moveTab(t, from, to)),
    };
  }, [tabs, companySlug, router, rememberScroll]);

  return (
    <TabsContext.Provider value={api}>
      <Suspense fallback={null}>
        <UrlWatcher onUrl={onUrl} />
      </Suspense>
      {children}
    </TabsContext.Provider>
  );
}

/** Wraps the page under the tab strip, so a tab's scroll position can be kept. */
export function TabContent({ children }: { children: React.ReactNode }) {
  return (
    <div data-tab-content className="flex min-h-0 flex-1 flex-col">
      {children}
    </div>
  );
}
