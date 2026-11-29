/**
 * Database schema (Supabase Postgres), managed by Drizzle: one file per area, all re-exported here.
 * Import from "@/db/schema". Row Level Security, helper functions and grants live in hand-written
 * migrations (drizzle/0001_rls.sql and later) — every tenant table is scoped by company_id.
 */
export type { Localized } from "../../lib/localized";
export * from "./columns";
export * from "./enums";
export * from "./company";
export * from "./permissions";
export * from "./floor-plan";
export * from "./clients";
export * from "./profitability";
export * from "./leave";
export * from "./hours";
export * from "./recruitment";
export * from "./approvals";
export * from "./operations";
export * from "./events";
