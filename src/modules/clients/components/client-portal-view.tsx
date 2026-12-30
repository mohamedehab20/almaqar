"use client";
import { ArrowRight, Building2, CalendarClock, CalendarPlus, FileText, Handshake, Mail, MessageCircle, Pencil, Phone, Plus, Trash2, UserRound, type LucideIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useActionRunner } from "@/lib/action-runner";
import { useDateFormat, useNotice, useServerState } from "@/lib/hooks";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import { createInvoice, markInvoicePaid } from "@/modules/profitability/actions";
import { useTimeZone, useToday } from "@/lib/time-zone";
import { normalizePhone } from "@/lib/phone";
import { bookClientMeeting, createPortalClient, deletePortalClient, regenerateInviteCode, sendPortalInviteEmail, updatePortalClient } from "../actions";
import type { ClientInput, ClientInvoice, ClientPortalData, PortalClient } from "../service";
import { openStoredFile, storedFileName } from "@/modules/files/open";
import { uploadErrorText, uploadFiles } from "@/modules/files/upload";
import { ClientForm, MeetingForm } from "./client-form";
import { FilterChip, MeetingLine, AccessChips, InvoicesBox, PortalCode } from "./client-parts";
import { OwnerValue, ownerOf, kindOf, ownerInput, statusStyle, ownerStyle, Draft } from "./client-portal-shared";
import { Notice } from "@/components/ui/notice";

/**
 * HR → «بوابة العملاء»: every client and visitor of the company and who they belong to (an HQ room such as
 * marketing or sales, a company department, or «زائر اجتماع» for someone who only comes to a meeting), with
 * contact details, portal access code and meetings. `companyId` null = the public demo.
 */
export function ClientPortalView({ data, companyId, companySlug }: { data: ClientPortalData; companyId: string | null; companySlug: string }) {
  const t = useTranslations("clientsPortal");
  const tNav = useTranslations("app.nav");
  const tErr = useTranslations("errors");
  const locale = useLocale() as "ar" | "en";

  const [state, setState] = useServerState(data);
  const [filter, setFilter] = useState<OwnerValue | "all">("all");
  const [editing, setEditing] = useState<PortalClient | "new" | null>(null);
  const [booking, setBooking] = useState<string | null>(null);
  const [notice, setNotice] = useNotice();

  const ownerLabel = (v: OwnerValue) =>
    v === "visitor" || v === "operation" || v === "candidate" ? t(`owner.${v}`) : v.startsWith("room:") ? tNav(v.slice(5)) : v.startsWith("dept:") ? (state.departments.find((d) => d.id === v.slice(5))?.name[locale] ?? "—") : t("owner.none");
  const memberName = (id: string | null) => (id ? state.members.find((m) => m.id === id)?.name[locale] : undefined);
  const timeZone = useTimeZone();
  const today = useToday();
  const fmt = useDateFormat({ weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone });

  const runner = useActionRunner({ companyId, notify: setNotice, errorText: (code) => uploadErrorText(code, t) ?? tErr(code) });
  const { runLocal: run, pending: saving, demo } = runner;
  const [uploading, setUploading] = useState(false);
  const pending = saving || uploading;

  const save = async (client: PortalClient | null, d: Draft) => {
    let contractPath: string | null | undefined = d.contract === null ? null : undefined;
    if (d.contract && companyId) {
      setUploading(true);
      const up = await uploadFiles(companyId, "contracts", [d.contract]);
      setUploading(false);
      if (!up.ok) return setNotice(uploadErrorText(up.error, t) ?? tErr("server_error"));
      contractPath = up.files[0].path;
    } else if (d.contract) contractPath = d.contract.name; // the demo keeps the name only
    const number = (v: string) => (v === "" ? null : Number(v));
    const input: ClientInput & { name: string } = {
      name: d.name.trim(),
      ...ownerInput(d.owner),
      industry: d.industry.trim() || null,
      status: d.status,
      managerId: d.managerId || null,
      contactName: d.contactName.trim() || null,
      contactPhone: d.contactPhone.trim() || null,
      contactEmail: d.contactEmail.trim() || null,
      notes: d.notes.trim() || null,
      portalAccess: d.portalAccess,
      // Only the link that fits the kind (switching kinds in the form leaves the other one behind)
      runId: kindOf(d.owner) === "operation" ? d.runId || null : null,
      candidateId: kindOf(d.owner) === "candidate" ? d.candidateId || null : null,
      // The budget and package fields show for clients only
      ...(kindOf(d.owner) === "client" && {
        monthlyBudget: number(d.monthlyBudget) ?? 0,
        packageDeliverables: number(d.packageDeliverables),
        packageRevisionsPerPost: number(d.packageRevisionsPerPost),
      }),
      ...(contractPath !== undefined && { contractPath }),
    };
    void run(
      () =>
        setState((s) => ({
          ...s,
          clients: client
            ? s.clients.map((c) => (c.id === client.id ? ({ ...c, ...input } as PortalClient) : c))
            : [{ id: `demo-${Date.now()}`, inviteCode: "DEMO123", portalUsers: 0, contractPath: null, createdAt: new Date().toISOString(), ...input } as PortalClient, ...s.clients],
        })),
      () => (client ? updatePortalClient({ clientId: client.id, ...input }) : createPortalClient({ companyId: companyId!, ...input })),
      t(client ? "notices.saved" : d.owner === "visitor" ? "notices.visitorAdded" : "notices.added", { name: input.name }),
      () => setEditing(null),
    );
  };

  const openContract = async (path: string) => {
    const problem = await openStoredFile({ path });
    if (problem) setNotice(tErr(problem));
  };

  const remove = (c: PortalClient) => {
    if (!window.confirm(t("deleteConfirm", { name: c.name }))) return;
    runner.run({
      save: () => deletePortalClient({ clientId: c.id }),
      demo: () => {
        if (state.invoices.some((i) => i.clientId === c.id)) return { error: "conflict" };
        setState((s) => ({ ...s, clients: s.clients.filter((x) => x.id !== c.id), meetings: s.meetings.filter((m) => m.clientId !== c.id) }));
        return null;
      },
      errors: { conflict: t("deleteHasMoney", { name: c.name }) },
      success: t("notices.deleted", { name: c.name }),
    });
  };

  const book = (c: PortalClient, startsAt: string, durationMinutes: number, location: string, title: string) =>
    run(
      () =>
        setState((s) => ({
          ...s,
          meetings: [...s.meetings, { id: `demo-mt-${Date.now()}`, clientId: c.id, title: title || c.name, startsAt, durationMinutes, location: location || null }].sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
        })),
      () => bookClientMeeting({ clientId: c.id, startsAt, durationMinutes, location: location || null, title: title || null, attendeeIds: c.managerId ? [c.managerId] : [] }),
      t("notices.booked", { name: c.name }),
      () => setBooking(null),
    );

  // ---------- Invoices (profitability.view): shown to the client when «الفواتير» is allowed ----------
  const addInvoice = async (c: PortalClient, amount: number, dueOn: string) => {
    const issuedOn = today;
    let saved = false;
    await run(
      () =>
        setState((s) => ({
          ...s,
          invoices: [{ id: `demo-inv-${Date.now()}`, clientId: c.id, period: issuedOn.slice(0, 7), amount, issuedOn, dueOn, paidOn: null }, ...s.invoices],
        })),
      () => createInvoice({ clientId: c.id, period: issuedOn.slice(0, 7), amount, issuedOn, dueOn }),
      t("invoices.added", { name: c.name }),
      () => {
        saved = true;
      },
    );
    return saved;
  };
  const markPaid = (inv: ClientInvoice) =>
    run(
      () => setState((s) => ({ ...s, invoices: s.invoices.map((i) => (i.id === inv.id ? { ...i, paidOn: today } : i)) })),
      () => markInvoicePaid({ invoiceId: inv.id, paidOn: today }),
      t("invoices.paidNotice"),
    );

  // ---------- Invite: WhatsApp (opens the chat with the message) and email (an invitation link) ----------
  const inviteLink = (c: PortalClient) => `${window.location.origin}${locale === "en" ? "/en" : ""}/visitor-login?invite=${encodeURIComponent(c.inviteCode ?? "")}`;
  const inviteOnWhatsApp = (c: PortalClient) => {
    const phone = normalizePhone(c.contactPhone);
    const message = t("invite.message", { name: c.contactName || c.name, company: state.companyName[locale] || state.companyName.ar, link: inviteLink(c), code: c.inviteCode ?? "" });
    window.open(`https://wa.me/${phone ?? ""}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  };
  const inviteByEmail = (c: PortalClient) =>
    void runner.run({
      save: () => sendPortalInviteEmail({ clientId: c.id, locale }),
      demo: () => ({ emailed: true }),
      success: (res) => (res.emailed ? t("invite.emailed", { email: c.contactEmail ?? "" }) : t("invite.emailFailed")),
    });

  const renewCode = (c: PortalClient) =>
    run(
      () => setState((s) => ({ ...s, clients: s.clients.map((x) => (x.id === c.id ? { ...x, inviteCode: Math.random().toString(36).slice(2, 9).toUpperCase() } : x)) })),
      () => regenerateInviteCode({ clientId: c.id }),
      t("notices.codeRenewed"),
    );

  // ---------- Groups for the filter ----------
  const groups = useMemo(() => {
    const counts = new Map<OwnerValue, number>();
    for (const c of state.clients) counts.set(ownerOf(c), (counts.get(ownerOf(c)) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [state.clients]);
  const visible = state.clients.filter((c) => filter === "all" || ownerOf(c) === filter);
  const nextMeeting = (id: string) => state.meetings.find((m) => m.clientId === id);

  const stats: { key: string; icon: LucideIcon; value: number }[] = [
    { key: "clients", icon: Handshake, value: state.clients.filter((c) => c.kind === "client").length },
    { key: "visitors", icon: UserRound, value: state.clients.filter((c) => c.kind === "visitor").length },
    { key: "owners", icon: Building2, value: new Set(state.clients.filter((c) => c.kind === "client" && (c.room || c.departmentId)).map(ownerOf)).size },
    { key: "meetings", icon: CalendarClock, value: state.meetings.length },
  ];

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-[1400px] flex-col gap-6 p-4 sm:p-8">
        <header>
          <Link href={`/c/${companySlug}/hr`} className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
            <ArrowRight className="size-4 ltr:rotate-180" aria-hidden />
            {t("back")}
          </Link>
          <h2 className="text-2xl font-extrabold sm:text-3xl">{t("title")}</h2>
          <p className="mt-1 text-on-surface-variant">{t("subtitle")}</p>
        </header>

        {demo && <p className="rounded-lg bg-surface-container-low px-5 py-3 text-sm text-on-surface-variant">{t("demoNotice")}</p>}

        <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map(({ key, icon: Icon, value }) => (
            <li key={key} className="flex items-center gap-4 rounded-xl bg-surface-container-lowest p-5 shadow-ambient">
              <span className="grid size-11 place-items-center rounded-lg bg-primary-fixed text-primary">
                <Icon className="size-5" aria-hidden />
              </span>
              <div>
                <p className="text-2xl font-black">{value}</p>
                <p className="text-xs text-on-surface-variant">{t(`stats.${key}`)}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-center gap-2">
          <FilterChip active={filter === "all"} onClick={() => setFilter("all")} label={t("filters.all", { count: state.clients.length })} />
          {groups.map(([v, n]) => (
            <FilterChip key={v || "none"} active={filter === v} onClick={() => setFilter(v)} label={`${ownerLabel(v)} (${n})`} />
          ))}
          {state.canManage && editing === null && (
            <Button onClick={() => setEditing("new")} className="ms-auto">
              <Plus className="size-4" aria-hidden />
              {t("add")}
            </Button>
          )}
        </div>
        {!state.canManage && <p className="text-sm text-on-surface-variant">{t("readOnly")}</p>}

        {editing !== null && (
          <ClientForm
            client={editing === "new" ? null : editing}
            state={state}
            pending={pending}
            ownerLabel={ownerLabel}
            onClose={() => setEditing(null)}
            onSubmit={(d) => save(editing === "new" ? null : editing, d)}
          />
        )}

        {visible.length === 0 ? (
          <p className="rounded-lg bg-surface-container-low px-4 py-8 text-center text-sm text-on-surface-variant">{t("empty")}</p>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((c) => {
              const owner = ownerOf(c);
              const meeting = nextMeeting(c.id);
              const manager = memberName(c.managerId);
              return (
                <li key={c.id} className="flex flex-col gap-3 rounded-xl bg-surface-container-lowest p-5 shadow-ambient">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-lg font-bold">{c.name}</h3>
                      {c.industry && <p className="text-sm text-on-surface-variant">{c.industry}</p>}
                    </div>
                    {c.kind === "client" && <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold", statusStyle[c.status])}>{t(`status.${c.status}`)}</span>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={cn("rounded-full px-2.5 py-1 font-bold", ownerStyle(owner))}>
                      {owner === "visitor"
                        ? t("owner.visitor")
                        : owner === "operation"
                          ? t("owner.follows", { code: state.runs.find((r) => r.id === c.runId)?.code ?? "—" })
                          : owner === "candidate"
                            ? t("owner.appliedFor", { job: state.candidates.find((x) => x.id === c.candidateId)?.job ?? "—" })
                            : t("owner.belongsTo", { name: ownerLabel(owner) })}
                    </span>
                    {manager && <span className="text-on-surface-variant">{t("manager", { name: manager })}</span>}
                  </div>
                  {(c.contactName || c.contactPhone || c.contactEmail) && (
                    <ul className="flex flex-col gap-1 rounded-lg bg-surface-container-low p-3 text-sm">
                      {c.contactName && (
                        <li className="flex items-center gap-2">
                          <UserRound className="size-4 text-primary" aria-hidden />
                          {c.contactName}
                        </li>
                      )}
                      {c.contactPhone && (
                        <li className="flex items-center gap-2">
                          <Phone className="size-4 text-primary" aria-hidden />
                          <a href={`tel:${c.contactPhone.replace(/\s/g, "")}`} dir="ltr" className="hover:underline">
                            {c.contactPhone}
                          </a>
                        </li>
                      )}
                      {c.contactEmail && (
                        <li className="flex items-center gap-2">
                          <Mail className="size-4 text-primary" aria-hidden />
                          <a href={`mailto:${c.contactEmail}`} dir="ltr" className="truncate hover:underline">
                            {c.contactEmail}
                          </a>
                        </li>
                      )}
                    </ul>
                  )}
                  {c.notes && <p className="text-sm text-on-surface-variant">{c.notes}</p>}
                  {c.contractPath &&
                    (demo ? (
                      <p className="flex items-center gap-2 text-sm">
                        <FileText className="size-4 text-primary" aria-hidden />
                        <bdi className="truncate">{storedFileName(c.contractPath)}</bdi>
                      </p>
                    ) : (
                      <button type="button" onClick={() => void openContract(c.contractPath!)} className="flex w-fit items-center gap-2 text-sm font-semibold text-primary hover:underline">
                        <FileText className="size-4" aria-hidden />
                        {t("openContract")}
                      </button>
                    ))}
                  {meeting && <MeetingLine meeting={meeting} fmt={fmt} />}
                  <AccessChips access={c.portalAccess} />
                  {state.canMoney && c.portalAccess.includes("invoices") && (
                    <InvoicesBox invoices={state.invoices.filter((i) => i.clientId === c.id)} pending={pending} onAdd={(amount, dueOn) => addInvoice(c, amount, dueOn)} onPaid={markPaid} />
                  )}
                  {state.canManage && c.inviteCode && <PortalCode client={c} pending={pending} onRenew={() => renewCode(c)} onCopied={() => setNotice(t("notices.copied"))} />}
                  {state.canManage && c.inviteCode && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="sm" disabled={!c.contactPhone} onClick={() => inviteOnWhatsApp(c)} className="bg-success bg-none text-white hover:bg-success/90" title={c.contactPhone ? undefined : t("invite.noPhone")}>
                        <MessageCircle className="size-4" aria-hidden />
                        {t("invite.whatsapp")}
                      </Button>
                      <Button size="sm" variant="secondary" disabled={!c.contactEmail || pending} onClick={() => inviteByEmail(c)} title={c.contactEmail ? undefined : t("invite.noEmail")}>
                        <Mail className="size-4" aria-hidden />
                        {t("invite.email")}
                      </Button>
                      {(!c.contactPhone || !c.contactEmail) && <span className="text-xs text-on-surface-variant">{t(!c.contactPhone && !c.contactEmail ? "invite.addBoth" : !c.contactPhone ? "invite.noPhone" : "invite.noEmail")}</span>}
                    </div>
                  )}
                  {booking === c.id && <MeetingForm client={c} pending={pending} managerName={manager} onClose={() => setBooking(null)} onSubmit={(at, minutes, place, title) => book(c, at, minutes, place, title)} />}
                  {state.canManage && (
                    <div className="mt-auto flex flex-wrap gap-2 pt-1">
                      {booking !== c.id && (
                        <Button size="sm" onClick={() => setBooking(c.id)}>
                          <CalendarPlus className="size-4" aria-hidden />
                          {t("book")}
                        </Button>
                      )}
                      <Button size="sm" variant="secondary" onClick={() => setEditing(c)}>
                        <Pencil className="size-4" aria-hidden />
                        {t("edit")}
                      </Button>
                      <Button size="sm" variant="icon" disabled={pending} onClick={() => remove(c)} aria-label={t("delete")} title={t("delete")} className="text-danger">
                        <Trash2 className="size-4" aria-hidden />
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Notice message={notice} />
    </div>
  );
}
