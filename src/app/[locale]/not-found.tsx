import { useTranslations } from "next-intl";
import { Logo } from "@/components/layout/logo";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/** 404 in the visitor's language: an unknown address, or a company the signed-in user is not a member of. */
export default function NotFound() {
  const t = useTranslations("notFound");
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 text-center">
      <Logo className="text-xl" />
      <p dir="ltr" className="font-mono text-6xl font-black text-primary">404</p>
      <div>
        <h1 className="text-2xl font-extrabold">{t("title")}</h1>
        <p className="mt-2 text-on-surface-variant">{t("text")}</p>
      </div>
      <Link href="/" className={buttonVariants({ size: "lg" })}>
        {t("home")}
      </Link>
    </main>
  );
}
