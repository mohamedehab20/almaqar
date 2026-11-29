import "server-only";
import { cache } from "react";
import { getClaims, withUser } from "@/server/session";
import * as context from "./context";

/**
 * The caller's company context at /c/<slug>, read once per request (the layout and the page share it):
 * - undefined: nobody is signed in (or sign-in is not configured)
 * - null: signed in, but not a member of that company
 * - the context: company, me, permissions, room access and time zone
 */
export const getCompanyContext = cache(async (slug: string) => {
  if (!(await getClaims())) return undefined;
  return withUser((ctx) => context.getCompanyContext(ctx, slug));
});

/** The company and the caller's membership (same read as getCompanyContext). */
export const getSignedInCompany = cache(async (slug: string) => {
  const context = await getCompanyContext(slug);
  return context ? { company: context.company, me: context.me } : context;
});
