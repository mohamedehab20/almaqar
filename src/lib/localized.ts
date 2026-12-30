/** Text in both languages. Every bilingual field in the app (names, titles, descriptions) has this shape. */
export type Localized = { ar: string; en: string };

/**
 * A text edited in one language. The other language keeps its own translation, or follows when both were the same
 * (most texts are typed once and saved for both).
 */
export function editLocalized(old: Localized, lang: "ar" | "en", value: string): Localized {
  const other = lang === "ar" ? "en" : "ar";
  return { ...old, [lang]: value, [other]: old[other] && old[other] !== old[lang] ? old[other] : value };
}
