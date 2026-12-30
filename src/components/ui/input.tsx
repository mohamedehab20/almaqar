import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * For `pattern` on an email field: a name, "@" and a domain with a dot. The browser alone accepts "name@host",
 * which the server refuses. Every special character is escaped: browsers compile `pattern` with the "v" flag.
 */
export const EMAIL_PATTERN = "[^\\s@]+@[^\\s@]+\\.[^\\s@.]{2,}";

export const inputBaseClass =
  "h-13 w-full rounded-md bg-surface-container-low px-4 text-sm text-on-surface outline-none transition-[background-color,box-shadow] placeholder:text-muted focus:bg-surface-container-lowest focus:ring-2 focus:ring-primary/20 disabled:opacity-60";

/** Compact field inside a room (a form, a dialog, a panel): text inputs, selects, dates and times. */
export const fieldClass =
  "h-10 w-full rounded-md bg-surface-container-low px-3 text-sm font-normal text-on-surface outline-none focus:ring-2 focus:ring-primary/40";
/** The same field on a light card (the card is surface-container-lowest, so the field gets a border). */
export const fieldOnCardClass =
  "h-10 w-full rounded-md bg-surface-container-lowest px-3 text-sm font-normal text-on-surface ghost-border outline-none focus:ring-2 focus:ring-primary/40";
/** A multi-line field (textarea) in a room. */
export const areaClass =
  "w-full rounded-md bg-surface-container-low p-3 text-sm font-normal text-on-surface outline-none focus:ring-2 focus:ring-primary/40";

type InputProps = React.ComponentProps<"input"> & {
  /** Icon shown at the start of the field (right side in RTL) */
  icon?: LucideIcon;
  /** Element pinned to the end of the field (left side in RTL), e.g. a toggle button */
  endSlot?: React.ReactNode;
};

export function Input({ icon: Icon, endSlot, className, ...props }: InputProps) {
  return (
    <div className="relative">
      {Icon && (
        <Icon
          className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-muted"
          aria-hidden
        />
      )}
      <input className={cn(inputBaseClass, Icon && "ps-12", endSlot && "pe-12", className)} {...props} />
      {endSlot && <div className="absolute end-3 top-1/2 -translate-y-1/2">{endSlot}</div>}
    </div>
  );
}
