"use client";

import { CalendarDays, Check, Clapperboard, Inbox, MessageCircleQuestion, Paperclip, Send, Wallet, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Dialog } from "@/components/ui/dialog";
import { useRef, useState } from "react";
import { Field } from "@/components/ui/field";
import { Input, inputBaseClass } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { campaignTypes, type Brief, type BriefStatus, type CampaignType } from "../model";
import type { Client } from "../model";
import type { Idea } from "../model";
import { openStoredFile, storedFileName } from "@/modules/files/open";
import { MAX_FILE_BYTES } from "@/modules/files/upload";
import { SentVideos, type DeliveryActions } from "./sent-videos";

const statusStyle: Record<BriefStatus, string> = {
  new: "bg-primary-fixed text-primary",
  received: "bg-success-container text-success",
  clarification: "bg-tertiary-fixed text-tertiary",
};

export type NewBrief = Omit<Brief, "id" | "receivedOn" | "status" | "attachment">;

/** Saves the brief with its file, if any. Resolves to true once saved: the form keeps what was typed until then. */
export type SubmitBrief = (brief: NewBrief, file: File | null) => Promise<boolean>;

type PortalClient = Pick<Client, "id" | "name">;

type ClientPortalProps = {
  briefs: Brief[];
  clients: PortalClient[];
  /** A save is running: the brief form waits */
  busy?: boolean;
  /** Ideas delivered to clients (what was sent for approval) */
  sent: Idea[];
  onClose: () => void;
  onReceive: (brief: Brief) => void;
  onClarify: (brief: Brief) => void;
  onSubmitBrief: SubmitBrief;
  /** Files, feedback and the client's answer on a delivered idea */
  delivery: DeliveryActions;
  onNotice: (message: string) => void;
};

/**
 * The bridge between client and team: clients hand in briefs, the team picks them up
 * (a received brief becomes an idea in the production pipeline).
 */
export function ClientPortal({ briefs, clients, busy = false, sent, onClose, onReceive, onClarify, onSubmitBrief, delivery, onNotice }: ClientPortalProps) {
  const t = useTranslations("marketing.portal");
  const [tab, setTab] = useState<"inbox" | "sent" | "submit">("inbox");
  const waiting = sent.filter((idea) => idea.delivery?.status === "awaiting").length;
  const newCount = briefs.filter((b) => b.status === "new").length;

  return (
    <Dialog onClose={onClose} labelledBy="client-portal-title" side="end" className="max-w-xl">
        <header className="flex items-start justify-between gap-4 bg-surface-container-lowest p-6">
          <div>
            <h2 id="client-portal-title" className="text-xl font-extrabold">{t("title")}</h2>
            <p className="mt-1 text-sm text-on-surface-variant">{t("subtitle")}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="grid size-9 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container-low"
          >
            <X className="size-5" aria-hidden />
          </button>
        </header>

        <nav className="grid grid-cols-3 gap-1 bg-surface-container-lowest px-6 pb-4" role="tablist">
          {(
            [
              ["inbox", Inbox],
              ["sent", Clapperboard],
              ["submit", Send],
            ] as const
          ).map(([key, Icon]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={cn(
                "flex items-center justify-center gap-2 rounded-md py-2.5 text-sm transition-colors",
                tab === key ? "bg-tertiary font-bold text-on-tertiary" : "bg-surface-container-low text-on-surface-variant hover:text-on-surface",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {t(`tabs.${key}`)}
              {key === "inbox" && newCount > 0 && (
                <span className="rounded-full bg-danger px-1.5 text-[11px] font-bold text-white">{newCount}</span>
              )}
              {key === "sent" && waiting > 0 && (
                <span className="rounded-full bg-tertiary-fixed px-1.5 text-[11px] font-bold text-tertiary">{waiting}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          {tab === "inbox" ? (
            <BriefInbox briefs={briefs} clients={clients} busy={busy} onReceive={onReceive} onClarify={onClarify} onNotice={onNotice} />
          ) : tab === "sent" ? (
            <SentVideos sent={sent} clients={clients} busy={busy} actions={delivery} onNotice={onNotice} />
          ) : (
            <BriefForm
              clients={clients}
              busy={busy}
              onSubmit={async (brief, file) => {
                const saved = await onSubmitBrief(brief, file);
                if (saved) setTab("inbox");
                return saved;
              }}
            />
          )}
        </div>
    </Dialog>
  );
}

/** The file sent with a brief: opens from storage; the demo has only its name. */
export function BriefAttachment({ path, onNotice }: { path: string; onNotice: (message: string) => void }) {
  const t = useTranslations("marketing.portal");
  const tErr = useTranslations("errors");
  const name = storedFileName(path);
  const label = (
    <>
      <Paperclip className="size-3" aria-hidden />
      <bdi>{name}</bdi>
    </>
  );
  if (!path.includes("/")) return <span className="flex items-center gap-1 text-xs text-primary">{label}</span>;
  return (
    <button
      type="button"
      title={t("openAttachment", { name })}
      onClick={async () => {
        const problem = await openStoredFile({ path });
        if (problem) onNotice(tErr(problem));
      }}
      className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
    >
      {label}
    </button>
  );
}

function BriefInbox({ briefs, clients, busy, onReceive, onClarify, onNotice }: Pick<ClientPortalProps, "briefs" | "clients" | "busy" | "onReceive" | "onClarify" | "onNotice">) {
  const t = useTranslations("marketing.portal");
  const tm = useTranslations("marketing");
  const locale = useLocale() as "ar" | "en";

  if (briefs.length === 0) return <p className="py-12 text-center text-muted">{t("inbox.empty")}</p>;

  return (
    <ul className="flex flex-col gap-4">
      {briefs.map((brief) => {
        const client = clients.find((c) => c.id === brief.clientId);
        return (
          <li key={brief.id} className="rounded-lg bg-surface-container-lowest p-5 shadow-ambient ghost-border">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-tertiary">{t(`types.${brief.type}`)}</p>
                <h3 className="mt-1 font-bold">{client?.name[locale]}</h3>
              </div>
              <span className={cn("rounded-full px-3 py-1 text-xs font-semibold", statusStyle[brief.status])}>
                {t(`status.${brief.status}`)}
              </span>
            </div>
            <p className="mt-3 text-sm font-semibold">{brief.objective[locale]}</p>
            <p className="mt-1 text-sm text-on-surface-variant">{brief.details[locale]}</p>
            {brief.clientReply && (
              <p className="mt-2 rounded-md bg-primary-fixed/50 px-3 py-2 text-sm">
                <span className="font-semibold text-primary">{t("clientReply")}: </span>
                {brief.clientReply}
              </p>
            )}
            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
              <div>
                <dt className="text-muted">{t("fields.audience")}</dt>
                <dd className="mt-0.5">{brief.audience[locale]}</dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-muted"><Wallet className="size-3" aria-hidden />{t("fields.budget")}</dt>
                <dd className="mt-0.5"><span dir="ltr" className="font-mono">{brief.budget.toLocaleString("en-US")}</span> {tm("currency")}</dd>
              </div>
              <div>
                <dt className="flex items-center gap-1 text-muted"><CalendarDays className="size-3" aria-hidden />{t("fields.deadline")}</dt>
                <dd className="mt-0.5 font-mono" dir="ltr">{brief.deadline || "—"}</dd>
              </div>
            </dl>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant/40 pt-3">
              <span className="flex items-center gap-2 text-xs text-muted">
                {t("receivedOn")} <span dir="ltr">{brief.receivedOn}</span>
                {brief.attachment && <BriefAttachment path={brief.attachment} onNotice={onNotice} />}
              </span>
              {brief.status === "received" ? (
                <span className="flex items-center gap-1 text-xs font-semibold text-success">
                  <Check className="size-3.5" aria-hidden />
                  {t("inPipeline")}
                </span>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onClarify(brief)}
                    disabled={busy || brief.status === "clarification"}
                    className="flex h-9 items-center gap-1.5 rounded-sm px-3 text-xs font-semibold ghost-border hover:bg-surface-container-low disabled:opacity-50"
                  >
                    <MessageCircleQuestion className="size-3.5" aria-hidden />
                    {t("actions.clarify")}
                  </button>
                  <button
                    type="button"
                    onClick={() => onReceive(brief)}
                    disabled={busy}
                    className="flex h-9 items-center gap-1.5 rounded-sm bg-tertiary px-3 text-xs font-bold text-on-tertiary hover:brightness-110 disabled:opacity-50"
                  >
                    <Check className="size-3.5" aria-hidden />
                    {t("actions.receive")}
                  </button>
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Brief form. On the client's own portal the client is fixed (`fixedClientId`) and the picker is hidden. */
export function BriefForm({
  onSubmit,
  fixedClientId,
  clients = [],
  busy = false,
  intro,
}: {
  onSubmit: SubmitBrief;
  fixedClientId?: string;
  /** The picker's clients (not needed with `fixedClientId`) */
  clients?: PortalClient[];
  busy?: boolean;
  intro?: string;
}) {
  const t = useTranslations("marketing.portal");
  const tm = useTranslations("marketing");
  const locale = useLocale() as "ar" | "en";
  const form = useRef<HTMLFormElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState(false);
  const [sending, setSending] = useState(false);

  const submit = async (data: FormData) => {
    const text = (name: string) => {
      const value = String(data.get(name) ?? "").trim() || "—";
      return { ar: value, en: value };
    };
    setSending(true);
    const saved = await onSubmit(
      {
        clientId: fixedClientId ?? String(data.get("client")),
        type: data.get("type") as CampaignType,
        objective: text("objective"),
        audience: text("audience"),
        details: text("details"),
        budget: Number(data.get("budget")) || 0,
        deadline: String(data.get("deadline") ?? ""),
      },
      file,
    );
    setSending(false);
    if (!saved) return;
    form.current?.reset();
    setFile(null);
  };

  return (
    <form
      ref={form}
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!sending) void submit(new FormData(event.currentTarget));
      }}
    >
      <p className="rounded-md bg-tertiary-fixed px-4 py-3 text-sm text-tertiary">{intro ?? t("form.intro")}</p>
      <div className="grid gap-5 sm:grid-cols-2">
        {!fixedClientId && (
          <Field label={t("fields.client")} htmlFor="briefClient">
            <Select id="briefClient" name="client" defaultValue={clients[0]?.id}>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>{client.name[locale]}</option>
              ))}
            </Select>
          </Field>
        )}
        <Field label={t("fields.type")} htmlFor="briefType">
          <Select id="briefType" name="type" defaultValue={campaignTypes[0]}>
            {campaignTypes.map((type) => (
              <option key={type} value={type}>{t(`types.${type}`)}</option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label={t("fields.objective")} htmlFor="briefObjective">
        <Input id="briefObjective" name="objective" required maxLength={500} pattern=".*\S.*" placeholder={t("placeholders.objective")} autoComplete="off" />
      </Field>
      <Field label={t("fields.audience")} htmlFor="briefAudience">
        <Input id="briefAudience" name="audience" maxLength={500} placeholder={t("placeholders.audience")} autoComplete="off" />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={`${t("fields.budget")} (${tm("currency")})`} htmlFor="briefBudget">
          <Input id="briefBudget" name="budget" type="number" min={0} max={1e10} step="any" inputMode="decimal" placeholder="10000" />
        </Field>
        <Field label={t("fields.deadline")} htmlFor="briefDeadline">
          <Input id="briefDeadline" name="deadline" type="date" />
        </Field>
      </div>
      <Field label={t("fields.details")} htmlFor="briefDetails">
        <textarea
          id="briefDetails"
          name="details"
          rows={4}
          maxLength={4000}
          placeholder={t("placeholders.details")}
          className={cn(inputBaseClass, "h-auto resize-y py-3")}
        />
      </Field>
      <label className="flex cursor-pointer items-center gap-3 rounded-md border-2 border-dashed border-outline-variant/70 bg-surface-container-low p-4 text-sm hover:bg-surface-container">
        <Paperclip className="size-5 text-muted" aria-hidden />
        <span className="flex-1">{file?.name ?? t("form.attach")}</span>
        <input
          type="file"
          className="sr-only"
          onChange={(event) => {
            const picked = event.target.files?.[0] ?? null;
            const bad = picked !== null && (picked.size === 0 || picked.size > MAX_FILE_BYTES);
            setFileError(bad);
            setFile(bad ? null : picked);
            // The same file can be picked again after it was removed or refused
            event.target.value = "";
          }}
        />
      </label>
      {fileError && <p className="text-sm text-danger">{t("form.badFile")}</p>}
      <button type="submit" disabled={busy || sending} className="flex h-12 disabled:opacity-50 items-center justify-center gap-2 rounded-sm bg-tertiary font-bold text-on-tertiary transition hover:brightness-110">
        <Send className="size-4" aria-hidden />
        {t("form.submit")}
      </button>
    </form>
  );
}
