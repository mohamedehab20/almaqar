/** agents: the domain types, constants and small rules. The service, the screens and the demo data all use these. */
export type { Localized } from "@/lib/localized";
import type { Localized } from "@/lib/localized";

/** general: takes any task. specialist: built for one kind of task. */
export type AgentKind = "general" | "specialist";

export type AgentStatus = "active" | "busy" | "paused";

export type Agent = {
  id: string;
  kind: AgentKind;
  name: Localized;
  /** Short tagline under the name */
  role: Localized;
  description: Localized;
  skills: Localized[];
  /** Department the specialist serves (empty for general agents) */
  area?: Localized;
  status: AgentStatus;
  tasksDone: number;
  /** Tasks waiting or running right now */
  queue: number;
};
