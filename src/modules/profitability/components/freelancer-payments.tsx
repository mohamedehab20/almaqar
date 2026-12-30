"use client";

import { HandCoins, Undo2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormStatus } from "@/components/ui/form-status";
import { fieldClass } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useActionRunner } from "@/lib/action-runner";
import { useToday } from "@/lib/time-zone";
import { createFreelancerPayment, deleteFreelancerPayment } from "../actions";
import type { ClientReport } from "../calc";

type Payment = { id: string; clientId: string; freelancer: string; amount: number; paidOn: string };

/** Records what a freelancer was paid for a client's work. One typed by mistake can be undone while the screen is open. */
export function FreelancerPayments({ clients, companyId }: { clients: Pick<ClientReport, "id" | "name">[]; companyId: string | null }) {
  const t = useTranslations("profitability.payments");
  const tc = useTranslations("profitability");
  const tErr = useTranslations("errors");
  const locale = useLocale() as "ar" | "en";
  const today = useToday();
  const [message, setMessage] = useState<string | null>(null);
  const { run, pending } = useActionRunner({ companyId, notify: setMessage, errorText: tErr });
  const [clientId, setClientId] = useState(clients[0]?.id ?? "");
  const [freelancer, setFreelancer] = useState("");
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(today);
  const [added, setAdded] = useState<Payment[]>([]);
  const nameOf = (id: string) => clients.find((c) => c.id === id)?.name[locale] ?? "—";

  if (clients.length === 0) return null;
  return (
    <section className="flex flex-col gap-3 rounded-lg bg-surface-container-lowest p-5 shadow-ambient ghost-border">
      <h3 className="flex items-center gap-2 font-bold">
        <HandCoins className="size-4 text-tertiary" aria-hidden />
        {t("title")}
      </h3>
      <p className="text-sm text-on-surface-variant">{t("hint")}</p>
      <form
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          const input = { clientId, freelancer: freelancer.trim(), amount: Number(amount), paidOn };
          if (!input.freelancer || !(input.amount > 0)) return;
          void run<Payment>({
            save: () => createFreelancerPayment(input),
            demo: () => ({ id: `demo-${Date.now()}`, ...input }),
            apply: (saved) => {
              setAdded((prev) => [{ ...input, id: saved.id }, ...prev]);
              setFreelancer("");
              setAmount("");
            },
            success: t(companyId ? "added" : "demoAdded"),
          });
        }}
      >
        <label className="flex flex-col gap-1 text-xs font-semibold">
          {t("client")}
          <Select value={clientId} onChange={(e) => setClientId(e.target.value)} className="h-10">
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name[locale]}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold">
          {t("freelancer")}
          <input required maxLength={120} value={freelancer} onChange={(e) => setFreelancer(e.target.value)} className={fieldClass} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold">
          {t("amount")} ({tc("currency")})
          <input required type="number" min={0.01} max={1_000_000_000} step="any" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} className={fieldClass} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold">
          {t("paidOn")}
          <input required type="date" max={today} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className={fieldClass} />
        </label>
        <Button type="submit" size="sm" disabled={pending} className="h-10">
          {t("add")}
        </Button>
      </form>
      {added.length > 0 && (
        <ul className="flex flex-col gap-1.5 text-sm">
          {added.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-surface-container-low px-3 py-2">
              <span className="font-semibold">{p.freelancer}</span>
              <span className="text-on-surface-variant">{nameOf(p.clientId)}</span>
              <bdi dir="ltr" className="font-mono">{p.amount.toLocaleString("en-US")}</bdi>
              <bdi dir="ltr" className="font-mono text-xs text-muted">{p.paidOn}</bdi>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  void run<unknown>({
                    save: () => deleteFreelancerPayment({ paymentId: p.id }),
                    demo: () => null,
                    apply: () => setAdded((prev) => prev.filter((x) => x.id !== p.id)),
                    success: t("undone"),
                  })
                }
                className="ms-auto flex items-center gap-1 text-xs font-semibold text-danger hover:underline disabled:opacity-50"
              >
                <Undo2 className="size-3.5" aria-hidden />
                {t("undo")}
              </button>
            </li>
          ))}
        </ul>
      )}
      <FormStatus message={message} />
    </section>
  );
}
