import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

/** Any address no other page answers: shows ../not-found.tsx inside the locale layout (so in the right language). */
export default async function MissingPage({ params }: PageProps<"/[locale]/[...missing]">) {
  setRequestLocale((await params).locale);
  notFound();
}
