"use server";

import { z } from "zod";
import { action } from "@/server/action";
import { withUser } from "@/server/session";
import { companyInput, id, isoDate, localized, optionalLocalized } from "@/server/validation";
import { campaignTypes, platforms } from "./model";
import * as svc from "./service";

const money = z.number().min(0).max(1e10);

// ---------- Briefs ----------

/** Client portal, or the team on the client's behalf: send a brief (its file is uploaded first with uploadFile, folder "briefs"). */
export const sendBrief = action(
  z.object({
    clientId: id,
    type: z.enum(campaignTypes),
    objective: localized(500),
    audience: localized(500),
    details: localized(4000),
    budget: money,
    deadline: isoDate.nullable().optional(),
    attachmentPath: z.string().max(400).nullable().optional(),
  }),
  (input) => withUser((ctx) => svc.sendBrief(ctx, input)),
);

export const setBriefStatus = action(z.object({ briefId: id, status: z.enum(["new", "received", "clarification"]) }), (input) =>
  withUser((ctx) => svc.setBriefStatus(ctx, input)),
);

/** Marks the brief received and puts its idea in the bank, together. `format`: the campaign type's name. */
export const receiveBrief = action(z.object({ briefId: id, format: optionalLocalized(80).optional() }), (input) => withUser((ctx) => svc.receiveBrief(ctx, input)));

export const replyToBrief = action(z.object({ briefId: id, reply: z.string().trim().min(1).max(4000) }), (input) =>
  withUser((ctx) => svc.replyToBrief(ctx, input)),
);

// ---------- Ideas ----------

const criterion = z.number().int().min(1).max(5);

export const createIdea = action(
  companyInput.extend({
    title: localized(200),
    clientId: id.nullable().optional(),
    briefId: id.nullable().optional(),
    format: optionalLocalized(80).optional(),
    hook: optionalLocalized(500).optional(),
    message: optionalLocalized(1000).optional(),
  }),
  (input) => withUser((ctx) => svc.createIdea(ctx, input)),
);

export const updateIdea = action(
  z.object({
    ideaId: id,
    stage: z.enum(["bank", "lab", "delivery"]).optional(),
    title: localized(200).optional(),
    format: optionalLocalized(80).optional(),
    hook: optionalLocalized(500).optional(),
    message: optionalLocalized(1000).optional(),
    versions: z
      .array(
        z.object({
          id: z.string().max(40),
          label: z.string().max(20),
          description: optionalLocalized(300),
          duration: z.string().max(20),
          views: z.number().min(0),
          completion: z.number().min(0).max(100),
          engagement: z.number().min(0).max(100),
        }),
      )
      .max(10)
      .optional(),
    ratings: z.object({ hook: criterion, clarity: criterion, fit: criterion, effort: criterion }).nullable().optional(),
    delivery: z
      .object({
        status: z.enum(["awaiting", "approved", "changes"]),
        sentOn: isoDate,
        feedback: optionalLocalized(1000).optional(),
        rounds: z.number().int().min(0).max(999).optional(),
        files: z
          .array(
            z.object({
              id: z.string().max(60),
              name: z.string().trim().min(1).max(200),
              duration: z.string().max(20),
              aspect: z.string().max(20),
              sizeMb: z.number().min(0),
              version: z.string().max(20),
              path: z.string().max(400).optional(),
              url: z.url({ protocol: /^https?$/ }).max(1000).optional(),
            }),
          )
          .max(30)
          .optional(),
      })
      .nullable()
      .optional(),
    /** The answer and round on the screen when the team changed the delivery */
    seen: z.object({ status: z.enum(["awaiting", "approved", "changes"]), rounds: z.number().int().min(0) }).optional(),
    taskId: id.nullable().optional(),
  }),
  (input) => withUser((ctx) => svc.updateIdea(ctx, input)),
);

/** The client's own answer, from their portal. */
export const answerDelivery = action(
  z.object({
    ideaId: id,
    approve: z.boolean(),
    feedback: z.string().trim().max(1000).optional(),
    rounds: z.number().int().min(0),
    fileIds: z.array(z.string().max(60)).max(30),
  }),
  (input) => withUser((ctx) => svc.answerDelivery(ctx, input)),
);

export const deleteIdea = action(z.object({ ideaId: id }), (input) => withUser((ctx) => svc.deleteIdea(ctx, input)));

// ---------- Sections ----------

const platform = z.enum(platforms);
const accountStatus = z.enum(["connected", "attention", "disconnected"]);
const campaignStage = z.enum(["planning", "running", "review", "done"]);
const count = z.number().int().min(0).max(1e12);
const metrics = z.object({ reach: count, results: count, conversions: count, spend: money });

export const createSocialAccount = action(
  z.object({ clientId: id, platform, handle: z.string().trim().min(1).max(120), followers: count.optional(), status: accountStatus.optional(), lastPost: optionalLocalized(60).optional() }),
  (input) => withUser((ctx) => svc.createSocialAccount(ctx, input)),
);

export const updateSocialAccount = action(
  z.object({ accountId: id, handle: z.string().trim().min(1).max(120).optional(), followers: count.optional(), status: accountStatus.optional(), lastPost: optionalLocalized(60).optional() }),
  (input) => withUser((ctx) => svc.updateSocialAccount(ctx, input)),
);

export const deleteSocialAccount = action(z.object({ accountId: id }), (input) => withUser((ctx) => svc.deleteSocialAccount(ctx, input)));

export const createCampaign = action(
  z.object({
    clientId: id.optional(),
    briefId: id.nullable().optional(),
    name: localized(120),
    channels: z.array(platform).min(1).max(8),
    stage: campaignStage.optional(),
    start: isoDate.nullable().optional(),
    end: isoDate.nullable().optional(),
  }),
  (input) => withUser((ctx) => svc.createCampaign(ctx, input)),
);

export const updateCampaign = action(
  z.object({
    campaignId: id,
    name: localized(120).optional(),
    channels: z.array(platform).min(1).max(8).optional(),
    stage: campaignStage.optional(),
    progress: z.number().min(0).max(1).optional(),
    start: isoDate.nullable().optional(),
    end: isoDate.nullable().optional(),
    spent: money.optional(),
    metrics: z.partialRecord(platform, metrics).optional(),
  }),
  (input) => withUser((ctx) => svc.updateCampaign(ctx, input)),
);

export const deleteCampaign = action(z.object({ campaignId: id }), (input) => withUser((ctx) => svc.deleteCampaign(ctx, input)));

