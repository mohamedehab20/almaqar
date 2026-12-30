"use client";

import { CalendarDays, Check, Clapperboard, Eye, FileVideo, Link2, MessageSquareQuote, Paperclip, RefreshCw, UserCheck, UserRound, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/input";
import { openStoredFile } from "@/modules/files/open";
import { MAX_FILE_BYTES } from "@/modules/files/upload";
import type { Client, DeliveryStatus, Idea, SentVideo } from "../model";

/** What the team records on a delivered idea. Each resolves to true once saved. */
export type DeliveryActions = {
  addFiles: (idea: Idea, files: File[], version: string) => Promise<boolean>;
  addLink: (idea: Idea, url: string, version: string) => Promise<boolean>;
  removeFile: (idea: Idea, fileId: string) => Promise<boolean>;
  /** The client's answer, as the team heard it */
  approve: (idea: Idea) => Promise<boolean>;
  askChanges: (idea: Idea, feedback: string) => Promise<boolean>;
  /** A new round went to the client */
  resend: (idea: Idea) => Promise<boolean>;
};

/** Keeps "61%" left to right inside Arabic text (Unicode isolate marks) */
const isolate = (value: string) => `\u2066${value}\u2069`;

export const statusStyle: Record<DeliveryStatus, string> = {
  awaiting: "bg-tertiary-fixed text-tertiary",
  approved: "bg-success-container text-success",
  changes: "bg-danger-container text-danger",
};

/**
 * Client portal → «الفيديوهات المرسلة»: everything sent to clients for approval, newest first, with the
 * files (duration, aspect, size, version), the status, the client's feedback and the lab test results.
 */
export function SentVideos({
  sent,
  clients,
  busy,
  actions,
  onNotice,
}: {
  sent: Idea[];
  clients: Pick<Client, "id" | "name">[];
  busy: boolean;
  actions: DeliveryActions;
  onNotice: (message: string) => void;
}) {
  const t = useTranslations("marketing.portal.sent");
  const td = useTranslations("marketing.delivery");
  const locale = useLocale() as "ar" | "en";
  const [clientId, setClientId] = useState("");

  const list = sent
    .filter((idea) => !clientId || idea.clientId === clientId)
    .sort((a, b) => (b.delivery?.sentOn ?? "").localeCompare(a.delivery?.sentOn ?? ""));
  const files = list.reduce((n, idea) => n + (idea.videos?.length ?? 0), 0);
  const count = (status: DeliveryStatus) => list.filter((idea) => (idea.delivery?.status ?? "awaiting") === status).length;
  const used = clients.filter((c) => sent.some((idea) => idea.clientId === c.id));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
          aria-label={t("client")}
          className="h-9 rounded-sm bg-surface-container-lowest px-3 text-sm ghost-border"
        >
          <option value="">{t("allClients")}</option>
          {used.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name[locale]}
            </option>
          ))}
        </select>
        <span className="text-sm text-on-surface-variant">{t("summary", { items: list.length, files })}</span>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        {(["awaiting", "approved", "changes"] as const).map((status) => (
          <div key={status} className={cn("rounded-md px-2 py-2 font-semibold", statusStyle[status])}>
            <span className="block text-lg font-black">{count(status)}</span>
            {td(`status.${status}`)}
          </div>
        ))}
      </div>

      {list.length === 0 ? (
        <p className="py-12 text-center text-muted">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {list.map((idea) => {
            const status = idea.delivery?.status ?? "awaiting";
            const client = clients.find((c) => c.id === idea.clientId)?.name ?? idea.client;
            const best = idea.versions?.length ? [...idea.versions].sort((a, b) => b.completion - a.completion)[0] : null;
            return (
              <li key={idea.id} className="rounded-lg bg-surface-container-lowest p-5 shadow-ambient ghost-border">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-tertiary">
                      {client[locale]} · {idea.format[locale]}
                    </p>
                    <h3 className="mt-1 font-bold">{idea.title[locale]}</h3>
                  </div>
                  <span className={cn("rounded-full px-3 py-1 text-xs font-semibold", statusStyle[status])}>{td(`status.${status}`)}</span>
                </div>

                <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-on-surface-variant">
                  <div className="flex items-center gap-1">
                    <CalendarDays className="size-3.5" aria-hidden />
                    <dt>{t("sentOn")}</dt>
                    <dd dir="ltr" className="font-mono">{idea.delivery?.sentOn}</dd>
                  </div>
                  <div className="flex items-center gap-1">
                    <UserRound className="size-3.5" aria-hidden />
                    <dt>{t("owner")}</dt>
                    <dd>{idea.owner[locale]}</dd>
                  </div>
                  <div className="flex items-center gap-1">
                    <RefreshCw className="size-3.5" aria-hidden />
                    <dt>{t("rounds")}</dt>
                    <dd>{idea.delivery?.rounds ?? 0}</dd>
                  </div>
                </dl>

                {idea.hook[locale] && idea.hook[locale] !== "—" && (
                  <p className="mt-3 text-sm">
                    <span className="font-semibold">{t("hook")}: </span>
                    {idea.hook[locale]}
                  </p>
                )}

                {idea.videos?.length ? (
                  <ul className="mt-3 flex flex-col gap-1.5">
                    {idea.videos.map((video) => (
                      <li key={video.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-surface-container-low px-3 py-2 text-xs">
                        <FileVideo className="size-4 shrink-0 text-tertiary" aria-hidden />
                        <FileName video={video} onNotice={onNotice} />
                        {video.duration && <span className="font-mono" dir="ltr">{video.duration}</span>}
                        {video.aspect && <span className="font-mono" dir="ltr">{video.aspect}</span>}
                        {video.sizeMb > 0 && <span className="font-mono" dir="ltr">{video.sizeMb} MB</span>}
                        {video.version && <span className="rounded-sm bg-surface-container px-1.5 font-semibold">{t("version", { version: video.version })}</span>}
                        <button type="button" disabled={busy} onClick={() => void actions.removeFile(idea, video.id)} aria-label={t("removeFile", { name: video.name })} title={t("removeFile", { name: video.name })} className="text-muted hover:text-danger disabled:opacity-50">
                          <X className="size-3.5" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 flex items-center gap-2 text-xs text-on-surface-variant">
                    <Clapperboard className="size-4" aria-hidden />
                    {t("noFiles")}
                  </p>
                )}

                {best && (
                  <p className="mt-3 flex items-center gap-2 text-xs text-on-surface-variant">
                    <Eye className="size-3.5" aria-hidden />
                    {t("tested", { version: best.label, views: best.views.toLocaleString("en-US"), completion: isolate(`${best.completion}%`), engagement: isolate(`${best.engagement}%`) })}
                  </p>
                )}

                {idea.delivery?.answeredBy === "client" && (
                  <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-on-surface-variant">
                    <UserCheck className="size-3.5" aria-hidden />
                    {t("fromPortal")}
                  </p>
                )}

                {idea.delivery?.feedback && (
                  <p className="mt-3 flex gap-2 rounded-md bg-danger-container/50 px-3 py-2 text-sm">
                    <MessageSquareQuote className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
                    <span>
                      <span className="font-semibold text-danger">{t("feedback")}: </span>
                      {idea.delivery.feedback[locale]}
                    </span>
                  </p>
                )}

                <DeliveryForm idea={idea} status={status} busy={busy} actions={actions} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** A sent file's name: a link when it can be opened (a stored file or an outside link), plain text in the sample data. */
export function FileName({ video, onNotice }: { video: SentVideo; onNotice: (message: string) => void }) {
  const tErr = useTranslations("errors");
  const className = "min-w-0 flex-1 truncate text-start font-mono font-semibold";
  if (video.url)
    return (
      <a href={video.url} target="_blank" rel="noopener noreferrer" dir="ltr" className={cn(className, "text-primary hover:underline")}>
        {video.name}
      </a>
    );
  if (!video.path) return <bdi dir="ltr" className={className}>{video.name}</bdi>;
  return (
    <button
      type="button"
      dir="ltr"
      onClick={async () => {
        const problem = await openStoredFile({ path: video.path! });
        if (problem) onNotice(tErr(problem));
      }}
      className={cn(className, "text-primary hover:underline")}
    >
      {video.name}
    </button>
  );
}

/** The team's side of a delivery: attach files or a link, then record what the client answered. */
function DeliveryForm({ idea, status, busy, actions }: { idea: Idea; status: DeliveryStatus; busy: boolean; actions: DeliveryActions }) {
  const t = useTranslations("marketing.portal.sent");
  const [open, setOpen] = useState<"link" | "changes" | null>(null);
  const [text, setText] = useState("");
  const [uploading, setUploading] = useState(false);
  const [badFile, setBadFile] = useState(false);
  const wait = busy || uploading;
  const full = (idea.videos?.length ?? 0) >= 30;
  // Files added after n rounds of changes are version n + 1
  const version = `v${(idea.delivery?.rounds ?? 0) + 1}`;
  const close = () => {
    setOpen(null);
    setText("");
  };

  return (
    <div className="mt-4 flex flex-col gap-3 border-t border-outline-variant/40 pt-3">
      <div className="flex flex-wrap gap-2">
        {!full && (
          <>
            <label className={cn("flex h-9 cursor-pointer items-center gap-1.5 rounded-sm px-3 text-xs font-semibold ghost-border hover:bg-surface-container-low", wait && "pointer-events-none opacity-50")}>
              <Paperclip className="size-3.5" aria-hidden />
              {t(uploading ? "uploading" : "addFile")}
              <input
                type="file"
                multiple
                disabled={wait}
                className="sr-only"
                onChange={async (e) => {
                  const files = [...(e.target.files ?? [])].slice(0, 30 - (idea.videos?.length ?? 0));
                  e.target.value = "";
                  const bad = files.some((f) => f.size === 0 || f.size > MAX_FILE_BYTES);
                  setBadFile(bad);
                  if (bad || files.length === 0) return;
                  setUploading(true);
                  await actions.addFiles(idea, files, version);
                  setUploading(false);
                }}
              />
            </label>
            <button type="button" disabled={wait} onClick={() => setOpen("link")} className="flex h-9 items-center gap-1.5 rounded-sm px-3 text-xs font-semibold ghost-border hover:bg-surface-container-low disabled:opacity-50">
              <Link2 className="size-3.5" aria-hidden />
              {t("addLink")}
            </button>
          </>
        )}
        {status !== "changes" && (
          <>
            <button type="button" disabled={wait || status === "approved"} onClick={() => void actions.approve(idea)} className="flex h-9 items-center gap-1.5 rounded-sm bg-success-container px-3 text-xs font-bold text-success disabled:opacity-50">
              <Check className="size-3.5" aria-hidden />
              {t("clientApproved")}
            </button>
            <button type="button" disabled={wait} onClick={() => setOpen("changes")} className="flex h-9 items-center gap-1.5 rounded-sm bg-danger-container px-3 text-xs font-bold text-danger disabled:opacity-50">
              <MessageSquareQuote className="size-3.5" aria-hidden />
              {t("clientChanges")}
            </button>
          </>
        )}
        {status === "changes" && (
          <button type="button" disabled={wait} onClick={() => void actions.resend(idea)} className="flex h-9 items-center gap-1.5 rounded-sm bg-tertiary px-3 text-xs font-bold text-on-tertiary disabled:opacity-50">
            <RefreshCw className="size-3.5" aria-hidden />
            {t("resend")}
          </button>
        )}
      </div>
      {badFile && <p className="text-xs text-danger">{t("badFile")}</p>}
      {open && (
        <form
          className="flex flex-col gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const value = text.trim();
            if (!value) return;
            if (await (open === "link" ? actions.addLink(idea, value, version) : actions.askChanges(idea, value))) close();
          }}
        >
          {open === "link" ? (
            <input autoFocus required type="url" pattern="https?://.+" dir="ltr" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="https://" aria-label={t("addLink")} className={fieldClass} />
          ) : (
            <textarea autoFocus required rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("feedbackPlaceholder")} aria-label={t("feedbackPlaceholder")} className={cn(fieldClass, "h-auto py-2")} />
          )}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={wait || !text.trim()}>
              {t("save")}
            </Button>
            <Button size="sm" variant="tertiary" onClick={close}>
              {t("cancel")}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
