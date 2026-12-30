"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { statusColor } from "@/components/shared/avatar";
import { useServerState } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import type { PresenceStatus } from "@/modules/company/model";
import { setMyStatus } from "@/modules/hq/actions";
import { selectableStatuses } from "@/modules/hq/model";
import { useRouter } from "@/i18n/navigation";

/** The signed-in person's own status, shown next to their name to the rest of the team. */
export function PresencePicker({ companyId, status, onError }: { companyId: string; status: PresenceStatus; onError: () => void }) {
  const t = useTranslations("app");
  const ts = useTranslations("hq.status");
  const router = useRouter();
  const [current, setCurrent] = useServerState(status);
  const [saving, setSaving] = useState(false);

  const change = async (next: PresenceStatus) => {
    const before = current;
    setCurrent(next);
    setSaving(true);
    const res = await setMyStatus({ companyId, status: next }).catch(() => null);
    setSaving(false);
    if (res?.ok) return router.refresh();
    setCurrent(before);
    onError();
  };

  return (
    <label className="flex items-center gap-3 rounded-md bg-white/5 px-3 py-2 text-sm">
      <span className={cn("size-3 shrink-0 rounded-full", statusColor[current])} aria-hidden />
      <span className="shrink-0 text-white/60">{t("myStatus")}</span>
      <select
        value={current}
        disabled={saving}
        onChange={(e) => void change(e.target.value as PresenceStatus)}
        className="min-w-0 flex-1 bg-transparent font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-white/40 [&>option]:text-black"
      >
        {/* "Offline" is what a person has before choosing; it cannot be chosen again */}
        {!selectableStatuses.includes(current) && <option value={current}>{ts(current)}</option>}
        {selectableStatuses.map((s) => (
          <option key={s} value={s}>
            {ts(s)}
          </option>
        ))}
      </select>
    </label>
  );
}
