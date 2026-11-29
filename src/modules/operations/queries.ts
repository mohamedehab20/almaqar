import "server-only";
import { cache } from "react";
import { withUser } from "@/server/session";
import { signedUrls } from "@/modules/files/storage";
import { getApprovalsData as getApprovalsDataSvc } from "@/modules/approvals/service";
import * as svc from "./service";

/** The Operations room, with links to open each file attached to a note. */
export const getOperationsData = cache(async (companyId: string) => {
  const data = await withUser((ctx) => svc.getOperationsData(ctx, companyId));
  const urls = await signedUrls(data.notes.flatMap((n) => (n.attachments ?? []).map((f) => f.path)));
  return { ...data, notes: data.notes.map((n) => ({ ...n, attachments: n.attachments?.map((f) => ({ ...f, url: urls[f.path] })) })) };
});

/** «غرفة الاجتماعات» in one transaction: approvals, the task board and the schedule. Attachment links are signed after. */
export const getMeetingsRoom = cache(async (companyId: string) => {
  const [approvals, tasks, schedule] = await withUser(async (ctx) => [
    await getApprovalsDataSvc(ctx, companyId),
    await svc.getTaskBoard(ctx, companyId),
    await svc.getScheduleBoard(ctx, companyId),
  ] as const);
  const urls = await signedUrls(approvals.approvals.flatMap((x) => x.attachments.map((f) => f.path)));
  return {
    approvals: { ...approvals, approvals: approvals.approvals.map((x) => ({ ...x, attachments: x.attachments.map((f) => ({ ...f, url: urls[f.path] })) })) },
    tasks,
    schedule,
  };
});
