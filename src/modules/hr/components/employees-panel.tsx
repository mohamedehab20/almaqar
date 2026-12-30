"use client";

import { Check, Copy, Mail, MessageCircle, Pencil, Phone, UserPlus, UserRound, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useActionRunner } from "@/lib/action-runner";
import { normalizePhone } from "@/lib/phone";
import type { PermissionScope } from "@/server/permissions";
import { Avatar } from "@/components/shared/avatar";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormStatus } from "@/components/ui/form-status";
import { EMAIL_PATTERN, Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { inviteMember, removeMember, resendInviteEmail, updateMember, updateMyProfile } from "@/modules/company/actions";
import type { Department, PresenceStatus } from "@/modules/company/model";
import { editLocalized, type Localized } from "@/lib/localized";

export type EmployeeRow = {
  id: string;
  name: Localized;
  title: Localized;
  departmentId: string;
  status: PresenceStatus;
  role: "owner" | "admin" | "employee";
  roleId: string | null;
  email: string | null;
  /** WhatsApp number the invite went to (international digits) */
  phone?: string | null;
  linked: boolean;
};

type EmployeesPanelProps = {
  companyId: string;
  companyName: Localized;
  companyCode: string;
  meId: string;
  meRole: EmployeeRow["role"];
  employees: EmployeeRow[];
  departments: Department[];
  /** The company's roles (names for the table; the owner picks one when adding) */
  roles: { id: string; name: Localized; systemKey: string | null }[];
  /** From the caller's permissions (members.invite / members.remove); the server checks each action again */
  canInvite: boolean;
  canRemove: boolean;
  /** Whose details the caller may edit (members.edit): every department, some of them, or none (their own name and title always) */
  editScope: PermissionScope | null;
};

/** HR → employees: company code to share, the team, and adding/removing employees (by permission). */
/**
 * wa.me link with a ready invite message. With a number it opens that chat, otherwise WhatsApp asks
 * who to send it to. Local Egyptian numbers (01xxxxxxxxx) get the country code 20.
 */
function whatsappLink(message: string, phone?: string) {
  let digits = (phone ?? "").replace(/[^\d]/g, "");
  if (/^01\d{9}$/.test(digits)) digits = "2" + digits;
  if (digits.startsWith("00")) digits = digits.slice(2);
  return `https://wa.me/${digits.length >= 8 ? digits : ""}?text=${encodeURIComponent(message)}`;
}

/** Name, job title and (with members.edit) department of one person. `departments` null: their own name and title only. */
function EditEmployee({
  employee,
  departments,
  mayClearDepartment,
  pending,
  onSave,
  onClose,
}: {
  employee: EmployeeRow;
  departments: Department[] | null;
  mayClearDepartment: boolean;
  pending: boolean;
  onSave: (name: Localized, title: Localized, departmentId: string | null) => void;
  onClose: () => void;
}) {
  const t = useTranslations("hr.employees");
  const lang = useLocale() as "ar" | "en";
  const text = (v: Localized) => v[lang] || v.ar || v.en;
  const [name, setName] = useState(text(employee.name));
  const [title, setTitle] = useState(text(employee.title));
  const [departmentId, setDepartmentId] = useState(employee.departmentId);
  return (
    <form
      className="grid gap-4 rounded-lg bg-primary-fixed/30 p-4 sm:grid-cols-2 lg:grid-cols-3 lg:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onSave(editLocalized(employee.name, lang, name.trim()), editLocalized(employee.title, lang, title.trim()), departments ? departmentId : null);
      }}
    >
      <h4 className="font-bold sm:col-span-2 lg:col-span-3">{t("editTitle", { name: text(employee.name) })}</h4>
      <Field label={t("name")} htmlFor="edit-name">
        <Input id="edit-name" autoFocus required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label={t("jobTitle")} htmlFor="edit-title">
        <Input id="edit-title" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      {departments && (
        <Field label={t("department")} htmlFor="edit-dept">
          <Select id="edit-dept" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
            {(mayClearDepartment || !employee.departmentId) && <option value="">{t("noDepartment")}</option>}
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {text(d.name)}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
        <Button type="submit" size="sm" disabled={pending || !name.trim()}>
          {t("save")}
        </Button>
        <Button size="sm" variant="tertiary" onClick={onClose}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}

type Invite = { name: string; email: string; phone?: string };

export function EmployeesPanel({ companyId, companyName, companyCode, meId, meRole, employees, departments, roles, canInvite, canRemove, editScope }: EmployeesPanelProps) {
  const t = useTranslations("hr.employees");
  const tErr = useTranslations("errors");
  const lang = useLocale() as "ar" | "en";
  const [message, setMessage] = useState<string | null>(null);
  const { run, pending } = useActionRunner({ companyId, notify: setMessage, errorText: (code) => (code === "forbidden" ? t("noPermission") : tErr(code)) });
  const [editing, setEditing] = useState<EmployeeRow | null>(null);
  const inScope = (departmentId: string) => editScope === "all" || Boolean(departmentId && editScope?.includes(departmentId));
  /** members.edit for their department; the owner's record only by the owner; everyone their own name and title */
  const canEditAll = (m: EmployeeRow) => inScope(m.departmentId) && (m.role !== "owner" || meRole === "owner");
  const [copied, setCopied] = useState(false);
  const [lastInvite, setLastInvite] = useState<Invite | null>(null);

  /** Opens WhatsApp with the invite for this person: the join page in the current language + their email. */
  const sendOnWhatsApp = (invite: Invite) => {
    const link = `${window.location.origin}${lang === "en" ? "/en" : ""}/join`;
    const message = t("whatsappMessage", { name: invite.name, company: text(companyName), email: invite.email, link });
    window.open(whatsappLink(message, invite.phone), "_blank", "noopener,noreferrer");
  };
  const text = (v: Localized) => v[lang] || v.ar || v.en;
  const roleName = (m: EmployeeRow) => {
    if (m.role === "owner") return t("roles.owner");
    const role = roles.find((r) => r.id === m.roleId);
    return role ? text(role.name) : t("noRole");
  };
  const defaultRoleId = roles.find((r) => r.systemKey === "employee")?.id ?? "";
  const departmentName = (id: string) => {
    const d = departments.find((x) => x.id === id);
    return d ? text(d.name) : t("noDepartment");
  };

  const copyCode = async () => {
    await navigator.clipboard.writeText(companyCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <section className="flex flex-col gap-6 rounded-xl bg-surface-container-lowest p-5 shadow-ambient sm:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-2xl font-extrabold">{t("title")}</h3>
          <p className="mt-1 text-sm text-on-surface-variant">{t("subtitle")}</p>
        </div>
        <div className="flex items-center gap-3 rounded-lg bg-surface-container-low px-4 py-3">
          <span className="text-sm text-on-surface-variant">{t("companyCode")}</span>
          <span dir="ltr" className="font-mono text-xl font-bold tracking-widest text-primary">
            {companyCode}
          </span>
          <button
            type="button"
            onClick={copyCode}
            title={copied ? t("copied") : t("copy")}
            aria-label={copied ? t("copied") : t("copy")}
            className="grid size-9 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container"
          >
            {copied ? <Check className="size-4 text-success" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          </button>
        </div>
      </header>
      <p className="rounded-md bg-primary-fixed/40 px-4 py-3 text-sm text-primary">{t("howTo")}</p>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-start text-sm">
          <thead>
            <tr className="text-on-surface-variant">
              {["colName", "colTitle", "colDepartment", "colRole", "colStatus"].map((key) => (
                <th key={key} className="px-3 py-2 text-start font-semibold">
                  {t(key)}
                </th>
              ))}
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {employees.map((m) => (
              <tr key={m.id} className="border-t border-outline-variant/30">
                <td className="px-3 py-3">
                  <span className="flex items-center gap-3">
                    <Avatar name={text(m.name)} status={m.linked ? m.status : "offline"} />
                    <span>
                      <span className="block font-bold">
                        {text(m.name)}
                        {m.id === meId && <span className="ms-2 text-xs font-normal text-on-surface-variant">({t("you")})</span>}
                      </span>
                      {m.email && (
                        <span dir="ltr" className="block text-xs text-on-surface-variant">
                          {m.email}
                        </span>
                      )}
                    </span>
                  </span>
                </td>
                <td className="px-3 py-3">{text(m.title) || "—"}</td>
                <td className="px-3 py-3">{departmentName(m.departmentId)}</td>
                <td className="px-3 py-3">{roleName(m)}</td>
                <td className="px-3 py-3">
                  <span
                    className={
                      m.linked
                        ? "rounded-full bg-success-container px-3 py-1 text-xs font-semibold text-success"
                        : "rounded-full bg-tertiary-fixed px-3 py-1 text-xs font-semibold text-tertiary"
                    }
                  >
                    {m.linked ? t("linked") : t("pending")}
                  </span>
                  {!m.linked && m.email && canInvite && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        void run({
                          save: () => resendInviteEmail({ companyId, memberId: m.id, locale: lang }),
                          demo: () => ({ emailed: true }),
                          success: ({ emailed }) => (emailed ? t("emailResent", { email: m.email! }) : t("emailFailed")),
                        })
                      }
                      title={t("resendEmail")}
                      aria-label={t("resendEmail")}
                      className="ms-2 inline-grid size-7 place-items-center rounded-full text-primary hover:bg-primary-fixed disabled:opacity-50"
                    >
                      <Mail className="size-4" aria-hidden />
                    </button>
                  )}
                  {!m.linked && m.email && canInvite && (
                    <button
                      type="button"
                      onClick={() => sendOnWhatsApp({ name: text(m.name), email: m.email!, phone: m.phone ?? undefined })}
                      title={t("resendWhatsapp")}
                      aria-label={t("resendWhatsapp")}
                      className="ms-2 inline-grid size-7 place-items-center rounded-full text-success hover:bg-success-container"
                    >
                      <MessageCircle className="size-4" aria-hidden />
                    </button>
                  )}
                </td>
                  <td className="whitespace-nowrap px-3 py-3 text-end">
                    {(m.id === meId || canEditAll(m)) && (
                      <button
                        type="button"
                        onClick={() => setEditing(m)}
                        aria-label={t("editTitle", { name: text(m.name) })}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-primary hover:bg-primary-fixed"
                      >
                        <Pencil className="size-3.5" aria-hidden />
                        {t("edit")}
                      </button>
                    )}
                    {canRemove && m.role !== "owner" && m.id !== meId && (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => {
                          if (!window.confirm(t("removeConfirm", { name: text(m.name) }))) return;
                          setMessage(null);
                          void run<unknown>({
                            save: () => removeMember({ companyId, memberId: m.id }),
                            demo: () => null,
                            errors: { conflict: t("removeHasSteps") },
                            apply: () => setEditing((e) => (e?.id === m.id ? null : e)),
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-danger hover:bg-danger/10 disabled:opacity-50"
                      >
                        <X className="size-3.5" aria-hidden />
                        {t("remove")}
                      </button>
                    )}
                  </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <EditEmployee
          key={editing.id}
          employee={editing}
          departments={canEditAll(editing) ? departments.filter((d) => d.id === editing.departmentId || (d.active !== false && inScope(d.id))) : null}
          mayClearDepartment={editScope === "all"}
          pending={pending}
          onClose={() => setEditing(null)}
          onSave={(name, title, departmentId) =>
            void run<unknown>({
              // The own-profile action needs no permission; moving to another department does
              save: () =>
                canEditAll(editing)
                  ? updateMember({ companyId, memberId: editing.id, name, title, departmentId: (departmentId ?? editing.departmentId) || null })
                  : updateMyProfile({ companyId, name, title }),
              demo: () => null,
              apply: () => setEditing(null),
              success: t("saved", { name: text(name) }),
            })
          }
        />
      )}

      {canInvite ? (
        <form
          className="grid gap-4 rounded-lg bg-surface-container-low p-4 sm:grid-cols-2 lg:grid-cols-3 lg:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            const value = (name: string) => String(data.get(name) ?? "").trim();
            const name = value("name");
            const title = value("jobTitle");
            // Named here, so the person knows which field to correct (the server only answers "invalid")
            if (!new RegExp(`^(?:${EMAIL_PATTERN})$`).test(value("email"))) return setMessage(t("badEmail"));
            if (!normalizePhone(value("phone"))) return setMessage(t("badPhone"));
            void run({
              save: () =>
                inviteMember({
                  companyId,
                  email: value("email"),
                  phone: value("phone"),
                  locale: lang,
                  name: { ar: name, en: name },
                  title: title ? { ar: title, en: title } : undefined,
                  departmentId: value("departmentId") || null,
                  roleId: meRole === "owner" ? value("roleId") || null : undefined,
                }),
              demo: () => ({ error: "not_configured" }),
              errors: { conflict: t("emailTaken") },
              apply: () => {
                setLastInvite({ name, email: value("email").toLowerCase(), phone: value("phone") });
                form.reset();
              },
              success: ({ emailed }) => (emailed ? t("addedEmailed", { name }) : t("addedEmailFailed", { name })),
            });
          }}
        >
          <Field label={t("name")} htmlFor="emp-name">
            <Input id="emp-name" name="name" icon={UserRound} placeholder={t("namePlaceholder")} required minLength={2} maxLength={80} />
          </Field>
          <Field label={t("email")} htmlFor="emp-email">
            <Input id="emp-email" name="email" type="email" icon={Mail} placeholder="name@company.com" required pattern={EMAIL_PATTERN} title={t("badEmail")} />
          </Field>
          <Field label={t("phone")} htmlFor="emp-phone">
            <Input id="emp-phone" name="phone" type="tel" inputMode="tel" dir="ltr" icon={Phone} placeholder={t("phonePlaceholder")} autoComplete="off" required minLength={8} maxLength={25} pattern="[+0-9 \(\)\-]{8,25}" title={t("badPhone")} />
          </Field>
          <Field label={t("jobTitle")} htmlFor="emp-title">
            <Input id="emp-title" name="jobTitle" placeholder={t("jobTitlePlaceholder")} maxLength={80} />
          </Field>
          <Field label={t("department")} htmlFor="emp-dept">
            <Select id="emp-dept" name="departmentId" placeholder={t("noDepartment")}>
              {/* Stopped departments (إدارة الأقسام) are not offered for new employees */}
              {departments.filter((d) => d.active !== false).map((d) => (
                <option key={d.id} value={d.id}>
                  {text(d.name)}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex items-end gap-3">
            {meRole === "owner" && (
              <Field label={t("role")} htmlFor="emp-role" className="flex-1">
                <Select id="emp-role" name="roleId" defaultValue={defaultRoleId}>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {text(r.name)}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Button type="submit" disabled={pending} className="h-12 flex-1">
              <UserPlus className="size-4" aria-hidden />
              {pending ? t("adding") : t("add")}
            </Button>
          </div>
        </form>
      ) : (
        <p className="text-sm text-on-surface-variant">{t("onlyAdmins")}</p>
      )}
      <FormStatus message={message} />
      {lastInvite && (
        <Button type="button" onClick={() => sendOnWhatsApp(lastInvite)} className="h-12 w-fit bg-success text-white hover:bg-success/90">
          <MessageCircle className="size-5" aria-hidden />
          {t("whatsapp")}
        </Button>
      )}
    </section>
  );
}
