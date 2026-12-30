# Frontend / backend integration review

Date: 2026-12-29. Commit reviewed: `dea28d6`. The findings below describe that commit.

## Status (2026-12-30)

**All 32 findings are handled**; no database migration was needed. What changed is in `development-almaqar/04-milestones.md`, what was checked is in `09-test-report.md`. Points that differ from a plain fix:

- **7:** the team uploads the videos. The client approves or asks for changes from their own portal (migration 0042), or the team records the answer.
- **3, 14:** a workflow step can be given to someone else while runs are open. Adding, removing or reordering steps still waits for them to end.
- **20:** the business type and size were removed from sign-up instead of being stored, because nothing uses them.
- Fixes that need a real account (live uploads, the hiring email, sign-in failures) were not tried in a browser.

## Summary

- There are **no wrong URLs, wrong methods or misspelled fields**. The screens call typed Server Actions, so TypeScript rejects those mistakes (`npx tsc --noEmit` was clean on this commit).
- The real problems are in **behaviour**: data the screen collects and never sends, limits only the server knows, server features no screen reaches, and failures the screen hides or explains wrongly.
- **32 findings: 7 high, 13 medium, 12 low.**
- **22 of 103 actions have no screen.** Two of those gaps leave the user stuck (findings 3 and 4).

Fix first: **1** (brief files lost), **2** (hired people never get their email), **3** (employees who can never be removed).

## How the two sides talk

| Channel | URL and method | Body and headers | Answer |
|---|---|---|---|
| Server Actions (103) | `POST` to the URL of the page you are on, e.g. `/c/<slug>/operations` | Serialized arguments; `next-action: <id>`; Clerk session cookie | HTTP 200 with `{ ok: true, data }` or `{ ok: false, error }`. **Business errors are also 200.** |
| After sign-in | `GET /api/auth/after-sign-in?invite=&next=&locale=` | Clerk session cookie | 307 redirect. A database or Clerk failure is a raw 500 (finding 8). |
| File upload | `PUT <signed Supabase URL>` | File bytes; `content-type`, `x-upsert: false` | Only `res.ok` is read |
| Invite code check | Supabase RPC `invite_exists`, called by the server | `p_code`, public key | boolean |
| Page data | No request from the browser; pages read it on the server | | Props (section 4) |

Error codes: `unauthorized`, `forbidden`, `invalid`, `not_found`, `conflict`, `plan_limit`, `overlap`, `insufficient_balance`, `not_configured`, `auth_failed`, `server_error`. All are translated in both languages.

`src/proxy.ts` runs before every action: a signed-out `POST` to `/c/...` is answered with **307 to `/login`**, not with `unauthorized` (finding 9).

## 1. Mismatches

Paths are under `src/`; `m/` means `modules/`. **Proof:** *Ran* = reproduced with the real code (input checks, an in-memory database with all migrations, or the dev server). *Read* = found by reading both sides, not run.

### High

| # | Frontend file | Backend file | Problem | Severity | Proof |
|---|---|---|---|---|---|
| 1 | `m/marketing/components/client-portal.tsx:294`, `client-home.tsx:84`, `marketing-view.tsx:206` | `m/marketing/actions.ts:15`, `m/files/actions.ts:57` | **A file attached to a brief is silently lost.** The form keeps only the file's name. Neither caller uploads it or sends `attachmentPath`, yet the client sees "sent". The direct upload action does not accept a `briefs` folder either; only the unused `uploadAttachment` does. | High | Read; a brief sent with today's fields stores no file (Ran) |
| 2 | `m/recruitment/components/recruitment-view.tsx:159` | `m/recruitment/actions.ts:61`, `service.ts` `hireCandidate` | **"Hire and add to the team" never sends the invite.** The message says they will activate their account by email, but `hireCandidate` only adds the row. `emailInvite` is called from the employees and clients actions only. | High | Read (every caller of `emailInvite` checked) |
| 3 | `m/hr/components/employees-panel.tsx:201`, `m/automation/components/automation-view.tsx` | `m/company/service.ts` `removeMember`, `m/automation/actions.ts:23,28` | **An employee with a workflow step can never be removed.** The server answers `conflict` and the screen says "give the step to someone else first", but no screen calls `updateWorkflow` or `deleteWorkflow`. | High | Read |
| 4 | `m/hr/components/employees-panel.tsx` | `m/company/actions.ts:58` (`updateMember`), `:23` (`updateMyProfile`) | **An employee cannot be edited after being added.** Name, job title and department have a server action but no form. Department matters: permissions, leave and hours managers depend on it. | High | Read |
| 5 | `m/marketing/components/marketing-view.tsx:193` | `m/marketing/actions.ts:41` | **Some valid briefs can never be received.** The brief's objective (up to 500) is sent as the idea title (max 200), and its details (up to 4000) as the message (max 1000). Longer briefs always fail with "check what you entered", on a button with nothing to correct. | High | Ran: title 300 and message 1500 → `invalid` |
| 6 | `m/clients/components/client-form.tsx`, `m/marketing/components/client-home.tsx:164` | `m/clients/actions.ts` (`contractPath`), `m/clients/service.ts` `getMyPortal` | **The portal's "Files" section is always empty.** It shows only the contract, and no screen uploads one or sends `contractPath`, although the company can switch "files" on for a client. | High | Read |
| 7 | `m/marketing/components/sent-videos.tsx:98,109`, `marketing-view.tsx:134` | `m/marketing/actions.ts:76`, `m/marketing/service.ts` `toIdea` | **The "sent to the client" step has no content for a real company.** The screen shows `videos` and `delivery.rounds`; the server has neither field, so they are never saved or returned. Also, no screen changes a real delivery to "approved" or "changes", so it stays "awaiting". | High | Ran: saved idea comes back without `videos` or `rounds` |

### Medium

| # | Frontend file | Backend file | Problem | Severity | Proof |
|---|---|---|---|---|---|
| 8 | `m/auth/components/signup-form.tsx:83-89` | `app/api/auth/after-sign-in/route.ts` | **Sign-up can end on a raw 500 page.** Creating the company, clearing the metadata and reading companies have no error handling. A lasting failure repeats at every sign-in. | Medium | Read |
| 9 | `lib/action-runner.ts` and direct callers | `proxy.ts` | **An expired session is not recognised.** The action's `POST` is redirected to `/login` before it runs, so the "please sign in" code never arrives. The runner most likely shows "something went wrong" instead. | Medium | Ran: 307 to `/login`; the message itself is Read |
| 10 | `app/[locale]/(client)/client-portal/page.tsx:24` | `m/clients/queries.ts` `getMyPortal` | **A client whose session ended sees the demo portal** with sample data. A brief sent there says "sent" but stays in the browser. | Medium | Read |
| 11 | `m/marketing/components/client-home.tsx` | `m/clients/service.ts` `getMyPortal` | **A person linked to two clients reaches only one.** The query takes the first row, with no order and no picker, even right after redeeming the second code. | Medium | Ran: second code redeemed, first client shown |
| 12 | `m/recruitment/components/candidates.tsx:381` | `m/recruitment/service.ts` `getRecruitmentData`, `hireCandidate` | **Hiring fails for a recruiter without `members.invite`.** "Add to the team" is ticked by default and the screen is not told about the missing permission. | Medium | Ran: `forbidden` |
| 13 | `m/hr/components/employees-panel.tsx:258` | `m/company/actions.ts:31` | **The phone field's `pattern` is invalid** under the `v` flag browsers now use, so they ignore it. Letters pass, and the server answers a general "check what you entered" without naming the field. | Medium | Ran: regex error; letters → `invalid` |
| 14 | `m/automation/components/automation-view.tsx:82` | `m/automation/actions.ts:18,23` | **Template workflows give every step to the person who added them**, and the comment says steps "can be reassigned in the builder later". No screen can do that (see 3). | Medium | Read |
| 15 | `m/automation/components/automation-view.tsx:116,371`, `workflow-builder-dialog.tsx`, `m/operations/components/schedule-section.tsx:219`, `tasks-section.tsx:96`, `m/clients/components/client-parts.tsx:112`, `m/marketing/components/client-portal.tsx:245` | Every matching create action | **The form closes or clears before the server answers.** If the save fails (limit, permission, plan, upload), everything typed is gone. | Medium | Read |
| 16 | `m/marketing/components/marketing-view.tsx:188-197` | `m/marketing/actions.ts:41,29` | **Receiving a brief is two separate calls.** If the second fails, the idea exists but the brief stays "new", and trying again creates a second idea. | Medium | Read |
| 17 | `m/recruitment/components/candidates.tsx:415`, `m/clients/components/client-form.tsx:242` | `scheduleInterview`, `bookClientMeeting` | **Interview and client meeting times use the device's time zone**, while every screen shows the company's. Booked from another zone, the time shifts. `schedule-section.tsx:122` does it correctly with `zonedToUtc`. | Medium | Read |
| 18 | `m/operations/components/tasks-section.tsx:93`, `m/clients/components/client-form.tsx`, `m/marketing/components/sections.tsx` | `createTask` (`clientId`, `taskType`, `trackedMinutes`), `monthlyBudget`, `setClientPackage`, campaign, social account and freelancer actions | **Marketing budgets, channels and most of client profitability have no way in.** The server accepts the data and the screens show it, but no form enters it, so a real company sees zeros and empty lists. | Medium | Read |
| 19 | `m/hr/components/employees-panel.tsx` (status dot) | `m/hq/actions.ts:12` (`setMyStatus`) | **Presence never changes.** An added employee stays at the database default, `offline`, because no screen calls `setMyStatus`. | Medium | Read |
| 20 | `m/auth/components/signup-form.tsx:42-43` | `m/auth/session.ts` `createOwnCompany` | **Business type and company size are required, then thrown away.** The server uses only the names, and clears the rest from Clerk. | Medium | Read |

### Low

| # | Frontend file | Backend file | Problem | Severity | Proof |
|---|---|---|---|---|---|
| 21 | Notes text (`notes-section.tsx:209`), operation name (`add-operation-dialog.tsx:53`), idea title (`marketing-view.tsx:411`), brief fields (`client-portal.tsx:269-285`), workflow and flow names, employee name and title (`employees-panel.tsx:252`), furniture name (`upload-dialog.tsx:97`) | Schemas in the matching `actions.ts` | **The length limit exists only on the server.** Going over gives a general "check what you entered". Workflows also allow more than 20 steps or files, and a schedule item more than 1440 minutes. | Low | Ran for notes, operations, workflows, schedule, briefs, ideas, employees, furniture |
| 22 | `m/automation/components/workflow-builder-dialog.tsx:45` | `m/files/upload.ts:17` | The builder accepts an empty (0-byte) file; the upload refuses it, so the whole workflow fails after the dialog has closed. | Low | Read |
| 23 | `add-operation-dialog.tsx:46`, `workflow-builder-dialog.tsx:94-95`, `marketing-view.tsx:407`, `client-portal.tsx` (objective) | `startOperation`, `createWorkflow`, `createIdea`, `sendBrief` | **Empty fields are saved as the placeholder example** in a real company instead of being refused. | Low | Read |
| 24 | `m/auth/components/visitor-login-form.tsx:35` | `m/auth/actions.ts:35` | An invite link shows "bad code" for any failure, including a server problem. The typed form on the same page tells them apart. | Low | Read |
| 25 | `m/auth/components/visitor-login-form.tsx` (`?error=invite`) | `app/api/auth/after-sign-in/route.ts` | The same on the server: every redeem failure becomes "bad invite". | Low | Read |
| 26 | `no-company.tsx:41`, `visitor-login-form.tsx:33,65`, `client-home.tsx:84,103`, `employees-panel.tsx:169,201,233`, `academy-view.tsx:45`, `office-designer/data/custom.ts:121` | All actions they call | **No handling when the request itself fails** (offline, new deployment). Screens using `useActionRunner` handle it. | Low | Read |
| 27 | `m/academy/components/academy-view.tsx:45` | `m/academy/actions.ts:8` | A failed lesson tick is undone with no message. Quick ticks also overwrite each other briefly, because each answer replaces the whole list. | Low | Read |
| 28 | `m/hours/components/hours-view.tsx:112`, `m/leave/components/leave-view.tsx:76,91` | `clockOut`, `cancelLeave`, `decideLeave` | **One `invalid` code, wrong explanation.** Clocking out twice says "times are not valid"; deciding a request someone already decided says "dates are not valid". | Low | Read |
| 29 | `m/marketing/components/marketing-view.tsx:128` | `m/marketing/actions.ts:76` | `sentOn` uses the UTC date, not the company's day: just after midnight in Cairo it is saved as yesterday. | Low | Read |
| 30 | Email fields in employees, candidates and clients | `z.email()` in the matching actions | The browser accepts `name@host`; the server refuses it with a general message. | Low | Ran on the server side |
| 31 | `m/approvals/components/approvals-section.tsx:40` | `m/files/actions.ts:74` | In the public demo, opening a sample file asks the server, gets `unauthorized` and leaves a blank tab. | Low | Ran in the earlier browser crawl |
| 32 | `m/marketing/components/client-portal.tsx:164-167` | `m/marketing/service.ts` `toBrief` | Once finding 1 is fixed: `attachment` is a storage path, but the screen prints it as a file name, with no link to open it. | Low | Read |

## 2. Frontend map: every call

81 of the 103 actions are called. Method and URL are always `POST` to the current page; headers are the ones above. "Reads back" is what the screen uses from `data`; most screens then reload the page data from the server. `companyId` is null in the public demo, where nothing is sent (except finding 31).

| Called from (`src/modules/`) | Action | Body sent | Reads back |
|---|---|---|---|
| `academy/components/academy-view.tsx:45` | `setLessonDone` | lessonId, done | the whole list |
| `agents/components/agents-view.tsx:103` | `createAgent` | companyId, kind, name, role, description, skills, area | Agent |
| `agents/components/agents-view.tsx:80` | `setAgentStatus` | agentId, status | Agent |
| `agents/components/agents-view.tsx:91` | `queueTask` | agentId, task | Agent |
| `approvals/components/approvals-section.tsx:149` | `requestApproval` | companyId, approverId, kind, title, details?, dueOn?, attachments? | nothing (`ok` only) |
| `approvals/components/approvals-section.tsx:111` | `decideApproval` | approvalId, decision, note? | nothing (`ok` only) |
| `approvals/components/approvals-section.tsx:120` | `cancelApproval` | approvalId | nothing (`ok` only) |
| `auth/components/no-company.tsx:41` | `createMyCompany` | name, ownerName | slug |
| `auth/components/visitor-login-form.tsx:33`<br>`auth/components/visitor-login-form.tsx:65` | `checkInviteCode` | inviteCode | inviteCode |
| `automation/components/automation-view.tsx:123` | `createWorkflow` | companyId, name, steps{ title, assigneeId }, attachments? | id |
| `automation/components/automation-view.tsx:82` | `createWorkflowFromTemplate` | assigneeIds = the caller for every step | Workflow |
| `automation/components/workflows-section.tsx:105` | `startRun` | companyId, workflowId, subject | Run |
| `automation/components/workflows-section.tsx:90` | `actOnRun` | runId, action, note? | Run |
| `automation/components/automation-view.tsx:108` | `createFlow` | companyId, name, trigger, condition, action | Flow |
| `automation/components/automation-view.tsx:107` | `createFlowFromTemplate` | companyId, templateId | Flow |
| `automation/components/automation-view.tsx:98` | `updateFlow` | flowId, enabled | nothing (`ok` only) |
| `clients/components/client-portal-view.tsx:71` | `createPortalClient` | all except monthlyBudget and contractPath | nothing (`ok` only) |
| `clients/components/client-portal-view.tsx:71` | `updatePortalClient` | all except monthlyBudget and contractPath | nothing (`ok` only) |
| `clients/components/client-portal-view.tsx:132` | `sendPortalInviteEmail` | clientId, locale? | emailed |
| `clients/components/client-portal-view.tsx:140` | `regenerateInviteCode` | clientId | nothing (`ok` only) |
| `clients/components/client-portal-view.tsx:80` | `deletePortalClient` | clientId | nothing (`ok` only) |
| `clients/components/client-portal-view.tsx:98` | `bookClientMeeting` | clientId, title?, startsAt, durationMinutes, location?, attendeeIds? | nothing (`ok` only) |
| `hr/components/employees-panel.tsx:233` | `inviteMember` | companyId, email, phone, locale?, name, title?, departmentId?, roleId? | emailed |
| `hr/components/employees-panel.tsx:169` | `resendInviteEmail` | companyId, memberId, locale? | emailed |
| `hr/components/employees-panel.tsx:201` | `removeMember` | companyId, memberId | nothing (`ok` only) |
| `departments/components/departments-view.tsx:92` | `createDepartment` | companyId, name, color?, managerId? | nothing (`ok` only) |
| `departments/components/departments-view.tsx:81` | `updateDepartment` | companyId, departmentId, name?, color?, active?, managerId? | nothing (`ok` only) |
| `departments/components/departments-view.tsx:100` | `deleteDepartment` | companyId, departmentId | nothing (`ok` only) |
| `departments/components/departments-view.tsx:74` | `setRoom` | companyId, room, enabled?, managerId? | nothing (`ok` only) |
| `files/upload.ts:18` | `createUploadTarget` | companyId, folder, name, size  | path, signedUrl |
| `approvals/components/approvals-section.tsx:40` | `getAttachmentUrl` | path | url |
| `hours/components/hours-view.tsx:95` | `clockIn` | companyId | nothing (`ok` only) |
| `hours/components/hours-view.tsx:112` | `clockOut` | companyId | nothing (`ok` only) |
| `hours/components/hours-view.tsx:137` | `addWorkSession` | companyId, memberId?, date, from, to, note? | nothing (`ok` only) |
| `hours/components/hours-view.tsx:158` | `deleteWorkSession` | sessionId | nothing (`ok` only) |
| `hours/components/hours-view.tsx:175` | `saveWorkSettings` | companyId, dayStart, dayEnd, breakMinutes, graceMinutes, timeZone | nothing (`ok` only) |
| `leave/components/leave-view.tsx:65` | `requestLeave` | companyId, type, startsOn, endsOn, reason? | nothing (`ok` only) |
| `leave/components/leave-view.tsx:76` | `cancelLeave` | requestId | nothing (`ok` only) |
| `leave/components/leave-view.tsx:91` | `decideLeave` | requestId, decision, note? | nothing (`ok` only) |
| `leave/components/leave-view.tsx:107` | `setLeaveAllowance` | memberId, year, type, allowance or null | nothing (`ok` only) |
| `leave/components/leave-view.tsx:118` | `saveLeaveSettings` | companyId, allowances{4 types}, weekendDays | nothing (`ok` only) |
| `marketing/components/client-home.tsx:84`<br>`marketing/components/marketing-view.tsx:206` | `sendBrief` | all except attachmentPath | Brief (company side); nothing (portal) |
| `marketing/components/marketing-view.tsx:181` | `setBriefStatus` | briefId, status | Brief |
| `marketing/components/client-home.tsx:103` | `replyToBrief` | briefId, reply | nothing (`ok` only) |
| `marketing/components/marketing-view.tsx:166`<br>`marketing/components/marketing-view.tsx:193` | `createIdea` | companyId, title; from a brief also briefId, format, message | Idea |
| `marketing/components/marketing-view.tsx:112` | `updateIdea` | ideaId + stage / ratings / delivery | nothing (`ok` only) |
| `office-designer/components/office-designer.tsx:45` | `getOfficeDesign` | companyId | all four |
| `office-designer/components/office-designer.tsx:56` | `saveOfficeLayout` | companyId, layout, ≤3000 pieces | nothing (`ok` only) |
| `office-designer/data/custom.ts:91` | `uploadOfficeFurniture` | companyId, meta{ id, name, category, widthCm, depthCm, heightCm }, file  | FurnitureItem |
| `office-designer/data/custom.ts:121` | `removeOfficeFurniture` | companyId, id | nothing (`ok` only) |
| `operations/components/operations-view.tsx:71` | `startOperation` | companyId, subject, category, nature | nothing (`ok` only) |
| `operations/components/notes-section.tsx:86` | `createNote` | all except pinned | nothing (`ok` only) |
| `operations/components/notes-section.tsx:285` | `setNotePinned` | noteId, pinned | nothing (`ok` only) |
| `operations/components/notes-section.tsx:294` | `deleteNote` | noteId | nothing (`ok` only) |
| `operations/components/tasks-section.tsx:93` | `createTask` | all except clientId, taskType, trackedMinutes | nothing (`ok` only) |
| `operations/components/tasks-section.tsx:105` | `updateTask` | taskId, status | nothing (`ok` only) |
| `operations/components/tasks-section.tsx:112` | `deleteTask` | taskId | nothing (`ok` only) |
| `operations/components/schedule-section.tsx:118` | `createScheduleItem` | companyId, kind, title, startsAt, durationMinutes, location, attendeeIds, clientId, contactName, contactPhone, contactRole, purpose, transport, notes | nothing (`ok` only) |
| `operations/components/schedule-section.tsx:112` | `updateScheduleItem` | itemId, status | nothing (`ok` only) |
| `operations/components/schedule-section.tsx:113` | `deleteScheduleItem` | itemId | nothing (`ok` only) |
| `permissions/components/permissions-manager.tsx:119` | `createRole` | companyId, name, copyFromRoleId? | id |
| `permissions/components/permissions-manager.tsx:138` | `renameRole` | roleId, name | nothing (`ok` only) |
| `permissions/components/permissions-manager.tsx:143` | `deleteRole` | roleId | nothing (`ok` only) |
| `permissions/components/permissions-manager.tsx:156` | `setRolePermissions` | roleId, permissions{ key, departmentIds } | nothing (`ok` only) |
| `permissions/components/permissions-manager.tsx:167` | `assignRole` | memberId, roleId or null | nothing (`ok` only) |
| `permissions/components/permissions-manager.tsx:170` | `setMemberOverrides` | memberId, overrides{ key, effect, departmentIds } | nothing (`ok` only) |
| `profitability/components/settings-form.tsx:41` | `saveProfitabilitySettings` | companyId, standardMinutes{ }, revisionMinutes, monthlySalaries, monthlyRent, monthlyTools, monthlyHours | nothing (`ok` only) |
| `clients/components/client-portal-view.tsx:112` | `createInvoice` | all except paidOn | nothing (`ok` only) |
| `clients/components/client-portal-view.tsx:119` | `markInvoicePaid` | invoiceId, paidOn | nothing (`ok` only) |
| `recruitment/components/recruitment-view.tsx:63` | `createJob` | companyId, title, departmentId?, employmentType?, workMode?, openings?, status?, description?, requirements?, salaryMin?, salaryMax?, hiringManagerId? | nothing (`ok` only) |
| `recruitment/components/recruitment-view.tsx:63`<br>`recruitment/components/recruitment-view.tsx:74` | `updateJob` | jobId + the same fields | nothing (`ok` only) |
| `recruitment/components/recruitment-view.tsx:85` | `deleteJob` | jobId | nothing (`ok` only) |
| `recruitment/components/recruitment-view.tsx:114` | `addCandidate` | companyId, jobId, name, source?, email?, phone?, cvUrl?, notes? | nothing (`ok` only) |
| `recruitment/components/recruitment-view.tsx:125` | `updateCandidate` | candidateId + rating or notes | nothing (`ok` only) |
| `recruitment/components/recruitment-view.tsx:136` | `moveCandidate` | candidateId, stage, reason? | nothing (`ok` only) |
| `recruitment/components/recruitment-view.tsx:147` | `scheduleInterview` | candidateId, startsAt, durationMinutes, location?, attendeeIds? | nothing (`ok` only) |
| `recruitment/components/recruitment-view.tsx:159` | `hireCandidate` | candidateId, invite | nothing (`ok` only) |
| `recruitment/components/recruitment-view.tsx:170` | `deleteCandidate` | candidateId | nothing (`ok` only) |
| `sales/components/sales-view.tsx:85` | `createOrder` | all except workflowId | Order |
| `sales/components/sales-view.tsx:63` | `setOrderStatus` | orderId, status | Order |
| `sales/components/sales-view.tsx:76` | `createSupplier` | companyId, name | Supplier |

Other calls:

| Called from | Call | Sent | Reads back |
|---|---|---|---|
| `m/files/upload.ts:20` | `PUT <signedUrl>` | File, `content-type`, `x-upsert: false` | `res.ok` |
| Clerk forms (`lib/clerk.ts:19`) | `GET /api/auth/after-sign-in` | `invite`, `next`, `locale` | The redirect |
| `m/office-designer/data/custom.ts:97,131` | `fetch` of an image (`data:` or signed link) | | Image bytes |

## 3. Backend map: every action and route

A number in brackets is the maximum length, `?` is optional. HTTP status is 200 for every action result. Any action can also return `invalid` (input check), `unauthorized` and `server_error`; the column lists the rest.

| Backend file (`src/modules/`) | Action | Expects | Returns in `data` | Specific errors | Has a screen? |
|---|---|---|---|---|---|
| `academy/actions.ts:8` | `setLessonDone` | lessonId, done | string[] of all done lessons |  | yes |
| `agents/actions.ts:9` | `createAgent` | companyId, kind, name(80), role(120), description(1000), skills[≤20], area(60) | Agent | forbidden | yes |
| `agents/actions.ts:21` | `setAgentStatus` | agentId, status | Agent | forbidden, not_found | yes |
| `agents/actions.ts:25` | `queueTask` | agentId, task(4000) | Agent | forbidden, not_found, invalid (paused) | yes |
| `agents/actions.ts:29` | `completeTask` | agentId, result(8000)? | Agent | not_found | **no** |
| `approvals/actions.ts:12` | `requestApproval` | companyId, approverId, kind, title(200), details(4000)?, dueOn?, attachments[≤6]? | Approval | forbidden, invalid | yes |
| `approvals/actions.ts:24` | `decideApproval` | approvalId, decision, note(1000)? | Approval | forbidden, not_found, invalid | yes |
| `approvals/actions.ts:29` | `cancelApproval` | approvalId | Approval | forbidden, not_found, invalid | yes |
| `auth/actions.ts:20` | `createMyCompany` | name(2–80), ownerName(2–80) | { slug } | conflict | yes |
| `auth/actions.ts:35` | `checkInviteCode` | inviteCode(4–20) | { inviteCode } | not_configured, not_found | yes |
| `automation/actions.ts:13` | `createWorkflow` | companyId, name(120), steps[1–20]{ title(120), assigneeId }, attachments[≤20]? | Workflow | forbidden, plan_limit, invalid | yes |
| `automation/actions.ts:18` | `createWorkflowFromTemplate` | companyId, templateId, assigneeIds[1–20] | Workflow | forbidden, plan_limit, invalid | yes |
| `automation/actions.ts:23` | `updateWorkflow` | workflowId, name?, steps?, attachments? | Workflow | forbidden, not_found, conflict (open runs) | **no** |
| `automation/actions.ts:28` | `deleteWorkflow` | workflowId | none | forbidden, not_found, conflict (open runs) | **no** |
| `automation/actions.ts:31` | `startRun` | companyId, workflowId, subject(200), category(30)? | Run | forbidden, plan_limit, not_found, invalid | yes |
| `automation/actions.ts:35` | `actOnRun` | runId, action, note(1000)? | Run | forbidden, not_found, invalid | yes |
| `automation/actions.ts:44` | `createFlow` | companyId, name(120), trigger(200), condition(200)?, action(300), triggerEvent?, enabled? | Flow | forbidden | yes |
| `automation/actions.ts:56` | `createFlowFromTemplate` | companyId, templateId | Flow | forbidden, not_found | yes |
| `automation/actions.ts:60` | `updateFlow` | flowId, name?, trigger?, condition?, action?, triggerEvent?, enabled? | Flow | forbidden, not_found | yes |
| `automation/actions.ts:73` | `deleteFlow` | flowId | none | forbidden, not_found | **no** |
| `clients/actions.ts:33` | `createPortalClient` | companyId, name(120), kind, room / departmentId / runId / candidateId, industry(80), status, managerId, contactName(120), contactPhone(40), contactEmail, notes(2000), portalAccess[], monthlyBudget?, contractPath? | client id (string) | forbidden, invalid | yes |
| `clients/actions.ts:37` | `updatePortalClient` | clientId + the same fields | client id (string) | forbidden, not_found, invalid | yes |
| `clients/actions.ts:45` | `sendPortalInviteEmail` | clientId, locale? | { emailed } | forbidden, not_found, invalid (no email) | yes |
| `clients/actions.ts:50` | `regenerateInviteCode` | clientId | invite code (string) | forbidden, not_found | yes |
| `clients/actions.ts:52` | `deletePortalClient` | clientId | none | forbidden, not_found, conflict (has invoices) | yes |
| `clients/actions.ts:54` | `bookClientMeeting` | clientId, title(200)?, startsAt (ISO), durationMinutes(10–480), location(300)?, attendeeIds[≤20]? | Meeting | forbidden, not_found, invalid | yes |
| `company/actions.ts:17` | `updateCompany` | companyId, name(100)?, floor? | company row | forbidden | **no** |
| `company/actions.ts:23` | `updateMyProfile` | companyId, name(80)?, title(80)? | Member | forbidden | **no** |
| `company/actions.ts:28` | `inviteMember` | companyId, email, phone(8–25, must normalise), locale?, name(80), title(80)?, departmentId?, roleId? | { member, emailed } | forbidden, plan_limit, conflict, not_found | yes |
| `company/actions.ts:46` | `resendInviteEmail` | companyId, memberId, locale? | { emailed } | forbidden, not_found, invalid (already linked) | yes |
| `company/actions.ts:58` | `updateMember` | companyId, memberId, name(80)?, title(80)?, departmentId?, roleId? | Member | forbidden, not_found | **no** |
| `company/actions.ts:69` | `removeMember` | companyId, memberId | none | forbidden, not_found, conflict (has workflow steps) | yes |
| `company/actions.ts:71` | `createDepartment` | companyId, name(60), color?, managerId? | Department | forbidden, invalid | yes |
| `company/actions.ts:75` | `updateDepartment` | companyId, departmentId, name(60)?, color?, active?, managerId? | Department | forbidden, not_found, invalid | yes |
| `company/actions.ts:80` | `deleteDepartment` | companyId, departmentId | none | forbidden, not_found | yes |
| `departments/actions.ts:11` | `setRoom` | companyId, room, enabled?, managerId? | { room, enabled, managerId } | forbidden, invalid | yes |
| `files/actions.ts:33` | `uploadAttachment` | companyId, folder (incl. briefs), clientId?, file ≤10 MB | { id, path, name, size, type } | forbidden, not_configured, invalid | **no** |
| `files/actions.ts:57` | `createUploadTarget` | companyId, folder (no briefs), name(200), size ≤10 MB | { path, signedUrl } | forbidden, not_configured, invalid | yes |
| `files/actions.ts:74` | `getAttachmentUrl` | path(400) | { url } (10 min) | not_found, not_configured | yes |
| `files/actions.ts:81` | `deleteAttachment` | path(400) | { deleted } | forbidden, not_configured | **no** |
| `hours/actions.ts:12` | `clockIn` | companyId | WorkSession | conflict | yes |
| `hours/actions.ts:14` | `clockOut` | companyId | WorkSession | invalid (not clocked in) | yes |
| `hours/actions.ts:17` | `addWorkSession` | companyId, memberId?, date, from, to (HH:MM), note(500)? | WorkSession | forbidden, not_found, invalid, overlap | yes |
| `hours/actions.ts:22` | `deleteWorkSession` | sessionId | none | forbidden, not_found | yes |
| `hours/actions.ts:24` | `saveWorkSettings` | companyId, dayStart, dayEnd, breakMinutes(0–600), graceMinutes(0–240), timeZone | WorkSettings | forbidden, invalid | yes |
| `hq/actions.ts:12` | `setMyStatus` | companyId, status, currentTask(140)? | member status | forbidden | **no** |
| `hq/actions.ts:17` | `saveFloorPlan` | companyId, rooms[], furniture[], zones[] | floor plan | forbidden | **no** |
| `leave/actions.ts:13` | `requestLeave` | companyId, type, startsOn, endsOn, reason(1000)? | LeaveRequest | invalid, overlap, insufficient_balance | yes |
| `leave/actions.ts:18` | `cancelLeave` | requestId | LeaveRequest | forbidden, not_found, invalid | yes |
| `leave/actions.ts:20` | `decideLeave` | requestId, decision, note(1000)? | LeaveRequest | forbidden, not_found, invalid, overlap, insufficient_balance | yes |
| `leave/actions.ts:26` | `setLeaveAllowance` | memberId, year, type, allowance(0–366) or null | none | forbidden, not_found | yes |
| `leave/actions.ts:31` | `saveLeaveSettings` | companyId, allowances{4 types}, weekendDays[≤3] | { allowances, weekendDays } | forbidden, invalid | yes |
| `marketing/actions.ts:15` | `sendBrief` | clientId, type, objective(500), audience(500), details(4000), budget, deadline?, attachmentPath(400)? | Brief | forbidden, not_found | yes |
| `marketing/actions.ts:29` | `setBriefStatus` | briefId, status | Brief | forbidden, not_found | yes |
| `marketing/actions.ts:33` | `replyToBrief` | briefId, reply(4000) | Brief | not_found, invalid (no question open) | yes |
| `marketing/actions.ts:41` | `createIdea` | companyId, title(200), clientId?, briefId?, format(80)?, hook(500)?, message(1000)? | Idea | forbidden, not_found | yes |
| `marketing/actions.ts:53` | `updateIdea` | ideaId, stage?, title?, format?, hook?, message?, versions[≤10]?, ratings?, delivery{ status, sentOn }?, taskId? | Idea (client and owner blank) | forbidden, not_found | yes |
| `marketing/actions.ts:82` | `deleteIdea` | ideaId | none | forbidden, not_found | **no** |
| `marketing/actions.ts:92` | `createSocialAccount` | clientId, platform, handle(120), followers?, status?, lastPost? | SocialAccount | forbidden, not_found | **no** |
| `marketing/actions.ts:97` | `updateSocialAccount` | accountId + the same fields | SocialAccount | forbidden, not_found | **no** |
| `marketing/actions.ts:102` | `deleteSocialAccount` | accountId | none | forbidden, not_found | **no** |
| `marketing/actions.ts:104` | `createCampaign` | clientId or briefId, name(120), channels[1–8], stage?, start?, end? | Campaign | forbidden, not_found, invalid | **no** |
| `marketing/actions.ts:117` | `updateCampaign` | campaignId, name?, channels?, stage?, progress?, start?, end?, spent?, metrics? | Campaign | forbidden, not_found, invalid | **no** |
| `marketing/actions.ts:132` | `deleteCampaign` | campaignId | none | forbidden, not_found | **no** |
| `office-designer/actions.ts:17` | `getOfficeDesign` | companyId | { layout, items, canEdit, stored } | forbidden | yes |
| `office-designer/actions.ts:31` | `saveOfficeLayout` | companyId, layout ≤1.5 MB, ≤3000 pieces | { saved } | forbidden, invalid, not_configured | yes |
| `office-designer/actions.ts:37` | `uploadOfficeFurniture` | companyId, meta{ id, name(80), category, widthCm, depthCm, heightCm }, file ≤3 MB | FurnitureItem | forbidden, invalid, plan_limit, conflict, not_configured | yes |
| `office-designer/actions.ts:59` | `removeOfficeFurniture` | companyId, id | { removed } | forbidden, not_found, not_configured | yes |
| `operations/actions.ts:17` | `startOperation` | companyId, subject(200), category, nature, workflowId? | Run | forbidden, plan_limit, not_found | yes |
| `operations/actions.ts:27` | `createNote` | companyId, text(4000), audience, operationId?, pinned?, attachments[≤6]? | Note | forbidden, invalid | yes |
| `operations/actions.ts:38` | `setNotePinned` | noteId, pinned | Note | forbidden, not_found | yes |
| `operations/actions.ts:40` | `deleteNote` | noteId | none | forbidden, not_found | yes |
| `operations/actions.ts:52` | `createTask` | companyId, title(200), assigneeId?, dueDate?, priority?, operationId?, clientId?, taskType?, trackedMinutes? | Task | forbidden, invalid | yes |
| `operations/actions.ts:64` | `updateTask` | taskId + the same fields, status? | Task | forbidden, not_found, invalid | yes |
| `operations/actions.ts:77` | `deleteTask` | taskId | none | forbidden, not_found | yes |
| `operations/actions.ts:95` | `createScheduleItem` | companyId, kind, title(200), startsAt (ISO), durationMinutes(5–1440), location(300), attendeeIds, clientId, contactName(120), contactPhone(30), contactRole(120), purpose(300), transport, notes(1000) | ScheduleItem | forbidden, invalid | yes |
| `operations/actions.ts:106` | `updateScheduleItem` | itemId, status? + the same fields | ScheduleItem | forbidden, not_found, invalid | yes |
| `operations/actions.ts:119` | `deleteScheduleItem` | itemId | none | forbidden, not_found | yes |
| `permissions/actions.ts:14` | `createRole` | companyId, name(60), copyFromRoleId? | role row | forbidden, not_found | yes |
| `permissions/actions.ts:18` | `renameRole` | roleId, name(60) | role row | forbidden, not_found | yes |
| `permissions/actions.ts:20` | `deleteRole` | roleId | none | forbidden, not_found, invalid (built-in) | yes |
| `permissions/actions.ts:22` | `setRolePermissions` | roleId, permissions[]{ key, departmentIds } | saved list | forbidden, not_found, invalid | yes |
| `permissions/actions.ts:27` | `assignRole` | memberId, roleId or null | none | forbidden, not_found, invalid (owner) | yes |
| `permissions/actions.ts:29` | `setMemberOverrides` | memberId, overrides[]{ key, effect, departmentIds } | saved list | forbidden, not_found, invalid | yes |
| `profitability/actions.ts:14` | `saveProfitabilitySettings` | companyId, standardMinutes{ }, revisionMinutes, monthlySalaries, monthlyRent, monthlyTools, monthlyHours | none | forbidden (owner only) | yes |
| `profitability/actions.ts:26` | `setClientPackage` | clientId, deliverables, revisionsPerPost | package | forbidden, not_found | **no** |
| `profitability/actions.ts:31` | `createMeeting` | companyId, clientId?, title(200), startsAt, durationMinutes | meeting row | forbidden, not_found | **no** |
| `profitability/actions.ts:36` | `createInvoice` | clientId, period (YYYY-MM), amount, issuedOn, dueOn, paidOn? | invoice row | forbidden, not_found, invalid (due before issue) | yes |
| `profitability/actions.ts:41` | `markInvoicePaid` | invoiceId, paidOn | invoice row | forbidden, not_found | yes |
| `profitability/actions.ts:43` | `createFreelancerPayment` | clientId, taskId?, freelancer(120), amount, paidOn | payment row | forbidden, not_found | **no** |
| `recruitment/actions.ts:27` | `createJob` | companyId, title(120), departmentId?, employmentType?, workMode?, openings(1–500)?, status?, description(4000)?, requirements(4000)?, salaryMin?, salaryMax?, hiringManagerId? | Job | forbidden, invalid | yes |
| `recruitment/actions.ts:29` | `updateJob` | jobId + the same fields | Job | forbidden, not_found, invalid | yes |
| `recruitment/actions.ts:31` | `deleteJob` | jobId | none | forbidden, not_found | yes |
| `recruitment/actions.ts:41` | `addCandidate` | companyId, jobId, name(120), source?, email?, phone(40)?, cvUrl?, notes(4000)? | Candidate | not_found, invalid (job not open) | yes |
| `recruitment/actions.ts:46` | `updateCandidate` | candidateId, jobId?, name?, rating(1–5)?, email?, phone?, cvUrl?, notes? | Candidate | forbidden, not_found | yes |
| `recruitment/actions.ts:51` | `moveCandidate` | candidateId, stage, reason(500)? | Candidate | forbidden, not_found, invalid | yes |
| `recruitment/actions.ts:56` | `scheduleInterview` | candidateId, startsAt (ISO), durationMinutes(10–480), location(300)?, attendeeIds? | Candidate | forbidden, not_found, invalid | yes |
| `recruitment/actions.ts:61` | `hireCandidate` | candidateId, invite | { candidate, memberId, jobClosed } | forbidden, not_found, invalid, conflict, plan_limit | yes |
| `recruitment/actions.ts:63` | `deleteCandidate` | candidateId | none | forbidden, not_found | yes |
| `sales/actions.ts:15` | `createOrder` | companyId, type, partyId, items[1–100], deliveryDate?, status?, workflowId? | Order | forbidden, plan_limit, not_found | yes |
| `sales/actions.ts:27` | `updateOrder` | orderId, items?, deliveryDate?, partyId? | Order | forbidden, not_found, invalid | **no** |
| `sales/actions.ts:31` | `setOrderStatus` | orderId, status | Order | forbidden, not_found, invalid | yes |
| `sales/actions.ts:35` | `createSupplier` | companyId, name(100), category(80)? | Supplier | forbidden | yes |

`GET /api/auth/after-sign-in` (`src/app/api/auth/after-sign-in/route.ts`):

| Case | Answer |
|---|---|
| Clerk off, or not signed in | 307 → `/login` |
| Invite code accepted | 307 → `/client-portal` |
| Invite code refused, or any redeem failure | 307 → `/visitor-login?error=invite` |
| `next` is a safe internal path | 307 → that path |
| Has a company | 307 → `/c/<slug>` |
| No company | 307 → `/join?status=no-invite` |
| Database or Clerk failure | 500 (finding 8) |

## 4. Page data (server side)

Each query returns exactly the type its screen declares. Gaps in content are findings 7, 10, 11, 12 and 18.

| Page | Query | Screen |
|---|---|---|
| `/c/[slug]/operations` | `getOperationsData` | `OperationsView` |
| `/c/[slug]/meetings` | `getMeetingsRoom` | `MeetingsRoom` |
| `/c/[slug]/automation` | `getAutomationData` | `AutomationView` |
| `/c/[slug]/marketing` | `getMarketingRoom` | `MarketingView` |
| `/c/[slug]/clients` | `getClientPortalData` | `ClientPortalView` |
| `/c/[slug]/hr/employees` | `getEmployeesRoom` | `EmployeesPanel` |
| `/c/[slug]/hr/leave` | `getLeaveData` | `LeaveView` |
| `/c/[slug]/hr/work-hours` | `getWorkHoursData` | `HoursView` |
| `/c/[slug]/hr/recruitment` | `getRecruitmentData` | `RecruitmentView` |
| `/c/[slug]/hr/departments` | `getDepartmentsData` | `DepartmentsView` |
| `/c/[slug]/permissions` | `getPermissionsOverview` | `PermissionsManager` |
| `/c/[slug]/analytics` | `getAnalyticsData` | `AnalyticsView` |
| `/c/[slug]/sales` | `getSalesRoom` | `SalesView` (room closed, "coming soon") |
| `/c/[slug]/agents` | `listAgents` | `AgentsView` (room closed, "coming soon") |
| `/client-portal` | `getMyPortal` | `ClientHome` |
| `/compass` | `getMyProgress` | `AcademyView` |

## What was not covered

- No signed-in company was tested in a browser, and nothing ran against live Clerk, Supabase or Storage. *Read* findings should be confirmed when they are fixed.
- The sales and agents rooms are closed, so their calls were compared by reading only; no mismatch was found.
- Uncommitted work in the tree (tabs, top bar, PDF tool) was not reviewed.
