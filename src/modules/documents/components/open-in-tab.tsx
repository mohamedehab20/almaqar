"use client";

import { ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import { useNotice } from "@/lib/hooks";
import { usePathname } from "@/i18n/navigation";
import { Notice } from "@/components/ui/notice";
import { useTabs } from "@/components/layout/tabs/provider";
import { MAX_TABS } from "@/components/layout/tabs/model";

/** Opens this page again in a new Al Maqr tab (the tab strip), not a browser tab. */
export function OpenInTab() {
  const t = useTranslations("documents");
  const tApp = useTranslations("app");
  const tabs = useTabs();
  const pathname = usePathname();
  const [notice, setNotice] = useNotice(3000);
  if (!tabs) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (!tabs.newTab(pathname)) setNotice(tApp("tabs.limit", { max: MAX_TABS }));
        }}
        className="inline-flex items-center gap-2 rounded-full bg-surface-container-low px-4 py-2 text-sm font-semibold text-primary hover:bg-surface-container"
      >
        <ExternalLink className="size-4" aria-hidden />
        {t("newTab")}
      </button>
      <Notice message={notice} />
    </>
  );
}
