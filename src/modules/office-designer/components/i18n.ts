import type en from "@/i18n/messages/en.json";

/**
 * The designer's text lives with the rest of the app's text, in src/i18n/messages/{ar,en}.json under
 * "officeDesigner". Components get it as one object (`t.title`, `t.fields.size`), so they read it directly
 * and build the few dynamic sentences themselves.
 */
export type Lang = "en" | "ar";
export type Strings = (typeof en)["officeDesigner"];
