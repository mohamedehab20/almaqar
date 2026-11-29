/** Postgres enums. */
import { pgEnum } from "drizzle-orm/pg-core";

export const memberRole = pgEnum("member_role", ["owner", "admin", "employee"]);


export const presenceStatus = pgEnum("presence_status", ["available", "busy", "meeting", "restroom", "waiting", "away", "offline"]);


export const departmentColor = pgEnum("department_color", ["blue", "violet", "amber", "emerald"]);


export const roomType = pgEnum("room_type", ["meeting", "ceo", "open"]);


export const furnitureKind = pgEnum("furniture_kind", ["desk", "meetingTable"]);


export const clientStatus = pgEnum("client_status", ["active", "onboarding", "paused"]);


/** client = an account a room or department works for; visitor = someone who only comes for a meeting */
/** client: a customer of a room or department; visitor: comes to a meeting; operation: follows one operation (supplier, contractor); candidate: applied for a job */
export const clientKind = pgEnum("client_kind", ["client", "visitor", "operation", "candidate"]);


/** action = approve something someone did or will do; position = approve a stance or decision */
export const approvalKind = pgEnum("approval_kind", ["action", "position"]);


export const approvalStatus = pgEnum("approval_status", ["pending", "approved", "rejected", "cancelled"]);



/** A file in the attachments bucket, as stored on a row */
export type StoredFile = { path: string; name: string; size: number; type: string };


export const briefStatus = pgEnum("brief_status", ["new", "received", "clarification"]);


export const runNature = pgEnum("run_nature", ["human", "automated", "autoCompleted"]);


export const runStatus = pgEnum("run_status", ["in_progress", "changes_requested", "completed", "closed"]);


export const orderType = pgEnum("order_type", ["sale", "purchase"]);


export const orderStatus = pgEnum("order_status", ["draft", "pending", "approved", "fulfilled", "cancelled"]);


export const eventSource = pgEnum("event_source", ["system", "user", "automation", "integration"]);


export const eventSeverity = pgEnum("event_severity", ["info", "warning", "critical"]);


export const socialPlatform = pgEnum("social_platform", ["Instagram", "TikTok", "Snapchat", "X", "Google Ads", "LinkedIn", "Facebook", "Email"]);


export const accountStatus = pgEnum("account_status", ["connected", "attention", "disconnected"]);


export const campaignStage = pgEnum("campaign_stage", ["planning", "running", "review", "done"]);


export const taskStatus = pgEnum("task_status", ["todo", "in_progress", "done"]);


export const taskPriority = pgEnum("task_priority", ["low", "medium", "high"]);


export const scheduleKind = pgEnum("schedule_kind", ["meeting", "appointment", "trip", "interview"]);


export const scheduleStatus = pgEnum("schedule_status", ["scheduled", "done", "cancelled"]);


export const leaveType = pgEnum("leave_type", ["annual", "casual", "sick", "unpaid"]);


export const leaveStatus = pgEnum("leave_status", ["pending", "approved", "rejected", "cancelled"]);


export const workSessionSource = pgEnum("work_session_source", ["timer", "manual"]);


export const jobStatus = pgEnum("job_status", ["open", "paused", "closed"]);


export const employmentType = pgEnum("employment_type", ["fullTime", "partTime", "internship", "freelance"]);


export const workMode = pgEnum("work_mode", ["office", "remote", "hybrid"]);


export const candidateStage = pgEnum("candidate_stage", ["applied", "screening", "interview", "offer", "hired", "rejected"]);


export const candidateSource = pgEnum("candidate_source", ["linkedin", "wuzzuf", "website", "referral", "facebook", "other"]);


export const ideaStage = pgEnum("idea_stage", ["bank", "lab", "delivery"]);


export const agentKind = pgEnum("agent_kind", ["general", "specialist"]);


export const agentStatus = pgEnum("agent_status", ["active", "busy", "paused"]);
