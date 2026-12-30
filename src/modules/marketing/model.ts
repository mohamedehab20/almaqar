/** marketing: the domain types, constants and small rules. The service, the screens and the demo data all use these. */
export type { Localized } from "@/lib/localized";
import type { Localized } from "@/lib/localized";

export const campaignTypes = ["shortVideo", "paidAds", "monthlySocial", "productShoot", "productLaunch", "influencers"] as const;

export type CampaignType = (typeof campaignTypes)[number];

export type BriefStatus = "new" | "received" | "clarification";

export type Brief = {
  id: string;
  clientId: string;
  type: CampaignType;
  objective: Localized;
  audience: Localized;
  details: Localized;
  budget: number;
  deadline: string;
  receivedOn: string;
  attachment?: string;
  status: BriefStatus;
  /** The client's answer after the team asked for clarification */
  clientReply?: string;
};

export type Client = {
  id: string;
  name: Localized;
  industry: Localized;
  manager: Localized;
  activeCampaigns: number;
  monthlyBudget: number;
  status: "active" | "onboarding" | "paused";
  /** Link to the signed contract (PDF); missing while there is none */
  contractUrl?: string;
  /** The contract in storage, opened through a fresh link */
  contractPath?: string;
};

export const platforms = ["Instagram", "TikTok", "Snapchat", "X", "Google Ads", "LinkedIn", "Facebook", "Email"] as const;

export type Platform = (typeof platforms)[number];

/** A campaign's results on one channel */
export type ChannelMetrics = { reach: number; results: number; conversions: number; spend: number };

export type SocialAccount = {
  id: string;
  platform: Platform;
  handle: string;
  clientId: string;
  followers: number;
  status: "connected" | "attention" | "disconnected";
  lastPost: Localized;
};

export type CampaignStage = "planning" | "running" | "review" | "done";

export type Campaign = {
  id: string;
  name: Localized;
  clientId: string;
  channels: Platform[];
  stage: CampaignStage;
  progress: number;
  start: string;
  end: string;
  spent: number;
  /** Results per channel; the channels section adds them up */
  metrics?: Partial<Record<Platform, ChannelMetrics>>;
};

export type ChannelStat = {
  platform: Platform;
  campaigns: number;
  reach: number;
  costPerResult: number;
  conversion: number;
  spendShare: number;
};

export type Stage = "bank" | "lab" | "delivery";

export type Criterion = "hook" | "clarity" | "fit" | "effort";

export const criteria: Criterion[] = ["hook", "clarity", "fit", "effort"];

export type Version = {
  id: string;
  label: string;
  description: Localized;
  duration: string;
  views: number;
  completion: number;
  engagement: number;
};

export type DeliveryStatus = "awaiting" | "approved" | "changes";

/** One file sent to the client for approval */
export type SentVideo = {
  id: string;
  name: string;
  /** "0:45" */
  duration: string;
  /** "9:16", "16:9", "1:1" */
  aspect: string;
  sizeMb: number;
  /** Lab version it came from (A, B…) or the revision number (v2…) */
  version: string;
  /** The file in storage, or a link instead (the sample data has neither) */
  path?: string;
  url?: string;
};

export type Idea = {
  id: string;
  stage: Stage;
  title: Localized;
  client: Localized;
  format: Localized;
  owner: Localized;
  hook: Localized;
  message: Localized;
  /** Lab only */
  versions?: Version[];
  ratings?: Record<Criterion, number>;
  /** Delivery only */
  delivery?: { status: DeliveryStatus; sentOn: string; /** The client's reply when asking for changes */ feedback?: Localized; /** Rounds of changes so far */ rounds?: number; /** The current answer came from the client's own portal */ answeredBy?: "client" };
  /** The client it is for (sections-mock clients) */
  clientId?: string;
  /** Files sent to the client (videos, or images for posts) */
  videos?: SentVideo[];
};

/** What a client sees in their own portal of something sent for approval */
export type ClientDelivery = {
  id: string;
  title: Localized;
  format: Localized;
  status: DeliveryStatus;
  sentOn: string;
  rounds: number;
  feedback?: Localized;
  files: SentVideo[];
};

/** `rounds` and `fileIds`: what the client was looking at when they answered. */
export type DeliveryAnswer = { ideaId: string; approve: boolean; feedback?: string; rounds: number; fileIds: string[] };

export type Budget = { clientId: string; allocated: number; spent: number };

/** Everything the marketing room shows. The demo gets the sample data; a company gets its own from the database. */
export type MarketingData = {
  ideas: Idea[];
  briefs: Brief[];
  clients: Client[];
  accounts: SocialAccount[];
  campaigns: Campaign[];
  budgets: Budget[];
  channels: ChannelStat[];
};
