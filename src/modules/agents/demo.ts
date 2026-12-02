import { canTakeTask, type Agent, type AgentStatus } from "./model";

/**
 * The public demo's answers to the agents actions: what agents/service.ts returns for the same input,
 * made up in the browser. tests/db/demo-parity.test.ts runs both and compares them.
 */
export const agentsDemo = {
  setAgentStatus: (agent: Agent, status: AgentStatus): Agent => ({ ...agent, status }),
  queueTask: (agent: Agent): Agent | { error: string } => (canTakeTask(agent) ? { ...agent, queue: agent.queue + 1, status: "busy" } : { error: "invalid" }),
  /** A ready-made agent added to the company: active, nothing done or waiting yet. */
  createAgent: (template: Agent): Agent => ({ ...template, id: `new-${Date.now()}`, status: "active", tasksDone: 0, queue: 0 }),
};
