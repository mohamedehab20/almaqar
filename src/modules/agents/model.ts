/** agents: the domain types, constants and small rules. The service, the screens and the demo data all use these. */
export type { Localized } from "@/lib/localized";
import type { Localized } from "@/lib/localized";

/** general: takes any task. specialist: built for one kind of task. */
export type AgentKind = "general" | "specialist";

export type AgentStatus = "active" | "busy" | "paused";

/** A paused agent takes no tasks (the server, the screen and the demo all ask this). */
export const canTakeTask = (agent: Pick<Agent, "status">) => agent.status !== "paused";

/** The status after a pause is lifted: busy while tasks wait, otherwise active. */
export const resumedStatus = (agent: Pick<Agent, "queue">): AgentStatus => (agent.queue > 0 ? "busy" : "active");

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
