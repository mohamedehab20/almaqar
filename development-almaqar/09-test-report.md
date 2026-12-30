# 09 — Full test report

A complete check of the frontend, the backend and the live Supabase database. Newest run first. Re-run it after any change that touches more than one layer, and add a new section here.

## 2026-12-30 — Client approval in the portal (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint src tests`, `npm run build` | Pass. |
| `npm run test:db` | 156 of 156 pass, 2 of them new: the whole answer path with its refusals, and the portal on a database without migration 0042. |
| Browser, demo portal (ar at 390px, en at 1366px) | Approve and ask for changes both work; no console errors, no sideways overflow. |
| Live Supabase | **Not reachable.** The host of project `rosifnxvdpwkvpqzguzj` does not resolve and the pooler answers "tenant/user not found": the project is paused or deleted. Migration 0042 is not applied. |

## 2026-12-30 — Integration review fixes (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint src tests`, `npm run build` | Pass. |
| `npm run test:db` | 154 of 154 pass, 7 of them new (`tests/db/integration.test.ts`). |
| Expired session | A signed-out Server Action `POST` to `/c/demo/marketing` answers `{ ok: false, error: "unauthorized" }`; opening the page still redirects to `/login`. |
| Browser crawl of the demo (Edge, every button) | 15 pages, no page errors and no failed app requests. `/en/c/demo/automation` was stopped with 21 of 102 controls left. The hydration message on `/c/demo` comes from the crawler's own attributes; a plain visit has none. |
| Phone width (390px) | 18 pages, no sideways overflow, the sign-in pages included. |
| **Not checked** | Anything that needs a real signed-in account: uploads to live Storage, the hiring email, after-sign-in failures, the portal of a real client. They are covered by types and database tests only. |

## 2026-12-25 — Logic review, part 2 (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint src tests` | Pass. |
| `npm run test:db` | 147 of 147 pass, 7 of them new. The four new cases in `qa-guards.test.ts` and the extended `permissions-agree.test.ts` fail on the code before the fixes. |
| Office design reads | Checked with the real Storage client and made-up server answers (missing file, missing bucket, 403, 500, network down, cut-off file). **Not checked against live Storage.** |
| Browser | Not run. The screen changes (resubmit button, department hint, budget bar, portal meetings) are covered by types and lint only. |

## 2026-12-24 — Logic review: order statuses, plan usage, analytics days, campaign spend (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit` | Pass. |
| `npx eslint` | `src/` and `tests/` pass. The errors it reports are all in `public/tools/pdf-os/` (the minified PDF-OS app from the commit before), which should be in the lint ignores. |
| `npm run test:db` | 140 of 140 pass. New: `tests/logic.test.ts` (analytics stop at yesterday, spend spread by days, chronic from the first month shown, link case) and the order-status cases in `qa-guards.test.ts`. `analytics.test.ts` now expects 1–18 Oct when today is 19 Oct, and logs the seller's hours yesterday. |
| Browser | Not needed: server and calculation rules; the schedule only changed where "today" comes from. |

## 2026-12-24 — QA fixes, part 2: closed rooms, partial denies, files, leave in turn (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint` | Pass, 0 warnings. |
| `npm run test:db` | 132 of 132 pass. New in `qa-guards.test.ts`: a room turned off closes its actions (HR and the company stay open); a deny for one department stops the leave policy while the other department still works; files follow their room (a contract without `clients.view`, `..` paths, another company, approval files only for the two people); two identical leave requests at once → one goes through. |
| Browser | Not needed: the changes are server checks, and the demo doesn't call them. |

The leave test runs on PGlite, which has one connection, so it checks the rule but not real parallel requests. On Postgres the advisory lock makes the second request wait for the first.

## 2026-12-24 — QA fixes (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint` | Pass, 0 warnings. |
| `npm run test:db` | 128 of 128 pass. New: `qa-guards.test.ts` (a client with invoices is not deleted; a step needs a member of the company; a waiting run keeps its steps and workflow; a member with a step stays), a hand entry ending in the future is refused, Back / Forward to another tab's page. |
| Browser (`/c/demo`) | Tabs: HR, then marketing in a new tab, then Back → the HR tab is active and the marketing tab stays. Client portal (ar and en): deleting the client with invoices shows «مينفعش تمسح…». Tasks and meetings load. |
| Console | No console errors. |

## 2026-12-24 — Frontend 4/5: designer text without props (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint` | Pass, 0 warnings. |
| `npm run test:db` | 123 of 123 pass. |
| Designer in the browser (ar and en) | Each part shows its text: the top bar, the draw panel and its tools, the status bar and orientation, the inspector (empty and with a piece), the context menu, the furniture library, the catalog. |
| Console | No console errors. |

## 2026-12-23 — Frontend 3/5: schedule and briefs state (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint` | Pass, 0 warnings. |
| `npm run test:db` | 123 of 123 pass. |
| Browser (`/c/demo`) | Meetings: the demo items show («اجتماع الإدارة الأسبوعي»). Marketing: the client portal lists the demo briefs. |
| Console | No console errors and no hydration warnings. |

## 2026-12-22 — Frontend 2/5: Notice and field styles (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint src` | Pass, 0 warnings. |
| `npm run test:db` | 123 of 123 pass. |
| Notices (browser, `/en/c/demo`) | The sidebar's «Accounts — coming soon» and adding an operation («“Notice test” was added to the log.») show the shared notice. |
| Fields | Work hours, leave, recruitment (add) and the client portal (add): every field is 40 px. |
| Console | No console errors. |

## 2026-12-22 — Frontend 1/5: one Dialog (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint src` | Pass, 0 warnings. |
| `npm run test:db` | 123 of 123 pass. |
| Every dialog in the browser (`/en/c/demo`) | Sales and Al Jarab were opened for the run only, then `rooms.ts` was restored unchanged. Each dialog opens, has focus inside it, and closes with Esc and with a backdrop click. The first field: `flowName`, `wfName`, `ideaTitle`, `operationName`, `orderParty`, the candidate notes, and the assign textarea. The panel itself in the client portal and «new agent», which have no fields. |
| Console | No console errors. |

## 2026-12-22 — Tabs, like a browser (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint src tests scripts` | Pass, 0 warnings. |
| `npm run test:db` | 123 of 123 pass (7 new in `tests/tabs.test.ts`). |
| Browser, `/c/demo`, ar and en at 1440 px | Middle-click and Ctrl+click open new tabs; a plain click changes only the active tab; a page inside a room (hr → hr/leave) moves its tab; Alt+2; the scroll position comes back; closing the active tab opens a neighbour; drag reorders; the tabs come back after a reload; the order follows the language direction; the last tab has no ×. |
| Narrow screen (390 px, ar) | «+» opens tabs, the strip scrolls, the page does not overflow. |
| Found and fixed on the way | The first tab's id was made from the time, so the server and the browser disagreed (a hydration error); it now has a fixed id. A drag read the dragged tab from state before it updated; it now uses a ref. |
| Console | No console errors. |

## 2026-12-02 — SOLID 4/4: office designer editor split (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint src tests scripts` | Pass, 0 warnings. |
| File sizes | No file in `office-designer/components` is over 600 lines (largest: `floor-plan-editor.tsx` 591, `shapes.tsx` 332). |
| Before / after in the browser (`/en/c/demo`, local storage cleared) | Ran the same 28-step sequence on the old editor (changes stashed) and the new one. The transcripts are identical. The sequence: 52 pieces; select; R, M, Ctrl+Z, Ctrl+Y; right-click scale to 110%; a wall (17 → 18); a room (→ 22 walls, 6 floors); the wall inspector (260 cm); a single door, Delete, undo; width 1500; zoom 72%; a turn (1117 × 1500, piece at 90°); export menu (PNG, JSON); library (71 items, «desk» → 9); the catalog. |
| Console | No console errors. |

## 2026-12-02 — SOLID 3/4: demo answers in demo.ts, parity with the server (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint src tests scripts` | Pass, 0 warnings. |
| `npm run test:db` | 116 of 116 pass (5 new in `demo-parity.test.ts`). |
| Mutation check | Putting back the old run start (step 0) and the old PO base (2000) fails the automation and sales parity tests. |
| Demo in the browser | Sales and Al Jarab were opened for the test only (`soon` removed, then restored; `rooms.ts` unchanged). Passed: sales (create PO-2044, cancel), agents (assign; a paused agent refused), marketing (new idea, to the lab, receive a brief), operations (add), automation (turn a flow off). Leave, departments, client portal, permissions and meetings render. |
| Console | No console errors. |

## 2026-12-02 — SOLID 2/4: one list of rooms (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint src tests scripts` | Pass, 0 warnings. |
| `npm run test:db` | 111 of 111 pass (5 new in `rooms-registry.test.ts`). |
| Sidebar (demo, browser) | Links the 9 open rooms (tasks → `meetings?tab=tasks`). Sales and Al Jarab show as items without a link. 17 icons. |
| Closed rooms | `/c/demo/sales` → `/c/demo`; `/en/c/demo/agents` → `/en/c/demo`. |
| «إدارة الأقسام» | Room cards with icons. Links only to the 7 open rooms. |
| Client form | The owner rooms come from the registry (no `clients`, `tasks` or `permissions`). |
| Console | No console errors. |

## 2026-12-02 — SOLID 1/4: one owner for the clients table (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint src tests scripts` | Pass, 0 warnings. |
| `npm run test:db` | 106 of 106 pass. |
| Month boundary | Before the fix, on 2026-12-01 two tests failed on the unchanged code too: `hours` (a lead sees the team's approved leave) and `analytics` (SEC-TC-02/06). Both assumed "yesterday" is in the current month. Fixed in the tests; the app was right. |
| Contract path | Another company's folder or another folder → `invalid` (now in `updatePortalClient`). |

## 2026-11-29 — Architecture 7/7: split screens, designer text (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint src tests` | Pass, 0 warnings. |
| `npm run test:db` | 106 of 106 pass. |
| Hours | The month table (30 rows), the team tab, the working-day tab and the add form work. |
| Leave | The balances render. |
| Recruitment | The pipeline renders, a candidate opens, and the jobs tab works. |
| Client portal | The rows render and the add form opens. |
| Permissions | The roles and members tabs work. |
| Office designer | Shows its text from the app messages in Arabic («رسم المسقط», «الكتالوج») and English («Catalog»). |
| Console | No console errors. |

## 2026-11-29 — Architecture 6/7: schema split, permission agreement (local)

| Check | Result |
|---|---|
| `npx drizzle-kit generate` | "No schema changes, nothing to migrate" before and after the split. |
| `npx tsc --noEmit`, `npx eslint src tests` | Pass, 0 warnings. |
| `npm run test:db` | 106 of 106 pass, including the 3 new permission tests. |
| Is the agreement test real? | A deliberate change made it fail and list the 3 differing cases. The change was then removed. |

## 2026-11-29 — Architecture 4/7: one code path (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint src tests` | Pass, 0 warnings. |
| `npm run test:db` | 103 of 103 pass. |
| Guest demo, headless Edge | Sales and Al Jarab were opened only for this test; their redirects were put back after, with no diff. |
| Sales | A new supplier and an order made PO-2044, which was then cancelled. |
| Al Jarab | A task was assigned. A paused agent was refused with «الوكيل ده متوقف…», the same rule as the server. |
| Marketing | A new idea was added. Moving to the lab took the lab count from 3 to 4. A brief was received. |
| Operations and automation | An operation was added, and a flow was turned off. |
| Other pages | Leave, departments, client portal, permissions and meetings render. |
| Console | No console errors. |

## 2026-11-29 — Architecture 3/7: `company` out of `hq` (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint src tests` | Pass, 0 warnings. |
| `npm run test:db` | 103 of 103 pass. |

## 2026-11-29 — Architecture 2/7: one transaction per page (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint src tests` | Pass. Exit codes read directly. Earlier runs read them through a pipe, but their output showed no errors. |
| `npm run test:db` | 103 of 103 pass, including the new `rooms.test.ts`. That file covers four things. **`optional()`:** after a failed read, the same transaction still runs. **Company context:** owner and employee get different rooms, and an outsider or an unknown slug gets null. **Marketing:** the owner sees profitability and its settings, an employee does not. **Sales and employees loaders:** they return the right shapes. |
| Guest demo | The main hall, marketing, meetings, employees, operations, automation, leave, client portal, permissions and analytics all return 200. The browser check (dialogs, Escape, notices) passes with no console errors. |

## 2026-11-29 — Cleanup step 3: shared hooks (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint src` | Pass. |
| `npm run test:db` | 99 of 99 pass (`profitability/calc` and `operations/schedule` now use the shared helpers). |
| Guest demo, headless Edge | Marketing «فكرة جديدة»: focus on the field, and Escape closes it. A new idea shows its message, which is gone after 4.2 s. The client portal drawer closes with Escape. Operations «عملية جديدة»: focus on the input, and Escape closes it. Leave, work hours, client portal, automation and permissions render. No console errors. |
| Seen, not changed | Some Arabic copy has Arabic-Indic digits written into the text (for example the automation demo «النهارده ٩:٤٠ ص» and the pricing page «١٤ يوم»). Formatted dates and numbers use Latin digits. |

## 2026-11-29 — Cleanup step 2: screens wired to the backend (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint src` | Pass. |
| `npm run test:db` | 99 of 99 pass. |
| Reachability from the pages | Every file in `src` is now reached by a page, except `db/seed.ts` (used by the seed script). |
| Guest demo, headless Edge | Sales and Al Jarab were opened only for this test (their redirects were put back afterwards, no diff). Sales: 6 orders; a purchase order with a new supplier typed in the dialog → PO-2044 at the top (the send buttons stay disabled until the name is typed). Al Jarab: 8 agents, the add dialog says all are added, a task was assigned. Marketing: a new idea lands in the bank; the five sections render from props. `/compass` renders for a visitor. No console errors. |
| Not run | Signed-in saving against Supabase (needs a signed-in session and `DATABASE_URL`). The actions themselves are covered by `test:db`. |

## 2026-11-26 — Cleanup step 1: dead files (local)

| Check | Result |
|---|---|
| References to the deleted files | None in `src`, `tests` or `scripts`. |
| `npx tsc --noEmit` | Pass. |

## 2026-11-19 — 40 more furniture pieces (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint .`, `npm run build` | Pass. |
| Library and catalog, headless Edge | 71 pieces in «فرش الأثاث» and 71 cards in «الكتالوج», no broken images, no console errors. Looked at every new drawing. The double vanity got its second basin, and the bathtub and fridge got more contrast. |

## 2026-11-19 — 2D drawing tools (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint .`, `npm run build` | Pass. |
| Drawing by mouse on an empty plan, headless Edge | Six shapes made: half circle (r 150, sweep −180), circle (r 60), line, rectangle, dimension (480 cm) and text («غرفة»). Selecting the half circle, setting 270° and flipping: sweep 270. Dragging the rectangle moved it by (50, 50). Turning the plan moved the arc's centre to (917, 250) and its start angle to 270°; undo put it back at (250, 200). No console errors. |
| Found and fixed | The half circle bulged to the left of the drag, not the right as the hint says. Its sweep now starts at −180. |

## 2026-11-19 — Pinned plan row, counts, upload from the catalog (local, 1366×768)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint .`, `npm run build` | Pass. |
| Pinning (mouse wheel, page scrolled 401 px) | The top bar stays at 152 px, and the size / zoom row sticks right under it (236 → 228 px). The same top-bar check also passed at 1500×900, 1280×720, 1024×768, 820×1180 and 390×844, and on production. |
| Counts | Chips: الكل 52, جلوس 23, مكاتب 5, … Items: «كرسي أبيض ×18», «كرسي مكتب ×2», «فوتيه قطيفة ×2», … |
| Upload from the catalog (guest demo) | The button opens the dialog. A PNG uploaded as 180×90 cm: 31 → 32 cards, and still 32 after a reload. Test data removed. No console errors. |

## 2026-11-19 — Furniture finish and photographed chairs (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint .`, `npm run build` | Pass. |
| Catalog, headless Edge | 31 cards, including 3 photos with no broken images. Drawn pieces show light, rounded edges and texture. |
| Found and fixed | Pieces turned 180° (office chair, laptop, chairs on the lower side of the desks) and mirrored pieces rendered **black**, a Chrome issue with SVG lighting under a negative scale. After baking bitmaps: all 52 plan pieces use bitmaps, none are black, and mirroring the armchair from the right-click menu looks right. No console errors. |

## 2026-11-19 — Designer top bar in two groups (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint .`, `npm run build` | Pass. |
| Guest demo, headless Edge | Two groups: «حفظ، تراجع، إعادة، مسح، فتح، تصدير» and «رسم المسقط، فرش الأثاث، الكتالوج». The old tabs and the side-panel switch are gone. Furniture shows 28 library items, the catalog 28 cards, and back to drawing keeps the 52 pieces. After scrolling, the bar stays at the same place. No console errors. |

## 2026-11-19 — Company home is the office design (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint .`, `npm run build` | Pass. |
| Guest demo, headless Edge (`/ar/c/demo`, `/en/c/demo`) | Tab and header title «تصميم المكتب» / "Office design". The designer shows with 12 tools. No «القاعة الرئيسية» / "Main hall" text and no hall switch on the page. The logo label reads «الرجوع لتصميم المكتب». No console errors. |

## 2026-11-19 — Office designer in the main hall (local)

| Check | Result |
|---|---|
| `npx tsc --noEmit`, `npx eslint .`, `npm run build` | Pass. |
| Guest demo, headless Edge (`/ar/c/demo`) | The switch shows «القاعة المباشرة» / «تصميم المكتب». The designer loads in Arabic (rtl) with 12 drawing tools and the sample office (52 pieces, 0 overlaps). Uploading is hidden in the demo. A drawn wall is saved (17 walls). Switching back shows the live hall. No console errors. |
| Signed-in company, design on Storage | Not run: `SUPABASE_SECRET_KEY` is empty locally and not set on Vercel, so the company falls back to saving in the browser (with a notice). Run it once the key is set: save, reload in another browser, upload an image, remove it. |

## 2026-10-28 — Portal invites (production)

| Check | Result |
|---|---|
| Fresh owner + visitor | 9/9: the card has both invite buttons; «بوابة العملاء» is in the sidebar (seen from its page; the earlier miss was the collapsed group); WhatsApp opens wa.me/201012345678 with the company, the link `/visitor-login?invite=CODE` and the code; the email button confirms and a Clerk invitation exists for the address; the link fills the code and shows the sign-in form; the visitor signs in and lands in the invited client's portal. Test data and the invitation removed. |

## 2026-10-27 — «بوابة العملاء» as its own room, four kinds

| Check | Result |
|---|---|
| Production, owner + supplier + candidate | 16/17: the old HR address forwards to `/clients`; the HR tile is gone; an operation follower (OP-1001) and a candidate were created from the form with their links and default parts; the cards say «بيتابع OP-1001» and «مرشّح: مصمم جرافيك»; the supplier sees «متابعة العملية» and «مواعيدي» only, the candidate «طلب التوظيف» (job, interview stage and time) only; no page errors. One check on the sidebar link was inconclusive (the group was collapsed); rechecked from the room page. |
| `npm run test:db` | 99/99. 2 new in `tests/db/portal-access.test.ts`: an operation follower sees their operation (code, current step 1 of 2) and a candidate their application (job, stage applied); a link is required; fields that do not fit the kind are refused; neither reaches the other's data; turning a part off hides it. The room is `clients.view` for Admin and Employee, and marketing lists only real clients. |
| `tsc`, `lint`, `build`, `check:routes` | Pass; the old `/hr/client-portal` forwards to `/clients`. |
| Migrations 0040–0041 on Supabase | Applied. Kinds client/visitor/operation/candidate; `run_id`, `candidate_id`; `permission_keys()` = catalog (36); all 8 Admin/Employee roles have `clients.view`; the 2 readers are definer for authenticated only; no duplicate policies; no SECURITY DEFINER in public; smoke test OK. |

## 2026-10-27 — Client portal access

| Check | Result |
|---|---|
| `npm run test:db` | 96/96. 4 new in `tests/db/portal-access.test.ts`: defaults (client all four, visitor meetings only) and invoices for profitability.view; each portal shows only what is allowed; turning parts off hides them and the database refuses them (reader returns nothing, sending a brief fails); turning briefs back on works; a portal user never reads another client's invoices or meetings; unknown values are refused. |
| Migrations 0037–0038 on Supabase | Applied. Existing clients got their defaults; the 3 functions are SECURITY DEFINER for authenticated only; the 3 briefs policies check «briefs»; no duplicate permissive policies; no SECURITY DEFINER in public; RLS smoke test OK. |
| `tsc`, `lint`, `build` | Pass. |
| Production, fresh owner and visitor | 12/12: the form has «مسموح له في البوابة»; a client saved with invoices + meetings only; an invoice of 2,500 added from the card; the visitor sees «فواتيري» (2,500 waiting) and «مواعيدي», no requests or files, no page errors; after the owner marks it paid the portal says «اتدفعت». Afterwards: dates kept left-to-right in Arabic text, and the subtitle no longer mentions briefs when they are off. Test data deleted. |

## 2026-10-21 — Signed in without a company (production)

| Check | Result |
|---|---|
| Fresh account with no company, real browser on production | 12/12: sign-in lands on `/join` with «لسه مش تابع لشركة» (create, check again, sign out); `/c/demo` and `/client-portal` send them to `/join` instead of demo data; «أنشئ الشركة وادخل» creates the company in the database with them as owner and opens it; the main hall shows them and no demo people; afterwards `/c/demo` and `/join` open their own company; no page errors. Company and account deleted afterwards. |
| `test:db`, `tsc`, `lint`, `build` | 92/92, pass. |

## 2026-10-21 — Fixes for QA-001…004

| Check | Result |
|---|---|
| `npm run test:db` | 92/92. 8 new in `tests/db/wiring.test.ts`: starting office (sections, a desk per person, inside the floor); operation rows (step, status, deciders, standalone, system owner); main hall data (real people, desks, activity at company time, outsiders refused); tasks saved / moved / refused for others; operations room data; schedule saved in UTC and shown at 10:30 Cairo; automation data (empty, then workflow + run + flow); visitor reads their client, sends a brief, an outsider sees none. |
| `tsc`, `lint`, `build`, `check:routes` | Pass. |
| Demo in a real browser | Main hall, operations (tasks, notes, schedule, analysis panels opened), automation, meetings tabs, client portal, recruitment: no page errors; demo data still shows in the demo. |
| Production, fresh owner / employee / visitor | All 20 checks pass: no demo people in the main hall (owner and employee shown); a task added in the UI is saved for the employee and stays after reload; operations and automation show no demo data or errors; «إضافة عملية» saves OP-1001 and it shows after reload; approvals with a request give no hydration error; the employee sees their task; the visitor's portal shows their own client. Test company and accounts deleted afterwards. |

## 2026-10-19 — Full end-to-end run on production (owner, employee, visitor)

Real browser (headless Edge over CDP) on https://almaqar-theta.vercel.app, three new Clerk accounts signed in through the real login form, every action through the UI, then checked in the live database. A temporary company was created by the owner's first sign-in and deleted at the end with the three accounts.

**Passed (about 110 checks)**
- **Owner:** sign-in creates the company and opens it. All 18 pages return 200 with no error screens or exceptions (rooms, HR pages, meetings tabs, permissions, analytics, English pages). Adding a department, adding the employee (name, email, title, department, default role), starting and stopping work (68 s session), adding a client (invite code shown), and asking the employee for an approval were all saved correctly.
- **Employee:** first sign-in links the invite (`members.user_id`) and opens the company. Pages open. Analytics and Permissions are closed (NoAccess) and hidden from the sidebar. Approving with a note, requesting a day of leave (1 working day), and start/stop work were all saved.
- **Owner again:** approves the leave (`decided_by_id` = owner). Analytics shows the department with the hours. The employee shows as linked.
- **Visitor:** the invite code is accepted, sign-in opens `/client-portal`, and `client_users` links them to the client. `/c/<slug>`, `/hr` and `/analytics` return 404 for them.
- **Database (RLS as each user):**
  - The employee sees only their own working sessions and only their company.
  - The visitor cannot read the company's members.
  - The analytics readers give the employee nothing.
  - Events: member.invited, client.created, approval.requested, approval.approved, leave.requested, leave.approved.

**Problems found**

| ID | Severity | Where | What happens | Cause |
|---|---|---|---|---|
| QA-001 | High | Main hall `/c/<slug>` | A real company with 2 people shows the 7 demo people (خالد منصور, نور العتيبي…) on the floor plan and in «الحضور» | `hq-view` still renders `hq/mock` members for signed-in companies |
| QA-002 | High | Visitor `/client-portal` | The visitor sees the demo client «مخبز الصباح», not their own client, although `client_users` links them correctly | `client-home.tsx` uses `DEMO_CLIENT_ID` (TODO(backend)) |
| QA-003 | High | Tasks (`meetings?tab=tasks`), Operations, Automation | Demo tasks, people and operations (OP-1042…) inside a real company; tasks added there are not saved | `tasks-section`, `operations-view`, `automation-view` not wired (TODO(backend)); analytics therefore gets no tasks from the UI |
| QA-004 | Medium | Approvals tab | React error #418 (hydration mismatch) when a request exists | `approvals-section.tsx:86` formats times without `timeZone`: the server renders in UTC, the browser in Cairo time. Same pattern in `client-portal-view.tsx:97` and `recruitment-view.tsx:103` |
| QA-005 | Low | Notes, schedule, marketing ideas, briefs | Still demo / local state in a real company (known TODO(backend) list in 06) | Not wired yet |

## 2026-10-19 — Analytics room

| Check | Result |
|---|---|
| `npm run test:db` | 84/84. 10 new in `tests/db/analytics.test.ts`: formulas against hand-worked values (delivery 6/7, on time 5/6, overdue 9 days, 13 working days in 1–19 Oct minus 2 leave days, small samples → insufficient), scope filtering, runs waiting on the step assignee or the owner, demo data; SEC-TC-01/04 (no view, other company → forbidden), SEC-TC-02/06 (scoped head sees Sales only and no people; the SQL readers return nothing outside the scope), SEC-TC-05 (a new grant shows on the next call), owner sees all, default roles. |
| `tsc`, `lint`, `build`, `check:routes` | Pass (`/c/demo/analytics` added). |
| Real browser (/c/demo/analytics) | Tiles, comparison table, a department opened with its people, bottlenecks. No page errors. |
| Migration 0036 on Supabase | Applied. Live checks: `permission_keys()` = catalog (35/35); all 3 Admin roles have analytics.*, no Employee role does; the 3 readers are SECURITY DEFINER with `search_path=''`, not executable by anon; no SECURITY DEFINER in public; RLS on every public table; a non-member gets nothing from the readers; RLS smoke test SMOKE OK. |
| Live service | `getAnalyticsData` as the kira glass owner: 1 department, little data → «بيانات غير كافية», 1 bottleneck. |
| Advisors | Not run: the Supabase MCP is signed out (`/mcp` → supabase → Authenticate). |

## 2026-10-15 — Approvals and files

| Check | Result |
|---|---|
| `npm run test:db` | 74/74. 4 new tests in `tests/db/approvals.test.ts`: request with files, not to yourself, files only from the company's approvals folder; visibility (the two people and the owner), only the approver decides and only once, only the requester withdraws; RLS with raw SQL (no self-approval, no peeking, no foreign file paths); notes keep their files and refuse foreign paths. |
| Migrations 0034–0035 on Supabase | Applied. |
| Smoke test, advisors | SMOKE OK. Security: none. Performance: only INFO "unused index". |
| Real browser (/c/demo/meetings?tab=approvals) | The three views, the request form, attaching a real PNG (thumbnail on the sent request). No page errors. |
| Real storage upload | Not run: `SUPABASE_SECRET_KEY` is empty locally and not set on Vercel. |
| `tsc`, `lint`, `build`, `check:routes` | Pass. |

## 2026-10-15 — Client portal tile, HR always on

| Check | Result |
|---|---|
| `npm run test:db` | 70/70. 4 new tests in `tests/db/client-portal.test.ts` (demo owners and visitor meetings; one owner only, no foreign department, moving owner clears the other, visitor drops its owner; new marketing clients; meetings in the Schedule, codes hidden without `clients.manage`, employees refused also with raw SQL, delete keeps meetings). `departments.test.ts`: HR cannot be turned off and an old "off" row is ignored. |
| Migrations 0032–0033 on Supabase | Applied. The 6 existing clients now belong to Marketing. HR turned back on for the demo company. |
| Smoke test, advisors | SMOKE OK. Security: none. Performance: only INFO "unused index". |
| Real browser (/c/demo/hr/client-portal, /c/demo/hr) | Cards, filters, add form with «تبع مين؟». No page errors. |
| `tsc`, `lint`, `build`, `check:routes` | Pass. |

## 2026-10-15 — Recruitment

| Check | Result |
|---|---|
| `npm run test:db` | 66/66. 4 new tests in `tests/db/recruitment.test.ts`: stage rules and demo data; jobs (recruiters only, salary order, paused jobs hidden from employees); referrals (forced to «ترشيح», open jobs only, own referrals only, raw SQL cannot skip stages); the full pipeline (no skipping, interview written to the Schedule and moved in place, hire into the team with title and department, job closes when filled, reject with reason, reopen, delete). |
| Migrations 0030–0031 on Supabase | Applied. `recruitment.manage` given to Admin roles. |
| Smoke test, advisors | SMOKE OK. Security: none. Performance: only INFO "unused index". |
| Real browser (/c/demo/hr/recruitment) | Pipeline, candidate panel, hire, jobs tab. No page errors. |
| `tsc`, `lint`, `build`, `check:routes` | Pass. |

## 2026-10-15 — Departments page (rooms and company departments)

| Check | Result |
|---|---|
| `npm run test:db` | 62/62. 3 new tests in `tests/db/departments.test.ts`: demo data; rooms (off for the company, manager kept, coming-soon rooms cannot be turned on, outside manager refused, employees refused also with raw SQL); departments (create with manager, stop / restart, delete keeps the employee, raw SQL insert by an employee refused). |
| Migrations 0028–0029 on Supabase | Applied: 3 policies on `company_rooms`, 4 on `departments` (the old "members manage departments" removed). |
| Smoke test, advisors | SMOKE OK. Security: none. Performance: only INFO "unused index". |
| Real browser (/c/demo/hr/departments) | Both sections, switches, managers and colours. No page errors. |
| `tsc`, `lint`, `build`, `check:routes` | Pass. |

## 2026-10-15 — Working hours

| Check | Result |
|---|---|
| `npm run test:db` | 59/59. 8 new tests in `tests/db/hours.test.ts`: time zones with daylight saving; the month summary (expected, worked, late, absent, leave, weekend work, today); demo habits; clock in / out (one running session); hand entries (manual flag, overlap, future, order); RLS with raw SQL; a department-scoped lead (sees and edits only their team, and its approved leave); the working day settings. |
| Migrations 0026–0027 on Supabase | Applied. RLS on both tables (7 policies), `hours.manage` given to all 4 Admin roles. |
| Smoke test, advisors | SMOKE OK. Security: none. Performance: only INFO "unused index". |
| Real browser (headless Edge over DevTools, /c/demo/hr/work-hours) | All three tabs, an employee's days opened from the team table, clock in. No page errors. |
| `tsc`, `lint`, `build`, `check:routes` | Pass. |

## 2026-10-15 — Leave

| Check | Result |
|---|---|
| `npm run test:db` | 51/51. 9 new tests in `tests/db/leave.test.ts`: working days and New Year split; balance (approved, pending, custom allowance, unpaid); refusals (overlap, weekend-only, overdraft); demo data; requests end to end; RLS with raw SQL (no reading, adding or approving someone else's leave); department-scoped managers, no deciding your own; a lowered allowance blocks approval; cancel rules; the company policy. |
| Migrations 0024–0025 on Supabase | Applied. RLS on the 3 tables (10 policies), and `leaves.manage` given to all 4 Admin roles. |
| Smoke test, advisors | SMOKE OK. Security: none. Performance: only INFO "unused index". |
| Real browser (headless Edge over DevTools, /c/demo/hr/leave) | All four tabs; approving a request (badge 3 → 2) and sending a new one (annual balance 16 → 15). No page errors. |
| `tsc`, `lint`, `build`, `check:routes` | Pass. |

## 2026-10-14 — Login page load (guest button shown alone)

Headless Edge with a fresh profile, cache disabled, and the page checked every 150 ms.

| Page (live site) | Before the fix | After |
|---|---|---|
| `/login` | skeleton, then form missing for more than 12 s | skeleton → form at 6.1 s; guest alone 0 ms |
| `/employee-login` | guest alone 3.15 s | form at 6.0 s; guest alone 0 ms |
| `/en/login` | guest alone 3.75 s, form at 12 s | form at 4.7 s; guest alone 0 ms |
| `/login` on a slow network (400 ms latency, 1.6 Mbps) | form not drawn within 25 s | form at 8.4 s; guest alone 0 ms |

## 2026-10-13 — Client profitability

| Check | Result |
|---|---|
| `npm run test:db` | 41/41. 6 new tests: every formula on a hand-checked case; zones and «insufficient data»; each advice cause and the 3-month rule; the 5 demo situations; owner/admin-only access (also raw SQL on `invoices`); a report built from real tasks, portal revisions, a meeting, an invoice and a freelancer payment. |
| Migrations 0019–0022 on Supabase | Applied. RLS is on for the 4 new tables, every Admin role has `profitability.view`, and no Employee role does. |
| Smoke test, advisors | SMOKE OK. Security: none. Performance: only INFO "unused index", after removing overlapping policies (including the two left from permissions). |
| Real browser (headless Edge over DevTools) | Marketing → «ربحية العملاء»: table, alerts, details for two clients, recommendation and "consider ending". Permissions → «إعدادات التسويق». No page errors. Fixed: percentages reversed inside Arabic text, and numbers sticking to the next column. |
| `build`, `lint`, `check:routes` | Pass. |

## 2026-10-13 — Permissions

| Check | Result |
|---|---|
| `npm run test:db` | 35/35. The 7 new tests in `tests/db/permissions.test.ts` cover: catalog = database keys; default roles; Admin keeps the old admin access; owner-only management (also through raw SQL); owner → deny → grant → role order; department scopes for members and tasks; deleting a role; a member with no role. |
| Migrations 0016–0017 on Supabase | Applied. All 4 companies have both roles (28 and 13 permissions), every non-owner member has a role, and RLS is on for the 3 new tables. |
| Smoke test on Supabase | SMOKE OK, with the new "permissions" step (default roles, owner has everything, a member without a role has nothing, an employee cannot create roles). |
| Advisors | Security: 0. Performance: only INFO "unused index" (new indexes). |
| `npm run build`, `npm run lint`, `npm run check:routes` | Pass, including `/c/demo/permissions` in ar and en. |

## 2026-10-13 — Retest after the product owner's first real sign-up (production, Clerk + Supabase)

**Result: passed.** The product owner signed up on https://almaqar-theta.vercel.app as mohamed.ehab8999@gmail.com.

| Check | Result |
|---|---|
| Company created by after-sign-in | ✅ `kira-glass-7c2n` (code `RFSQPU`, plan free); the owner is the Clerk user `user_3KdX1WSP…` |
| Invite claimed by email | ✅ the same user is now owner of `demo` (the seed had waited for this email) |
| Through the app's services with RLS, as this user | ✅ exactly 2 companies (both owner); `simulation` hidden; demo data readable (7 members, 6 orders, 5 campaigns); kira-glass has only this member |
| A signed-in stranger (another Clerk id) | ✅ sees 0 companies |
| Integrity | ✅ every company has exactly one owner; no duplicate memberships; user ids are Clerk ids (or the simulation's fixed test ids) |
| Clerk account | ✅ exists, email verified, `pending_company` cleared after the company was created |
| RLS smoke test on Supabase | ✅ `SMOKE OK` |
| Supabase advisors | ✅ no security or performance warnings |
| `npm run test:db` | ✅ 27/27 |
| Production runtime errors (Vercel logs, last 30 min) | ✅ 0 |

## 2026-10-13 — Full run

**Result: passed.** One gap remains: the direct app → database path, which needs `DATABASE_URL` (task A5 in [08-backend-tasks.md](08-backend-tasks.md)). There is also one mobile layout point to check by hand.

### 1. Backend (local)

| Check | How | Result |
|---|---|---|
| Lint | `npm run lint` | ✅ clean |
| Types | `npx tsc --noEmit` | ✅ clean |
| Tests | `npm run test:db` | ✅ **22/22**: 7 RLS, 8 service flows (including the demo seed and orders with approval), 7 action layer |
| Production build | `npm run build`, with the Supabase keys in `.env.local` | ✅ compiled, every route built |

### 2. Database (live Supabase project `rosifnxvdpwkvpqzguzj`)

Run through the Supabase MCP.

| Check | Result |
|---|---|
| Migrations in the repo vs applied | ✅ 7/7 applied. Drizzle tracking is in sync (7 rows). |
| Tables | ✅ 18 tables in `public`, RLS on all of them |
| `SECURITY DEFINER` functions in `public` | ✅ none |
| Security advisor | ✅ clean |
| Performance advisor | ✅ no warnings. 19 INFO "unused index" (down from 27 now that there is data) |
| RLS smoke test (`tests/db/smoke-supabase.sql`, rolled back) | ✅ `SMOKE OK`, all 9 scenarios |
| Companies present | ✅ `demo` and `simulation` |
| Cross-company or dangling references (7 relations) | ✅ 0 |
| Every workflow step's assignee is a member of that company | ✅ 0 bad |
| Number counters equal the highest number used | ✅ demo SO/PO/OP = 1003, simulation PO = 1001, OP = 1002 |
| Order numbers unique per company | ✅ |
| Orders agree with their approval runs | ✅ |
| One owner per company | ✅. The demo owner is waiting for mohamed.ehab8999@gmail.com to sign up. |
| Events have payloads; names have both `ar` and `en` | ✅ 17 events |

**Public API as an anonymous visitor** (publishable key only, same as anyone on the internet):

| Probe | Result |
|---|---|
| Read 5 rows from each of the 18 tables | ✅ 0 rows everywhere, although demo and simulation data exist |
| Insert a company | ✅ refused (42501) |
| Update orders | ✅ 0 rows changed |
| Call the `private` schema | ✅ not exposed (PGRST106) |
| `invite_exists('demoC1')` | ✅ true, case-insensitive |
| List storage files | ✅ 0 |

Note: the run reported one failure, "19 public tables". The check was written with the wrong expected number. The schema has 18 tables (see [02-architecture.md](02-architecture.md)), so the database is correct. When you repeat this check, expect 18.

### 3. Frontend (production server with the Supabase keys)

**Routes** (`npm run check:routes`, `scripts/check-routes.mjs`):
- ✅ 30/30 pages (15 Arabic and 15 English) return 200 with the right `lang` and `dir` (rtl/ltr), no error text, and their key content.
- ✅ All pages respond in 23–172 ms.
- ✅ `/api/auth/confirm` with a bad token redirects to `/login?error=link`.
- ✅ An unknown company slug returns 404.
- ✅ A page with a broken Supabase auth cookie still returns 200, so the session refresh in the proxy does not break pages.

**Real rendering in a headless browser** (Microsoft Edge):
- ✅ 12 pages rendered with JavaScript: landing, signup, visitor login, main hall, operations, automation, sales, marketing, Al Jarab, client portal, compass, and the English main hall.
- ✅ 0 console errors and no "Application error". Console capture was confirmed to work, since it logged a browser-extension message.
- **Screenshots reviewed:** the main hall (RTL), sales, the English automation room (LTR), and the main hall on mobile (390 px).

### Findings

| # | Finding | Severity | Status |
|---|---|---|---|
| 1 | The screens still show mock data (for example SO-1021 and PO-2041 on the sales page), not the Supabase data. | Expected | The screens are not wired to the backend yet; see [06-backend-handoff.md](06-backend-handoff.md) |
| 2 | Mobile (390 px), main hall: the floor plan is wider than the screen and the status strip is cut at the edge ("7 مشارك" shows as "ارك"). | Low, needs a manual look | Check on a real phone: the plan is meant to scroll and zoom, but the strip should not clip |
| 3 | App server → database over the transaction pooler (`withUser` against Supabase) has not been run. | Gap | Waiting for `DATABASE_URL` (task A5) |
| 4 | Sign-up, confirmation email and OTP have not been run against Supabase Auth. | Gap | Needs the auth screens wired to the backend (task B3) |

### How to repeat

1. Run `npm run lint`, `npx tsc --noEmit`, `npm run test:db` and `npm run build`.
2. Run `npx next start -p 3123`, then `npm run check:routes`.
3. **Live database** (Supabase MCP or SQL editor):
   1. Run `tests/db/smoke-supabase.sql`.
   2. Run the advisors (`get_advisors`, security and performance).
   3. Run the integrity queries for this section (they are kept with the A-tasks in [08-backend-tasks.md](08-backend-tasks.md)).
4. **Headless render:** run `msedge --headless=new --enable-logging=stderr --v=0 --dump-dom <url>` and look for `CONSOLE` lines with errors. Use `--screenshot --window-size=390,844` for mobile.
