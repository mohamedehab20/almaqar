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
import { useEffect, useRef, useState, useTransition } from "react";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/server/action";
import { createIdea, sendBrief, setBriefStatus as saveBriefStatus, updateIdea } from "../actions";
import { type Criterion, type DeliveryStatus, type Idea, type Stage } from "../mock";
import type { Brief } from "../briefs-mock";
import { updateBriefs, useBriefs } from "../briefs-store";
import type { Campaign, ChannelStat, Client, SocialAccount } from "../sections-mock";
import { ClientPortal, type NewBrief } from "./client-portal";
import { LabView, type Decision } from "./lab-view";
import { AccountsSection, BudgetsSection, CampaignsSection, ChannelsSection, ClientsSection, type Budget } from "./sections";

/** Everything the room shows. The demo gets the sample data; a company gets its own from the database. */
export type MarketingData = {
  ideas: Idea[];
  briefs: Brief[];
  clients: Client[];
  accounts: SocialAccount[];
  campaigns: Campaign[];
  budgets: Budget[];
  channels: ChannelStat[];
};

type IdeaPatch = Omit<Parameters<typeof updateIdea>[0], "ideaId">;
import type { ProfitReport, ProfitSettings } from "@/modules/profitability/calc";
import { ProfitabilitySection } from "@/modules/profitability/components/profitability-section";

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
  const tErr = useTranslations("auth.errors");
  const locale = useLocale() as "ar" | "en";
  const router = useRouter();
  const demo = companyId === null;
  const [busy, startTransition] = useTransition();
  const [ideas, setIdeas] = useState<Idea[]>(data.ideas);
  const [realBriefs, setRealBriefs] = useState<Brief[]>(data.briefs);
  const [source, setSource] = useState(data);
  if (data !== source) {
    setSource(data);
    setIdeas(data.ideas);
    setRealBriefs(data.briefs);
  }
  const { clients } = data;
  const [section, setSection] = useState<Section>("pipeline");
  const [stage, setStage] = useState<Stage>("lab");
  const [selectedLabId, setSelectedLabId] = useState<string>();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);
  // The demo shares its briefs with the demo client portal (other tabs) through the browser; a company uses the database
  const demoBriefs = useBriefs();
  const briefs = demo ? demoBriefs : realBriefs;
  const [portalOpen, setPortalOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  const byStage = (key: Stage) => ideas.filter((idea) => idea.stage === key);

  /** Runs a server action; on failure says why and returns null. */
  const call = async <T,>(remote: () => Promise<ActionResult<T>>): Promise<T | null> => {
    const result = await remote();
    if (result.ok) return result.data;
    setNotice(result.error === "forbidden" ? t("errors.forbidden") : tErr(result.error));
    return null;
  };

  /**
   * Changes an idea on the screen right away and, for a company, saves `patch`.
   * If saving fails, the page reloads the saved ideas so the screen never shows an unsaved change.
   */
  const update = (id: string, change: (idea: Idea) => Idea, patch?: IdeaPatch) => {
    setIdeas((prev) => prev.map((idea) => (idea.id === id ? change(idea) : idea)));
    if (demo || !patch) return;
    startTransition(async () => {
      if (!(await call(() => updateIdea({ ideaId: id, ...patch })))) router.refresh();
    });
  };

  const rate = (id: string, criterion: Criterion, value: number) => {
    const current = ideas.find((idea) => idea.id === id);
    const ratings = { ...(current?.ratings ?? { hook: 3, clarity: 3, fit: 3, effort: 3 }), [criterion]: value };
    update(id, (idea) => ({ ...idea, ratings }), { ratings });
  };

  const decide = (id: string, decision: Decision) => {
    const title = ideas.find((idea) => idea.id === id)?.title[locale] ?? "";
    if (decision === "continue") {
      const sentOn = new Date().toISOString().slice(0, 10);
      update(
        id,
        (idea) => ({
          ...idea,
          stage: "delivery",
          delivery: { status: "awaiting", sentOn, rounds: 0 },
          // The tested versions are what the client receives
          videos:
            idea.videos ??
            idea.versions?.map((v) => ({ id: `${idea.id}-${v.id}`, name: `${idea.id}-version-${v.label.toLowerCase()}.mp4`, duration: v.duration, aspect: "9:16", sizeMb: 0, version: v.label })),
        }),
        { stage: "delivery", delivery: { status: "awaiting", sentOn } },
      );
      setSelectedLabId(undefined);
    } else if (decision === "cancel") {
      update(id, (idea) => ({ ...idea, stage: "bank" }), { stage: "bank" });
      setSelectedLabId(undefined);
    }
    setNotice(t(`notices.${decision}`, { title }));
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

  const addIdea = (title: string) => {
    const done = () => {
      setAdding(false);
      setNotice(t("notices.added", { title }));
    };
    if (demo) {
      showNewIdea({
        id: `new-${Date.now()}`,
        stage: "bank",
        title: { ar: title, en: title },
        client: { ar: "[اسم العميل]", en: "[Client name]" },
        format: { ar: "—", en: "—" },
        owner: { ar: "[اسم المسوّق]", en: "[Marketer name]" },
        hook: { ar: "—", en: "—" },
        message: { ar: "—", en: "—" },
      });
      return done();
    }
    startTransition(async () => {
      const idea = await call(() => createIdea({ companyId, title: { ar: title, en: title } }));
      if (!idea) return;
      showNewIdea(idea);
      done();
      router.refresh();
    });
  };

  const tp = useTranslations("marketing.portal");
  const newBriefs = briefs.filter((brief) => brief.status === "new").length;
  const clientOf = (brief: Brief) => clients.find((c) => c.id === brief.clientId);

  /** Sets a brief's status: in the browser for the demo, in the database for a company. Returns false if it failed. */
  const setBriefStatus = async (id: string, status: Brief["status"]) => {
    if (demo) {
      updateBriefs((prev) => prev.map((brief) => (brief.id === id ? { ...brief, status } : brief)));
      return true;
    }
    const saved = await call(() => saveBriefStatus({ briefId: id, status }));
    if (saved) setRealBriefs((prev) => prev.map((brief) => (brief.id === id ? saved : brief)));
    return saved !== null;
  };

  // A received brief becomes an idea in the idea bank, linked to the client
  const receiveBrief = (brief: Brief) => {
    const client = clientOf(brief);
    const type = tp(`types.${brief.type}`);
    const format = { ar: type, en: type };
    const notice = tp("notices.received", { client: client?.name[locale] ?? "" });
    if (demo) {
      showNewIdea({
        id: `brief-${brief.id}`,
        stage: "bank",
        title: brief.objective,
        client: client?.name ?? { ar: "—", en: "—" },
        format,
        owner: { ar: "[اسم المسوّق]", en: "[Marketer name]" },
        hook: { ar: "—", en: "—" },
        message: brief.details,
      });
      void setBriefStatus(brief.id, "received");
      return setNotice(notice);
    }
    startTransition(async () => {
      const idea = await call(() => createIdea({ companyId, title: brief.objective, briefId: brief.id, format, message: brief.details }));
      if (!idea || !(await setBriefStatus(brief.id, "received"))) return;
      showNewIdea({ ...idea, client: client?.name ?? idea.client });
      setNotice(notice);
      router.refresh();
    });
  };

  const clarifyBrief = (brief: Brief) =>
    startTransition(async () => {
      if (await setBriefStatus(brief.id, "clarification")) setNotice(tp("notices.clarify", { client: clientOf(brief)?.name[locale] ?? "" }));
    });

  /** A brief typed by the team on the client's behalf (for example one that came by phone). */
  const submitBrief = (brief: NewBrief) => {
    if (demo) {
      updateBriefs((prev) => [
        { ...brief, deadline: brief.deadline || "—", id: `br-${Date.now()}`, receivedOn: new Date().toISOString().slice(0, 10), status: "new" },
        ...prev,
      ]);
      return setNotice(tp("notices.submitted"));
    }
    startTransition(async () => {
      const { clientId, type, objective, audience, details, budget, deadline } = brief;
      const saved = await call(() => sendBrief({ clientId, type, objective, audience, details, budget, deadline: deadline || null }));
      if (!saved) return;
      setRealBriefs((prev) => [saved, ...prev]);
      setNotice(tp("notices.submitted"));
      router.refresh();
    });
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

        {section === "clients" && <ClientsSection clients={clients} />}
        {section === "accounts" && <AccountsSection accounts={data.accounts} clients={clients} />}
        {section === "campaigns" && <CampaignsSection campaigns={data.campaigns} clients={clients} />}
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
        />
      )}

      {adding && <NewIdeaDialog busy={busy} onClose={() => setAdding(false)} onAdd={addIdea} />}

      {notice && (
        <p
          role="status"
          className="fixed inset-x-4 bottom-6 z-[60] mx-auto max-w-md rounded-md bg-inverse-surface px-5 py-3 text-center text-sm text-inverse-on-surface shadow-ambient-lg"
        >
          {notice}
        </p>
      )}
    </div>
  );
}

function NewIdeaDialog({ busy, onClose, onAdd }: { busy: boolean; onClose: () => void; onAdd: (title: string) => void }) {
  const t = useTranslations("marketing");
  const [title, setTitle] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <button type="button" aria-hidden tabIndex={-1} className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-labelledby="new-idea-title" className="relative w-full max-w-md rounded-xl bg-surface-container-lowest p-6 shadow-ambient-lg sm:p-8">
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
            // An empty name takes the example text instead of blocking
            onAdd(title.trim() || t("dialog.placeholder"));
          }}
        >
          <Field label={t("dialog.name")} htmlFor="ideaTitle">
            <Input
              ref={inputRef}
              id="ideaTitle"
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
            <button type="submit" disabled={busy} className="h-11 rounded-sm bg-tertiary px-6 text-sm font-bold text-on-tertiary transition hover:brightness-110 disabled:opacity-50">
              {t("dialog.add")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
