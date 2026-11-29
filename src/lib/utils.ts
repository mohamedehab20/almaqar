import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Keeps `value` between `min` and `max`. */
export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Rounds to `digits` decimal places. */
export const roundTo = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits;

/** Two digits for dates and times: 7 → "07". */
export const pad2 = (n: number) => String(n).padStart(2, "0");
