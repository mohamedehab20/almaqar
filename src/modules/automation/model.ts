/** automation: the domain types, constants and small rules. The service, the screens and the demo data all use these. */
export type { Localized } from "@/lib/localized";
import type { Localized } from "@/lib/localized";

export type AutomationFlow = {
  id: string;
  name: Localized;
  trigger: Localized;
  condition?: Localized;
  action: Localized;
  runs: number;
  lastRun: Localized;
  enabled: boolean;
};

const DAY = 86_400_000;

/** "من ٣ ساعات" / "3 hours ago": the short relative time the flow cards show (server and demo). */
export function relativeTime(at: Date | null, now = Date.now()): Localized {
  if (!at) return { ar: "لسه ما اشتغلش", en: "Not run yet" };
  const minutes = Math.max(0, Math.round((now - at.getTime()) / 60_000));
  if (minutes < 1) return { ar: "الآن", en: "Just now" };
  if (minutes < 60) return { ar: `من ${minutes} دقيقة`, en: `${minutes} min ago` };
  const hours = Math.round(minutes / 60);
  if (hours < 24) return { ar: `من ${hours} ساعة`, en: `${hours} h ago` };
  if (now - at.getTime() < 2 * DAY) return { ar: "أمس", en: "Yesterday" };
  const days = Math.round((now - at.getTime()) / DAY);
  return { ar: `من ${days} يوم`, en: `${days} days ago` };
}

export type Template = { id: string; name: Localized; description: Localized; trigger: Localized; action: Localized };
