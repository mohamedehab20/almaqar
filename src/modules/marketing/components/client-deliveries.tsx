"use client";

import { Check, Clapperboard, FileVideo, MessageSquareQuote } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ClientDelivery } from "../model";
import { FileName, statusStyle } from "./sent-videos";

/** Resolves to true once the answer is saved. `feedback`: what to change (only when not approving). */
export type AnswerDelivery = (sent: ClientDelivery, approve: boolean, feedback?: string) => Promise<boolean>;

/** The client's own portal: what the team sent for approval, with its files, and the client's answer. */
export function ClientDeliveries({
  deliveries,
  busy,
  onAnswer,
  onNotice,
}: {
  deliveries: ClientDelivery[];
  busy: boolean;
  onAnswer: AnswerDelivery;
  onNotice: (message: string) => void;
}) {
  const t = useTranslations("clientPortal.deliveries");
  const locale = useLocale() as "ar" | "en";
  const waiting = deliveries.filter((d) => d.status === "awaiting" && d.files.length > 0).length;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="flex items-center gap-2 text-lg font-extrabold">
        <Clapperboard className="size-5 text-primary" aria-hidden />
        {t("title")}
        {waiting > 0 && <span className="rounded-full bg-tertiary-fixed px-3 py-1 text-xs font-semibold text-tertiary">{t("waiting", { count: waiting })}</span>}
      </h2>
      <ul className="grid items-start gap-3 lg:grid-cols-2">
        {deliveries.map((sent) => (
          <li key={sent.id} className="min-w-0 rounded-lg bg-surface-container-lowest p-5 shadow-ambient ghost-border">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-tertiary">{sent.format[locale]}</p>
                <h3 className="mt-1 font-bold">{sent.title[locale]}</h3>
                <p className="mt-1 text-xs text-muted">
                  {t("sentOn")} <span dir="ltr">{sent.sentOn}</span>
                </p>
              </div>
              <span className={cn("rounded-full px-3 py-1 text-xs font-semibold", statusStyle[sent.status])}>{t(`status.${sent.status}`)}</span>
            </div>

            {sent.files.length === 0 ? (
              <p className="mt-3 text-sm text-on-surface-variant">{t("noFiles")}</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-1.5">
                {sent.files.map((file) => (
                  <li key={file.id} className="flex items-center gap-3 rounded-md bg-surface-container-low px-3 py-2 text-xs">
                    <FileVideo className="size-4 shrink-0 text-tertiary" aria-hidden />
                    <FileName video={file} onNotice={onNotice} />
                    {file.version && <span className="shrink-0 rounded-sm bg-surface-container px-1.5 font-semibold">{t("version", { version: file.version })}</span>}
                  </li>
                ))}
              </ul>
            )}

            {sent.status === "changes" && sent.feedback && (
              <p className="mt-3 rounded-md bg-surface-container-low px-3 py-2 text-sm">
                <span className="font-semibold">{t("yourFeedback")}: </span>
                {sent.feedback[locale]}
              </p>
            )}
            {sent.status === "awaiting" && sent.files.length > 0 && <AnswerForm sent={sent} busy={busy} onAnswer={onAnswer} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

function AnswerForm({ sent, busy, onAnswer }: { sent: ClientDelivery; busy: boolean; onAnswer: AnswerDelivery }) {
  const t = useTranslations("clientPortal.deliveries");
  const locale = useLocale() as "ar" | "en";
  const [asking, setAsking] = useState(false);
  const [text, setText] = useState("");

  if (!asking)
    return (
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => window.confirm(t("confirm", { title: sent.title[locale] })) && void onAnswer(sent, true)}
          className="flex h-10 items-center gap-1.5 rounded-sm bg-success px-4 text-sm font-bold text-white hover:brightness-110 disabled:opacity-50"
        >
          <Check className="size-4" aria-hidden />
          {t("approve")}
        </button>
        <button type="button" disabled={busy} onClick={() => setAsking(true)} className="flex h-10 items-center gap-1.5 rounded-sm px-4 text-sm font-semibold ghost-border hover:bg-surface-container-low disabled:opacity-50">
          <MessageSquareQuote className="size-4" aria-hidden />
          {t("askChanges")}
        </button>
      </div>
    );
  return (
    <form
      className="mt-4 flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) void onAnswer(sent, false, text.trim());
      }}
    >
      <textarea autoFocus required rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("feedbackPlaceholder")} aria-label={t("feedbackPlaceholder")} className={cn(fieldClass, "h-auto py-2")} />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy || !text.trim()}>
          {t("send")}
        </Button>
        <Button size="sm" variant="tertiary" onClick={() => setAsking(false)}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
