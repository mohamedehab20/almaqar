# 05 — Decisions

Short records of choices made on purpose. Newest first. When you reverse one, add a new entry that points back to it rather than deleting it.

Format: **Decision** — why — alternatives considered.

### 2026-12-30 — The client's approval goes through database functions, under «briefs»
Portal users get no policy on `marketing_ideas`, because its rows hold ratings, lab results and other clients' work. Three `SECURITY DEFINER` functions return and change only what the client may. Deliveries belong to the `briefs` part, since they are the result of a request. Alternative: a separate portal part; it needs a new switch for every client and can be added later.

### 2026-12-29 — Sign-up asks only for what is saved
The business type and size were required and then dropped, because `companies` has no columns for them. They were removed from the form. Alternative: add the columns (a migration) and use them, once a feature needs them.

### 2026-12-29 — A workflow step can change hands while a run is open
Only the assignee is looked up when someone acts, so a new person can carry on. It is also the only way to remove an employee who holds a step. Adding, removing or reordering steps still waits, because runs remember their step by position. This replaces part of the 2026-12-24 rule.

### 2026-12-29 — The proxy lets signed-out Server Actions through
A redirect hid the reason from the screen. Every action goes through `withUser`, which answers `unauthorized`, and RLS stays behind it; pages are still protected by the proxy and the company layout. So every new action that touches company data must use `withUser`.

### 2026-12-25 — A failed read of the office design stops editing
The designer saves on its own, so opening the sample after a failed read would replace the real design. Any failure except "file not found" is a load error with editing off. A damaged `layout.json` therefore has to be restored or deleted in Storage by hand. Alternative: open the sample and save only after a click; rejected, because one click would still lose the design.

### 2026-12-24 — PDF-OS is a static app in an iframe, and a page of HR
It ships as a finished, minified app (`app.js` + WebAssembly engines), so it is copied into `public/tools/pdf-os` and shown in an iframe instead of being rewritten as React. The proxy skips `/tools/`, otherwise locale routing would catch its `.wasm`, `.mjs` and `.json` files. It uses `partOf: "hr"` instead of its own `documents.view` permission, which would need a migration (`private.permission_keys()`). Give it its own permission when documents are stored on the server. Keep `licences.txt` with the tool.

### 2026-12-24 — ESLint skips `public/tools/**`
The tools under `public/tools/` (the PDF-OS editor) are ready-made, minified third-party files served as they are. Linting them gave 33 false errors on `npx eslint .`. Our own code in `src` and `tests` is still linted in full.

### 2026-12-24 — A cancelled order is final
`ORDER_TRANSITIONS` gives cancelled (and fulfilled) no way out. A run that is rejected at its first step cancels its order, so the order cannot be sent back for approval: the requester creates a new order. Why: a cancelled order may have a run that is still waiting or already finished, and reopening the order would mix it up with that outcome. The screen never offered "resubmit" either.
- **Alternative: cancelled → pending, starting a new run** (`startApproval` already does this when the old run is closed). Add `"pending"` to `cancelled` in the table if the product owner wants it.

### 2026-12-24 — The free plan's 5 employees are besides the owner
`usage("members")` counts members whose role is not `owner`, so a free company holds the owner + 5. Why: the pricing says "up to 5 employees", and the owner is not an employee. Alternative: count the owner too (remove the `ne(members.role, "owner")` filter).

### 2026-12-24 — Campaign spend is spread evenly over its days
A month gets `spent × (campaign days in the month ÷ campaign days)`. Why: the app stores one total per campaign, not spend per day, and an even spread is the only split that keeps the months adding up to the total. A campaign without both dates counts whole in every month it shows in.

### 2026-12-24 — Analytics count finished days only
Today is not over, so it is not expected yet: expected hours, due work and logged hours end at the end of yesterday (the company's day). A past month counts whole; the current month on its 1st has no finished day and shows nothing expected.

### 2026-12-24 — Refuse what would lose data, instead of changing the database
Deleting a client with money, changing or deleting a workflow that a run waits on, and removing a member who holds a step are refused with `conflict` and a message that says what to do instead.
- **Rejected for now: migrations.** These would be `restrict` on the invoice foreign keys, and runs that keep a copy of their workflow's steps. Both change the production database, which needs the product owner's approval. The service checks give the same protection today, and the migrations can come later without changing the screens.
- **Retitling steps stays allowed** during a run: it changes no one's turn.

### 2026-12-24 — Closed rooms and partial denies are enforced in `hasPermission`, in TypeScript
One query checks the permission, the room's switch, and (for a company-wide action) any partial deny. Every service already calls `hasPermission` / `requirePermission`, so one change covers them all.
- **Rejected for now: changing `private.has_permission` in SQL.** It would also cover RLS, but it is a production migration and needs approval. Can move there later, with the same rules.
- **Which room an action follows** is `roomOfPermission`. A permission used by more than one room follows none (`operations.view` also opens meetings).
- **Leave in turn with an advisory lock, not a constraint:** an exclusion constraint on dates would need a migration, and it could not check the balance anyway.

### 2026-12-24 — "Today" is the company's day
Every "today" (leave, overdue, invoices, the profit report) is the date in the company's time zone (`localParts`, and `useToday()` on screens). That is the same zone the hours page and every date on screen already use.

### 2026-12-22 — Our own small Dialog, not a UI library
Ten dialogs each built the same wrapper, and the accessibility rules drifted between them: one stole focus on every render, and the candidate panel had no Esc. Now one `<Dialog>` of about 60 lines holds those rules.
- **Rejected: Radix / Headless UI.** A new dependency, and a styling layer next to Tailwind, for what the app uses today (no nested dialogs, no portals needed).
- **Revisit when** a dialog needs focus trapping inside it or must open above another dialog.

### 2026-12-22 — Tabs are URLs, not pages kept mounted
Each tab holds a URL of the company. Switching navigates to it, and navigating inside a tab moves that tab (`follow`).
- **Rejected: keep every tab's page mounted and hidden.** The App Router renders only the current route. Keeping pages alive would mean rendering the rooms outside the router, with their own data loading.
- **Like a browser:** a plain click changes the current tab. Ctrl+T / Ctrl+W are left to the real browser, so the shortcut is Alt + number.
- **Kept in localStorage per company** (a per-viewer convenience). Without storage, the strip starts with one tab.

### 2026-12-02 — The plan editor: state in one component, rules in pure files, panels as components
The editor keeps its state in `FloorPlan`. The panels get what they show and the actions they call as props. The rules (`layout-model.ts`, `walls.ts`) are pure functions, so they can be tested without a browser.
- **Rejected: a context or a store for the editor's state.** The panels are one level deep, so props are enough, and a store would hide where a change comes from.
- **Kept in the editor:** the pointer handlers. They read and set the gesture, the selection and the tool together, and splitting them would pass most of the state twice.

### 2026-12-02 — The demo's answers live in demo.ts and are tested against the server
`useActionRunner` made the demo answer in the server's shape (TypeScript), but not with the server's rules. Each answer was an object built in the screen, and two had drifted (a run's first step, order numbers). Now each module's `demo.ts` answers, the shared rules are functions both sides call, and `demo-parity.test.ts` compares the two on PGlite.
- **Rejected: run the real services in the browser on PGlite.** It is the most faithful, but it ships Postgres (several MB) to every visitor of the demo.
- **Kept in SQL:** counters and increments (`queue + 1`, order numbers) stay atomic in the database. The demo copies them, and the parity test checks the copy.

### 2026-12-02 — One list of rooms, and the sidebar fails closed
Rooms were defined in five places, and the sidebar showed any room it found no rule for. Now `ROOMS` in `src/lib/rooms.ts` is the only definition, and a room with a page and no rule is hidden.
- **Icons stay out of `rooms.ts`.** The proxy imports `rooms.ts`, and it should not pull in an icon library. They live in `room-icons.ts` as a `Record` over every room key, so a missing icon is a type error.
- **Rejected: rooms in the database.** Rooms are code (pages), not company data. What a company can change, turning a room off, already lives in `company_rooms`.

### 2026-12-02 — One module writes each table
The `clients` table had two writers, `marketing` and `clients`, with different rules. Now only `clients` inserts and updates it. Other modules read it through `clients/service` or join it in a read.
- **Rejected: keep both and share a validation function.** Two entry points stay, and the next field added to one is forgotten in the other.
- **Rule:** before adding an insert or update on a table, check which module owns it (`grep "insert(<table>)"`). Call that module's function instead of writing your own.

### 2026-11-29 — The demo is an adapter behind each action, not a branch in the screen
Screens describe each action once for `useActionRunner`. Its `demo` part is the demo's backend: it answers in the server's shape, which TypeScript checks.
- **Rejected: a seeded demo company in the database.** It is more faithful, but it needs a production migration and a reset job.
- **Rejected: a separate demo copy of each Server Action.** It is more files, and it still drifts from the real ones.
- **Rules:**
  - A rule the server applies goes in `check` (or in shared `calc.ts`), so the demo refuses the same things.
  - The demo never reloads the page, because the page data would replace its changes.

### 2026-11-29 — Architecture review: the order of the fixes
A review ranked the structural problems. They are fixed in this order, one commit each:
1. **Types out of the demo data.** A backend that imports from demo files breaks the day the demo is removed.
2. **One transaction per page.** Every query opened its own transaction, about 11 for the marketing page, on a pool of 10.
3. **Company core out of `hq`.**
4. **One code path for the demo and real companies.**

The adapter route was chosen over a seeded demo company in the database, because seeding needs a production migration and that waits for the product owner's approval.

Changes that need a production database migration are prepared but not applied: the Storage policies for the office designer and an events outbox.

### 2026-11-29 — Repeated UI code goes in `src/lib/hooks.ts`; small math in `src/lib/utils.ts`
- **New screens** use `useNotice`, `useServerState`, `useEscape` and `useDateFormat` instead of copying them.
- **`round` stays a local name** in each module, because the default number of decimals differs (1 in marketing, 2 in profitability). The formula itself is shared as `roundTo`.
- **Not merged:**
  - The schedule's sync, which depends on `companyId` and starts from demo data.
  - The side menu's Escape, which also locks scrolling.
  - The office designer's own `i18n.ts`, which came with the port from My Company. Moving it to `next-intl` is a separate task.

### 2026-11-29 — Wired screens keep the demo on sample data, and change on screen before the server answers only where safe
- **Signed in:** each screen calls its action, and shows the server's version when it comes back.
- **Idea ratings and stage moves** show right away. If saving fails, the page reloads the saved ideas, so an unsaved change never stays on screen.
- **Orders, agents and new ideas** appear only after the server has saved them, because the server assigns the id and number.
- **Demo:** changes stay in the browser, and the demo briefs are still shared between tabs through `briefs-store.ts`.
- **Sales and Al Jarab** are wired but stay "coming soon". Opening them is the product owner's call.

### 2026-11-26 — Code audit cleanup, in three steps
Order: (1) delete what nothing uses, (2) wire the screens to the backends that were finished but never called, (3) move repeated UI code into shared hooks. Deleting the unwired backends was the alternative to step 2; it was rejected because they are tested and the screens were waiting for them.

### 2026-11-19 — Furniture finish: SVG lighting baked into bitmaps for the plan
- The look of a photo comes from SVG filters in each drawing: diffuse and specular light on a height map from the outline and tones, plus a noise texture. There are no image files to maintain, and colors and sizes stay data.
- Chrome renders these filters black when the image is drawn with a negative scale (a 180° turn or a mirror). So the plan uses a bitmap of each drawing, painted once in the browser (`data/raster.ts`).
- Upright icons (catalog, library) keep the live SVG.
- Photographed pieces (`imageUrl`) are used as they are.

### 2026-11-19 — The office design replaces the main hall
At the product owner's request, the company home is only the office designer. The live hall UI was removed. Its server side (presence status, hall data) stays, so a live view can come back later without backend work.

### 2026-11-19 — The office designer lives in the main hall and keeps its design in Storage, not in new tables
- **One host:** My Company was moved in as the module `src/modules/office-designer` rather than kept as a second app. It opens from a view switch in the main hall, because the hall is where the office lives.
- **Storage instead of a migration:** the plan and the uploaded furniture are JSON and image files in the existing private `attachments` bucket under `<company_id>/office/` (`layout.json`, `items.json`, `furniture/<id>.<ext>`). This needs no database migration and reuses the bucket's company-folder rule.
- **Access:** the server checks membership (view) or `company.settings` (change), then uses the secret key, the same way as the files module. Image links are signed for 12 hours.
- **Styles:** the designer keeps its own CSS, scoped under `.mc-root`, so it never affects the rest of the app.
- **Without the storage key:** the designer still works and saves in the browser, and says so. It moves to the server as soon as `SUPABASE_SECRET_KEY` is set.

### 2026-10-27 — One portal for everyone outside the company
- Clients, meeting visitors, operation followers (suppliers, contractors) and job candidates all enter through the visitor login with a code made in «بوابة العملاء». It is a room of its own (`clients.view`), no longer part of HR.
- The company creates each one by hand and links them (an operation, a candidate). Creating them automatically from Recruitment or Operations can come later.
- Candidates see only the job, their stage and the interview time; operation followers only the code, status and step titles. Notes, ratings and reasons stay inside.

### 2026-10-27 — Portal access per client, set by the company; no online payment yet
- The company chooses per client what the portal shows (requests, invoices, meetings, files), with defaults by kind. A list on the client row keeps it simple; the database checks it, so a hidden part cannot be reached by calling the data directly.
- Portal users read invoices and meetings through two narrow readers (own client, a few columns), not table policies, so company-only columns stay private and no second permissive policy is added.
- Invoices are view-only for the client and marked paid by the company. An online payment provider (Paymob was suggested) can be added later on top of the same invoices.

### 2026-10-21 — The demo is for guests only
- Anyone signed in works on the database: their company, their client, or creating a company. The in-browser demo opens only for people who are not signed in (the guest button).

### 2026-10-21 — A real company never sees demo data; times follow the company's clock
- **Same screens, two sources:** every room's page loads real data for a signed-in company and the sample data for `/c/demo`. The screens take a `companyId` (null = demo) and save through the actions only for a real company.
- **Starting office:** a new company has no floor plan, so the main hall builds one from its departments (up to four sections) instead of showing an empty floor or the demo office. A saved plan always wins.
- **Company time zone for display:** dates and times are formatted in the work-settings time zone on both server and browser. This removes hydration errors and gives everyone the same clock. The schedule is stored in UTC and edited in local "yyyy-mm-ddThh:mm".
- **Templates start with the person who adds them:** a workflow template's sample assignees do not exist in a real company, so every step is given to the person who adds it.

### 2026-10-19 — Analytics: departments are the teams; live data first; no single score
- **No team table:** the PDF's teams are Al Maqr's departments. A manager over several departments is a role scoped to those departments, not a new managerships table.
- **Release 1 reads live data** (tasks, hours, leave, approvals, runs) inside the normal module pattern. Imports, jobs and reports wait for release 2 (owner's choice).
- **Two scoped keys:** `analytics.departments` (totals) and `analytics.members` (people), so a head can see department figures without individual records.
- **Fairness:** each dimension is shown on its own with its sample; under 5 items shows «بيانات غير كافية»; no labels on people.

### 2026-10-15 — Real testing happens in kira glass, not in a database "demo"
- A database company with the slug `demo` hid the public mock demo for its owner and mixed seeded rows with real tests. It was removed; `/c/demo` is only the mock demo, and real checks use `kira-glass-7c2n`.

### 2026-10-15 — Approvals are person to person; files upload straight to storage
- **Not the Automation room's approval workflows:** those are fixed multi-step paths for operations. «الاعتماد» is a quick one-to-one request («approve this for me»), so it has its own small table.
- **Privacy:** only the requester, the approver and the owner see a request.
- **Direct uploads:** Vercel limits a request to about 4.5 MB, so a 10 MB photo cannot go through a Server Action. The server checks access, then gives the browser a one-time signed upload link for a path it chose. `uploadAttachment` stays for small files.
- **Storage key:** uploads and file links need `SUPABASE_SECRET_KEY` (Clerk users are unknown to Supabase Storage, so the server talks to it). It must be added on Vercel; until then the screens say storage is off.

### 2026-10-15 — Clients belong to a room, a department, or nobody (visitor); HR is always on
- **One owner per client:** an HQ room or a company department, never both (a database check); a visitor (`kind = visitor`) belongs to nobody and the server refuses one with an owner. Existing clients came from Marketing, so the migration set them to the Marketing room.
- **Same table:** visitors are rows of `clients` too, so they get a portal code and their meetings use `meetings.client_id` like any client.
- **The visitor side of the portal** (`/client-portal`) still shows the marketing demo; showing each client what belongs to their owner (meetings for a visitor, orders for a sales client, …) is the next step.
- **HR is locked on:** «إدارة الأقسام» lives inside HR, so turning HR off left the owner with no way back (it happened on the demo company). Rooms can carry `locked` in `rooms.ts`.

### 2026-10-15 — Recruitment: private candidates, referrals for everyone, interviews in the Schedule
- **Privacy:** candidates are personal data, so only `recruitment.manage` reads them. Other members see open jobs and the people they referred, nothing else (RLS).
- **Referrals:** any member may refer someone to an open job. It is saved as source «ترشيح», first stage, with them as the referrer; RLS refuses anything else from a non-recruiter.
- **Stages:** one step at a time (forward or back), reject from any active stage, hire only from an offer. This keeps the pipeline honest without blocking quick moves.
- **Interviews** are written straight into `meetings` (kind interview) by the recruitment service, so a recruiter does not also need Operations permissions; moving the interview updates the same item.
- **Hiring** can add the person to the team through `inviteMember` (so `members.invite` and the plan limit still apply). A job closes by itself once its openings are filled.
- **CVs** are a link for now; uploading files to storage can follow.

### 2026-10-15 — Rooms on / off per company; department and room managers are labels for now
**Chosen by the product owner:** one page with both the HQ rooms and the company departments.

- **Turning a room off** hides it from the sidebar for everyone, owner included, and its pages show «القسم ده مقفول». It is a company choice on top of permissions: the services still check permissions, and do not check the room switch. Blocking every action of a closed room on the server can come later if needed.
- **Rooms permission:** `company.settings`, because it changes the HQ for the whole company. **Departments:** `departments.manage`.
- **Managers** (of a room or a department) are recorded and shown, but grant nothing by themselves; access still comes from roles and exceptions. They are ready to drive approvals (for example leave going to the department manager) later.
- **Stop vs delete:** stopping keeps the people in the department and hides it for new employees; deleting leaves its people without a department.
- **RLS tightened:** `departments` were writable by any member since 0001 (the services checked the permission). Now only `departments.manage` writes them.

### 2026-10-15 — Working hours: sessions, a company time zone, today never counts as short
- **Data:** a session per stretch of work (`work_sessions`), from the clock-in button or typed by hand. A daily-total table would lose the in / out times needed for lateness.
- **Time zone:** each company sets one; days and lateness are read in it (`zonedToUtc` / `localParts`, daylight saving included). The server's UTC date would put late-evening work on the wrong day.
- **Expected hours** count working days until yesterday, minus approved leave. Counting today would show everyone "short" until they leave.
- **Hand entries:** allowed for yourself (forgotten clock-in, work outside the office), always marked «يدوي» with an optional note, and visible to the manager. Employees cannot remove timer records. A stricter flow (hand entries waiting for approval) can come later if needed.
- **Weekend:** shared with the leave policy, so the two pages never disagree.
- **Alternative considered:** reusing `leaves.manage` for hours. A separate `hours.manage` was kept, so a company can let someone follow attendance without approving leave.

### 2026-10-15 — Leave: working days, reserved pending days, a fixed list of types
- **Days counted:** working days only, skipping the company's weekend (Friday and Saturday by default). The server counts them when the request is made; public holidays are not subtracted yet.
- **Balance:** allowance − approved − pending. Pending days are reserved, so two requests cannot spend the same days; approval checks again (the allowance may have been lowered).
- **Types:** a fixed list (annual, casual, sick, unpaid), with company-wide yearly days and a per-employee figure per year. Casual leave has its own balance here; Egyptian law counts it inside annual leave, which a company can mirror by lowering the annual days. Custom types can come later.
- **Who decides:** `leaves.manage`, scoped by the employee's department, so a department head approves only their team. Nobody decides their own request except the owner. The policy needs an all-departments grant.
- **Alternative considered:** a separate approvals flow through the Automation room. It was left out for now, because leave needs balances and overlap checks that a generic approval run does not have.

### 2026-10-14 — Auth forms: our skeleton until Clerk draws, not until Clerk loads
Clerk loads in three steps after hydration (`clerk.browser.js`, then `/v1/environment` + `/v1/client`, then the sign-in UI chunks). `ClerkLoaded` fires after the second step, so it is not enough to know the form is visible.

- **The rule:** the skeleton stays until an input or button exists inside Clerk's box.
- **Faster later:** a production Clerk instance on our own domain would be quicker than the `*.clerk.accounts.dev` development instance.

### 2026-10-13 — Guest mode only from the guest button; links always ask to sign in
**Chosen by the product owner,** to protect company data when a link is shared or moved between browsers.

- **The check runs in the proxy:** no Clerk session and no guest cookie → `/login?next=`.
- **`next` is accepted only for company paths** (`safeNext` in `src/lib/guest.ts`), so it cannot send anyone to another site.
- **Updates** «Continue as a guest»: the demo is no longer open to a bare link.

### 2026-10-13 — Client profitability on minimal tables, computed on the server
**Chosen by the product owner:** minimal tables, not full Calendar/Invoices/Freelancers modules.

- **What existed:**
  - Clients, tasks, and the approval portal (`marketing_ideas.delivery`).
  - There was no calendar, no invoices, no freelancers and no cost settings.
- **Added, the least needed:**
  - **Columns:** `clients.package_deliverables` / `package_revisions_per_post`, and `tasks.client_id` / `task_type` / `tracked_minutes` / `revisions`. `marketing_ideas.task_id` links content to its production task, so a client's change request in the portal adds one revision to that task.
  - **Tables:** `meetings`, `invoices` (income per `period` month, plus due/paid dates), `freelancer_payments` and `profitability_settings`.
  - **No screens yet** for meetings, invoices or freelancers; there are actions only.
- **Formulas:** one pure module, `src/modules/profitability/calc.ts`. Both the real service and the demo use it, on the server. The UI only filters and sorts.
- **Income = invoices of the month.** `clients.monthly_budget` is the client's ad budget, not the agency's fee.
- **Main cause of a red month** = the biggest number of hours beyond the contract:
  - extra revisions,
  - pieces above the package,
  - meetings above 20 % of the client's hours.
  - If none of these, the price is too low.
- **Money tables** (`invoices`, `freelancer_payments`) are readable only with `profitability.view`, also through RLS. Cost settings are written by the owner only.
- **Currency of this screen: EGP (ج.م).** The rest of the marketing room still shows ر.س from Phase 0.

Alternatives: build the full modules first (much larger), or compute in the browser on demo data (rejected: the owner asked for server-side calculation).

### 2026-10-13 — Sales and Al Jarab closed as "coming soon"
**Chosen by the product owner.**

- **Closed in two places:** the sidebar and the URL.
- **Nothing deleted:** code, data and backend stay, so reopening them means restoring the two `href`s in `app-sidebar.tsx` and removing `COMING_SOON_ROOM` in `src/proxy.ts` and the two redirect layouts.
- **Alternative:** deleting the rooms, rejected because the work is done and only the launch is postponed.

### 2026-10-13 — Permissions: owner-defined roles + per-member exceptions, scoped by department
**Chosen by the product owner.**

- **Roles:** the owner defines roles and their permissions. Every company has two built-in roles that cannot be deleted: «مدير» and «موظف» (`roles.system_key`).
- **Exceptions:** per member, grant or deny any permission.
- **Department scopes:** some permissions can be limited to departments.
- **The rule, in the database** (`private.has_permission`):
  1. The owner → yes.
  2. A deny exception → no.
  3. A grant exception → yes.
  4. A permission from the member's role → yes.
  5. Otherwise → no.
- **What the scope applies to:** the member the action is about. That is the target member, the task's assignee, the note's author or the order's creator.
- **Owner-only:** managing permissions, and choosing a member's role. These can never be granted, so nobody can raise their own access.
- **A room without its `.view` permission is closed:** hidden in the sidebar, a blocked page, and the server refuses the actions.
- **Reads stay with RLS (company members).** The permission checks are on actions.
- **`members.role` stays** only to mark the owner. `admin`/`employee` no longer decide anything; `role_id` does.

Alternatives: fixed roles only (no custom roles), or per-member toggles without roles. Both were rejected as too rigid or too much work for the owner.

### 2026-10-13 — Clerk for accounts and sign-in; Supabase only for data
**Chosen by the product owner.** This reverses the Supabase Auth decision.

- **Clerk** owns accounts, sign-in/up, verification, password reset and sign-out.
- **The database** still enforces everything with RLS. `withUser()` sets the JWT claims from Clerk (`sub`, `email`), and the rules read `private.uid()` (text, Clerk ids are not uuids). `user_id` columns are text (migration 0013).
- **Supabase Storage and Realtime** do not know Clerk users. File access is checked on the server and done with the secret key. Realtime would need Clerk as a Supabase third-party auth provider.
- **Dropped:** the company code at sign-in. People sign in with their account, and after-sign-in opens their company.

Alternatives: keep Supabase Auth (the earlier recommendation), or use Clerk + Supabase third-party auth for everything.

### 2026-10-13 — Never fake success in auth forms
When the server has no Supabase keys, the forms report it. They do not open the demo instead. Why: the silent fallback made a real sign-up look successful while nothing was saved. This reverses the earlier "keep the demo reachable" fallback. The demo is still open at `/c/demo` and from the landing page.

### 2026-10-13 — Employees join by email + company code; no separate employee IDs
- **Joining:** an owner or admin adds the employee's email (HR → Employees). The employee activates at `/join` with that email and a password.
- **Signing in:** from then on, company code + email + password.

Why: it reuses Supabase Auth and the `claim_invites` link. There is nothing extra to store or reset.

The old "email or employee code" field now accepts email only.

### 2026-10-13 — Signed out, only the demo company is public
A signed-out visitor who opens any other `/c/<slug>` is redirected to `/login`, not shown a 404. Why: a 404 would reveal which company slugs exist.

### 2026-10-12 — An order's approval is decided by its workflow run, not by hand
When an order has a workflow, only the run can approve it: completed → approved, closed → cancelled. Cancelling by hand is still allowed.

Why: the approval trail lives in the run's history, and a manual approve would skip it.

Alternative: allow admins to override. Not needed yet.

### 2026-10-12 — Privileged RPCs live in `private`; `public` only has SECURITY INVOKER wrappers
Why: anything in `public` is an API endpoint, and Supabase's advisor flags `SECURITY DEFINER` there. The wrapper can only run the private body if the caller was granted EXECUTE on it. Grants are explicit, function by function.

Alternative: keep the definer functions in `public` and accept the warnings.

### 2026-10-12 — Backend in TypeScript inside Next.js; Python only for a future AI-agents service
Why:
- Supabase already provides auth, realtime, storage and tenant isolation (RLS).
- The frontend types are reused as-is, so nothing is defined twice.
- There is one deploy (Vercel) and no CORS or token forwarding.

Alternative: a separate FastAPI backend. It would duplicate every type and need its own hosting. Python is kept for the agent runtime (الجراب), which reads tasks from `agent.task_queued` events.

### 2026-10-12 — Queries go through Drizzle inside a transaction that runs as the user (`withUser`), not supabase-js
Why: typed camelCase queries over the same schema as the migrations, while RLS still applies (`SET LOCAL ROLE authenticated` plus the JWT claims). supabase-js is used only for auth, RPC during sign-in, and storage.

Alternative: supabase-js everywhere, which means generated types and snake_case rows.

**Rule:** `db()` bypasses RLS and is never used for user requests.

### 2026-10-12 — Service functions take `(ctx, input)` and import nothing from Next.js
Why: the same code runs in Server Actions and in tests on PGlite.

`queries.ts` and `actions.ts` are one-line wrappers around the services.

### 2026-10-12 — Authorization in the database first
- RLS checks membership.
- `private.*` SECURITY DEFINER helpers live outside the API schema.
- A trigger stops non-admins from changing member details other than presence.

Services add the business rules: owner/admin-only actions, step assignee, plan limits.

### 2026-10-12 — Document numbers (SO-/PO-/OP-####) come from database triggers
They are per company, start at 1001, and cannot be edited. Why: safe under concurrent inserts.

Alternative: count in the app, which races.

### 2026-10-12 — Sign-up creates the company after email confirmation
The company details wait on the auth user (`pending_company`), and `finishSignIn()` creates the company on the first session.

Invited members are rows with an `email` and no `user_id`. They are linked on sign-in (`claim_invites`).

### 2026-10-12 — Visitor OTP supports email and SMS
Email works with no extra setup. SMS needs an SMS provider in Supabase; the code does not change. Chosen by the product owner.

### 2026-10-12 — Company data keeps bilingual `{ ar, en }` jsonb fields
Why: it matches the frontend contracts, so wiring the screens is a swap.

Text typed by users is stored in both keys until per-language editing exists.

### 2026-10-12 — Documentation lives in `development-almaqar/` and is updated with every milestone
Why: anyone joining should understand the project without reading the whole Git history or chat logs.

### 2026-10-12 — Premium-gated features open an upsell, not an error
«إضافة طبقة أخرى» (HQ editor) shows a Premium dialog linking to `/pricing`. Reuse this pattern for other paid features.

### 2026-10-12 — Prices in EGP: Premium 300/month, 30% off yearly (210/month)
Set by the product owner. Constants `PREMIUM_MONTHLY` and `PREMIUM_YEARLY_PER_MONTH` in `src/components/marketing/pricing-plans.tsx`; currency strings in `pricing` messages. Free plan: up to 5 employees.

### 2026-10-12 — Explore menu is a side drawer portaled to `<body>`
Why: the marketing header uses `backdrop-filter` (`glass`), which traps `position: fixed` children. Alternative: drop the glass effect.

### 2026-10-12 — Main hall status chips live in a fixed strip, not floating over the plan
Why: floating chips over a zoomable/scrollable plan looked like they were moving.

### Phase 0 — Frontend first, on mock data
Build and approve every screen before any backend. All forms skip validation (`noValidate`) and navigate straight to the next screen. Each module has its own `mock.ts`, and `TODO(backend)` comments mark every place real data is needed.

### Phase 0 — Planned backend: Supabase + Drizzle (not Firebase)
Why: the data is relational (company ↔ departments ↔ members ↔ workflows ↔ orders); Row Level Security on `company_id` gives tenant isolation in the database. Alternative: Firebase, as the product doc suggested. Deferred until the frontend is approved. An event-table migration was drafted and then cancelled by the product owner.

### Phase 0 — Arabic-first i18n with next-intl, `localePrefix: "as-needed"`, no locale detection
Arabic at `/`, English at `/en`. Browser language never switches the site to English.

### Phase 0 — Feature modules under `src/modules/<feature>`
Pages stay thin; each feature owns its types, mock data and components. Shared demo company data stays in `src/modules/hq/mock.ts`.

### Phase 0 — Cross-page shared state via localStorage + `useSyncExternalStore`
For briefs between the marketing room and the client portal, until a realtime backend exists. The hook API (`useBriefs`, `updateBriefs`) is meant to survive the switch to an API.

### Phase 0 — Approval workflow rules
Approve → next step; reject → previous step (closes the run at the first step); request changes → back to the first step's owner. Implemented in `applyRunAction` (`src/modules/automation/workflows.ts`).

### Phase 0 — Employees are always shown with role and department
In pickers (workflow builder, notes), to tell apart employees with similar names (`memberLabel`, `memberRole`).
