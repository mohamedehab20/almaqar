import { ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import { PDF_OS_URL } from "../tool";

/** The PDF editor fills the room. It is a static app of its own (public/tools/pdf-os), so it lives in an iframe. */
export function DocumentsView() {
  const t = useTranslations("documents");
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-3 sm:p-4">
      <header className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div>
          <h2 className="text-2xl font-black">{t("title")}</h2>
          <p className="mt-1 text-sm text-on-surface-variant">{t("subtitle")}</p>
        </div>
        <a
          href={PDF_OS_URL}
          target="_blank"
          rel="noopener"
          className="inline-flex items-center gap-2 rounded-full bg-surface-container-low px-4 py-2 text-sm font-semibold text-primary hover:bg-surface-container"
        >
          <ExternalLink className="size-4" aria-hidden />
          {t("newTab")}
        </a>
      </header>
      <iframe
        src={PDF_OS_URL}
        title={t("frame")}
        allow="clipboard-read; clipboard-write; fullscreen"
        className="min-h-[70vh] w-full flex-1 rounded-xl border-0 bg-white shadow-ambient"
      />
    </div>
  );
}
