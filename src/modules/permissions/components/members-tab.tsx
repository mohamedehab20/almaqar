"use client";

/** Each member's role and their personal exceptions. Part of permissions-manager.tsx. */

import { Check, RotateCcw, SlidersHorizontal, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AREAS, PERMISSIONS, SCOPED_KEYS, type PermissionKey } from "@/modules/permissions/catalog";
import type { Localized } from "@/lib/localized";
import { ScopePicker } from "./role-editor";
import { PermissionsOverview } from "./permissions-manager";
import { Role, MemberRow, Department, Override } from "./permissions-types";

// ---------- Members ----------

export function MembersTab({
  data,
  text,
  pending,
  onAssign,
  onOverrides,
}: {
  data: PermissionsOverview;
  text: (v: Localized) => string;
  pending: boolean;
  onAssign: (member: MemberRow, roleId: string | null) => void;
  onOverrides: (member: MemberRow, overrides: Override[]) => void;
}) {
  const t = useTranslations("permissions");
  const [open, setOpen] = useState<string | null>(null);
  const departmentName = (id: string | null) => text(data.departments.find((d) => d.id === id)?.name ?? { ar: "—", en: "—" });

  return (
    <ul className="flex flex-col gap-3">
      {data.members.map((m) => {
        const role = data.roles.find((r) => r.id === m.roleId);
        const effective = effectiveKeys(m, role);
        return (
          <li key={m.id} className="rounded-xl bg-surface-container-lowest p-4 shadow-ambient">
            <div className="flex flex-wrap items-center gap-4">
              <span className="grid size-10 place-items-center rounded-full bg-primary-fixed text-primary">
                <UserRound className="size-5" aria-hidden />
              </span>
              <span className="min-w-40 flex-1">
                <span className="block font-bold">{text(m.name)}</span>
                <span className="block text-xs text-on-surface-variant">
                  {departmentName(m.departmentId)}
                  {m.email && (
                    <>
                      {" · "}
                      <bdi dir="ltr">{m.email}</bdi>
                    </>
                  )}
                </span>
              </span>
              {m.isOwner ? (
                <span className="rounded-full bg-secondary-container px-3 py-1 text-sm font-semibold text-on-secondary-container">{t("ownerAll")}</span>
              ) : (
                <>
                  <label className="flex items-center gap-2 text-sm">
                    <span className="text-on-surface-variant">{t("role")}</span>
                    <select
                      value={m.roleId ?? ""}
                      disabled={pending}
                      onChange={(e) => onAssign(m, e.target.value || null)}
                      className="h-10 rounded-sm border border-outline-variant/50 bg-surface-container-lowest px-3"
                    >
                      <option value="">{t("noRole")}</option>
                      {data.roles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {text(r.name)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <span className="text-sm text-on-surface-variant">{t("effectiveCount", { count: effective.size, total: PERMISSIONS.length })}</span>
                  <Button variant="secondary" size="sm" onClick={() => setOpen(open === m.id ? null : m.id)} aria-expanded={open === m.id}>
                    <SlidersHorizontal className="size-4" aria-hidden />
                    {t("exceptions")}
                    {m.overrides.length > 0 && <span className="rounded-full bg-primary px-1.5 text-[10px] text-on-primary">{m.overrides.length}</span>}
                  </Button>
                </>
              )}
            </div>
            {open === m.id && !m.isOwner && (
              <OverridesEditor
                key={JSON.stringify(m.overrides) + m.roleId}
                member={m}
                role={role}
                departments={data.departments}
                text={text}
                pending={pending}
                onSave={(overrides) => onOverrides(m, overrides)}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** What the member ends up with (department scopes aside): role, plus grants, minus full denies. */
export function effectiveKeys(member: MemberRow, role: Role | undefined) {
  const keys = new Set<PermissionKey>(role?.permissions.map((p) => p.key) ?? []);
  for (const o of member.overrides) {
    if (o.effect === "grant") keys.add(o.key);
    else if (!o.departmentIds) keys.delete(o.key);
  }
  return keys;
}

export function OverridesEditor({
  member,
  role,
  departments,
  text,
  pending,
  onSave,
}: {
  member: MemberRow;
  role: Role | undefined;
  departments: Department[];
  text: (v: Localized) => string;
  pending: boolean;
  onSave: (overrides: Override[]) => void;
}) {
  const t = useTranslations("permissions");
  const [draft, setDraft] = useState<Map<PermissionKey, Override>>(() => new Map(member.overrides.map((o) => [o.key, o])));
  const fromRole = new Set(role?.permissions.map((p) => p.key) ?? []);
  const set = (key: PermissionKey, effect: "role" | "grant" | "deny") =>
    setDraft((d) => {
      const next = new Map(d);
      if (effect === "role") next.delete(key);
      else next.set(key, { key, effect, departmentIds: d.get(key)?.departmentIds ?? null });
      return next;
    });
  const list = [...draft.values()].filter((o) => o.departmentIds === null || o.departmentIds.length > 0);
  const incomplete = list.length < draft.size;
  const preview = effectiveKeys({ ...member, overrides: list }, role);

  return (
    <div className="mt-4 flex flex-col gap-4 border-t border-outline-variant/30 pt-4">
      <p className="text-sm text-on-surface-variant">{t("exceptionsHint")}</p>
      <div className="grid gap-4 xl:grid-cols-2">
        {AREAS.map(({ area, label }) => (
          <fieldset key={area} className="flex flex-col gap-2 rounded-lg bg-surface-container-low p-4">
            <legend className="contents">
              <span className="font-bold">{text(label)}</span>
            </legend>
            {PERMISSIONS.filter((p) => p.area === area).map((p) => {
              const o = draft.get(p.key);
              const state = o?.effect ?? "role";
              return (
                <div key={p.key} className="flex flex-col gap-2 rounded-md bg-surface-container-lowest px-3 py-2 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-36 flex-1">
                      {text(p.label)}
                      <span className={cn("ms-2 text-xs", preview.has(p.key) ? "text-success" : "text-on-surface-variant")}>
                        {preview.has(p.key) ? "✓" : "—"}
                      </span>
                    </span>
                    <div role="radiogroup" aria-label={text(p.label)} className="flex gap-1 rounded-full bg-surface-container p-0.5 text-xs">
                      {(["role", "grant", "deny"] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          role="radio"
                          aria-checked={state === s}
                          onClick={() => set(p.key, s)}
                          className={cn(
                            "rounded-full px-3 py-1 font-semibold transition-colors",
                            state === s
                              ? s === "grant"
                                ? "bg-success text-white"
                                : s === "deny"
                                  ? "bg-danger text-white"
                                  : "bg-surface-container-lowest text-on-surface shadow-ambient"
                              : "text-on-surface-variant hover:text-on-surface",
                          )}
                        >
                          {s === "role" ? t(fromRole.has(p.key) ? "byRoleOn" : "byRoleOff") : t(s)}
                        </button>
                      ))}
                    </div>
                  </div>
                  {o && SCOPED_KEYS.has(p.key) && (
                    <ScopePicker
                      value={o.departmentIds}
                      departments={departments}
                      text={text}
                      onChange={(scope) => setDraft((d) => new Map(d).set(p.key, { ...o, departmentIds: scope }))}
                    />
                  )}
                </div>
              );
            })}
          </fieldset>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => onSave(list)} disabled={pending}>
          <Check className="size-4" aria-hidden />
          {t("saveExceptions")}
        </Button>
        {draft.size > 0 && (
          <Button variant="tertiary" onClick={() => setDraft(new Map())} disabled={pending}>
            <RotateCcw className="size-4" aria-hidden />
            {t("resetToRole")}
          </Button>
        )}
        {incomplete && <span className="text-sm text-danger">{t("pickDepartment")}</span>}
      </div>
    </div>
  );
}
