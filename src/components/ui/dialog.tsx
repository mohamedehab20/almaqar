"use client";

import { useEffect, useRef } from "react";
import { useEscape } from "@/lib/hooks";
import { cn } from "@/lib/utils";

const FIELDS = "input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])";

/**
 * A modal dialog: a dimmed backdrop that closes it, Esc to close, `aria-modal`, and focus on the first field
 * when it opens (once, so a page refreshing behind it never steals focus). `side="end"` slides it in as a
 * panel on the end side instead of centring it. Label it with `labelledBy` (the heading's id) or `label`.
 */
export function Dialog({
  onClose,
  labelledBy,
  label,
  side = "center",
  className,
  children,
}: {
  onClose: () => void;
  labelledBy?: string;
  label?: string;
  side?: "center" | "end";
  /** Classes of the panel: its width, padding and layout */
  className?: string;
  children: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useEscape(onClose);

  // A field the dialog focused itself (an inputRef) wins; otherwise the first field, else the panel
  useEffect(() => {
    const el = panel.current;
    if (!el || el.contains(document.activeElement)) return;
    (el.querySelector<HTMLElement>(FIELDS) ?? el).focus();
  }, []);

  return (
    <div className={cn("fixed inset-0 z-50", side === "center" && "grid place-items-center p-4")}>
      <button type="button" aria-hidden tabIndex={-1} className="absolute inset-0 cursor-default bg-black/40" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-label={label}
        tabIndex={-1}
        className={cn(
          "relative outline-none shadow-ambient-lg",
          side === "center" ? "w-full rounded-xl bg-surface-container-lowest" : "absolute inset-y-0 end-0 flex w-full flex-col bg-surface",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}
