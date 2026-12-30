import type { Localized } from "@/lib/localized";
import type { Brief, BriefStatus, CampaignType, ClientDelivery, DeliveryAnswer, Idea } from "./model";

const DASH: Localized = { ar: "—", en: "—" };

/**
 * The public demo's answers to the marketing actions: what marketing/service.ts returns for the same input,
 * made up in the browser. tests/db/demo-parity.test.ts runs both and compares them.
 */
export const marketingDemo = {
  /** A new idea lands in the bank. The demo has no signed-in marketer, so client and owner show placeholders. */
  createIdea: (fields: Pick<Idea, "title"> & Partial<Idea>) => ({
    id: `new-${Date.now()}`,
    stage: "bank" as const,
    client: { ar: "[اسم العميل]", en: "[Client name]" },
    format: DASH,
    owner: { ar: "[اسم المسوّق]", en: "[Marketer name]" },
    hook: DASH,
    message: DASH,
    clientId: undefined,
    briefId: null,
    ownerId: null,
    versions: undefined,
    ratings: undefined,
    delivery: undefined,
    videos: undefined,
    ...fields,
  }),
  /** The idea after the change; the fields the screen does not hold keep the server's shape. */
  updateIdea: (current: Idea, changed: Idea) => ({
    ...changed,
    clientId: current.clientId,
    briefId: null,
    ownerId: null,
    versions: changed.versions,
    ratings: changed.ratings,
    delivery: changed.delivery,
    videos: changed.videos,
  }),
  /** The delivery after the client's own answer. */
  answerDelivery: (sent: ClientDelivery, answer: Pick<DeliveryAnswer, "approve" | "feedback">): ClientDelivery =>
    answer.approve
      ? { ...sent, status: "approved" }
      : { ...sent, status: "changes", rounds: sent.rounds + 1, feedback: { ar: answer.feedback ?? "", en: answer.feedback ?? "" } },
  setBriefStatus: (brief: Brief, status: BriefStatus) => ({ ...brief, status, companyId: "" }),
  /** A brief arrives as new, received today. */
  sendBrief: (input: { clientId: string; type: CampaignType; objective: Localized; audience: Localized; details: Localized; budget: number; deadline: string; attachment?: string }) => ({
    id: `br-${Date.now()}`,
    companyId: "",
    ...input,
    receivedOn: new Date().toISOString().slice(0, 10),
    status: "new" as const,
    clientReply: undefined,
  }),
  /** The brief becomes an idea in the bank and is marked received. */
  receiveBrief: (brief: Brief, format: Localized) => ({
    idea: marketingDemo.createIdea({ id: `brief-${brief.id}`, title: brief.objective, message: brief.details, format, clientId: brief.clientId, briefId: brief.id } as Partial<Idea> & Pick<Idea, "title">),
    brief: marketingDemo.setBriefStatus(brief, "received"),
  }),
};
