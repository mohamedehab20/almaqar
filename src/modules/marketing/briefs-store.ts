"use client";

import { useSyncExternalStore } from "react";
import { useServerState } from "@/lib/hooks";
import { briefs as demoBriefs } from "./briefs-mock";
import { type Brief } from "./model";

/**
 * The public demo's briefs, shared between the demo client portal and the demo marketing room.
 *
 * They live in the browser's localStorage, so a brief sent from the demo client portal shows up in
 * Marketing → Client portal → Incoming requests (same browser, any tab), and the team's
 * "received / needs clarification" shows up for the client. A signed-in company uses the database
 * (`listBriefs`, `sendBrief`, `setBriefStatus`) instead.
 */

const KEY = "almaqr.briefs.v1";
const listeners = new Set<() => void>();
let cache: Brief[] | null = null;

function read(): Brief[] {
  if (cache) return cache;
  try {
    const raw = window.localStorage.getItem(KEY);
    cache = raw ? (JSON.parse(raw) as Brief[]) : demoBriefs;
  } catch {
    cache = demoBriefs;
  }
  return cache;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Other tabs write to localStorage → refresh this tab
  const onStorage = (event: StorageEvent) => {
    if (event.key !== KEY) return;
    cache = null;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useBriefs(): Brief[] {
  return useSyncExternalStore(subscribe, read, () => demoBriefs);
}

/**
 * The marketing room's briefs and how to change them: from the server for a company, from this browser's store
 * in the public demo (`demo` true), so a brief sent from the demo client portal shows up here.
 */
export function useRoomBriefs(serverBriefs: Brief[], demo: boolean): [Brief[], (update: (prev: Brief[]) => Brief[]) => void] {
  const stored = useBriefs();
  const [fromServer, setFromServer] = useServerState<Brief[]>(serverBriefs);
  return demo ? [stored, updateBriefs] : [fromServer, setFromServer];
}

export function updateBriefs(update: (prev: Brief[]) => Brief[]) {
  cache = update(read());
  try {
    window.localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // Storage full or blocked: keep the in-memory copy for this tab
  }
  listeners.forEach((listener) => listener());
}
