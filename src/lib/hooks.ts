import { useLocale } from "next-intl";
import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";

/** A short status message that hides itself after `ms`. Returns `[notice, setNotice]` like `useState`. */
export function useNotice(ms = 3500) {
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), ms);
    return () => clearTimeout(timer);
  }, [notice, ms]);
  return [notice, setNotice] as const;
}

/**
 * A local copy of data from the server that the screen may change right away. It is replaced
 * whenever the server sends new data (for example after `router.refresh()`), without an effect.
 */
export function useServerState<T>(data: T): [T, Dispatch<SetStateAction<T>>] {
  const [state, setState] = useState(data);
  const [source, setSource] = useState(data);
  if (data !== source) {
    setSource(data);
    setState(data);
  }
  return [state, setState];
}

/** Calls `onEscape` when Escape is pressed (dialogs, drawers, menus). Pass `active: false` while closed. */
export function useEscape(onEscape: () => void, active = true) {
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onEscape();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onEscape, active]);
}

/**
 * A date formatter for the current language, always with Latin digits (the app's rule for numbers).
 * `options` may be written inline: the formatter is rebuilt only when the options really change.
 */
export function useDateFormat(options: Intl.DateTimeFormatOptions) {
  const locale = useLocale();
  const key = JSON.stringify(options);
  return useMemo(() => new Intl.DateTimeFormat(`${locale}-u-nu-latn`, JSON.parse(key) as Intl.DateTimeFormatOptions), [locale, key]);
}
