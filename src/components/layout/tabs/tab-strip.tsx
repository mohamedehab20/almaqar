"use client";

import { LayoutDashboard, Plus, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { ROOM_ICONS } from "../room-icons";
import { MAX_TABS, tabRoom } from "./model";
import { useTabs } from "./provider";

/**
 * The open tabs under the top bar, like a browser's. Click a tab to switch, middle-click or × to close,
 * drag to reorder, «+» for a new tab (the main hall). Alt + 1…9 jump to a tab; the arrow keys move between tabs.
 */
export function TabStrip() {
  const ctx = useTabs();
  const t = useTranslations("app");
  const tPage = useTranslations();
  const rtl = useLocale() === "ar";
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // The dragged tab, read by the drop handler at once (the state only styles it)
  const dragRef = useRef<number | null>(null);
  const active = ctx?.tabs.active;

  // The active tab stays in view on narrow screens
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);

  // Alt + 1…9: the tab with that number
  useEffect(() => {
    if (!ctx) return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const n = Number(e.key);
      if (!Number.isInteger(n) || n < 1 || n > 9) return;
      const tab = ctx.tabs.list[n - 1];
      if (!tab) return;
      e.preventDefault();
      ctx.switchTo(tab.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ctx]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 2500);
    return () => clearTimeout(timer);
  }, [notice]);

  if (!ctx) return null;
  const { tabs, companySlug, switchTo, close, move, newTab, atLimit } = ctx;
  const title = (url: string) => {
    const room = tabRoom(url, companySlug);
    return room === "hall" ? tPage("hq.title") : t(`nav.${room}`);
  };
  const add = () => {
    if (!newTab()) setNotice(t("tabs.limit", { max: MAX_TABS }));
  };
  const onKeyDown = (e: React.KeyboardEvent, index: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = tabs.list[(index + (rtl ? -step : step) + tabs.list.length) % tabs.list.length];
    switchTo(next.id);
    listRef.current?.querySelector<HTMLElement>(`[data-tab-id="${next.id}"]`)?.focus();
  };

  return (
    <div className="flex h-11 shrink-0 items-end gap-1 border-b border-outline-variant/40 bg-surface-container px-2 sm:px-4">
      <div ref={listRef} role="tablist" data-tab-strip aria-label={t("tabs.label")} className="flex min-w-0 items-end gap-1 overflow-x-auto [scrollbar-width:none]">
        {tabs.list.map((tab, index) => {
          const room = tabRoom(tab.url, companySlug);
          const Icon = room === "hall" ? LayoutDashboard : ROOM_ICONS[room];
          const selected = tab.id === tabs.active;
          const name = title(tab.url);
          return (
            <div
              key={tab.id}
              draggable
              onDragStart={(e) => {
                dragRef.current = index;
                setDragFrom(index);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => dragRef.current !== null && e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (dragRef.current !== null) move(dragRef.current, index);
                dragRef.current = null;
                setDragFrom(null);
              }}
              onDragEnd={() => {
                dragRef.current = null;
                setDragFrom(null);
              }}
              className={cn(
                "group flex h-9 max-w-52 shrink-0 items-center rounded-t-lg border border-b-0 text-sm transition",
                selected ? "border-outline-variant/40 bg-surface-container-lowest font-bold text-primary" : "border-transparent text-on-surface-variant hover:bg-surface-container-low",
                dragFrom === index && "opacity-50",
              )}
            >
              <button
                type="button"
                role="tab"
                data-tab-id={tab.id}
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                title={name}
                onClick={() => switchTo(tab.id)}
                onMouseDown={(e) => e.button === 1 && e.preventDefault()}
                onAuxClick={(e) => {
                  if (e.button !== 1) return;
                  e.preventDefault();
                  close(tab.id);
                }}
                onKeyDown={(e) => onKeyDown(e, index)}
                className="flex h-full min-w-0 items-center gap-2 ps-3 pe-1"
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                <span className="truncate">{name}</span>
              </button>
              {tabs.list.length > 1 && (
                <button
                  type="button"
                  aria-label={t("tabs.close", { name })}
                  title={t("tabs.close", { name })}
                  onClick={() => close(tab.id)}
                  className="me-1 grid size-6 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              )}
            </div>
          );
        })}
      </div>
      <button
        type="button"
        onClick={add}
        aria-label={t("tabs.new")}
        title={atLimit ? t("tabs.limit", { max: MAX_TABS }) : t("tabs.new")}
        aria-disabled={atLimit}
        className={cn("mb-1 grid size-8 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container-low", atLimit && "opacity-40")}
      >
        <Plus className="size-4" aria-hidden />
      </button>
      {notice && (
        <p role="status" className="fixed inset-x-4 bottom-6 z-[60] mx-auto max-w-sm rounded-md bg-surface-container-lowest px-5 py-3 text-center text-sm font-semibold text-on-surface shadow-ambient-lg">
          {notice}
        </p>
      )}
    </div>
  );
}
