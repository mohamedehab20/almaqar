"use client";

/** Creating roles and editing a role's permissions and department scopes. Part of permissions-manager.tsx. */

import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { AREAS, PERMISSIONS, SCOPED_KEYS, type PermissionKey } from "@/modules/permissions/catalog";
import type { Localized } from "@/lib/localized";
import { Role, Department, Scope } from "./permissions-types";

// ---------- Roles ----------

export function NewRoleForm({
  roles,
  text,
  pending,
  onCreate,
}: {
  roles: Role[];
  text: (v: Localized) => string;
  pending: boolean;
  onCreate: (name: Localized, copyFrom: string) => void;
}) {
  const t = useTranslations("permissions");
  return (
    <form
      className="flex flex-col gap-3 rounded-lg bg-surface-container-low p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const name = String(data.get("name") ?? "").trim();
        if (!name) return;
        onCreate({ ar: name, en: name }, String(data.get("copyFrom") ?? ""));
        form.reset();
      }}
    >
      <Field label={t("newRole")} htmlFor="role-name">
        <Input id="role-name" name="name" placeholder={t("newRolePlaceholder")} required minLength={2} maxLength={60} />
      </Field>
      <Field label={t("copyFrom")} htmlFor="role-copy">
        <Select id="role-copy" name="copyFrom" defaultValue="">
          <option value="">{t("startEmpty")}</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {text(r.name)}
            </option>
          ))}
        </Select>
      </Field>
      <Button type="submit" disabled={pending}>
        <Plus className="size-4" aria-hidden />
        {t("createRole")}
      </Button>
    </form>
  );
}

export type Grant = { key: PermissionKey; departmentIds: Scope };

export function RoleEditor({
  role,
  departments,
  text,
  pending,
  onRename,
  onDelete,
  onSave,
}: {
  role: Role;
  departments: Department[];
  text: (v: Localized) => string;
  pending: boolean;
  onRename: (name: Localized) => void;
  onDelete: () => void;
  onSave: (permissions: Grant[]) => void;
}) {
  const t = useTranslations("permissions");
  const [draft, setDraft] = useState<Map<PermissionKey, Scope>>(() => new Map(role.permissions.map((p) => [p.key, p.departmentIds])));
  const [renaming, setRenaming] = useState(false);
  const toggle = (key: PermissionKey, on: boolean) =>
    setDraft((d) => {
      const next = new Map(d);
      if (on) next.set(key, null);
      else next.delete(key);
      return next;
    });
  const setScope = (key: PermissionKey, scope: Scope) => setDraft((d) => new Map(d).set(key, scope));
  // A scoped permission with no department picked grants nothing, so it is not saved
  const grants = [...draft].filter(([, scope]) => scope === null || scope.length > 0).map(([key, departmentIds]) => ({ key, departmentIds }));
  const incomplete = [...draft].some(([, scope]) => scope !== null && scope.length === 0);

  return (
    <section className="flex flex-col gap-5 rounded-xl bg-surface-container-lowest p-5 shadow-ambient">
      <header className="flex flex-wrap items-center justify-between gap-3">
        {renaming ? (
          <form
            className="flex flex-1 items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const name = String(new FormData(event.currentTarget).get("name") ?? "").trim();
              if (name) onRename({ ar: name, en: name });
              setRenaming(false);
            }}
          >
            <Input name="name" defaultValue={text(role.name)} aria-label={t("roleName")} required minLength={2} maxLength={60} autoFocus />
            <Button type="submit" size="lg" disabled={pending}>
              <Check className="size-4" aria-hidden />
              {t("save")}
            </Button>
          </form>
        ) : (
          <h3 className="flex items-center gap-2 text-2xl font-black">
            {text(role.name)}
            <button
              type="button"
              onClick={() => setRenaming(true)}
              aria-label={t("rename")}
              title={t("rename")}
              className="grid size-8 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container"
            >
              <Pencil className="size-4" aria-hidden />
            </button>
          </h3>
        )}
        {!role.systemKey && (
          <Button variant="tertiary" size="sm" onClick={onDelete} disabled={pending} className="text-danger hover:bg-danger/10">
            <Trash2 className="size-4" aria-hidden />
            {t("deleteRole")}
          </Button>
        )}
      </header>
      {role.systemKey && <p className="text-sm text-on-surface-variant">{t(`systemHint.${role.systemKey}`)}</p>}

      <div className="grid gap-4 xl:grid-cols-2">
        {AREAS.map(({ area, label }) => {
          const items = PERMISSIONS.filter((p) => p.area === area);
          const allOn = items.every((p) => draft.has(p.key));
          return (
            <fieldset key={area} className="flex flex-col gap-2 rounded-lg bg-surface-container-low p-4">
              <legend className="contents">
                <span className="flex items-center justify-between">
                  <span className="font-bold">{text(label)}</span>
                  <button
                    type="button"
                    onClick={() => items.forEach((p) => toggle(p.key, !allOn))}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    {allOn ? t("clearAll") : t("selectAll")}
                  </button>
                </span>
              </legend>
              {items.map((p) => {
                const on = draft.has(p.key);
                return (
                  <div key={p.key} className="flex flex-col gap-2 rounded-md bg-surface-container-lowest px-3 py-2">
                    <label className="flex cursor-pointer items-center gap-3 text-sm">
                      <input type="checkbox" checked={on} onChange={(e) => toggle(p.key, e.target.checked)} className="size-4 accent-primary" />
                      <span className="flex-1">{text(p.label)}</span>
                      {SCOPED_KEYS.has(p.key) && <span className="text-[10px] font-semibold text-tertiary">{t("scopedBadge")}</span>}
                    </label>
                    {on && SCOPED_KEYS.has(p.key) && (
                      <ScopePicker value={draft.get(p.key) ?? null} departments={departments} text={text} onChange={(s) => setScope(p.key, s)} />
                    )}
                  </div>
                );
              })}
            </fieldset>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => onSave(grants)} disabled={pending} size="lg">
          <Check className="size-4" aria-hidden />
          {t("savePermissions")}
        </Button>
        <span className="text-sm text-on-surface-variant">{t("selectedCount", { count: grants.length, total: PERMISSIONS.length })}</span>
        {incomplete && <span className="text-sm text-danger">{t("pickDepartment")}</span>}
      </div>
    </section>
  );
}

/** "Every department" or a chosen list (only for permissions that support it). */
export function ScopePicker({
  value,
  departments,
  text,
  onChange,
}: {
  value: Scope;
  departments: Department[];
  text: (v: Localized) => string;
  onChange: (scope: Scope) => void;
}) {
  const t = useTranslations("permissions");
  return (
    <div className="flex flex-wrap items-center gap-2 ps-7 text-xs">
      <select
        value={value === null ? "all" : "some"}
        onChange={(e) => onChange(e.target.value === "all" ? null : [])}
        aria-label={t("scope")}
        className="h-8 rounded-sm border border-outline-variant/50 bg-surface-container-lowest px-2"
      >
        <option value="all">{t("scopeAll")}</option>
        <option value="some" disabled={departments.length === 0}>
          {t("scopeSome")}
        </option>
      </select>
      {value !== null &&
        departments.map((d) => {
          const checked = value.includes(d.id);
          return (
            <label
              key={d.id}
              className={cn(
                "flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 font-semibold",
                checked ? "bg-primary-fixed text-primary" : "bg-surface-container text-on-surface-variant",
              )}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={checked}
                onChange={() => onChange(checked ? value.filter((id) => id !== d.id) : [...value, d.id])}
              />
              {text(d.name)}
            </label>
          );
        })}
    </div>
  );
}
