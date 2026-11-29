"use client";

import { ShieldCheck, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useActionRunner } from "@/lib/action-runner";
import { useServerState } from "@/lib/hooks";
import { FormStatus } from "@/components/ui/form-status";

import { cn } from "@/lib/utils";
import type { ActionResult } from "@/server/action";
import { assignRole, createRole, deleteRole, renameRole, setMemberOverrides, setRolePermissions } from "../actions";
import type { getPermissionsOverview } from "../service";
import type { Localized } from "@/lib/localized";
import { NewRoleForm, RoleEditor } from "./role-editor";
import { MembersTab } from "./members-tab";
import { Role, MemberRow } from "./permissions-types";

export type PermissionsOverview = Awaited<ReturnType<typeof getPermissionsOverview>>;

/** Owner → permissions: roles (what each role may do) and members (their role and personal exceptions). */
export function PermissionsManager({ overview, demo }: { overview: PermissionsOverview; demo: boolean }) {
  const t = useTranslations("permissions");
  const tErr = useTranslations("errors");
  const lang = useLocale() as "ar" | "en";
  const [message, setMessage] = useState<string | null>(null);
  const { run, pending } = useActionRunner({
    companyId: demo ? null : overview.companyId,
    notify: setMessage,
    errorText: (code) => (code === "forbidden" ? t("errors.forbidden") : tErr(code)),
  });
  const [tab, setTab] = useState<"roles" | "members">("roles");

  // Local copy: the demo edits only this; real changes are saved, then the page refreshes from the server
  const [data, setData] = useServerState(overview);
  const [roleId, setRoleId] = useState(overview.roles[0]?.id ?? "");
  const role = data.roles.find((r) => r.id === roleId) ?? data.roles[0];

  const text = (v: Localized) => v[lang] || v.ar || v.en;

  /** Saves a change and shows it on the local copy (in the demo only the local copy changes). */
  const save = (call: () => Promise<ActionResult<unknown>>, local: () => void, done: string) =>
    void run<unknown>({ save: call, demo: () => null, apply: local, success: demo ? t("demoSaved") : done });

  const updateRole = (id: string, patch: Partial<Role>) =>
    setData((d) => ({ ...d, roles: d.roles.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));
  const updateMember = (id: string, patch: Partial<MemberRow>) =>
    setData((d) => ({ ...d, members: d.members.map((m) => (m.id === id ? { ...m, ...patch } : m)) }));

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 p-4 sm:p-10">
        <header className="flex flex-col gap-2">
          <h2 className="flex items-center gap-3 text-3xl font-black sm:text-4xl">
            <ShieldCheck className="size-8 text-primary" aria-hidden />
            {t("title")}
          </h2>
          <p className="text-lg text-on-surface-variant">{t("subtitle")}</p>
          {demo && <p className="rounded-lg bg-surface-container-low px-5 py-3 text-sm text-on-surface-variant">{t("demoNotice")}</p>}
        </header>

        <div role="tablist" className="flex w-fit gap-1 rounded-full bg-surface-container-low p-1">
          {(["roles", "members"] as const).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={cn(
                "flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition-colors",
                tab === key ? "bg-surface-container-lowest text-primary shadow-ambient" : "text-on-surface-variant hover:text-on-surface",
              )}
            >
              {key === "roles" ? <ShieldCheck className="size-4" aria-hidden /> : <Users className="size-4" aria-hidden />}
              {t(`tabs.${key}`)}
            </button>
          ))}
        </div>

        <FormStatus message={message} />

        {tab === "roles" ? (
          <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
            <aside className="flex flex-col gap-4">
              <ul className="flex flex-col gap-2">
                {data.roles.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => setRoleId(r.id)}
                      aria-current={r.id === role?.id}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-lg px-4 py-3 text-start transition-colors",
                        r.id === role?.id ? "bg-primary-fixed text-primary" : "bg-surface-container-low hover:bg-surface-container",
                      )}
                    >
                      <span>
                        <span className="block font-bold">{text(r.name)}</span>
                        <span className="block text-xs text-on-surface-variant">
                          {r.systemKey ? t("systemRole") : t("customRole")} · {t("memberCount", { count: r.memberCount })}
                        </span>
                      </span>
                      <span className="rounded-full bg-surface-container-lowest px-2 py-0.5 text-xs font-semibold">{r.permissions.length}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <NewRoleForm
                roles={data.roles}
                text={text}
                pending={pending}
                onCreate={(name, copyFrom) => {
                  const localId = `local-${data.roles.length}`;
                  const copied = data.roles.find((r) => r.id === copyFrom)?.permissions ?? [];
                  const add = (id: string) =>
                    setData((d) => ({ ...d, roles: [...d.roles, { id, name, systemKey: null, memberCount: 0, permissions: copied }] }));
                  void run({
                    save: () => createRole({ companyId: data.companyId, name, copyFromRoleId: copyFrom || null }),
                    demo: () => ({ id: localId }),
                    apply: (created) => {
                      add(created.id);
                      setRoleId(created.id);
                    },
                    success: demo ? t("demoSaved") : t("roleCreated", { name: text(name) }),
                  });
                }}
              />
            </aside>

            {role && (
              <RoleEditor
                key={role.id + JSON.stringify(role.permissions)}
                role={role}
                departments={data.departments}
                text={text}
                pending={pending}
                onRename={(name) => save(() => renameRole({ roleId: role.id, name }), () => updateRole(role.id, { name }), t("saved"))}
                onDelete={() => {
                  if (!window.confirm(t("deleteConfirm", { name: text(role.name) }))) return;
                  const fallback = data.roles.find((r) => r.systemKey === "employee")?.id ?? null;
                  save(
                    () => deleteRole({ roleId: role.id }),
                    () => {
                      setData((d) => ({
                        ...d,
                        roles: d.roles.filter((r) => r.id !== role.id),
                        members: d.members.map((m) => (m.roleId === role.id ? { ...m, roleId: fallback } : m)),
                      }));
                      setRoleId(data.roles[0]?.id ?? "");
                    },
                    t("roleDeleted"),
                  );
                }}
                onSave={(permissions) =>
                  save(() => setRolePermissions({ roleId: role.id, permissions }), () => updateRole(role.id, { permissions }), t("saved"))
                }
              />
            )}
          </div>
        ) : (
          <MembersTab
            data={data}
            text={text}
            pending={pending}
            onAssign={(member, newRoleId) =>
              save(() => assignRole({ memberId: member.id, roleId: newRoleId }), () => updateMember(member.id, { roleId: newRoleId }), t("saved"))
            }
            onOverrides={(member, overrides) =>
              save(() => setMemberOverrides({ memberId: member.id, overrides }), () => updateMember(member.id, { overrides }), t("saved"))
            }
          />
        )}
      </div>
    </div>
  );
}
