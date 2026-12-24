import { useTranslations } from "next-intl";
import { PDF_OS_URL } from "../tool";
import { OpenInTab } from "./open-in-tab";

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
        <OpenInTab />
      </header>
      {/* No background: the tool's board is transparent too (public/tools/pdf-os/almaqr.css), so the room shows through */}
      <iframe
        src={PDF_OS_URL}
        title={t("frame")}
        allow="clipboard-read; clipboard-write; fullscreen"
        className="min-h-[70vh] w-full flex-1 border-0 bg-transparent"
      />
    </div>
  );
}
