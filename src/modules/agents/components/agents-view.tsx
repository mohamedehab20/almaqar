"use client";

import {
  Bot,
  Calculator,
  FileSignature,
  Headset,
  Network,
  Pause,
  PenLine,
  Play,
  Plus,
  Receipt,
  Send,
  Sparkles,
  UserSearch,
  X,
  type LucideIcon,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/server/action";
import { createAgent, queueTask, setAgentStatus } from "../actions";
import { agents as templates, type Agent, type AgentKind, type AgentStatus } from "../mock";

/** Icons of the ready-made agents, by template id. An added agent finds its template by its English name. */
const icons: Record<string, LucideIcon> = {
  "a-assistant": Sparkles,
  "a-coordinator": Network,
  "a-contracts": FileSignature,
  "a-quotes": Receipt,
  "a-content": PenLine,
  "a-recruiter": UserSearch,
  "a-accountant": Calculator,
  "a-support": Headset,
};

const statusStyle: Record<AgentStatus, string> = {
  active: "bg-success-container text-success",
  busy: "bg-tertiary-fixed text-tertiary",
  paused: "bg-surface-container text-on-surface-variant",
};

type Filter = AgentKind | "all";

/** Key into `icons`: the agent's own id, or its template's id. */
const iconKey = (agent: Agent) => (agent.id in icons ? agent.id : templates.find((tpl) => tpl.name.en === agent.name.en)?.id ?? "");

/**
 * "Al Jarab": the company's bag of AI agents — general agents for any task and specialists for specific ones.
 * `companyId` null = the public demo (changes stay in the browser). Running a task needs the agent runtime:
 * a queued task is logged as an `agent.task_queued` event for it to pick up.
 */
export function AgentsView({ data, companyId }: { data: Agent[]; companyId: string | null }) {
  const t = useTranslations("agents");
  const tErr = useTranslations("auth.errors");
  const locale = useLocale() as "ar" | "en";
  const router = useRouter();
  const [busy, startTransition] = useTransition();
  const [agents, setAgents] = useState(data);
  const [source, setSource] = useState(data);
  if (data !== source) {
    setSource(data);
    setAgents(data);
  }
  const [filter, setFilter] = useState<Filter>("all");
  const [assigning, setAssigning] = useState<Agent | null>(null);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  const errorText = (code: string) => (code === "forbidden" || code === "invalid" ? t(`errors.${code}`) : tErr(code));
  /** Demo: apply `local` right away. Signed in: run the action, then put the saved agent in place. */
  const run = (local: Agent, remote: () => Promise<ActionResult<Agent>>, success: string, after?: () => void) => {
    const put = (saved: Agent) => setAgents((prev) => (prev.some((a) => a.id === saved.id) ? prev.map((a) => (a.id === saved.id ? saved : a)) : [...prev, saved]));
    if (companyId === null) {
      put(local);
      after?.();
      return setNotice(success);
    }
    startTransition(async () => {
      const result = await remote();
      if (!result.ok) return setNotice(errorText(result.error));
      put(result.data);
      after?.();
      setNotice(success);
      router.refresh();
    });
  };

  const togglePaused = (agent: Agent) => {
    const status: AgentStatus = agent.status === "paused" ? (agent.queue > 0 ? "busy" : "active") : "paused";
    run(
      { ...agent, status },
      () => setAgentStatus({ agentId: agent.id, status }),
      t(status === "paused" ? "notices.paused" : "notices.resumed", { name: agent.name[locale] }),
    );
  };

  const assign = (agent: Agent, task: string) =>
    run(
      { ...agent, queue: agent.queue + 1, status: agent.status === "paused" ? "paused" : "busy" },
      () => queueTask({ agentId: agent.id, task }),
      t("notices.assigned", { name: agent.name[locale], task: task.length > 40 ? `${task.slice(0, 40)}…` : task }),
      () => setAssigning(null),
    );

  const add = (template: Agent) =>
    run(
      { ...template, id: `new-${Date.now()}`, status: "active", tasksDone: 0, queue: 0 },
      () =>
        createAgent({
          companyId: companyId!,
          kind: template.kind,
          name: template.name,
          role: template.role,
          description: template.description,
          skills: template.skills,
          area: template.area,
        }),
      t("notices.added", { name: template.name[locale] }),
      () => setAdding(false),
    );
  const missing = templates.filter((tpl) => !agents.some((a) => a.name.en === tpl.name.en));

  const sections = (["general", "specialist"] as const).filter((kind) => filter === "all" || filter === kind);
  const activeCount = agents.filter((a) => a.status !== "paused").length;
  const queueCount = agents.reduce((sum, a) => sum + a.queue, 0);
  const doneCount = agents.reduce((sum, a) => sum + a.tasksDone, 0);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-6 p-4 sm:p-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p dir="ltr" className="text-left font-mono text-xs tracking-wider text-tertiary rtl:text-right">AI // AGENTS</p>
            <h2 className="mt-1 text-2xl font-extrabold sm:text-3xl">{t("title")}</h2>
            <p className="mt-1 text-sm text-on-surface-variant">{t("subtitle")}</p>
          </div>
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex h-11 items-center gap-2 rounded-sm bg-tertiary px-5 text-sm font-bold text-on-tertiary shadow-ambient transition hover:brightness-110"
          >
            <Plus className="size-4" aria-hidden />
            {t("newAgent")}
          </button>
        </header>

        {/* Metrics */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Metric label={t("metrics.active")} value={`${activeCount} / ${agents.length}`} />
          <Metric label={t("metrics.queue")} value={String(queueCount)} />
          <Metric label={t("metrics.done")} value={doneCount.toLocaleString("en-US")} />
        </div>

        <nav className="flex w-fit gap-1 rounded-md bg-surface-container-low p-1" aria-label={t("filterLabel")}>
          {(["all", "general", "specialist"] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={cn(
                "rounded-sm px-4 py-1.5 text-sm transition-colors",
                filter === key ? "bg-surface-container-lowest font-bold text-tertiary shadow-ambient" : "text-on-surface-variant hover:text-on-surface",
              )}
            >
              {t(`filters.${key}`)}
            </button>
          ))}
        </nav>

        {agents.length === 0 && (
          <p className="rounded-lg bg-surface-container-lowest p-8 text-center text-sm text-on-surface-variant shadow-ambient ghost-border">{t("empty")}</p>
        )}

        {sections.map((kind) => (
          <section key={kind} className="flex flex-col gap-4">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-extrabold">
                <Bot className="size-5 text-tertiary" aria-hidden />
                {t(`sections.${kind}.title`)}
              </h3>
              <p className="mt-0.5 text-sm text-on-surface-variant">{t(`sections.${kind}.desc`)}</p>
            </div>
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {agents
                .filter((a) => a.kind === kind)
                .map((agent) => (
                  <AgentCard
                    key={agent.id}
                    agent={agent}
                    onAssign={() => setAssigning(agent)}
                    onTogglePaused={() => togglePaused(agent)}
                  />
                ))}
            </ul>
          </section>
        ))}
      </div>

      {assigning && <AssignDialog agent={assigning} busy={busy} onClose={() => setAssigning(null)} onSubmit={(task) => assign(assigning, task)} />}
      {adding && <AddDialog templates={missing} busy={busy} onClose={() => setAdding(false)} onAdd={add} />}

      {notice && (
        <p role="status" className="fixed inset-x-4 bottom-6 z-[60] mx-auto max-w-md rounded-md bg-inverse-surface px-5 py-3 text-center text-sm font-semibold text-inverse-on-surface shadow-ambient-lg">
          {notice}
        </p>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-surface-container-lowest p-5 shadow-ambient ghost-border">
      <p className="text-sm text-on-surface-variant">{label}</p>
      <p dir="ltr" className="mt-2 text-start text-3xl font-black rtl:text-right">{value}</p>
    </div>
  );
}

function AgentCard({ agent, onAssign, onTogglePaused }: { agent: Agent; onAssign: () => void; onTogglePaused: () => void }) {
  const t = useTranslations("agents");
  const locale = useLocale() as "ar" | "en";
  const Icon = icons[iconKey(agent)] ?? Bot;
  const paused = agent.status === "paused";

  return (
    <li className={cn("flex flex-col gap-4 rounded-lg bg-surface-container-lowest p-5 shadow-ambient ghost-border", paused && "opacity-70")}>
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "grid size-12 shrink-0 place-items-center rounded-md",
            agent.kind === "general" ? "bg-secondary-container text-on-secondary-container" : "bg-primary-fixed text-primary",
          )}
        >
          <Icon className="size-6" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h4 className="font-extrabold">{agent.name[locale]}</h4>
          <p className="text-xs text-muted">{agent.area ? `${agent.role[locale]} · ${agent.area[locale]}` : agent.role[locale]}</p>
        </div>
        <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold", statusStyle[agent.status])}>{t(`status.${agent.status}`)}</span>
      </div>

      <p className="text-sm leading-6 text-on-surface-variant">{agent.description[locale]}</p>

      <ul className="flex flex-wrap gap-1.5" aria-label={t("skills")}>
        {agent.skills.map((skill) => (
          <li key={skill.en} className="rounded-full bg-surface-container-low px-2.5 py-1 text-xs">
            {skill[locale]}
          </li>
        ))}
      </ul>

      <div className="mt-auto flex items-center gap-2 border-t border-outline-variant/30 pt-4">
        <p className="flex-1 text-xs text-muted">
          {t("stats", { done: agent.tasksDone, queue: agent.queue })}
        </p>
        <button
          type="button"
          onClick={onTogglePaused}
          aria-label={t(paused ? "resume" : "pause", { name: agent.name[locale] })}
          title={t(paused ? "resume" : "pause", { name: agent.name[locale] })}
          className="grid size-9 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container"
        >
          {paused ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
        </button>
        <button
          type="button"
          onClick={onAssign}
          className="flex h-9 items-center gap-1.5 rounded-sm bg-primary px-4 text-sm font-bold text-on-primary hover:brightness-110"
        >
          <Send className="size-3.5 rtl:-scale-x-100" aria-hidden />
          {t("assign")}
        </button>
      </div>
    </li>
  );
}

/** Ready-made agents not in the company yet; picking one adds it. */
function AddDialog({ templates, busy, onClose, onAdd }: { templates: Agent[]; busy: boolean; onClose: () => void; onAdd: (template: Agent) => void }) {
  const t = useTranslations("agents");
  const locale = useLocale() as "ar" | "en";

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-agent-title"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[85dvh] w-full max-w-lg flex-col gap-4 rounded-lg bg-surface-container-lowest p-6 shadow-ambient-lg"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="add-agent-title" className="text-lg font-extrabold">{t("add.title")}</h2>
            <p className="mt-1 text-sm text-on-surface-variant">{t("add.hint")}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t("dialog.close")} className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-surface-container">
            <X className="size-5" aria-hidden />
          </button>
        </div>
        {templates.length === 0 ? (
          <p className="rounded-sm bg-surface-container-low p-4 text-center text-sm text-on-surface-variant">{t("add.allAdded")}</p>
        ) : (
          <ul className="-mx-2 flex min-h-0 flex-col gap-1 overflow-y-auto">
            {templates.map((template) => {
              const Icon = icons[iconKey(template)] ?? Bot;
              return (
                <li key={template.id}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onAdd(template)}
                    className="flex w-full items-center gap-3 rounded-md p-2 text-start hover:bg-surface-container-low disabled:opacity-50"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary-fixed text-primary">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold">{template.name[locale]}</span>
                      <span className="block truncate text-xs text-muted">{template.role[locale]}</span>
                    </span>
                    <Plus className="size-4 text-primary" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function AssignDialog({ agent, busy, onClose, onSubmit }: { agent: Agent; busy: boolean; onClose: () => void; onSubmit: (task: string) => void }) {
  const t = useTranslations("agents");
  const locale = useLocale() as "ar" | "en";
  const [task, setTask] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="assign-title"
        noValidate
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          const body = task.trim();
          if (!body) {
            setError(true);
            return;
          }
          onSubmit(body);
        }}
        className="flex w-full max-w-lg flex-col gap-4 rounded-lg bg-surface-container-lowest p-6 shadow-ambient-lg"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="assign-title" className="text-lg font-extrabold">{t("dialog.title", { name: agent.name[locale] })}</h2>
            <p className="mt-1 text-sm text-on-surface-variant">{t(agent.kind === "general" ? "dialog.hintGeneral" : "dialog.hintSpecialist")}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t("dialog.close")} className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-surface-container">
            <X className="size-5" aria-hidden />
          </button>
        </div>
        {agent.status === "paused" && <p className="rounded-sm bg-tertiary-fixed px-3 py-2 text-xs text-tertiary">{t("dialog.pausedWarning")}</p>}
        <textarea
          autoFocus
          value={task}
          onChange={(event) => {
            setTask(event.target.value);
            setError(false);
          }}
          rows={5}
          aria-label={t("dialog.task")}
          aria-invalid={error}
          placeholder={t(agent.kind === "general" ? "dialog.placeholderGeneral" : "dialog.placeholderSpecialist")}
          className={cn(
            "w-full resize-y rounded-sm bg-surface-container-low p-3 text-sm outline-none placeholder:text-muted focus:bg-surface-container-lowest focus:ring-2 focus:ring-primary/20",
            error && "ring-2 ring-danger/40",
          )}
        />
        {error && <p className="-mt-2 text-xs text-danger">{t("dialog.empty")}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="h-10 rounded-sm px-4 text-sm font-semibold text-on-surface-variant hover:bg-surface-container">
            {t("dialog.cancel")}
          </button>
          <button type="submit" disabled={busy} className="flex h-10 items-center gap-2 rounded-sm bg-primary px-5 text-sm font-bold text-on-primary hover:brightness-110 disabled:opacity-50">
            <Send className="size-4 rtl:-scale-x-100" aria-hidden />
            {t("dialog.send")}
          </button>
        </div>
      </form>
    </div>
  );
}
