# AGENTS.md: Agent and Developer Operating Manual

This file is the single source of truth for AI agents and developers working on this repository. Every rule outlined below must be strictly adhered to without exception.

---

## 1. Branch Management & Git Workflow

### Production Branch & Release Policy

- **`production` is the deployment branch.**
- AI agents must never check out, commit to, rebase onto, merge into, or push directly to `production` during daily feature development.
- **Production Releases via PR**: Only when the repository owner gives **explicit instruction** to release to production, the agent will open a PR from `develop` targeting `production` and execute the squash merge (e.g., using `gh pr create` and `gh pr merge --squash`).

### Post-Production Merge & Develop Recreation Workflow

- After a successful PR and squash merge into `production`, GitHub PR pruning deletes the remote `develop` head.
- The agent must immediately perform the following sequence:
  1. Switch to `production`:
     ```bash
     git checkout production
     ```
  2. Pull to update the local `production` branch:
     ```bash
     git pull origin production
     ```
  3. Delete the old local `develop` branch:
     ```bash
     git branch -D develop
     ```
  4. Create and checkout a fresh `develop` branch from the updated `production`:
     ```bash
     git checkout -b develop
     ```
  5. Push the new `develop` branch to origin:
     ```bash
     git push -u origin develop
     ```
  - This guarantees that after every production release, `develop` is re-created cleanly, starting 1:1 in sync with `production`.

### Develop Branch Policy

- **`develop` is the base development branch.**
- **Never make direct commits or edits on `develop`.**
- All development, refactoring, bugfixes, and documentation updates must happen on an isolated feature branch off `develop`.

### Single Active Branch Rule

- **Rule of One:** At any point in time, there must **never be more than 1 active branch off `develop`**.
- Before beginning any task:
  1. Check the existing branch list (`git branch`).
  2. If an active feature/working branch already exists (other than `develop` and `production`), **switch to and continue working on that branch**.
  3. If no working branch exists (only `develop` and `production` exist), create a new branch from `develop`:
     ```bash
     git checkout develop
     git checkout -b <type>/<short-description>
     ```
     _(e.g., `feat/patron-tier-management`, `fix/slug-collision-handler`, `docs/update-agents-md`)_

### Mandatory Production-Grade Build Check (Pre-Push / Pre-Merge / Pre-PR Gate)

- **A production-grade build check (`npm run build`) is COMPULSORY before every push, every merge into `develop`, and every PR/promotion to `production`.**
- The build check must be the agent's own last verification step on the active feature branch; do not rely solely on remote CI. The local check runs first; CI is a second net, not a substitute.
- **If `npm run build` reports any error or warning-as-failure:**
  1. **STOP** the push / merge / PR process immediately.
  2. Do **not** commit, do **not** push, do **not** merge, do **not** open a PR.
  3. Inform the repository owner of the exact build failure.
  4. Ask the repository owner how they want to proceed (fix the issue, investigate, or otherwise) before taking any further action.
- **If `npm run build` completes with zero errors:** proceed with the authorized flow as usual.
- **Dev-server caveat:** running `npm run build` overwrites `.next` and will disrupt any running dev server on `:3000`. Killing the dev server for this build-check use case is explicitly allowed (§8 sole exception); restarting it remains the repository owner's job, so notify them when the build check has clobbered the running server.

### Mandatory Vercel Deployment Verification Gate (Pre-Merge Gate)

- **Never merge a PR into `develop` or `production` until the Vercel deployment finishes successfully (`● Ready`).**
- When opening a PR targeting `develop` (or `production`):
  1. **Database Schema Pre-requisite**: If the changes include database schema or column modifications, apply them to the live Supabase database (`supabase db query --linked`) **BEFORE** the PR build/deployment runs. Next.js Static Site Generation (SSG) queries the live database at build time (e.g., `/library`, `/now`), so missing columns cause prerendering to fail immediately on Vercel.
  2. **Monitor Deployment**: Track the PR preview deployment on Vercel (using `gh pr checks <pr-number>` or `vercel list`).
  3. **Wait for Completion**: Do **NOT** merge while the deployment is queued or in progress. Wait for it to complete.
  4. **Deployment Failure Protocol**: If Vercel reports `● Error` or the build fails:
     - **STOP** immediately. Do not merge.
     - Inspect the build logs (`vercel inspect <url> --logs`).
     - Fix the issue on the active branch, push, and wait for a green preview deployment.
  5. **Proceed Only on Success**: Only when the Vercel deployment is verified as `● Ready` AND the repository owner gives explicit instruction, proceed with the merge.

### Commit & Merge Authorization Workflow

- Keep working on the active feature branch.
- **Do NOT commit or push changes unless explicitly instructed by the repository owner.**
- **Do NOT merge into `develop` until explicitly instructed by the repository owner.**
- When and only when the repository owner gives explicit instruction to merge (e.g., via PR or squash merge):
  1. Verify that the PR's Vercel deployment check has finished with status `● Ready` (success).
  2. Squash merge the active branch into `develop`.
  3. Immediately prune (delete) the feature branch locally (and remotely if tracking) so that only `develop` (with new changes) and `production` (untouched) remain.
  4. Verify that the repository is clean and ready for the next task.

---

## 2. System Architecture & Layer Boundaries

The platform strictly follows a **4-tier layered architecture**. Maintain clean, unambiguous separation between UI, business logic, data abstraction, and database persistence.

```text
┌─────────────────────────────────────────────────────────────┐
│                    1. Presentation / UI                     │
│  (Next.js App Router: app/(site), app/admin, components/)   │
└──────────────────────────────┬──────────────────────────────┘
                               │ Calls (Server Actions / async components)
                               ▼
┌─────────────────────────────────────────────────────────────┐
│               2. Application / Service Layer                │
│             (lib/services/content.service.ts)               │
│    - Business operations, validations, aggregation, auth    │
└──────────────────────────────┬──────────────────────────────┘
                               │ Calls interface contract
                                ▼
┌─────────────────────────────────────────────────────────────┐
│             3. Data Access / Repository Layer               │
│      (lib/repositories/drizzle-content.repository.ts)       │
│    - Typed database queries, row mappers, Drizzle ORM       │
│    - Fallback: supabase-content.repository.ts               │
└──────────────────────────────┬──────────────────────────────┘
                               │ Interacts with
                               ▼
┌─────────────────────────────────────────────────────────────┐
│               4. Database / Persistence Layer               │
│                    (Supabase PostgreSQL)                    │
└─────────────────────────────────────────────────────────────┘
```

### Architectural Guardrails

- **UI Components (`components/**`, `app/**`)**:
  - Must **NEVER** import database clients, execute SQL queries, or access `@supabase/supabase-js` directly.
  - Must always call the Service Layer (`lib/services/`) or Server Actions (`app/admin/actions.ts`).
- **Service Layer (`lib/services/`)**:
  - Encapsulates domain logic, validation coordination, cross-collection aggregation (e.g. scribble feed), cryptographic operations (Razorpay HMAC-SHA256 signature verification), and cache revalidation (`revalidatePath`).
  - Never contains JSX markup or direct database drivers; operates exclusively on domain models (`lib/types.ts`).
- **Repository Layer (`lib/repositories/`)**:
  - Declared in `content.repository.ts` interface and implemented in `drizzle-content.repository.ts` (primary) and `supabase-content.repository.ts` (fallback).
  - Handles database queries, row mapping to domain types, slug uniqueness, and CRUD operations.
  - Does not contain business rules (e.g., does not calculate taxes or verify payment signatures).
- **Domain Types & Validations**:
  - Domain models live in `lib/types.ts`.
  - Zod schemas for runtime input validation live in `lib/validation.ts`.
  - Environment variables and credentials are resolved via `lib/config/env.ts`.

---

## 3. Database Rules (Supabase PostgreSQL)

- **Supabase PostgreSQL** is the single, authoritative database for all dynamic data.
- All dynamic entities live in Supabase:
  - **Posts / Essays** (`public.posts`)
  - **Notes** (`public.notes`)
  - **Books / Reading Catalog** (`public.books`)
  - **Now Timeline** (`public.now_entries`)
  - **Media & Asset Tracking** (`public.media`)
  - **User Roles & Access** (`public.user_roles`)
  - **Contributions / Patronage** (`public.contributions`)
  - **Newsletter Subscribers** (`public.subscribers`)
- **Schema Integrity & Migrations**:
  - **`supabase/migrations/20260830000000_initial_schema.sql` is the single source of truth**: the one authoritative, idempotent schema file that recreates the entire database (all tables, types, functions, triggers, indexes, RLS policies, and grants).
  - **No other migration files are tracked.** The three small `now_entries` column migrations (status, location, last_edited_at) are already merged into this initial schema. Schema changes are made directly in this file (idempotently: `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `DROP POLICY IF EXISTS`), then applied to local (`psql postgres://postgres:postgres@127.0.0.1:54322/postgres -f supabase/migrations/20260830000000_initial_schema.sql`) and live (via `supabase db query --linked`).
  - **Live DB Schema Pre-requisite for Builds & Deployments**: Next.js pre-renders static pages (`/library`, `/now`, `/p/[slug]`) at build time using live database credentials. Therefore, all schema changes must be applied to the live Supabase database via `supabase db query --linked` **before** opening/merging PRs or triggering deployments that query the new columns.
  - Row Level Security (RLS) is compulsory on all public tables with explicit policies.
  - Direct data queries must always route through `ContentRepository` (`DrizzleContentRepository` when `DATABASE_URL` is set, or `SupabaseContentRepository` as fallback).

---

## 4. Authentication & Security Rules

- **Compulsory Admin Authentication**:
  - All administrative routes (`/admin/**`) require an active, authenticated Supabase session.
  - Unauthenticated requests to `/admin` routes are intercepted and redirected to `/admin/login` by proxy middleware (`proxy.ts`) and server-side checks.
  - Supported auth methods: OAuth (Google, GitHub), Email OTP, and WebAuthn Passkeys.
- **Public Routes**:
  - Public surfaces (`/`, `/about`, `/library`, `/scribble`, `/p/[slug]`, `/n/[slug]`, `/support`, `/fund`, `/now`) remain globally accessible.
- **Absolute Admin Isolation**:
  - Admin routes (`/admin`) must **NEVER** be exposed or linked in public sitemaps (`app/sitemap.ts`), robots.txt (`app/robots.ts`), navigation headers, footers, or JSON-LD structured schemas.

---

## 5. Design System & Editorial Guidelines

- **Editorial Ledger Aesthetic**:
  - Typographic, horizontal-ruled ledger design with high-contrast dark tones (`bg-night`, `text-paper`, `border-tinted/20`).
  - Typography uses Newsreader serif for long-form prose and Space Grotesk for technical metadata and UI elements.
  - **No boxed container cards with drop shadows**: Preserve the clean, horizontal ledger format.
- **Responsive & Accessible**:
  - Desktop-first editorial layout that scales cleanly to tablet and mobile viewports via responsive Tailwind CSS v4 utilities.
  - Ensure full keyboard navigability, semantic HTML, and correct ARIA states (`role="status"`, `aria-expanded`, etc.).

---

## 6. Environment & Secret Management

- **No Committed Secrets**:
  - Never commit `.env`, `.env.local`, API keys, or production credentials.
  - Document all environment variables in `.env.production.example` and `docs/environment.md`.
- **Server-Side Isolation**:
  - Private keys (`SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, `ADMIN_PASSWORD_HASH`) must never use the `NEXT_PUBLIC_` prefix and must never be imported into Client Components.
  - Always use `lib/config/env.ts` helper methods (`getSupabaseUrl()`, `getSupabaseSecretKey()`, `getSupabasePublishableKey()`) to safely resolve runtime credentials.

---

## 7. Development Commands & Verification

- **Dev Server**: `npm run dev`
- **Build**: `npm run build`
- **Production Server**: `npm run start`
- **Linting**: `npm run lint`
- **Automated Tests**: `npm test` _(runs native test suite via `npx tsx --test tests/_.test.ts`)\*
- **Node Version**: `>=26.13.1` _(LTS Lithium; enforced via `.nvmrc`: `26.13.1`)_

### Verification Mandate

Always run the full test suite and linter before declaring any task complete:

```bash
npm test
npm run lint
```

All tests must pass with zero errors and zero warnings.

---

## 8. Dev Server Rule (CRITICAL)

**Never kill or restart the dev server.** The dev server is running in the background.

- Do **not** kill any `next dev`, `next-server`, or related Node.js process.
- Do **not** delete or clear the `.next` directory; doing so breaks the running server.
- Do **not** run `npm run clean` or any command that removes build artifacts.
- Next.js Fast Refresh automatically detects and reloads file changes. Let it do its job.
- If a server restart is genuinely required, stop and ask; only the repository owner starts and stops the dev server.
- **Exceptions:**
  1. The Mandatory Production-Grade Build Check gate in §1 runs `npm run build`, which necessarily overwrites `.next` and disrupts/takes down a running dev server on `:3000`. For this specific use case, killing the dev server process is explicitly allowed. The agent must still notify the repository owner afterward so they can restart it.
  2. When the repository owner explicitly triggers **Local Production Server Mode (`start prod`)** below.

### Local Production Server Mode (`start prod`)

- When the repository owner says **`start prod`**:
  1. Stop any existing server occupying `:3000` (if running).
  2. Run `npm run build` to produce a fresh production build.
  3. Copy `.next/static` into `.next/standalone/.next/static` (required for `output: 'standalone'` static assets) and start the standalone production server (`HOSTNAME=0.0.0.0 node --env-file-if-exists=.env.local .next/standalone/server.js`) in the background.
- **Rebuild & Restart After Every Change**: While running in local production server mode, **after every change**, the agent must stop the running server, run `npm run build`, sync `.next/static` into `.next/standalone/.next/static`, and start `HOSTNAME=0.0.0.0 node --env-file-if-exists=.env.local .next/standalone/server.js` again so the running production server always reflects the latest changes.

---

## 9. Concurrent User Changes & Non-Destructive Git Policy (CRITICAL)

- **Never revert, overwrite, or discard user working changes.**
- The repository owner frequently makes edits and tweaks directly in the background while tasks are being performed.
- If uncommitted edits or modified files exist that you did not make, **they are intentional changes made by the user**.
- **Strictly forbidden actions**:
  - Never run `git checkout -- <file>`, `git restore <file>`, `git reset`, `git clean`, or any command to discard/revert uncommitted modifications unless explicitly instructed by the user.
  - Never overwrite or revert files that contain user edits.
- Always preserve and respect all user modifications and continue working alongside them seamlessly.

---

## 10. Commit & Push Authorization Rule (CRITICAL)

- **Never commit or push changes unless explicitly instructed by the repository owner.**
- AI agents must make necessary file edits, run validations (`npm test`, `npm run lint`), and present the completed work to the user.
- **Strictly forbidden actions without explicit instruction**:
  - Running `git commit` (e.g. `git commit -m`, `git commit -am`).
  - Running `git push` (e.g. `git push origin <branch>`).
- Only when the repository owner gives explicit instruction (e.g., _"commit these changes"_, _"commit and push"_), the agent will stage, commit with a concise message, and/or push to remote.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
