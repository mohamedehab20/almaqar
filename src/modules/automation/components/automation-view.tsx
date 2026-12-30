"use client";

import {
  ArrowLeft,
  ArrowRight,
  Bot,
  ChartColumn,
  ChevronDown,
  CirclePlus,
  Clock,
  Filter,
  GitBranch,
  LayoutGrid,
  Play,
  Sparkles,
  Trash2,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useNotice, useServerState } from "@/lib/hooks";

import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import { cn } from "@/lib/utils";
import { uploadErrorText, uploadFiles } from "@/modules/files/upload";
import type { ErrorCode } from "@/server/errors";
import { useActionRunner } from "@/lib/action-runner";

import { createFlow, createFlowFromTemplate, createWorkflow, deleteFlow, deleteWorkflow, updateFlow, updateWorkflow } from "../actions";
import { templates } from "../templates";
import { automationDemo } from "../demo";
import { type AutomationFlow } from "../model";
import type { AutomationData } from "../service";
import { workflowTemplates, type Workflow, type WorkflowRun, type WorkflowTemplate } from "../workflows";
import { WorkflowBuilderDialog, type BuilderStart } from "./workflow-builder-dialog";
import { WorkflowsSection } from "./workflows-section";
import { Notice } from "@/components/ui/notice";


/**
 * Automation room: approval workflows (builder, templates, runs) and automated flows (trigger → action).
 * `companyId` null = the public demo (changes stay in the browser); a real company saves through the actions.
 */
export function AutomationView({ data, companyId }: { data: AutomationData; companyId: string | null }) {
  const t = useTranslations("automation");
  const tErr = useTranslations("errors");
  const locale = useLocale() as "ar" | "en";
  const Arrow = locale === "ar" ? ArrowLeft : ArrowRight;
  const members = data.people;
  const automationStats = data.stats;
  const [flows, setFlows] = useServerState<AutomationFlow[]>(data.flows);
  const [creating, setCreating] = useState(false);
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [view, setView] = useState<"all" | "workflows" | "flows" | "templates">("all");
  const [workflows, setWorkflows] = useServerState<Workflow[]>(data.workflows);
  const [runs, setRuns] = useServerState<WorkflowRun[]>(data.runs);

  const [focusWorkflowId, setFocusWorkflowId] = useState<string>();
  const [building, setBuilding] = useState<BuilderStart | null>(null);
  const [notice, setNotice] = useNotice();
  const { run, pending } = useActionRunner({
    companyId,
    notify: setNotice,
    errorText: (code) => uploadErrorText(code, t) ?? (code === "forbidden" ? t("notices.forbidden") : tErr(code)),
  });
  /** Adds a workflow (or keeps the saved one) and opens the workflows section on it. */
  const showWorkflow = (workflow: Workflow) => {
    setWorkflows((prev) => (prev.some((w) => w.id === workflow.id) ? prev : [...prev, workflow]));
    setFocusWorkflowId(workflow.id);
  };

  /** Opens the builder on the template's steps, to choose who does each one before it is saved. */
  const applyWorkflowTemplate = (template: WorkflowTemplate) =>
    setBuilding({
      mode: "new",
      name: template.name,
      steps: template.steps.map((s) => ({ title: s.title, assigneeId: members.some((m) => m.id === s.assigneeId) ? s.assigneeId : data.meId })),
    });

  const activeCount = flows.filter((flow) => flow.enabled).length;
  const toggle = (id: string) => {
    const flow = flows.find((f) => f.id === id);
    if (!flow) return;
    void run<unknown>({
      optimistic: () => setFlows((prev) => prev.map((f) => (f.id === id ? { ...f, enabled: !f.enabled } : f))),
      save: () => updateFlow({ flowId: id, enabled: !flow.enabled }),
      demo: () => null,
      success: t(flow.enabled ? "flows.off" : "flows.on"),
    });
  };
  /** Resolves to true once the flow is saved (the form stays open until then). */
  const addFlow = async (flow: Omit<AutomationFlow, "id" | "runs" | "lastRun" | "enabled">, templateId?: string) => {
    const saved = await run<AutomationFlow>({
      save: () =>
        templateId
          ? createFlowFromTemplate({ companyId: companyId!, templateId })
          : createFlow({ companyId: companyId!, name: flow.name, trigger: flow.trigger, condition: flow.condition ?? null, action: flow.action }),
      demo: () => automationDemo.createFlow(flow),
      apply: (created) => {
        setFlows((prev) => [created, ...prev.filter((f) => f.id !== created.id)]);
        setView((v) => (v === "templates" ? "all" : v));
      },
      success: t("notices.created", { name: flow.name[locale] }),
    });
    return saved !== null;
  };
  const removeFlow = (flow: AutomationFlow) => {
    if (!window.confirm(t("flows.deleteConfirm", { name: flow.name[locale] }))) return;
    void run<unknown>({
      save: () => deleteFlow({ flowId: flow.id }),
      demo: () => null,
      apply: () => setFlows((prev) => prev.filter((f) => f.id !== flow.id)),
      success: t("notices.flowDeleted", { name: flow.name[locale] }),
    });
  };
  const removeWorkflow = (workflow: Workflow) => {
    if (!window.confirm(t("workflows.deleteConfirm", { name: workflow.name[locale] }))) return;
    void run<unknown>({
      save: () => deleteWorkflow({ workflowId: workflow.id }),
      demo: () => (runs.some((r) => r.workflowId === workflow.id && (r.status === "in_progress" || r.status === "changes_requested")) ? { error: "conflict" } : null),
      apply: () => setWorkflows((prev) => prev.filter((w) => w.id !== workflow.id)),
      errors: { conflict: t("workflows.notices.deleteOpenRuns") },
      success: t("workflows.notices.deleted", { name: workflow.name[locale] }),
    });
  };

  /** A workflow from the builder: a company uploads its new files first, then saves it. Resolves to true once saved. */
  const saveBuiltWorkflow = async (built: Workflow, files: Map<string, File>) => {
    const editing = building?.mode === "edit" ? building.workflow : null;
    const saved = await run<{ id: string }>({
      save: async () => {
        const all = built.attachments ?? [];
        const picked = all.filter((a) => files.has(a.id));
        const uploaded = await uploadFiles(companyId!, "workflows", picked.map((a) => files.get(a.id)!));
        if (!uploaded.ok) return { ok: false, error: uploaded.error as ErrorCode };
        const fresh = new Map(picked.map((a, i) => [a.id, uploaded.files[i]]));
        // Files saved before keep their place in storage
        const attachments = all.flatMap((a) => {
          const file = fresh.get(a.id) ?? (a.path ? { path: a.path, name: a.name, size: a.size, type: a.type } : null);
          return file ? [{ id: a.id, ...file }] : [];
        });
        if (!editing) return createWorkflow({ companyId: companyId!, name: built.name, steps: built.steps.map((s) => ({ title: s.title, assigneeId: s.assigneeId })), attachments });
        return updateWorkflow({ workflowId: editing.id, name: built.name, steps: built.steps, attachments });
      },
      demo: () => {
        const moved = editing && (editing.steps.length !== built.steps.length || editing.steps.some((s, i) => s.id !== built.steps[i].id));
        const open = editing && runs.some((r) => r.workflowId === editing.id && (r.status === "in_progress" || r.status === "changes_requested"));
        return moved && open ? { error: "conflict" } : built;
      },
      apply: (result) => {
        // The demo keeps it here; a company's page reloads its workflows
        if (result === built) {
          if (editing) setWorkflows((prev) => prev.map((w) => (w.id === built.id ? built : w)));
          else showWorkflow(built);
        }
        // The workflows section opens on it
        setFocusWorkflowId(result.id);
        if (view !== "all") setView("workflows");
      },
      errors: { conflict: t("workflows.notices.editOpenRuns") },
      success: t(editing ? "workflows.notices.saved" : "workflows.notices.created", { name: built.name[locale] }),
    });
    return saved !== null;
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-6 p-4 sm:p-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p dir="ltr" className="text-left font-mono text-xs tracking-wider text-tertiary rtl:text-right">
              AUTOMATION_ENGINE // WORKFLOWS
            </p>
            <h2 className="mt-1 text-2xl font-extrabold sm:text-3xl">{t("title")}</h2>
            <p className="mt-1 flex items-center gap-2 text-sm text-on-surface-variant">
              <span className="size-2 rounded-full bg-primary-container" />
              {t("engine")} <span className="font-mono" dir="ltr">v4.8</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {(
              [
                ["all", LayoutGrid, null],
                ["workflows", GitBranch, null],
                ["flows", Zap, flows.length],
                ["templates", Sparkles, templates.length + workflowTemplates.length],
              ] as const
            ).map(([key, Icon, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => setView(key)}
                aria-pressed={view === key}
                className={cn(
                  "flex h-11 items-center gap-2 rounded-sm px-4 text-sm font-semibold ghost-border transition-colors",
                  view === key ? "bg-tertiary text-on-tertiary" : "bg-surface-container-lowest hover:bg-surface-container-low",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {t(`views.${key}`)}
                {count !== null && (
                  <span className={cn("rounded-sm px-1.5 font-mono text-xs", view === key ? "bg-white/20" : "bg-surface-container")}>{count}</span>
                )}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setAnalysisOpen((open) => !open)}
              aria-expanded={analysisOpen}
              aria-controls="automation-analysis"
              className={cn(
                "flex h-11 items-center gap-2 rounded-sm px-4 text-sm font-semibold ghost-border transition-colors",
                analysisOpen ? "bg-primary-fixed text-primary" : "bg-surface-container-lowest hover:bg-surface-container-low",
              )}
            >
              <ChartColumn className="size-4" aria-hidden />
              {t("analysis")}
              <ChevronDown className={cn("size-4 transition-transform", analysisOpen && "rotate-180")} aria-hidden />
            </button>
            {/* Design an approval workflow (opens the builder) */}
            <button
              type="button"
              onClick={() => setBuilding({ mode: "new" })}
              className="flex h-11 items-center gap-2 rounded-sm bg-surface-container-lowest px-5 text-sm font-bold text-tertiary ghost-border transition hover:bg-tertiary-fixed"
            >
              <GitBranch className="size-4" aria-hidden />
              {t("workflows.create")}
            </button>
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="flex h-11 items-center gap-2 rounded-sm bg-tertiary px-5 text-sm font-bold text-on-tertiary shadow-ambient transition hover:brightness-110"
            >
              <CirclePlus className="size-4" aria-hidden />
              {t("newFlow")}
            </button>
          </div>
        </header>

        {building && (
          <WorkflowBuilderDialog
            people={members}
            meId={data.meId}
            start={building}
            onClose={() => setBuilding(null)}
            onSave={saveBuiltWorkflow}
          />
        )}

        {analysisOpen && (
          <section id="automation-analysis" aria-label={t("analysis")} className="grid gap-4 md:grid-cols-3">
            <Stat icon={Bot} label={t("stats.rate")} value={`${automationStats.automationRate}%`} sub={t("stats.perWeek", { count: automationStats.perWeek.toLocaleString("en-US") })} progress={automationStats.automationRate / 100} />
            <Stat icon={Zap} label={t("stats.active")} value={`${activeCount}/${flows.length}`} sub={t("stats.activeSub")} progress={flows.length ? activeCount / flows.length : 0} />
            <Stat icon={Clock} label={t("stats.saved")} value={String(automationStats.hoursSaved)} sub={t("stats.savedSub")} />
          </section>
        )}

        {/* Approval workflows */}
        {(view === "all" || view === "workflows") && (
          <WorkflowsSection
            key={focusWorkflowId ?? "default"}
            workflows={workflows}
            runs={runs}
            setRuns={setRuns}
            meId={data.meId}
            people={members}
            companyId={companyId}
            initialWorkflowId={focusWorkflowId}
            onNotice={setNotice}
            onEdit={(workflow) => setBuilding({ mode: "edit", workflow })}
            onDelete={removeWorkflow}
          />
        )}

        {(view === "all" || view === "flows") && (
          <section className="flex flex-col gap-3">
            <h3 className="text-lg font-extrabold">{t("flows.title")}</h3>
            <ul className="flex flex-col gap-3">
              {flows.map((flow) => (
                <li
                  key={flow.id}
                  className={cn("rounded-lg bg-surface-container-lowest p-5 shadow-ambient ghost-border transition-opacity", !flow.enabled && "opacity-60")}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="grid size-10 place-items-center rounded-md bg-tertiary-fixed text-tertiary">
                        <Zap className="size-5" aria-hidden />
                      </span>
                      <div>
                        <h4 className="font-bold">{flow.name[locale]}</h4>
                        <p className="text-xs text-muted">
                          {t("flows.runs", { count: flow.runs })} · {t("flows.lastRun")}: {flow.lastRun[locale]}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={flow.enabled}
                      aria-label={t("flows.toggle", { name: flow.name[locale] })}
                      onClick={() => toggle(flow.id)}
                      className="flex items-center gap-2 text-xs font-semibold"
                    >
                      <span className={flow.enabled ? "text-success" : "text-muted"}>{t(flow.enabled ? "flows.on" : "flows.off")}</span>
                      <span className={cn("relative h-5 w-9 rounded-full transition-colors", flow.enabled ? "bg-success" : "bg-outline-variant")}>
                        <span className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow transition-[inset-inline-start]", flow.enabled ? "start-[1.125rem]" : "start-0.5")} />
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => removeFlow(flow)}
                      aria-label={t("flows.delete", { name: flow.name[locale] })}
                      title={t("flows.delete", { name: flow.name[locale] })}
                      className="grid size-8 place-items-center rounded-full text-muted hover:bg-danger-container hover:text-danger disabled:opacity-50"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                    </div>
                  </div>

                  {/* Trigger → Condition → Action */}
                  <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
                    <Step icon={Play} label={t("steps.trigger")} text={flow.trigger[locale]} className="bg-primary-fixed/60 text-primary" />
                    {flow.condition && (
                      <>
                        <Arrow className="size-4 shrink-0 text-muted" aria-hidden />
                        <Step icon={Filter} label={t("steps.condition")} text={flow.condition[locale]} className="bg-surface-container text-on-surface" />
                      </>
                    )}
                    <Arrow className="size-4 shrink-0 text-muted" aria-hidden />
                    <Step icon={Zap} label={t("steps.action")} text={flow.action[locale]} className="bg-tertiary-fixed text-tertiary" />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Templates */}
        {(view === "all" || view === "templates") && (
          <section className="flex flex-col gap-3">
            <h3 className="flex items-center gap-2 text-lg font-extrabold">
              <Sparkles className="size-5 text-tertiary" aria-hidden />
              {t("templates.title")}
            </h3>
            {/* Workflow templates (steps + owners) */}
            <ul className="flex flex-col gap-4">
              {workflowTemplates.map((template) => (
                <li key={template.id} className="rounded-lg bg-surface-container-lowest p-5 shadow-ambient ring-1 ring-tertiary/30">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <span className="inline-flex items-center gap-1 rounded-sm bg-tertiary-fixed px-2 py-0.5 text-[11px] font-bold text-tertiary">
                        <GitBranch className="size-3" aria-hidden />
                        {t("templates.workflowBadge", { count: template.steps.length })}
                      </span>
                      <h4 className="mt-2 text-lg font-bold">{template.name[locale]}</h4>
                      <p className="mt-1 text-sm text-on-surface-variant">{template.description[locale]}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => applyWorkflowTemplate(template)}
                      className="h-10 shrink-0 rounded-sm bg-tertiary px-5 text-sm font-bold text-on-tertiary transition hover:brightness-110"
                    >
                      {t("templates.use")}
                    </button>
                  </div>
                  <ol className="mt-4 flex flex-wrap items-center gap-2">
                    {template.steps.map((step, index) => {
                      const owner = members.find((m) => m.id === step.assigneeId);
                      return (
                        <li key={index} className="flex items-center gap-2">
                          {index > 0 && <Arrow className="size-3.5 shrink-0 text-muted" aria-hidden />}
                          <span className="flex items-center gap-2 rounded-md bg-surface-container-low px-3 py-2">
                            <span className="grid size-5 place-items-center rounded-full bg-tertiary text-[10px] font-bold text-on-tertiary">{index + 1}</span>
                            <span className="text-sm font-semibold">{step.title[locale]}</span>
                            {owner && <span className="text-xs text-muted">· {owner.name[locale]}</span>}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                </li>
              ))}
            </ul>

            {/* Automation templates (trigger → action) */}
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {templates.map((template) => (
                <li key={template.id} className="flex flex-col rounded-lg bg-surface-container-lowest p-5 shadow-ambient ghost-border">
                  <h4 className="font-bold">{template.name[locale]}</h4>
                  <p className="mt-1 flex-1 text-sm text-on-surface-variant">{template.description[locale]}</p>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => void addFlow({ name: template.name, trigger: template.trigger, action: template.action }, template.id)}
                    className="disabled:opacity-50 mt-4 h-10 rounded-sm bg-tertiary-fixed text-sm font-semibold text-tertiary transition hover:brightness-95"
                  >
                    {t("templates.use")}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {creating && (
        <NewFlowDialog
          busy={pending}
          onClose={() => setCreating(false)}
          onCreate={async (flow) => {
            if (await addFlow(flow)) setCreating(false);
          }}
        />
      )}

      <Notice message={notice} />
    </div>
  );
}

function Stat({ icon: Icon, label, value, sub, progress }: { icon: LucideIcon; label: string; value: string; sub: string; progress?: number }) {
  return (
    <section className="rounded-lg bg-surface-container-lowest p-5 shadow-ambient ghost-border">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-bold">{label}</h3>
        <span className="grid size-10 place-items-center rounded-md bg-primary-fixed text-primary">
          <Icon className="size-5" aria-hidden />
        </span>
      </div>
      <p className="mt-3 text-4xl font-extrabold">
        <span dir="ltr">{value}</span>
      </p>
      <p className="mt-1 text-xs text-on-surface-variant">{sub}</p>
      {progress !== undefined && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-container">
          <div className="h-full rounded-full bg-primary-container" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}
    </section>
  );
}

function Step({ icon: Icon, label, text, className }: { icon: LucideIcon; label: string; text: string; className: string }) {
  return (
    <span className={cn("flex items-center gap-2 rounded-md px-3 py-2", className)}>
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className="text-xs opacity-70">{label}:</span>
      <span className="font-semibold">{text}</span>
    </span>
  );
}

function NewFlowDialog({
  busy,
  onClose,
  onCreate,
}: {
  busy: boolean;
  onClose: () => void;
  onCreate: (flow: Omit<AutomationFlow, "id" | "runs" | "lastRun" | "enabled">) => void;
}) {
  const t = useTranslations("automation");

  return (
    <Dialog onClose={onClose} labelledBy="new-flow-title" className="max-w-lg p-6 sm:p-8">
      <header className="flex items-center justify-between gap-4">
        <h2 id="new-flow-title" className="text-xl font-extrabold">{t("dialog.title")}</h2>
        <button type="button" onClick={onClose} aria-label={t("dialog.close")} className="grid size-9 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container-low">
          <X className="size-5" aria-hidden />
        </button>
      </header>
      <form
        className="mt-6 flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const text = (name: string) => {
            const value = String(data.get(name) ?? "").trim();
            return { ar: value, en: value };
          };
          const condition = text("condition");
          onCreate({ name: text("name"), trigger: text("trigger"), condition: condition.ar ? condition : undefined, action: text("action") });
        }}
      >
        <Field label={t("dialog.name")} htmlFor="flowName">
          <Input id="flowName" name="name" autoFocus required pattern=".*\S.*" maxLength={120} placeholder={t("dialog.placeholders.name")} autoComplete="off" />
        </Field>
        <Field label={`1 · ${t("steps.trigger")}`} htmlFor="flowTrigger" hint={t("dialog.hints.trigger")}>
          <Input id="flowTrigger" name="trigger" required pattern=".*\S.*" maxLength={200} placeholder={t("dialog.placeholders.trigger")} autoComplete="off" />
        </Field>
        <Field label={`2 · ${t("steps.condition")} (${t("dialog.optional")})`} htmlFor="flowCondition">
          <Input id="flowCondition" name="condition" maxLength={200} placeholder={t("dialog.placeholders.condition")} autoComplete="off" />
        </Field>
        <Field label={`3 · ${t("steps.action")}`} htmlFor="flowAction">
          <Input id="flowAction" name="action" required pattern=".*\S.*" maxLength={300} placeholder={t("dialog.placeholders.action")} autoComplete="off" />
        </Field>
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="h-11 rounded-sm bg-surface-container-low px-5 text-sm font-semibold hover:bg-surface-container">
            {t("dialog.cancel")}
          </button>
          <button type="submit" disabled={busy} className="h-11 rounded-sm bg-tertiary px-6 text-sm font-bold text-on-tertiary transition hover:brightness-110 disabled:opacity-50">
            {t("dialog.create")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
