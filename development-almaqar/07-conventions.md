# 07 — Conventions and workflow

## Code

- **Match the surrounding code.** Comment density, naming and idioms follow the file you are in.
- **Server by default.** Add `"use client"` only to components with state, effects or event handlers.
- **Thin pages.** A page sets the locale (`setRequestLocale`), exports `generateMetadata`, and renders one view from `src/modules/<feature>/components`.
- **No hard-coded UI text.** Every string goes in `ar.json` **and** `en.json`.
- **RTL-safe styling.** Use `ms-/me-/ps-/pe-/start-/end-`, never `ml-/mr-/left-/right-` for layout. Flip directional icons with `rtl:-scale-x-100` or by choosing `ArrowLeft`/`ArrowRight` from the locale. Don't put `dir="ltr"` on an absolutely positioned element that uses `start`/`end` — it flips its side.
- **Arabic text** never in `font-mono` (it renders broken). Wrap codes/numbers in `<span dir="ltr">` when they must stay LTR.
- **Links** from `@/i18n/navigation`, not `next/link`. Navigate inside a room with plain links or `router.push`: the active tab follows the URL. Use `useTabs()` (`components/layout/tabs/provider.tsx`) only to open a new tab.
- **Mark mocks** with `// TODO(backend): …` and list them in [06-backend-handoff.md](06-backend-handoff.md).
- **A new permission:** give it its room in `roomOfPermission` (`src/server/permissions.ts`) so turning the room off closes it. A new upload folder gets its permissions in `FOLDER_PERMISSIONS` (`src/modules/files/access.ts`); a folder that isn't listed is closed to members.
- **Today:** never `new Date().toISOString().slice(0, 10)` (that is UTC). On the server use `localParts(new Date(), timeZone).date` with the company's zone (`getCompanyTimeZone`); on a screen use `useToday()` from `@/lib/time-zone`. An instant goes on its local day the same way. Today is not over: a figure that measures what *should* have happened (expected hours, due work) stops at yesterday.
- **Data from the page:** a screen keeps server data with `useServerState(data.x)`, never its own `source` / `setSource` copy. The demo's sample data comes from the module's `demo.ts` through the page; the screen never picks it. When a screen has two possible sources (a demo store and the server), a hook chooses between them (see `useRoomBriefs`).
- **Notices and fields:** show a notice with `<Notice message={notice} />` (and `useNotice`). Style a field inside a room with `fieldClass` (`fieldOnCardClass` on a light card, `areaClass` for a textarea) from `components/ui/input.tsx`. Never write a local `inputClass`.
- **Dialogs:** use `<Dialog onClose labelledBy="<heading id>">` from `components/ui/dialog.tsx` (`side="end"` for a side panel). It already handles `aria-modal`, the backdrop, Esc and the first focus, so do not add `useEscape` or a focus `useEffect` around it.

## Lint rules that bite

- The react-hooks plugin treats any function named `use…` as a hook. Name helpers `apply…`, `make…`, etc.
- `Date.now()` / `Math.random()` inside render-looking code is flagged as impure. Move ID helpers to module level or call them inside event handlers.
- Avoid `setState` directly inside `useEffect` (the hooks rules may flag it). For "mounted" checks use `useSyncExternalStore(noop, () => true, () => false)`.
- Before writing these again, use the shared hooks in `src/lib/hooks.ts`:
  - `useNotice()` for a message that hides itself.
  - `useServerState(data)` for a local copy of server data.
  - `useEscape(onClose)` for dialogs.
  - `useDateFormat(options)` for dates with Latin digits.
- Small math lives in `src/lib/utils.ts`: `clamp`, `roundTo`, `pad2`.
- Error messages for server codes come from `useTranslations("errors")`. Add a room-specific message only where it says more (pass it in `errors` on the step).
- To open a room that is "coming soon", delete `soon: true` from its entry in `ROOMS` (`src/lib/rooms.ts`). To close one, add it. Nothing else changes.
- **Keep a screen file to its state and actions.** Put each tab or panel in its own file next to it. Put the styles and types they share in `<screen>-shared.tsx`. Aim for under ~500 lines per file.
- **The demo's answer comes from the module's `demo.ts`** (`<module>Demo.<actionName>(…)`), never from an object built in the screen. A rule the server applies goes in `model.ts` or `workflows.ts` and is called by both. Add a case to `tests/db/demo-parity.test.ts` for each new demo answer.
- **Every action on a screen goes through `useActionRunner`** (`src/lib/action-runner.ts`):
  - Write `{ check, save, demo, apply, success }` once.
  - Never write `if (demo)` or `companyId === null` in an action.
  - Never call `startTransition` + `router.refresh()` by hand.
  - Files: `uploadFiles` from `files/upload.ts`.
- **A page reads its data with one room loader** (`queries.ts` → one `withUser` → service functions with the same `ctx`).
  - Get the company and the caller's permissions from `getCompanyContext(slug)`. Don't query them again.
  - Don't call several queries from a page.
  - Put the room's types in `model.ts`, never in a component file, because the server returns them.
- Literal `//` inside JSX text is parsed as a comment. Use `{"// text"}`.

## Before every commit

1. `npm run lint` — no errors or warnings.
2. `npx tsc --noEmit` — clean (open new routes in the dev server first).
   - Backend changes: `npm run test:db` passes.
3. Open the changed pages in the browser (Arabic and, for layout changes, mobile width), click through the new behaviour.
4. Update this folder (see the checklist in [README.md](README.md)). For Claude Code agents this is enforced by `.claude/hooks/require-dev-docs.mjs` (registered in `.claude/settings.json`): a `git commit`, or the end of an agent turn, is blocked while code has changed (uncommitted or unpushed) without any change under `development-almaqar/`. Agent instruction files (`AGENTS.md`, `CLAUDE.md`, `.claude/`) don't count as code.

## Backend

- **Where code goes:**
  - Logic goes in `modules/<f>/service.ts` as `fn(ctx, input)`. Never import Next.js there.
  - Reads for pages go in `queries.ts` (`import "server-only"`, wrapped in `cache()`).
  - Mutations go in `actions.ts` (`"use server"`, every export is `action(zodSchema, input => withUser(ctx => svc.fn(ctx, input)))`).
- **One writer per table.** Only the owning module inserts or updates a table (for example, `clients` → `modules/clients`). Others read it, or call that module's function.
- **Every company-side mutation checks a permission:** call `requirePermission(ctx, companyId, "<key>", departmentId?)` from `src/server/permissions.ts` before writing.
  - Pass the department of the member the action is about, for scoped keys.
  - Never check `members.role` for anything except "is the owner".
  - **A new permission:** add it to `src/modules/permissions/catalog.ts`, then add a migration that redefines `private.permission_keys()` (and `employee_default_permissions()` if needed). Test "the database knows exactly the catalog's permissions" fails until both match.
- **A new room:** add one entry to `ROOMS` in `src/lib/rooms.ts` (key, path, `view` permission). Then add its icon to `ROOM_ICONS`, its label to `app.nav` in both languages, and a `layout.tsx` with `<RoomGuard room="<key>">`. `tests/db/rooms-registry.test.ts` fails if one is missing.
- **Use `withUser` for all user data, never `db()`.** Only migrations, the seed and background jobs use `db()`.
- **Throw `AppError(code)` for expected failures.** Postgres errors are mapped for you: RLS → `forbidden`, unique → `conflict`, foreign key → `not_found`.
- **Changing the schema:**
  1. Edit `src/db/schema.ts`, then run `npm run db:generate`.
  2. For a new tenant table, add it to the policy loop in a new custom migration (`npx drizzle-kit generate --custom --name <name>`), separating statements with `--> statement-breakpoint`.
  3. Never edit a migration that has already been applied to a real database.
- **The current user in SQL is `private.uid()`** (text, the Clerk user id). Never use `auth.uid()`; it casts to uuid and fails for Clerk ids.
- **New RPC function:** put the body in `private` (with `SECURITY DEFINER` only if it must bypass RLS, always `SET search_path = ''` and an `auth.uid()` check). Then add a `SECURITY INVOKER` wrapper in `public` and grant EXECUTE explicitly. A test fails otherwise.
- **New foreign key:** add an `index()` for it in `schema.ts`, since RLS and joins filter on these columns.
- **After applying a migration to Supabase:** run the advisors (MCP `get_advisors`, security and performance) and fix any warnings.
- **Test it:** add a case to `tests/db/` and run `npm run test:db` before committing backend changes.
- **Secrets:** `DATABASE_URL` and `SUPABASE_SECRET_KEY` are server-only. Only `NEXT_PUBLIC_*` reaches the browser.

## Git

- Work on `main`; every finished change is committed and pushed (`git push origin main`), which deploys to Vercel.
- One change per commit, imperative subject in English, for example `Main hall: pin status chips in a fixed strip above the floor plan`.
- Git identity for this repo: `mohamedehab20 <mohamed.ehab8999@gmail.com>`.
