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

export type Template = { id: string; name: Localized; description: Localized; trigger: Localized; action: Localized };
