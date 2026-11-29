import "server-only";

/** Moved to the company module (one read per request for the shell and the page). */
export { getSignedInCompany } from "@/modules/company/queries";
