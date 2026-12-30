"use client";

import { CalendarDays, CheckCircle2, Clock, LogOut, MessageCircleQuestion, Send, Wallet } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { SignOutButton } from "@clerk/nextjs";
import { useState } from "react";
import { useActionRunner } from "@/lib/action-runner";
import { useNotice, useServerState } from "@/lib/hooks";
import { useTimeZone } from "@/lib/time-zone";
import { localParts } from "@/modules/hours/calc";
import { Logo } from "@/components/layout/logo";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { Brief, BriefStatus, ClientDelivery } from "../model";
import { answerDelivery, replyToBrief, sendBrief } from "../actions";
import { marketingDemo } from "../demo";
import { ideas as demoIdeas } from "../mock";
import { ClientDeliveries, type AnswerDelivery } from "./client-deliveries";
import { updateBriefs, useBriefs } from "../briefs-store";
import { clients } from "../sections-mock";
import { uploadErrorText, uploadFiles } from "@/modules/files/upload";
import { BriefAttachment, BriefForm, type SubmitBrief } from "./client-portal";
import {
  ApplicationSection,
  FilesSection,
  InvoicesSection,
  MeetingsSection,
  OperationSection,
  type PortalApplication,
  type PortalFile,
  type PortalInvoice,
  type PortalMeeting,
  type PortalOperation,
} from "./portal-sections";
import type { Localized } from "@/lib/localized";
import { Notice } from "@/components/ui/notice";

/** The demo client (public demo). A signed-in client user gets their own client from the page. */
export const DEMO_CLIENT_ID = "c1";

const demoDeliveries: ClientDelivery[] = demoIdeas.flatMap((i) =>
  i.clientId === DEMO_CLIENT_ID && i.stage === "delivery" && i.delivery
    ? [{ id: i.id, title: i.title, format: i.format, status: i.delivery.status, sentOn: i.delivery.sentOn, rounds: i.delivery.rounds ?? 0, feedback: i.delivery.feedback, files: i.videos ?? [] }]
    : [],
).sort((a, b) => b.sentOn.localeCompare(a.sentOn));

type Feature = "briefs" | "invoices" | "meetings" | "files" | "operation" | "application";

/** A signed-in client user's portal: their client and only what the company allows them (`access`). */
export type RealPortal = {
  client: { id: string; companyId: string; name: Localized; kind: "client" | "visitor" | "operation" | "candidate" };
  /** Every portal this person can open */
  portals: { id: string; name: Localized }[];
  access: Feature[];
  briefs: Brief[];
  /** null: could not be read, so the section is not shown */
  deliveries: ClientDelivery[] | null;
  invoices: PortalInvoice[];
  meetings: PortalMeeting[];
  files: PortalFile[];
  operation: PortalOperation | null;
  application: PortalApplication | null;
};

const statusStyle: Record<BriefStatus, { className: string; icon: typeof Clock }> = {
  new: { className: "bg-primary-fixed text-primary", icon: Clock },
  received: { className: "bg-success-container text-success", icon: CheckCircle2 },
  clarification: { className: "bg-tertiary-fixed text-tertiary", icon: MessageCircleQuestion },
};

/**
 * The client's side of the portal: send briefs and follow their status. `real`: a signed-in client user
 * (their client and briefs, saved through the actions); without it, the demo client.
 */
export function ClientHome({ real, now }: { real?: RealPortal; now: string }) {
  const t = useTranslations("clientPortal");
  const tp = useTranslations("marketing.portal");
  const tm = useTranslations("marketing");
  const tErr = useTranslations("errors");
  const locale = useLocale() as "ar" | "en";
  const demoBriefs = useBriefs();
  const client = real?.client ?? clients.find((c) => c.id === DEMO_CLIENT_ID) ?? clients[0];
  const myBriefs = real ? real.briefs : demoBriefs.filter((brief) => brief.clientId === client.id);
  // The demo shows every part of the portal; a real client only what the company allows
  const access: Feature[] = real ? real.access : ["briefs", "invoices", "meetings", "files"];
  const isClient = !real || real.client.kind === "client";
  const allowed = (f: Feature) => access.includes(f);
  const [replies, setReplies] = useState<Record<string, string>>({});
  const [notice, setNotice] = useNotice();
  const today = localParts(now, useTimeZone()).date;

  const [deliveries, setDeliveries] = useServerState<ClientDelivery[] | null>(real ? real.deliveries : demoDeliveries);

  const { run, runLocal, pending } = useActionRunner({
    companyId: real?.client.companyId ?? null,
    notify: setNotice,
    errorText: (code) => uploadErrorText(code, tp) ?? tErr(code),
  });

  const submit: SubmitBrief = async (brief, file) => {
    let attachmentPath: string | null = null;
    if (real && file) {
      const up = await uploadFiles(real.client.companyId, "briefs", [file], client.id);
      if (!up.ok) {
        setNotice(uploadErrorText(up.error, tp) ?? tErr("server_error"));
        return false;
      }
      attachmentPath = up.files[0].path;
    }
    let saved = false;
    await runLocal(
      () => updateBriefs((prev) => [{ ...brief, attachment: file?.name, id: `br-${Date.now()}`, receivedOn: today, status: "new" }, ...prev]),
      () => sendBrief({ clientId: client.id, type: brief.type, objective: brief.objective, audience: brief.audience, details: brief.details, budget: brief.budget, deadline: brief.deadline || null, attachmentPath }),
      t("notices.sent"),
      () => {
        saved = true;
      },
    );
    return saved;
  };

  const answer: AnswerDelivery = async (sent, approve, feedback) => {
    const after = marketingDemo.answerDelivery(sent, { approve, feedback });
    const show = () => setDeliveries((prev) => prev && prev.map((d) => (d.id === sent.id ? after : d)));
    const saved = await run({
      // Shown right away; if the server says no (the team sent something else meanwhile), the page reloads
      optimistic: show,
      save: () => answerDelivery({ ideaId: sent.id, approve, feedback, rounds: sent.rounds, fileIds: sent.files.map((f) => f.id) }),
      demo: () => undefined,
      apply: () => true,
      errors: { conflict: t("deliveries.changed"), not_found: t("deliveries.changed") },
      success: t(approve ? "deliveries.approvedNotice" : "deliveries.changesNotice"),
    });
    return saved !== null;
  };

  const reply = (brief: Brief) => {
    const text = (replies[brief.id] ?? "").trim();
    if (!text) {
      setNotice(t("notices.emptyReply"));
      return;
    }
    void runLocal(
      // The answer goes back to the team as a new request
      () => updateBriefs((prev) => prev.map((b) => (b.id === brief.id ? { ...b, clientReply: text, status: "new" } : b))),
      () => replyToBrief({ briefId: brief.id, reply: text }),
      t("notices.replied"),
      () => setReplies((prev) => ({ ...prev, [brief.id]: "" })),
    );
  };

  return (
    <div className="min-h-dvh bg-surface">
      <header className="sticky top-0 z-30 glass shadow-[0_1px_0_rgba(195,198,215,0.35)]">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo href={real ? "/client-portal" : "/"} />
            <span className="hidden rounded-full bg-tertiary-fixed px-3 py-1 text-xs font-semibold text-tertiary sm:inline">{t("badge")}</span>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <LocaleSwitcher />
            <span className="hidden font-semibold sm:inline">{client.name[locale]}</span>
            {real ? (
              <SignOutButton redirectUrl="/visitor-login">
                <button type="button" className="flex items-center gap-1.5 text-on-surface-variant hover:text-danger">
                  <LogOut className="size-4" aria-hidden />
                  {t("logout")}
                </button>
              </SignOutButton>
            ) : (
              <Link href="/" className="flex items-center gap-1.5 text-on-surface-variant hover:text-danger">
                <LogOut className="size-4" aria-hidden />
                {t("logout")}
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-6 p-4 sm:p-8">
        <div>
          <h1 className="text-3xl font-extrabold">{t("welcome", { name: client.name[locale] })}</h1>
          <p className="mt-1 text-on-surface-variant">{t(allowed("briefs") ? "subtitle" : isClient ? "subtitleNoBriefs" : "subtitleOther")}</p>
        </div>

        {real && real.portals.length > 1 && (
          <nav aria-label={t("portals")} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-on-surface-variant">{t("portals")}</span>
            {real.portals.map((p) => (
              <Link
                key={p.id}
                href={`/client-portal?client=${p.id}`}
                aria-current={p.id === client.id ? "page" : undefined}
                className={cn("rounded-full px-3 py-1.5 font-semibold", p.id === client.id ? "bg-primary text-on-primary" : "bg-surface-container-lowest text-on-surface-variant ghost-border hover:text-on-surface")}
              >
                {p.name[locale]}
              </Link>
            ))}
          </nav>
        )}

        {access.length === 0 && <p className="rounded-lg bg-surface-container-lowest p-8 text-center text-muted shadow-ambient ghost-border">{t("nothingAllowed")}</p>}

        {/* First: it is the only part waiting for the client */}
        {allowed("briefs") && deliveries && deliveries.length > 0 && <ClientDeliveries deliveries={deliveries} busy={pending} onAnswer={answer} onNotice={setNotice} />}

        {(allowed("operation") || allowed("application")) && (
          <div className="grid items-start gap-6 lg:grid-cols-2">
            {allowed("operation") && <OperationSection operation={real?.operation ?? null} />}
            {allowed("application") && <ApplicationSection application={real?.application ?? null} />}
          </div>
        )}

        {(allowed("invoices") || allowed("meetings") || allowed("files")) && (
          <div className="grid items-start gap-6 lg:grid-cols-2">
            {allowed("meetings") && <MeetingsSection meetings={real?.meetings ?? []} now={now} />}
            {allowed("invoices") && <InvoicesSection invoices={real?.invoices ?? []} today={today} />}
            {allowed("files") && <FilesSection files={real?.files ?? []} />}
          </div>
        )}

        {allowed("briefs") && (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          {/* My requests */}
          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-extrabold">
              {t("myRequests")} <span className="text-sm font-normal text-muted">({myBriefs.length})</span>
            </h2>
            {myBriefs.length === 0 ? (
              <p className="rounded-lg bg-surface-container-lowest p-8 text-center text-muted shadow-ambient ghost-border">{t("empty")}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {myBriefs.map((brief) => {
                  const status = statusStyle[brief.status];
                  const StatusIcon = status.icon;
                  return (
                    <li key={brief.id} className="rounded-lg bg-surface-container-lowest p-5 shadow-ambient ghost-border">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-tertiary">{tp(`types.${brief.type}`)}</p>
                        <span className={cn("flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold", status.className)}>
                          <StatusIcon className="size-3.5" aria-hidden />
                          {t(`status.${brief.status}`)}
                        </span>
                      </div>
                      <p className="mt-2 font-bold">{brief.objective[locale]}</p>
                      <p className="mt-1 text-sm text-on-surface-variant">{brief.details[locale]}</p>
                      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                        <span className="flex items-center gap-1">
                          <Wallet className="size-3" aria-hidden />
                          <span dir="ltr" className="font-mono">{brief.budget.toLocaleString("en-US")}</span> {tm("currency")}
                        </span>
                        <span className="flex items-center gap-1">
                          <CalendarDays className="size-3" aria-hidden />
                          {tp("fields.deadline")}: <span dir="ltr">{brief.deadline || "—"}</span>
                        </span>
                        <span>
                          {t("sentOn")} <span dir="ltr">{brief.receivedOn}</span>
                        </span>
                      </p>
                      {brief.attachment && (
                        <div className="mt-2">
                          <BriefAttachment path={brief.attachment} onNotice={setNotice} />
                        </div>
                      )}
                      {brief.clientReply && brief.status !== "clarification" && (
                        <p className="mt-3 rounded-md bg-surface-container-low px-3 py-2 text-xs">
                          <span className="font-semibold">{t("yourReply")}: </span>
                          {brief.clientReply}
                        </p>
                      )}
                      {brief.status === "clarification" && (
                        <div className="mt-4 flex flex-col gap-2 rounded-md bg-tertiary-fixed p-3">
                          <p className="text-sm font-semibold text-tertiary">{t("clarifyAsk")}</p>
                          <textarea
                            rows={2}
                            maxLength={4000}
                            value={replies[brief.id] ?? ""}
                            onChange={(event) => setReplies((prev) => ({ ...prev, [brief.id]: event.target.value }))}
                            placeholder={t("replyPlaceholder")}
                            aria-label={t("replyPlaceholder")}
                            className="w-full resize-y rounded-sm bg-surface-container-lowest p-3 text-sm outline-none placeholder:text-muted focus:ring-2 focus:ring-primary/20"
                          />
                          <button
                            type="button"
                            onClick={() => reply(brief)}
                            disabled={pending}
                            className="disabled:opacity-50 flex h-10 items-center justify-center gap-2 self-end rounded-sm bg-tertiary px-4 text-sm font-bold text-on-tertiary hover:brightness-110"
                          >
                            <Send className="size-4" aria-hidden />
                            {t("sendReply")}
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* New brief */}
          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-extrabold">{t("newBrief")}</h2>
            <div className="rounded-lg bg-surface-container-lowest p-5 shadow-ambient ghost-border">
              <BriefForm key={client.id} fixedClientId={client.id} busy={pending} intro={t("formIntro")} onSubmit={submit} />
            </div>
          </section>
        </div>
        )}
      </main>

      <Notice message={notice} />
    </div>
  );
}
