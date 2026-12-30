"use client";

import {
  AtSign,
  FileDown,
  FlaskConical,
  Handshake,
  Lightbulb,
  Megaphone,
  Plus,
  Radio,
  Send,
  Users,
  Wallet,
  Workflow,
  X,
  HandCoins,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useNotice, useServerState } from "@/lib/hooks";

import { useActionRunner } from "@/lib/action-runner";

import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn, roundTo } from "@/lib/utils";
import { createIdea, receiveBrief as saveReceivedBrief, sendBrief, setBriefStatus as saveBriefStatus, updateIdea } from "../actions";
import type { Brief, Criterion, DeliveryStatus, Idea, MarketingData, SentVideo, Stage } from "../model";
import { useRoomBriefs } from "../briefs-store";
import { marketingDemo } from "../demo";
import { useToday } from "@/lib/time-zone";
import { uploadErrorText, uploadFiles } from "@/modules/files/upload";
import { ClientPortal, type SubmitBrief } from "./client-portal";
import type { DeliveryActions } from "./sent-videos";
import { LabView, type Decision } from "./lab-view";
import { AccountsSection, BudgetsSection, CampaignsSection, ChannelsSection, ClientsSection } from "./sections";

type IdeaPatch = Omit<Parameters<typeof updateIdea>[0], "ideaId">;
import type { ProfitReport, ProfitSettings } from "@/modules/profitability/calc";
import { ProfitabilitySection } from "@/modules/profitability/components/profitability-section";
import { Notice } from "@/components/ui/notice";

const stages: { key: Stage; icon: typeof Lightbulb }[] = [
  { key: "bank", icon: Lightbulb },
  { key: "lab", icon: FlaskConical },
  { key: "delivery", icon: Send },
];

type Section = "pipeline" | "clients" | "accounts" | "campaigns" | "budgets" | "channels" | "profitability";

const sections: { key: Section; icon: typeof Lightbulb }[] = [
  { key: "pipeline", icon: Workflow },
  { key: "clients", icon: Users },
  { key: "accounts", icon: AtSign },
  { key: "campaigns", icon: Megaphone },
  { key: "budgets", icon: Wallet },
  { key: "channels", icon: Radio },
  { key: "profitability", icon: HandCoins },
];

const deliveryStyle: Record<DeliveryStatus, string> = {
  awaiting: "bg-tertiary-fixed text-tertiary",
  approved: "bg-success-container text-success",
  changes: "bg-danger-container text-danger",
};

/**
 * `profitability`: the report computed on the server, or null when the viewer may not see it (owner and admins).
 * `profitSettings`: the owner's «إعدادات الربحية» (null for everyone else). `companyId` null = the public demo.
 */
export function MarketingView({
  data,
  profitability = null,
  profitSettings = null,
  companyId = null,
}: {
  data: MarketingData;
  profitability?: ProfitReport | null;
  profitSettings?: ProfitSettings | null;
  companyId?: string | null;
}) {
  const t = useTranslations("marketing");
  const tErr = useTranslations("errors");
  const locale = useLocale() as "ar" | "en";
  const [ideas, setIdeas] = useServerState<Idea[]>(data.ideas);
  const { clients } = data;
  const [accounts, setAccounts] = useServerState(data.accounts);
  const [campaigns, setCampaigns] = useServerState(data.campaigns);
  const [section, setSection] = useState<Section>("pipeline");
  const [stage, setStage] = useState<Stage>("lab");
  const [selectedLabId, setSelectedLabId] = useState<string>();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);
  // Where briefs live: the demo keeps them in the browser, shared with the demo client portal in other tabs
  const [briefs, setBriefs] = useRoomBriefs(data.briefs, companyId === null);
  const [portalOpen, setPortalOpen] = useState(false);
  const [notice, setNotice] = useNotice();
  const today = useToday();
  const tp = useTranslations("marketing.portal");
  const errorText = (code: string) => (code === "forbidden" ? t("errors.forbidden") : (uploadErrorText(code, tp) ?? tErr(code)));
  const { run, pending: busy } = useActionRunner({ companyId, notify: setNotice, errorText });

  const byStage = (key: Stage) => ideas.filter((idea) => idea.stage === key);

  /**
   * Changes an idea on the screen right away and saves `patch`. If saving fails, the page reloads the saved
   * ideas, so the screen never keeps an unsaved change.
   */
  const update = (id: string, change: (idea: Idea) => Idea, patch: IdeaPatch, success?: string) => {
    const current = ideas.find((idea) => idea.id === id);
    if (!current) return;
    void run({
      optimistic: () => setIdeas((prev) => prev.map((idea) => (idea.id === id ? change(idea) : idea))),
      save: () => updateIdea({ ideaId: id, ...patch }),
      demo: () => marketingDemo.updateIdea(current, change(current)),
      success,
    });
  };

  const rate = (id: string, criterion: Criterion, value: number) => {
    const current = ideas.find((idea) => idea.id === id);
    const ratings = { ...(current?.ratings ?? { hook: 3, clarity: 3, fit: 3, effort: 3 }), [criterion]: value };
    update(id, (idea) => ({ ...idea, ratings }), { ratings });
  };

  const decide = (id: string, decision: Decision) => {
    const title = ideas.find((idea) => idea.id === id)?.title[locale] ?? "";
    const success = t(`notices.${decision}`, { title });
    if (decision === "continue") {
      const sentOn = today;
      update(
        id,
        (idea) => ({
          ...idea,
          stage: "delivery",
          delivery: { status: "awaiting", sentOn, rounds: 0 },
          // The demo shows the tested versions as sent; a real company attaches its files in the client portal
          videos:
            idea.videos ??
            (companyId === null ? idea.versions?.map((v) => ({ id: `${idea.id}-${v.id}`, name: `${idea.id}-version-${v.label.toLowerCase()}.mp4`, duration: v.duration, aspect: "9:16", sizeMb: 0, version: v.label })) : undefined),
        }),
        { stage: "delivery", delivery: { status: "awaiting", sentOn, rounds: 0 } },
        success,
      );
      setSelectedLabId(undefined);
    } else if (decision === "cancel") {
      update(id, (idea) => ({ ...idea, stage: "bank" }), { stage: "bank" }, success);
      setSelectedLabId(undefined);
    } else setNotice(success);
  };

  const moveToLab = (id: string) => {
    const ratings = ideas.find((idea) => idea.id === id)?.ratings ?? { hook: 3, clarity: 3, fit: 3, effort: 3 };
    update(id, (idea) => ({ ...idea, stage: "lab", ratings }), { stage: "lab", ratings });
    setSelectedLabId(id);
    setStage("lab");
  };

  /** Puts a new idea at the top of the bank and opens the bank. */
  const showNewIdea = (idea: Idea) => {
    setIdeas((prev) => [idea, ...prev.filter((i) => i.id !== idea.id)]);
    setSection("pipeline");
    setStage("bank");
  };

  const addIdea = (title: string) =>
    void run({
      save: () => createIdea({ companyId: companyId!, title: { ar: title, en: title } }),
      demo: () => marketingDemo.createIdea({ title: { ar: title, en: title } }),
      apply: (idea) => {
        showNewIdea(idea);
        setAdding(false);
      },
      success: t("notices.added", { title }),
    });

  /** Saves the whole delivery of an idea (its answer and its files). */
  const saveDelivery = async (idea: Idea, delivery: NonNullable<Idea["delivery"]>, videos: SentVideo[], success: string) => {
    const saved = await run({
      optimistic: () => setIdeas((prev) => prev.map((i) => (i.id === idea.id ? { ...i, delivery, videos } : i))),
      save: () => updateIdea({ ideaId: idea.id, delivery: { ...delivery, files: videos }, seen: idea.delivery && { status: idea.delivery.status, rounds: idea.delivery.rounds ?? 0 } }),
      errors: { conflict: tp("sent.changed") },
      demo: () => marketingDemo.updateIdea(idea, { ...idea, delivery, videos }),
      success,
    });
    return saved !== null;
  };
  const deliveryOf = (idea: Idea) => idea.delivery ?? { status: "awaiting" as const, sentOn: today };
  /** A new file on an approved delivery goes back to the client: they have not seen it. */
  const withNewFile = (idea: Idea) => {
    const current = deliveryOf(idea);
    return current.status === "approved" ? { ...current, status: "awaiting" as const, sentOn: today, answeredBy: undefined } : current;
  };
  const delivery: DeliveryActions = {
    addFiles: async (idea, files, version) => {
      let stored = files.map((f) => ({ name: f.name, size: f.size, path: undefined as string | undefined }));
      if (companyId) {
        const up = await uploadFiles(companyId, "ideas", files);
        if (!up.ok) {
          setNotice(errorText(up.error));
          return false;
        }
        stored = up.files;
      }
      const added = stored.map((f, i) => ({ id: `f-${Date.now()}-${i}`, name: f.name.slice(-200), duration: "", aspect: "", sizeMb: roundTo(f.size / 1_048_576, 1), version, path: f.path }));
      return saveDelivery(idea, withNewFile(idea), [...(idea.videos ?? []), ...added], tp("sent.notices.added"));
    },
    addLink: (idea, url, version) =>
      saveDelivery(idea, withNewFile(idea), [...(idea.videos ?? []), { id: `f-${Date.now()}`, name: url.replace(/^https?:\/\//, "").slice(0, 200), duration: "", aspect: "", sizeMb: 0, version, url }], tp("sent.notices.added")),
    removeFile: (idea, fileId) => saveDelivery(idea, deliveryOf(idea), (idea.videos ?? []).filter((v) => v.id !== fileId), tp("sent.notices.removed")),
    approve: (idea) => saveDelivery(idea, { ...deliveryOf(idea), status: "approved" }, idea.videos ?? [], tp("sent.notices.approved")),
    askChanges: (idea, text) => {
      const current = deliveryOf(idea);
      return saveDelivery(idea, { ...current, status: "changes", feedback: { ar: text, en: text }, rounds: (current.rounds ?? 0) + 1 }, idea.videos ?? [], tp("sent.notices.changes"));
    },
    resend: (idea) => saveDelivery(idea, { ...deliveryOf(idea), status: "awaiting", sentOn: today, answeredBy: undefined }, idea.videos ?? [], tp("sent.notices.resent")),
  };

  const newBriefs = briefs.filter((brief) => brief.status === "new").length;
  const clientOf = (brief: Brief) => clients.find((c) => c.id === brief.clientId);

  const setBriefStatus = (brief: Brief, status: Brief["status"], success?: string) =>
    run({
      save: () => saveBriefStatus({ briefId: brief.id, status }),
      demo: () => marketingDemo.setBriefStatus(brief, status),
      apply: (saved) => setBriefs((prev) => prev.map((b) => (b.id === brief.id ? { ...b, ...saved } : b))),
      success,
    });

  // A received brief becomes an idea in the idea bank, linked to the client (both saved together)
  const receiveBrief = (brief: Brief) => {
    const client = clientOf(brief);
    const type = tp(`types.${brief.type}`);
    const format = { ar: type, en: type };
    void run({
      save: () => saveReceivedBrief({ briefId: brief.id, format }),
      demo: () => marketingDemo.receiveBrief(brief, format),
      apply: (saved) => {
        showNewIdea({ ...saved.idea, client: client?.name ?? saved.idea.client });
        setBriefs((prev) => prev.map((b) => (b.id === brief.id ? { ...b, ...saved.brief } : b)));
      },
      success: tp("notices.received", { client: client?.name[locale] ?? "" }),
    });
  };

  const clarifyBrief = (brief: Brief) =>
    void setBriefStatus(brief, "clarification", tp("notices.clarify", { client: clientOf(brief)?.name[locale] ?? "" }));

  /** A brief typed by the team on the client's behalf (for example one that came by phone). */
  const submitBrief: SubmitBrief = async ({ clientId, type, objective, audience, details, budget, deadline }, file) => {
    let attachmentPath: string | null = null;
    if (companyId && file) {
      const up = await uploadFiles(companyId, "briefs", [file], clientId);
      if (!up.ok) {
        setNotice(errorText(up.error));
        return false;
      }
      attachmentPath = up.files[0].path;
    }
    const saved = await run({
      save: () => sendBrief({ clientId, type, objective, audience, details, budget, deadline: deadline || null, attachmentPath }),
      demo: () => marketingDemo.sendBrief({ clientId, type, objective, audience, details, budget, deadline, attachment: file?.name }),
      apply: (brief) => setBriefs((prev) => [brief, ...prev]),
      success: tp("notices.submitted"),
    });
    return saved !== null;
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-6 p-4 sm:p-8">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-outline-variant/40 pb-6">
          <div>
            <p className="text-xs font-semibold tracking-wider text-tertiary">
              {t("eyebrow")} · <span dir="ltr">MARKETING</span>
            </p>
            <h2 className="mt-1 text-3xl font-extrabold">{t("title")}</h2>
            <p className="mt-1 text-on-surface-variant">{t("subtitle")}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setNotice(t("notices.export"))}
              className="flex h-11 items-center gap-2 rounded-sm bg-surface-container-lowest px-4 text-sm font-semibold ghost-border hover:bg-surface-container-low"
            >
              <FileDown className="size-4" aria-hidden />
              {t("export")}
            </button>
            <button
              type="button"
              onClick={() => setPortalOpen(true)}
              className="relative flex h-11 items-center gap-2 rounded-sm bg-surface-container-lowest px-4 text-sm font-semibold text-tertiary ghost-border hover:bg-tertiary-fixed"
            >
              <Handshake className="size-4" aria-hidden />
              {tp("button")}
              {newBriefs > 0 && (
                <span className="absolute -end-2 -top-2 grid size-5 place-items-center rounded-full bg-danger text-[11px] font-bold text-white">
                  {newBriefs}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="flex h-11 items-center gap-2 rounded-sm bg-tertiary px-5 text-sm font-bold text-on-tertiary shadow-ambient transition hover:brightness-110"
            >
              <Plus className="size-4" aria-hidden />
              {t("newIdea")}
            </button>
          </div>
        </header>

        {/* Department sections */}
        <nav className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1" aria-label={t("sectionsLabel")}>
          {sections.filter(({ key }) => key !== "profitability" || profitability).map(({ key, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setSection(key)}
              aria-pressed={section === key}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm transition-colors",
                section === key
                  ? "bg-tertiary font-bold text-on-tertiary shadow-ambient"
                  : "bg-surface-container-lowest text-on-surface-variant ghost-border hover:text-on-surface",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {t(`sections.${key}`)}
            </button>
          ))}
        </nav>

        {section === "clients" && <ClientsSection clients={clients} onNotice={setNotice} />}
        {section === "accounts" && <AccountsSection accounts={accounts} setAccounts={setAccounts} clients={clients} run={run} busy={busy} />}
        {section === "campaigns" && <CampaignsSection campaigns={campaigns} setCampaigns={setCampaigns} clients={clients} run={run} busy={busy} />}
        {section === "budgets" && <BudgetsSection budgets={data.budgets} clients={clients} />}
        {section === "channels" && <ChannelsSection channels={data.channels} />}
        {section === "profitability" && profitability && <ProfitabilitySection report={profitability} settings={profitSettings} companyId={companyId ?? "demo"} demo={companyId === null} />}

        {section === "pipeline" && (
          <>
            {/* Pipeline stages */}
            <nav className="flex w-fit max-w-full flex-wrap gap-1 rounded-lg bg-surface-container-low p-1.5 ghost-border" aria-label={t("stagesLabel")}>
              {stages.map(({ key, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStage(key)}
                  aria-pressed={stage === key}
                  className={cn(
                    "flex items-center gap-2 rounded-md px-4 py-2.5 text-sm transition-colors",
                    stage === key ? "bg-surface-container-lowest font-bold shadow-ambient" : "text-on-surface-variant hover:text-on-surface",
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                  {t(`stages.${key}`)}
                  <span className="rounded-sm bg-surface-container px-1.5 font-mono text-xs">{byStage(key).length}</span>
                </button>
              ))}
            </nav>

            {stage === "lab" && (
              <LabView
                ideas={byStage("lab")}
                selectedId={selectedLabId}
                onSelect={setSelectedLabId}
                onRate={rate}
                notes={notes}
                onNotes={(id, value) => setNotes((prev) => ({ ...prev, [id]: value }))}
                onDecide={decide}
              />
            )}

            {stage === "bank" && (
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {byStage("bank").map((idea) => (
                  <li key={idea.id} className="flex flex-col rounded-lg bg-surface-container-lowest p-5 shadow-ambient ghost-border">
                    <Lightbulb className="size-5 text-tertiary" aria-hidden />
                    <h3 className="mt-3 font-bold leading-snug">{idea.title[locale]}</h3>
                    <p className="mt-1 text-sm text-muted">{idea.format[locale]}</p>
                    <button
                      type="button"
                      onClick={() => moveToLab(idea.id)}
                      className="mt-4 flex h-10 items-center justify-center gap-2 rounded-sm bg-tertiary-fixed text-sm font-semibold text-tertiary transition hover:brightness-95"
                    >
                      <FlaskConical className="size-4" aria-hidden />
                      {t("bank.toLab")}
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {stage === "delivery" && (
              <ul className="flex flex-col gap-3">
                {byStage("delivery").map((idea) => {
                  const status = idea.delivery?.status ?? "awaiting";
                  return (
                    <li key={idea.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-container-lowest p-5 shadow-ambient ghost-border">
                      <div>
                        <h3 className="font-bold">{idea.title[locale]}</h3>
                        <p className="mt-1 text-sm text-muted">
                          {idea.client[locale]} · {idea.format[locale]} · {t("delivery.sentOn")}{" "}
                          <span dir="ltr">{idea.delivery?.sentOn}</span>
                        </p>
                      </div>
                      <span className={cn("rounded-full px-3 py-1 text-xs font-semibold", deliveryStyle[status])}>
                        {t(`delivery.status.${status}`)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>

      {portalOpen && (
        <ClientPortal
          briefs={briefs}
          clients={clients}
          busy={busy}
          sent={ideas.filter((idea) => idea.stage === "delivery")}
          onClose={() => setPortalOpen(false)}
          onReceive={receiveBrief}
          onClarify={clarifyBrief}
          onSubmitBrief={submitBrief}
          delivery={delivery}
          onNotice={setNotice}
        />
      )}

      {adding && <NewIdeaDialog busy={busy} onClose={() => setAdding(false)} onAdd={addIdea} />}

      <Notice message={notice} />
    </div>
  );
}

function NewIdeaDialog({ busy, onClose, onAdd }: { busy: boolean; onClose: () => void; onAdd: (title: string) => void }) {
  const t = useTranslations("marketing");
  const [title, setTitle] = useState("");

  return (
    <Dialog onClose={onClose} labelledBy="new-idea-title" className="max-w-md p-6 sm:p-8">
      <header className="flex items-center justify-between gap-4">
        <h2 id="new-idea-title" className="text-xl font-extrabold">
          {t("dialog.title")}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("dialog.close")}
          className="grid size-9 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container-low"
        >
          <X className="size-5" aria-hidden />
        </button>
      </header>
      <form
        className="mt-6 flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (title.trim()) onAdd(title.trim());
        }}
      >
        <Field label={t("dialog.name")} htmlFor="ideaTitle">
          <Input
            id="ideaTitle"
            autoFocus
            required
            maxLength={200}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder={t("dialog.placeholder")}
            autoComplete="off"
          />
        </Field>
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className="h-11 rounded-sm bg-surface-container-low px-5 text-sm font-semibold hover:bg-surface-container">
            {t("dialog.cancel")}
          </button>
          <button type="submit" disabled={busy || !title.trim()} className="h-11 rounded-sm bg-tertiary px-6 text-sm font-bold text-on-tertiary transition hover:brightness-110 disabled:opacity-50">
            {t("dialog.add")}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
