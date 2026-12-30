"use server";

import { z } from "zod";
import { action } from "@/server/action";
import { withUser } from "@/server/session";
import { companyInput, id } from "@/server/validation";
import { SWITCHABLE_ROOMS } from "@/lib/rooms";
import { CLIENT_KINDS, PORTAL_FEATURES } from "./access";
import { emailInvite } from "@/server/invite-email";
import * as svc from "./service";

const text = (max: number) => z.string().trim().max(max).nullable().optional();
const fields = {
  kind: z.enum(CLIENT_KINDS).optional(),
  runId: id.nullable().optional(),
  candidateId: id.nullable().optional(),
  room: z.enum(SWITCHABLE_ROOMS as [string, ...string[]]).nullable().optional(),
  departmentId: id.nullable().optional(),
  industry: text(80),
  status: z.enum(["active", "onboarding", "paused"]).optional(),
  managerId: id.nullable().optional(),
  contactName: text(120),
  contactPhone: text(40),
  contactEmail: z.email().max(200).nullable().optional().or(z.literal("").transform(() => null)),
  notes: text(2000),
  portalAccess: z.array(z.enum(PORTAL_FEATURES)).max(PORTAL_FEATURES.length).optional(),
  monthlyBudget: z.number().min(0).max(1e10).optional(),
  /** The package in the contract: deliverables a month and revisions allowed on each (client profitability) */
  packageDeliverables: z.number().int().min(0).max(10_000).nullable().optional(),
  packageRevisionsPerPost: z.number().int().min(0).max(100).nullable().optional(),
  /** Storage path from uploadFile (folder "contracts"); null removes the contract */
  contractPath: z.string().min(3).max(400).nullable().optional(),
};

/** The only writers of the clients table: marketing, sales and the portal read their clients from this module. */
export const createPortalClient = action(companyInput.extend({ name: z.string().trim().min(1).max(120), ...fields }), (input) =>
  withUser((ctx) => svc.createPortalClient(ctx, input)),
);

export const updatePortalClient = action(z.object({ clientId: id, name: z.string().trim().min(1).max(120).optional(), ...fields }), (input) =>
  withUser((ctx) => svc.updatePortalClient(ctx, input)),
);

/**
 * Emails the portal invite to the person's address: a link to create their account that opens the visitor
 * login with their code already filled in. Returns whether it was sent.
 */
export const sendPortalInviteEmail = action(z.object({ clientId: id, locale: z.enum(["ar", "en"]).optional() }), async ({ clientId, locale }) => {
  const target = await withUser((ctx) => svc.getInviteTarget(ctx, clientId));
  return { emailed: await emailInvite(target.email, `/visitor-login?invite=${encodeURIComponent(target.code)}`, locale ?? "ar") };
});

export const regenerateInviteCode = action(z.object({ clientId: id }), (input) => withUser((ctx) => svc.regenerateInviteCode(ctx, input)));

export const deletePortalClient = action(z.object({ clientId: id }), (input) => withUser((ctx) => svc.deletePortalClient(ctx, input)));

export const bookClientMeeting = action(
  z.object({ clientId: id, title: text(200), startsAt: z.iso.datetime({ offset: true }), durationMinutes: z.number().int().min(10).max(480), location: text(300), attendeeIds: z.array(id).max(20).optional() }),
  (input) => withUser((ctx) => svc.bookClientMeeting(ctx, input)),
);
