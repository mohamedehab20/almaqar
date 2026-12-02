"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sampleOffice } from "@/modules/office-designer/data/presets";
import type { Layout } from "@/modules/office-designer/data/types";
import type { Strings } from "./i18n";
import { parseLayout } from "./plan/layout-model";

/** Where the plan is kept: the company's design on the server, or this browser in the public demo. */
export type DesignStore = {
  load: () => Promise<{ layout: unknown; canEdit: boolean; uploads: boolean }>;
  save: (layout: Layout) => Promise<"ok" | "forbidden" | "failed">;
};

/**
 * The plan as a document: loaded once from the store, saved a moment after each change (for those who may
 * edit), and an undo / redo history of up to 100 steps. `commit` records the current plan, then changes it.
 */
export function usePlanDocument(store: DesignStore, t: Strings) {
  const [layout, setLayout] = useState<Layout>(() => sampleOffice());
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [past, setPast] = useState<Layout[]>([]);
  const [future, setFuture] = useState<Layout[]>([]);
  const [savedFlash, setSavedFlash] = useState(false);
  const [access, setAccess] = useState({ canEdit: false, uploads: false });
  const lastSaved = useRef<string | null>(null);
  const layoutRef = useRef(layout);

  // Load the saved design once (the uploaded pieces it may use come with it)
  useEffect(() => {
    let live = true;
    store
      .load()
      .then(({ layout: raw, canEdit, uploads }) => {
        if (!live) return;
        const saved = parseLayout(raw);
        if (saved) setLayout(saved);
        lastSaved.current = JSON.stringify(saved ?? null);
        setAccess({ canEdit, uploads });
      })
      .catch(() => live && setMessage(t.loadFailed))
      .finally(() => live && setLoaded(true));
    return () => {
      live = false;
    };
  }, [store, t.loadFailed]);

  /** Saves the plan if it changed since the last save. */
  const persist = useCallback(
    async (next: Layout, announce: boolean) => {
      const json = JSON.stringify(next);
      if (json === lastSaved.current && !announce) return;
      const result = await store.save(next);
      if (result === "ok") {
        lastSaved.current = json;
        if (announce) {
          setSavedFlash(true);
          setTimeout(() => setSavedFlash(false), 1800);
        }
      } else setMessage(result === "forbidden" ? t.viewOnly : t.saveFailed);
    },
    [store, t.viewOnly, t.saveFailed],
  );
  // Saves on its own a moment after the last change (only for those who may change the design)
  useEffect(() => {
    layoutRef.current = layout;
    if (!loaded || !access.canEdit) return;
    const timer = setTimeout(() => persist(layout, false), 1500);
    return () => clearTimeout(timer);
  }, [layout, loaded, access.canEdit, persist]);

  // ---------- History ----------
  /** Remembers the layout as it is now, before a change, so Undo can go back to it. */
  const record = useCallback(() => {
    setPast((p) => [...p.slice(-99), layoutRef.current]);
    setFuture([]);
  }, []);
  const commit = (change: (l: Layout) => Layout) => {
    record();
    setLayout(change);
  };
  /** Undo: false when there is nothing to undo. */
  const undo = () => {
    if (!past.length) return false;
    setFuture((f) => [...f, layoutRef.current]);
    setLayout(past[past.length - 1]);
    setPast((p) => p.slice(0, -1));
    return true;
  };
  const redo = () => {
    if (!future.length) return false;
    setPast((p) => [...p, layoutRef.current]);
    setLayout(future[future.length - 1]);
    setFuture((f) => f.slice(0, -1));
    return true;
  };

  return { layout, setLayout, loaded, access, message, setMessage, savedFlash, persist, record, commit, undo, redo, canUndo: past.length > 0, canRedo: future.length > 0 };
}
