/** The Automation room for the public demo (/c/demo): sample workflows, runs, flows and figures. */
import { currentUserId, members } from "@/modules/company/mock";
import { automationStats, flows } from "./mock";
import type { AutomationData } from "./service";
import type { Localized } from "@/lib/localized";
import { relativeTime, type AutomationFlow } from "./model";
import { runs, startRunState, workflows, type Workflow, type WorkflowRun, type WorkflowTemplate } from "./workflows";

export function demoAutomationData(): AutomationData {
  return {
    meId: currentUserId,
    people: members.map((m) => ({ id: m.id, name: m.name, title: m.title })),
    workflows,
    runs,
    flows,
    stats: automationStats,
  };
}

/**
 * The public demo's answers to the automation actions: what automation/service.ts returns for the same input,
 * made up in the browser. tests/db/demo-parity.test.ts runs both and compares them.
 */
export const automationDemo = {
  createWorkflowFromTemplate: (template: WorkflowTemplate, key: string): Workflow => ({
    id: key,
    name: template.name,
    steps: template.steps.map((step, i) => ({ ...step, id: `${key}-st-${i}` })),
  }),
  createFlow: (flow: Omit<AutomationFlow, "id" | "runs" | "lastRun" | "enabled">): AutomationFlow => ({
    ...flow,
    id: `new-${Date.now()}`,
    runs: 0,
    lastRun: relativeTime(null),
    enabled: true,
  }),
  /** A new run: the starter completes step 0, like the server's startOperation. */
  startRun: (workflow: Workflow, subject: Localized, byId: string): WorkflowRun => ({
    id: `run-${Date.now()}`,
    workflowId: workflow.id,
    subject,
    ...startRunState(workflow.steps.length, byId, new Date().toISOString()),
  }),
};
