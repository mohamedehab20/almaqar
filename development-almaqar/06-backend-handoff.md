# 06 — Backend handoff

Everything the frontend still fakes. **The backend for every row now exists.** What is left is wiring each screen to it: replace the mock with the query/action listed, then delete the row and its `TODO(backend)` comment.

Find the remaining places with:

```bash
grep -rn "TODO(backend)" src
```

## Wiring checklist

| Area | Where (UI) | Backend ready |
|---|---|---|
| Rooms' data | every room view | The layout already loads the real company (`getCompanyContext` in `company`). Each room still needs its own queries/actions wired (see the rows below). |
| Visitor login | `visitor-login-form.tsx` | Done: invite code → Clerk → after-sign-in redeems it. `client-home.tsx` reads the visitor's own client (`getMyPortal`). |
| Signed-in client | `client-home.tsx` | Done: `getMyClients` + `listClientBriefs`, `sendBrief`, `replyToBrief`. Next: attachments on briefs. |
| Briefs | `marketing-view.tsx`, `client-portal.tsx` | Done: the marketing room reads `listBriefs` and calls `setBriefStatus` and `sendBrief` (a brief typed by the team for a client). A received brief becomes an idea with `createIdea({ briefId })`. The demo keeps its briefs in the browser (`briefs-store.ts`). Next: realtime on `briefs`. |
| Marketing ideas | `marketing-view.tsx` | `listIdeas`, `createIdea` (from a brief: pass `briefId`), `updateIdea` (stage, ratings, versions, delivery) |
| Operations | `operations-view.tsx` | Done: rows from `workflow_runs` (`rows.ts`), real figures, `startOperation`, notes with files, tasks, schedule. |
| Sent videos (client portal) | `sent-videos.tsx` (demo ideas with `videos`) | `listIdeas` (stage delivery, `delivery`) + the files in storage (`uploadAttachment`). Missing in the database: a list of sent files per idea (like `workflows.attachments`), and feedback/rounds on `delivery`. |
| Working hours | `hours-view.tsx` (wired: real data for a signed-in company, `demo.ts` in /c/demo) | Done. Next: a monthly export for payroll, reminders to clock out, and approval for hand entries if wanted. |
| Analytics | `analytics-view.tsx` (real data for a signed-in company, `demo.ts` in /c/demo) | Done (release 1). Next: `tasks.department_id`, a blocked status, task status history, targets set by the owner, then release 2 (imports, jobs, reports). See the gaps in [11-erd.md](11-erd.md#gaps). |
| Leave | `leave-view.tsx` (wired: real data for a signed-in company, `demo.ts` in /c/demo) | Done. Next: public holidays in the day count, notifications to the manager and employee, and an HR report export. |
| Schedule | `schedule-section.tsx` | Done: `getScheduleBoard` (company local time), create / update / delete. |
| Client profitability | `profitability-section.tsx` (wired: real report for owner/admins, demo report in /c/demo) | Done: invoices, freelancer payments, client package, and client/type/minutes on the task board have screens. The actions exist: `createMeeting`, `createInvoice`, `markInvoicePaid`, `createFreelancerPayment`, `updatePortalClient` (package), `createTask/updateTask({ clientId, taskType, trackedMinutes })`, `updateIdea({ taskId })`. |
| Client contracts | `sections.tsx` → `ClientsSection` (`contractUrl` in `sections-mock.ts`) | Upload: `uploadAttachment({ folder: "contracts" })` → `updatePortalClient({ contractPath })` (clients module). Open: `getAttachmentUrl({ path: client.contractPath })` (10-minute signed link). |
| Permissions | `permissions-manager.tsx` (wired: real data for the owner, sample data in the demo) | `getPermissionsOverview`, `createRole`, `renameRole`, `deleteRole`, `setRolePermissions`, `assignRole`, `setMemberOverrides`. Room screens still on mock data should hide buttons with `getMyPermissions` once wired; the server already refuses. |
| Operations tasks | `tasks-section.tsx` (demo tasks in `operations/tasks.ts`) | `listTasks`, `createTask`, `updateTask`, `deleteTask` |
| Operations notes | `notes-section.tsx` | `listNotes(companyId, departmentId?)`, `createNote`, `setNotePinned`, `deleteNote`. Notify the audience from `note.created` events (realtime). |
| Automation flows | `automation-view.tsx` | `automation/actions.ts`: `createWorkflow`, `updateWorkflow`, `deleteWorkflow`, `startRun`, `actOnRun` |
| Workflow attachments | `workflow-builder-dialog.tsx` | `files/actions.ts` `uploadAttachment` (folder `workflows`) → pass the result in `attachments`; open with `getAttachmentUrl` |
| Sales orders | `sales-view.tsx`, `order-dialog.tsx` | Done: `listOrders`, `listSuppliers`, `createOrder`, `setOrderStatus`, `createSupplier` (a new supplier can be typed in the order dialog). Not yet: picking an approval workflow (`workflowId`). The room is still hidden as "coming soon" (`soon: true` in `ROOMS`, `src/lib/rooms.ts`). |
| Events | `modules/events/service.ts` | Done: events are written by `emitEvent` from each service. The Phase 0 mock API was deleted. |
| AI agents | `agents-view.tsx` | Done: `listAgents`, `queueTask`, `setAgentStatus`, and `createAgent` from the ready-made agents in `mock.ts` («وكيل جديد»). Running tasks needs the agent runtime (future Python service), which consumes `agent.task_queued` events and calls `completeTask`. The room is still hidden as "coming soon" (`soon: true` in `ROOMS`, `src/lib/rooms.ts`). |
| Academy progress | `academy-view.tsx` | Done: signed in, `/compass` loads `getMyProgress` and saves each tick with `setLessonDone`. Visitors' ticks stay on the page. |
| Activity panel | `hq/mock.ts` `activity`, `hq-view.tsx` | `events/service.ts` `listActivity(ctx, companyId)` → items with ISO `time` (format it in the UI) and bilingual `text` |
| Automated flows | `automation/mock.ts` `flows`, `automationStats`; `automation-view.tsx` | `listFlows`, `getAutomationStats`, `createFlow`, `createFlowFromTemplate`, `updateFlow` (toggle), `deleteFlow` |
| Marketing sections | `sections.tsx` | Done (read): the room loads `listClients`, `listSocialAccounts`, `listCampaigns`, `getClientBudgets`, `getChannelStats` and passes them in. Done: forms for accounts and campaigns (`section-forms.tsx`). The client approves a delivery from their own portal (`answerDelivery`, migration 0042). |
| Operations KPIs | `operations/mock.ts` `kpis`, `categoryCounts` | `operations/queries.ts` `getOperationsStats(companyId)` |
| Presence | `src/modules/hq/mock.ts`, `hq-view.tsx` | `company` `listMembers`, `hq` `setMyStatus`; realtime on `members`. The floor plan comes from `getFloorPlan` and is saved with `saveFloorPlan`. |
| Pricing / plans | `pricing-plans.tsx`, Premium dialog | Limits are enforced in `src/server/plans.ts` (Free: 5 members, 20 operations/month, 1 workflow), and actions return `plan_limit`. Billing is not built yet: `companies.plan` is set by hand (`free` / `pro`). |

## Still to build (not in the backend yet)

- **Billing provider** and switching plans.
- **Agent runtime** (Python).
- **Account pages:**
  - Profile/settings: Clerk `<UserProfile>` for the account, plus `updateMyProfile` for the per-company name and title.
  - A company picker when a user belongs to several companies (`listMyCompanies`). after-sign-in opens the first one today.
  - **Realtime with Clerk** needs Clerk added as a Supabase third-party auth provider.
- **HR room:** no tables yet.
- **Office designer:** set `SUPABASE_SECRET_KEY` (locally and on Vercel) so company designs and uploaded furniture are saved in Storage (`<company_id>/office/`). Until then they stay in the browser. The longer-term fix (no secret key for user requests) is task D1 in [08-backend-tasks.md](08-backend-tasks.md).
- **Automation engine:** a worker that listens to events and runs the flows' actions. The flows are stored; `recordFlowRun` is ready for the engine to call.

## Contracts

Each module's `model.ts` holds the types the screens and the services share; it is the API contract. `mock.ts` (and `marketing/*-mock.ts`) only hold the demo's sample data, typed by `model.ts`. Services map database rows to them (`toMember`, `toBrief`, `toOrder`, …) and add a few extra fields where the backend knows more (for example `role` and `linked` on members, `code` and `category` on runs, and `inviteCode` on clients).
