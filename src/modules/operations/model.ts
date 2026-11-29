/** operations: the domain types, constants and small rules. The service, the screens and the demo data all use these. */
export type { Localized } from "@/lib/localized";
import type { Localized } from "@/lib/localized";

export type OpsCategory = "contracts" | "purchasing" | "finance" | "maintenance" | "operations" | "sales";

export type RowNature = "human" | "automated" | "autoCompleted";

export type RowStatus = "pending" | "processing" | "done" | "review";

export type WorkflowRow = {
  id: string;
  code: string;
  category: OpsCategory;
  title: Localized;
  categoryLabel: Localized;
  owner: { name: Localized; role: Localized; bot?: boolean };
  step: { title: Localized; by: Localized; tone: "danger" | "info" | "muted" };
  nature: RowNature;
  deciders: string[] | Localized;
  status: RowStatus;
};
