import { clerkClient, currentUser, type User } from "@clerk/nextjs/server";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { clerkEnabled } from "@/lib/clerk";
import { safeNext } from "@/lib/guest";
import { claimInvitesAndListCompanies, createOwnCompany, redeemClientInvite } from "@/modules/auth/session";
import { toErrorCode } from "@/server/errors";

/** Written by the sign-up form, but the browser can change it: checked like any other input. */
const pendingCompany = z.object({ name: z.string().trim().min(2).max(80), ownerName: z.string().trim().max(80).catch("") });

/** Creates the company asked for at sign-up, once. Throws if it could not be created; it is then tried again next time. */
async function createPendingCompany(user: User) {
  const asked = user.unsafeMetadata?.pending_company;
  if (!asked) return;
  const pending = pendingCompany.safeParse(asked);
  // Once only: a second visit (a repeated redirect, a refresh, metadata that failed to clear) creates no second
  // company. A sign-up form creates one company, the person's own. Details that are not valid are dropped:
  // /join then asks for the names again.
  if (pending.success && !(await claimInvitesAndListCompanies()).some((c) => c.role === "owner")) {
    const { name, ownerName } = pending.data;
    await createOwnCompany({ name, ownerName: ownerName || user.fullName || name });
  }
  try {
    const client = await clerkClient();
    await client.users.updateUserMetadata(user.id, { unsafeMetadata: { pending_company: null } });
  } catch (error) {
    console.error(error); // the company is there; clearing is tried again at the next sign-in
  }
}

/**
 * Where every Clerk sign-in / sign-up lands (forceRedirectUrl). In order:
 * 1. a new owner's company (from the sign-up form, kept in unsafeMetadata.pending_company) is created, unless they
 *    already own one;
 * 2. invites sent to this email are linked;
 * 3. a client-portal invite code (?invite=) is redeemed → /client-portal, opened on that client;
 * 4. ?next= (a company link that asked to sign in) opens again;
 * 5. otherwise the user's company opens, or /join explains that nobody has invited this email yet.
 * ?locale=en keeps English pages in English. A failure never ends on an error page: the person lands on a page
 * that says what happened and lets them try again.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const prefix = searchParams.get("locale") === "en" ? "/en" : "";
  const go = (path: string) => NextResponse.redirect(new URL(`${prefix}${path}`, origin));

  if (!clerkEnabled()) return go("/login");
  const user = await currentUser();
  if (!user) return go("/login");

  let failed = false;
  let companies: { slug: string }[] = [];
  try {
    await createPendingCompany(user);
  } catch (error) {
    console.error(error);
    failed = true;
  }
  try {
    companies = await claimInvitesAndListCompanies();
  } catch (error) {
    console.error(error);
    failed = true;
  }

  const invite = searchParams.get("invite");
  if (invite) {
    try {
      return go(`/client-portal?client=${await redeemClientInvite(invite)}`);
    } catch (error) {
      // Only "no such code" is the code's fault; anything else keeps the code so the person can try again
      if (toErrorCode(error) === "not_found") return go("/visitor-login?error=invite");
      return go(`/visitor-login?error=server&invite=${encodeURIComponent(invite)}`);
    }
  }

  // A shared company link that asked to sign in: back to that page
  const next = safeNext(searchParams.get("next"));
  if (next) return NextResponse.redirect(new URL(next, origin));
  if (companies.length > 0) return go(`/c/${companies[0].slug}`);
  return go(failed ? "/join?status=failed" : "/join?status=no-invite");
}
