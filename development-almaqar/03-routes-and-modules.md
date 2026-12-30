# 03 — Routes and modules

All routes also exist under `/en`. Signed in, most rooms read and save the company's data; the public demo (`/c/demo`) runs on sample data and keeps its changes in the browser. What is still on sample data is listed in [06-backend-handoff.md](06-backend-handoff.md); see also "Backend per module" at the end.

## Public site — `src/app/[locale]/(marketing)`

| Route | Page file | Main components | What it does |
|---|---|---|---|
| `/` | `(marketing)/page.tsx` | `MarketingHeader`, `RoleCards`, `WhySection`, `MarketingFooter` | Hero («هنا يبدأ كل شيء»), «ابدأ رحلتك» → `/signup`, «جرّب الآن» → `/pricing`, role cards (owner / employee / visitor → their login), «لماذا المقر؟» with six features and a CTA to signup. |
| `/pricing` | `(marketing)/pricing/page.tsx` | `src/components/marketing/pricing-plans.tsx` | Free (0 EGP) and Premium (300 EGP/month, or 210/month billed yearly = 30% off) with a monthly/yearly toggle, feature lists, FAQ. Both CTAs → `/signup`. |
| `/compass` | `(marketing)/compass/page.tsx` | `src/modules/academy/components/academy-view.tsx` | «بوصلة المقر» — Al Maqr Academy: stats, three role tracks (filter), course cards with lesson checklists and progress, hands-on guides into the demo rooms, CTA. |

**Marketing header** (`marketing-header.tsx`): ☰ button (`explore-menu.tsx`) to the right of the logo opens a side drawer with Site (home, why, pricing), Learn (compass) and Sign-in links; then signup / login buttons.

## Auth — `src/app/[locale]/(auth)`

| Route | Form component | On submit |
|---|---|---|
| `/login` | `company-login-form.tsx` → `clerk-auth.tsx` `ClerkSignIn` | Clerk sign-in inside our card → `/api/auth/after-sign-in` → your company. Without Clerk keys it shows a "not enabled" note. |
| `/employee-login` | `login-form.tsx` | Clerk sign-in; "Join your company" → `/join`; visitor login link. |
| `/visitor-login` | `visitor-login-form.tsx` | Step 1: invite code (QR or typed), checked with `checkInviteCode`. Step 2: Clerk sign-in or sign-up → after-sign-in redeems the code → `/client-portal?client=<id>`. Back with `?error=invite` (wrong code) or `?error=server` (our side failed). |
| `/signup` | `signup-form.tsx` | Step 1: your name and the company's name. Step 2: Clerk `<SignUp>` with the company in `unsafeMetadata`. after-sign-in creates it and opens it. |
| `/join` | `account-forms.tsx` `JoinForm` | Invited employee: Clerk `<SignUp>` with the email they were added with. `?status=no-invite` explains that no company has invited that email yet; `?status=failed` says their company could not be opened or created just now. |

Every auth page shows the logo linking to `/`.

## Company app — `src/app/[locale]/(app)/c/[companySlug]`

Wrapped by `layout.tsx` → `AppShell` (sidebar + topbar). The layout calls `getCompanyContext(slug)` (company module), and the page reuses the same read:
- **Signed in and a member:** the real company. The topbar shows your name and a sign-out button.
- **Signed in but not a member:** 404.
- **Signed out:** `/c/demo` stays the public demo, on mock data, reached from the "continue as a guest" button on the auth pages. A guest banner says nothing is saved and links to sign-up and sign-in. Any other slug redirects to `/login`.

The rooms' screens still show mock data. Only the layout and HR → Employees read the real company so far.

**Access:** every `/c/<slug>` page needs a sign-in (proxy → `/login?next=`). The demo opens without one only after the «ادخل كضيف» button (session cookie `almaqr_guest`).

**Sidebar** (`app-sidebar.tsx`): logo → `/`; groups «نظرة عامة» (voice, camera, recording, calendar, chat — coming soon) and «إدارة الأقسام». Enabled items: HR, operations, automation, marketing, and permissions (owner only; open in the demo). A signed-in member does not see rooms they have no `.view` permission for. Meetings and tasks open «غرفة الاجتماعات». Sales, Al Jarab, accounts and archive are dimmed and show a "coming soon" toast. «الترقية إلى الذهبية» → `/pricing`.

**Topbar** (`app-topbar.tsx`): menu button and logo on small screens, page title from `sectionTitles`, main-hall tabs (placeholders), notifications, avatar.

| Route | View | Highlights |
|---|---|---|
| `/c/demo` | `modules/office-designer/components/office-designer.tsx` | Company home: «تصميم المكتب», the office designer (floor plan editor with walls, rooms, doors, windows, columns, furniture library and uploads; furniture catalog tab). Actions: `getOfficeDesign`, `saveOfficeLayout`, `uploadOfficeFurniture`, `removeOfficeFurniture`. The live main hall was removed on 2026-11-19. |
| `/c/demo/hr` | `modules/hr/components/hr-home.tsx` | HR home: a grid of tools. Working ones first (إدارة الموظفين، الإجازات، ساعات العمل), the rest dimmed with «قريباً». |
| `/c/demo/hr/employees` | `modules/hr/components/employees-panel.tsx` | «إدارة الموظفين». **Signed in:** the panel shows the company code (with copy), the team with role and account status (active, or waiting for activation), an add-employee form (needs «إضافة موظفين»; only the owner picks the role, others add with «موظف»; optional WhatsApp number), a "Send the invite on WhatsApp" button after adding and on every employee still waiting, and remove. **Demo:** a note asking you to sign in. |
| `/c/demo/hr/departments` | `modules/departments/components/departments-view.tsx` | «إدارة الأقسام». «أقسام المقر»: each sidebar room with on / off switch (coming-soon rooms locked off), state and manager. «أقسام الشركة»: add (name, colour, manager), rename, colour, manager, stop / restart, delete. Demo: sample data, saved in the browser only. |
| `/c/demo/hr/recruitment` | `modules/recruitment/components/recruitment-view.tsx` | «التوظيف». Recruiters: stats, «مسار المرشحين» (stage columns, job filter, candidate panel with rating, notes, stage moves, interview booking into the Schedule, reject, hire into the team), «الوظائف» (add / edit / status / delete, counts per stage). Others: open jobs, «رشّح حد», «ترشيحاتي». Demo: sample data, saved in the browser only. |
| `/c/demo/hr/client-portal` | `modules/clients/components/client-portal-view.tsx` | «بوابة العملاء»: clients and meeting visitors with their owner (HQ room, company department or «زائر اجتماع»), filters, stats, contact, portal code (copy / renew), next meeting and «حدد اجتماع» into the Schedule. Demo: sample data, saved in the browser only. |
| `/c/demo/hr/leave` | `modules/leave/components/leave-view.tsx` | «الإجازات». Tabs: «إجازاتي» (balance per type, request form with working days and balance after, my requests + cancel), «طلبات الفريق» (`leaves.manage`: off today, filters, approve / reject with reason, balance and same-department overlaps), «أرصدة الموظفين» (left / allowance per year, custom allowance, reset), «سياسة الإجازات» (yearly days per type, weekend). Demo: sample data, saved in the browser only. |
| `/c/demo/hr/work-hours` | `modules/hours/components/hours-view.tsx` | «ساعات العمل». Tabs: «ساعاتي» (clock in / out, month summary, days of the month, hours by hand), «ساعات الفريق» (`hours.manage`: working now, per-employee month, expandable days with add / remove), «مواعيد العمل» (day start / end, break, grace, time zone). `?month=YYYY-MM`. Demo: sample month, saved in the browser only. |
| `/c/demo/operations` | `modules/operations/components/operations-view.tsx` | Operations room: header actions (audit log, add operation, analysis, notes toggle), KPI cards, operations table by category (contracts, purchasing, finance, maintenance, operations, sales) with approve / reject / request changes, notes section with audience picker (whole company, or departments + employees), task management, and «الجدولة» (meetings, appointments, trips outside and interviews, with full details per item). |
| `/c/demo/automation` | `modules/automation/components/automation-view.tsx` | Automation room: views all / workflows / flows / templates; header buttons «تصميم مسار عمل» (workflow builder) and «إنشاء مسار عمل مؤتمت جديد» side by side. Approval workflows built from employees (name + role + department), with attachments up to 10 MB. Runs follow `applyRunAction` in `workflows.ts`: approve → next step, reject → previous step (closes at the first), request changes → first step. Template `tpl-sales-ops` (7 steps). |
| `/c/demo/sales` (coming soon: redirects to `/c/demo`) | `modules/sales/components/sales-view.tsx` | Sale (SO-) and purchase (PO-) orders, totals, filter, order dialog, status changes. |
| `/c/demo/marketing` | `modules/marketing/components/marketing-view.tsx` | Idea bank, lab (version comparison), delivery; sections for clients (with a contract PDF per client), accounts, campaigns, and «ربحية العملاء» (owner/admins; tabs «التقرير» and, for the owner, «إعدادات الربحية» with the standard time per task type, minutes per revision and monthly costs → hourly cost: margin, hourly yield, package use, revisions, late payments, alerts, advice, sector averages; computed on the server, demo data in /c/demo), channel budgets, channels; incoming briefs shared with the client portal. The team's portal drawer has tabs: incoming briefs, «الفيديوهات المرسلة» (deliveries with their files, status, feedback and test results, filter by client), and send a brief. |
| `/c/demo/hr/documents` | `modules/documents/components/documents-view.tsx` | «إدارة المستندات»: the PDF-OS editor (`public/tools/pdf-os`) in an iframe, plus «افتح في تبويب جديد». Browser-only: nothing is saved on the server. A page of HR (`partOf: "hr"`, guarded by HR’s layout with `hr.view`); opened from the sidebar and from its tile on the HR home, next to «إدارة الأقسام». |
| `/c/demo/analytics` | `modules/analytics/components/analytics-view.tsx` | «التحليلات»: departments compared for a month (`?month=YYYY-MM`): delivery, on time, overdue, cycle time, open per person, hours vs expected, waiting approvals and stuck operations; «محتاج متابعة» with evidence; per-person details where allowed; «إزاي بنحسب؟». Read-only. Spec: [10-analytics-srs.md](10-analytics-srs.md). |
| `/c/demo/meetings` | `modules/operations/components/meetings-room.tsx` | «غرفة الاجتماعات»: tabs «إدارة المهام», «الجدولة» (meetings, appointments, trips outside, interviews, with details per item) and «الاعتماد» (`approvals-section.tsx`: ask a colleague to approve an action or a position with photos / files; approve, reject, withdraw). `?tab=tasks` / `?tab=approvals` open those tabs. |
| `/c/demo/permissions` | `modules/permissions/components/permissions-manager.tsx` | «الصلاحيات» (owner only; others get «مالكش صلاحية هنا»). Tabs: roles and members. Roles tab: built-in «مدير»/«موظف» + custom roles (create, copy, rename, delete) with a permission matrix by area and department scopes. Members tab: role per member, personal exceptions (by role / grant / deny + scope), permissions in effect. Demo: sample data, nothing saved. |
| `/c/demo/agents` (coming soon: redirects to `/c/demo`) | `modules/agents/components/agents-view.tsx` | «الجراب» — 2 general agents and 6 specialists; metrics, filter, assign-task dialog (adds to the agent's queue), pause/resume. |

## Client portal — `src/app/[locale]/(client)`

| Route | View | Highlights |
|---|---|---|
| `/client-portal` | `modules/marketing/components/client-home.tsx` | The signed-in client's own portal (`getMyPortal`); `?client=<id>` picks one when they have several. Signed out → `/visitor-login`; guests see the demo client. Brief form with a file (`BriefForm` from `client-portal.tsx`), follow-up and replies. Deliveries sent for approval: open the files, approve or ask for changes (`client-deliveries.tsx`). |

## API routes

| Route | File | What it does |
|---|---|---|
| `/api/auth/after-sign-in` | `src/app/api/auth/after-sign-in/route.ts` | Every Clerk sign-in/up lands here (`?locale=`, `?invite=`, `?next=` = the company page a shared link asked to sign in for). It creates the pending company, claims invites, redeems a client invite and redirects. A failure goes to a page that explains it, never a raw 500. Signed out → `/login`. |
| `/sign-in`, `/sign-up` | `src/app/[locale]/sign-in`, `sign-up` | Clerk's default paths; they redirect to `/login` and `/signup`. |

## Backend per module

Each module has:
- `model.ts`: its types, constants and small rules, shared by the service, the screens and the demo data.
- `service.ts`: the logic. Every function takes `ctx`, a transaction running as the user.
- `queries.ts`: what pages read.
- `actions.ts`: the Server Actions.
- `mock.ts` / `demo.ts`: sample data for the public demo only.

All actions return `ActionResult`: `{ ok: true, data }` or `{ ok: false, error }`.

**One transaction per page.**
- **Company context:** the layout reads it once per request with `company/queries.ts` `getCompanyContext(slug)`, and the page reuses it. It holds the company, `me`, `permissions`, room `access` and `timeZone`.
- **Room data:** the page reads it with one room loader, `get…Room` / `get…Data`, which runs every read in a single transaction.
- **`queries.ts`:** has only these loaders. Pages do not combine several queries.
- **Optional reads:** a list that may fail without failing the room goes through `optional()` (`src/server/context.ts`), which uses a savepoint.

| Module | Queries | Actions |
|---|---|---|
| `company` | `getCompanyContext(slug)` (company, me, permissions, access, timeZone; one read per request; built in `context.ts`), `getSignedInCompany(slug)` (same read) | `updateCompany`, `updateMyProfile`, `inviteMember`, `resendInviteEmail`, `updateMember`, `removeMember`, `createDepartment` / `updateDepartment` / `deleteDepartment`. Service: `getCompanyBySlug`, `listMyCompanies`, `listMembers`, `listDepartments`, `toMember`. Model: `Member`, `Department`, `PresenceStatus`. Demo: `mock.ts` (the demo company, members, departments). |
| `hr` | `getEmployeesRoom(companyId)` (team, departments, roles) | — |
| `auth` | — | `checkInviteCode` (visitor step 1, anon). Everything else (sign-in/up, verification, password, sign-out) is Clerk. |
| `hq` | — | The hall only: `setMyStatus`, `saveFloorPlan`. Service: `getMainHall`, `getFloorPlan`. Model: `Room`, `FurnitureItem`, `Zone`, `ActivityItem`. Demo: `mock.ts` (the demo hall's rooms, furniture, zones). No page uses it since the hall UI was removed (2026-11-19); kept for a live view. |
| `marketing` | `getMarketingRoom(companyId, permissions)` (`room.ts`: all lists, plus client profitability for `profitability.view` and its settings for the owner) | `sendBrief`, `receiveBrief` (idea + status together), `setBriefStatus`, `replyToBrief`, `answerDelivery` (the client, from their portal), `createIdea`, `updateIdea`, `deleteIdea`, `create/update/deleteSocialAccount`, `create/update/deleteCampaign` |
| `operations` | `getOperationsData(companyId)`, `getMeetingsRoom(companyId)` (approvals, task board, schedule) | `startOperation` (OP-####), `createNote`, `setNotePinned`, `deleteNote`, `createTask`, `updateTask` (status/assignee/due/priority), `deleteTask`, `listSchedule` / `createScheduleItem` / `updateScheduleItem` / `deleteScheduleItem` |
| `automation` | `getAutomationData(companyId)` | `createWorkflow` (templates open the builder prefilled), `updateWorkflow`, `deleteWorkflow`, `startRun`, `actOnRun` (only the current step's assignee; reuses `applyRunAction`), `createFlow`, `createFlowFromTemplate`, `updateFlow` (enable/disable), `deleteFlow` |
| `sales` | `getSalesRoom(companyId)` (orders, suppliers, clients) | `createOrder` (SO-/PO-####; optional `workflowId` → approval run), `updateOrder`, `setOrderStatus` (pending starts the run; approved only after the run completes), `createSupplier` |
| `events` | — (`listActivity` in `service.ts`) | `emitEvent()` is called by the other services (not an action). Brief events: `brief.received` (client sent it; logged by a DB trigger), `brief.acknowledged`, `brief.clarification_requested`, `brief.reopened` (team status changes). |
| `agents` | `listAgents` | `createAgent`, `setAgentStatus`, `queueTask`, `completeTask` |
| `academy` | `getMyProgress` | `setLessonDone` |
| `profitability` | — (read through `getMarketingRoom`) | `saveProfitabilitySettings` (owner), `createMeeting`, `createInvoice`, `markInvoicePaid`, `createFreelancerPayment`, `deleteFreelancerPayment`; the client's package is saved with `updatePortalClient`; tasks take `clientId`/`taskType`/`trackedMinutes`, ideas take `taskId` |
| `leave` | `getLeaveData(companyId)` (policy, own requests, managed employees' requests and allowances since last year) | `requestLeave`, `cancelLeave` (own), `decideLeave` (`leaves.manage` for the employee's department; not your own unless owner), `setLeaveAllowance` (null = default), `saveLeaveSettings` (all-departments `leaves.manage`). Rules in `calc.ts`, shared with the screen. |
| `hours` | `getWorkHoursData(companyId, month?)` (working day, own sessions, followed employees' sessions and approved leave) | `clockIn`, `clockOut`, `addWorkSession` (yourself, or followed employees with `hours.manage`), `deleteWorkSession` (own hand entries, or followed employees'), `saveWorkSettings` (all-departments `hours.manage`). Rules in `calc.ts`. |
| `departments` | `getDepartmentsData(companyId)` (closed rooms come with the company context) | `setRoom` (on / off, manager; `company.settings`). Departments: hq `createDepartment` / `updateDepartment` (`active`, `managerId`) / `deleteDepartment` (`departments.manage`). |
| `recruitment` | `getRecruitmentData(companyId)` (jobs and candidates the caller may see) | `createJob`, `updateJob`, `deleteJob`, `addCandidate` (recruiters; others refer to an open job), `updateCandidate`, `moveCandidate` (`canMove` in `pipeline.ts`), `scheduleInterview` (writes the `meetings` item, kind interview), `hireCandidate` (optional `inviteMember`; closes a filled job), `deleteCandidate` |
| `clients` | `getClientPortalData(companyId)` (clients with owner and contact, portal users, upcoming meetings; codes only for `clients.manage`) | `createPortalClient`, `updatePortalClient` (owner: room, department or visitor), `deletePortalClient` (meetings kept), `bookClientMeeting`, `regenerateInviteCode`. The only writer of `clients` (budget and contract included); `listClients` and `getMyClients` read it for marketing, sales and the portal |
| `documents` | — | — (static tool; `tool.ts` holds its URL) |
| `analytics` | `getAnalyticsData(companyId, month?)` (departments from `analytics.departments`, people from `analytics.members`, both decided on the server; private rows via `private.analytics_minutes/_leave/_waiting_approvals`) | — (read-only) |
| `approvals` | — (read through `getMeetingsRoom`) | `requestApproval`, `decideApproval` (the approver, once), `cancelApproval` (the requester) |
| `files` | — | `uploadAttachment` (through the server), `createUploadTarget` + client `uploadFile()` (direct signed upload, any size up to 10 MB), `getAttachmentUrl`, `deleteAttachment`; server `signedUrls()` |
| `permissions` | `getPermissionsOverview` (owner), `getRoomAccess(slug)` (from the company context; room guards) | `createRole`, `renameRole`, `deleteRole`, `setRolePermissions`, `assignRole`, `setMemberOverrides` (all owner only) |
