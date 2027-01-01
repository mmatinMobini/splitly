# Splitly

A mobile-first expense-sharing app for friends. Create a group, pick one currency, invite people with single-use links, log shared expenses, and see exactly who owes whom — with settlements that only change balances after the other person confirms them.

Splitly is a portfolio project built to production standards: an integer-only financial engine, database-enforced permissions, realtime cache invalidation, honest offline behavior, and an accessible responsive interface.

> **Runs out of the box with zero setup.** Without Supabase environment variables the app starts in **Demo mode**, backed by a seeded repository in `localStorage`. Add a Supabase URL and anon key to switch to the real backend.

---

## Highlights

- **Money that always adds up.** All amounts are integer minor units (cents for USD/EUR, whole Toman for TOMAN). Equal, exact, and percentage splits are computed by a pure TypeScript engine with deterministic remainder handling (largest remainder for percentages, earliest-join order for ties). `€10.00 / 3` becomes `€3.34 / €3.33 / €3.33`, never `3.333…`.
- **Counterparty-confirmed settlements.** Either party records a pending payment. The other party confirms or rejects it; the creator can cancel. Only confirmed payments move balances, and confirmed payments are immutable — corrections use a new opposite payment.
- **One currency per group, never converted.** EUR, USD (2 decimals) and Iranian Toman (0 decimals, shown as “Toman”). Totals are never combined across groups or currencies.
- **Permission model enforced twice.** The UI hides what you cannot do; Row Level Security and `SECURITY DEFINER` RPCs in PostgreSQL enforce it for real. Two roles (`owner`, `member`) with a small, explicit matrix.
- **Secure invitations.** Single-use links with 1/7/30-day expiry, optional revocation, 256-bit tokens shown once, stored only as SHA-256 hashes (bytea) in Supabase mode.
- **Realtime without trusting the wire.** Private Broadcast channels carry only a group-id hint — no financial data — and clients refetch from the database. Duplicate or out-of-order signals are harmless.
- **Offline-aware, not offline-delusional.** Offline status is surfaced, saving is disabled with a clear explanation, cached data stays visible, and reconnecting automatically refetches. There is no write queue and no optimistic financial mutation.
- **Conflict-safe editing.** Expenses carry an optimistic `version`; editing or deleting a stale record returns a conflict and the UI offers to reload rather than overwrite newer data. Creates use idempotency keys so retries cannot duplicate records.
- **Designed for phones and desktops.** Mobile bottom navigation, desktop sidebar, dark/light/system themes, reusable design tokens, loading skeletons, empty/error states, copyable plain-text group summary, reduced-motion support, and WCAG 2.2 AA-oriented markup.
- **Bright, motion-rich interface.** A vivid violet/sky/mint/coral design system with cool paper-white light surfaces and deep indigo dark surfaces, glassy cards, a highlights slider under the top bar, directional sliding tab transitions, and CSS-only 3D tilt and orb accents. Every animation respects `prefers-reduced-motion` and the carousel can be paused, stepped, and driven by its dots.
- **Accessible charts without a chart library.** Hand-rolled SVG/HTML charts — spending-by-member donut, paid-vs-share bars, net balance diverging bars, and a per-group exposure chart — with HTML labels, legends, and summaries instead of SVG text, so screen readers and existing list queries stay clean.

---

## Tech stack

| Layer | Choice |
| --- | --- |
| UI | React 19, TypeScript (strict), Tailwind CSS v4, React Router v7 |
| Data fetching | TanStack Query v5 |
| Forms & validation | React Hook Form + Zod |
| Backend | Supabase: Postgres, Auth, Realtime (Broadcast), Row Level Security |
| Icons & fonts | lucide-react, Manrope Variable, Instrument Serif (self-hosted via Fontsource) |
| Unit/integration tests | Vitest, React Testing Library, jest-dom, user-event |
| End-to-end & a11y tests | Playwright, `@axe-core/playwright` |
| Lint | ESLint 10, typescript-eslint, react-hooks, react-refresh |
| Deployment | GitHub Pages via GitHub Actions (`deploy-pages.yml`); `vercel.json` kept as an alternative |

No Redux/Zustand, no component library, no CSS-in-JS, no charting or animation dependencies.

---

## Quick start

**Prerequisites:** Node.js 20.19+ (or 22.12+) and npm. Built and verified on Node 24.

```bash
npm install
npm run dev
```

Open the printed URL (default `http://localhost:5173`). The app starts in Demo mode with seeded data.

### Demo accounts

All demo accounts use the password **`splitly123`**. The login screen has one-click “Use” buttons for the first three; Jordan and Mia can be typed in manually.

| Name | Email | Seeded role |
| --- | --- | --- |
| Alex Morgan | `alex@splitly.demo` | Owner of **Lisbon Trip** (EUR), member of **Apartment 4B** (USD) and **Priya's Birthday Dinner** (TOMAN); has a pending payment to confirm in Apartment 4B |
| Sam Rivera | `sam@splitly.demo` | Owner of **Apartment 4B** (USD), member of **Lisbon Trip**; has a pending payment to confirm in Lisbon Trip |
| Priya Shah | `priya@splitly.demo` | Owner of **Priya's Birthday Dinner** (TOMAN), member of **Lisbon Trip** |
| Jordan Lee | `jordan@splitly.demo` | Member of **Lisbon Trip** and **Apartment 4B**; recorded a pending €80 payment to Alex in Lisbon Trip |
| Mia Chen | `mia@splitly.demo` | Member of **Priya's Birthday Dinner** |

Demo data lives in `localStorage` under `splitly.mock.db.v1` (session in `splitly.mock.session.v1`). Clear site data or run `localStorage.clear()` in the console to reset it. In demo mode you can also create a brand-new account from the sign-up page and it signs in immediately.

> **Demo mode is for local exploration only.** Passwords and invitation tokens are kept in `localStorage` so the local repository can behave like the real backend. Supabase mode does not do this.

### How to explore the main flows

1. Sign in as **Alex Morgan** → open **Lisbon Trip** → **Expenses** → add an expense with an equal split, or switch to **Exact amounts** / **Percentage**.
2. Open the **Balances** tab → in **Payment history**, confirm the pending €80.00 payment from Jordan (Alex is the counterparty). Balances update because it becomes `Confirmed`.
3. Record a payment from a suggested transfer → it is `Pending confirmation` and the creator only sees **Cancel pending payment**.
4. Open **Settings** → rename the group (owner only) or **New invite link** → copy the single-use link. Open the link in a private window (or sign out) to join as another account.
5. Open a second tab in the same browser. The demo repository emits cross-tab storage invalidations, so a change in one tab refreshes the other — the same way Supabase Broadcast invalidations work across clients.
6. Toggle the theme in the sidebar/header or on the **Account** page. Go offline in DevTools → **Network → Offline** to see the offline banner and disabled saves.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Vite dev server |
| `npm run build` | Type-check, then build the production bundle to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint over the whole repo |
| `npm test` | Vitest unit + integration tests (single run) |
| `npm run test:watch` | Vitest in watch mode |
| `npm run test:e2e` | Playwright tests against the production build (starts its own preview server on port 4173) |
| `npm run db:types` | Regenerate `src/data/supabase/database.types.ts` from a linked Supabase project |

### Running end-to-end tests

```bash
npx playwright install chromium   # once, downloads Playwright's browser
npm run test:e2e
```

The Playwright config runs 18 tests on two projects (desktop Chromium and a Pixel 7 mobile profile), 36 runs in total.

If Playwright's browser download is blocked (corporate network, offline machine), you can point the tests at an already-installed Chrome or Edge instead:

```powershell
# PowerShell
$env:PLAYWRIGHT_CHANNEL = 'chrome'   # or 'msedge'
npm run test:e2e
```

```bash
# bash
PLAYWRIGHT_CHANNEL=chrome npm run test:e2e
```

The e2e suite runs against Demo mode (no Supabase credentials needed) and includes automated axe-core scans for WCAG A/AA on the login page, dashboard, group tabs, and dark theme.

---

## Environment variables

Copy `.env.example` to `.env.local` (git-ignored) and fill in both values to leave Demo mode:

```dotenv
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon public key>
```

- **Both empty** → Demo mode (local repository).
- **Both set** → `SupabaseRepository` is used for auth, reads, writes, and realtime.
- **Only one set** → Demo mode is used, but the app reports the partial configuration in the UI so the mistake is not silent.

The anon key is a public client key; all protection comes from Row Level Security. **Never** put a `service_role` key in any `VITE_*` variable — Vite inlines them into the browser bundle.

---

## Supabase setup

> **Verification status:** The SQL migrations and the Supabase adapter are included in the repo, but this environment had no Supabase CLI, Docker, `psql`, or project credentials, so they have **not been executed against a live Postgres/Supabase project**. Treat the first `db push` as something to run and smoke-test (see [Verification](#verification)). Demo mode is fully exercised by the automated tests.

1. Create a Supabase project.
2. Link and push the migrations (in order):
   ```bash
   supabase link --project-ref <project-ref>
   supabase db push
   ```
   - `supabase/migrations/20261230000001_schema.sql` — tables, constraints, indexes, triggers, RLS policies, realtime policies.
   - `supabase/migrations/20261230000002_rpc.sql` — finance canonicalisation functions, all RPCs, grants.
3. Regenerate the TypeScript types against your project and commit the diff if the schema changed:
   ```bash
   npm run db:types
   ```
4. In **Authentication → URL Configuration**:
   - Set **Site URL** to your app origin (for this repo's GitHub Pages site, `https://<user>.github.io/splitly/`).
   - Add redirect URLs: `http://localhost:5173/**`, `https://<user>.github.io/splitly/**` (including `/splitly/reset-password` and `/splitly/login`), and any Vercel/custom domains you use.
   - Email confirmation is enabled by default in Supabase. With confirmation on, the sign-up screen tells the user to check their inbox. To test locally you can disable “Confirm email”; `emailRedirectTo` carries the `?next=` path (including group invitation links) so confirmation returns users to where they were headed.
5. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` locally, in GitHub repository **Variables** for the Pages workflow, and/or in Vercel, then restart or redeploy.

### Database model at a glance

```
auth.users ──1:1── profiles
profiles ──< group_members >── groups
groups ──< invitations
groups ──< expenses ──< expense_shares
groups ──< settlements
```

| Table | Purpose | Key integrity rules |
| --- | --- | --- |
| `profiles` | Public display name per user | Users may update only their own `display_name`; emails are never exposed (members join through `auth.users` via security-definer helpers) |
| `groups` | Name, currency, owner | `currency in ('TOMAN','USD','EUR')`; currency immutable (guard trigger); exactly one owner per group (partial unique index) |
| `group_members` | Membership + role + `join_seq` | Append-only in v1; `join_seq` gives deterministic split tie-breaks; composite FKs prevent cross-group references |
| `invitations` | Hashed single-use invite tokens | `token_hash bytea` unique (SHA-256), `max_uses`/`use_count`, `expires_at`, `revoked_at`; trigger allows only metadata/revocation updates |
| `expenses` | Active and soft-deleted expenses | `amount_minor > 0`, max limit, `split_method`, `version` for optimistic concurrency, `client_request_id` uniqueness per creator, `deleted_at`/`deleted_by` soft delete |
| `expense_shares` | Canonical per-member share | `share_minor > 0`; trigger/functions guarantee shares sum to the expense amount; percentages stored as integer basis points summing to 10,000 |
| `settlements` | Pending/confirmed/rejected/cancelled payments | `from_user_id <> to_user_id`, positive amount, state-transition and immutability guards |

All financial writes go through `SECURITY DEFINER` RPCs in `public`, with internal helpers in a private schema:

- `create_group`, `rename_group`
- `create_invitation`, `revoke_invitation`, `join_group_by_invite`
- `create_expense`, `update_expense`, `delete_expense`
- `create_settlement`, `resolve_settlement`

Clients receive only column-limited `SELECT` grants plus `UPDATE (display_name, updated_at)` on their own profile. Direct `INSERT`/`UPDATE`/`DELETE` on financial tables is not granted; RLS is default-deny.

Errors are mapped to SQLSTATE codes: `PT422` validation, `PT409` conflict/stale version or invalid state transition, `PT404` not found, and `PT403` forbidden (also used when the caller is not signed in). The client `errors.ts` maps these to `AppError` codes and human-readable messages.

### Realtime

- Each group has a private Broadcast topic `group:<uuid>`.
- Database triggers call `realtime.send(..., 'invalidation', 'group:' || group_id, true)` on writes affecting groups, memberships, invitations, expenses, or settlements (share rows are written atomically with their parent expense, which fires the expense trigger). The payload contains only the group id — no financial data.
- `realtime.messages` has an RLS policy allowing members to read only topics for groups they belong to; clients subscribe with `broadcast: { self: false }`.
- The client treats every signal as “invalidate and refetch”. Late, duplicated, or out-of-order signals cannot corrupt state because the database remains the source of truth.

> The `realtime.send` / `realtime.messages` policy usage matches current Supabase Realtime “Broadcast from Database” authorization patterns, but has not been executed against a hosted project in this environment. If your project uses the legacy `realtime.broadcast_changes()` trigger, adapt `private.notify_group_invalidation` accordingly.

---

## Architecture

```
src/
├─ domain/                 # Pure, framework-free business core
│  ├─ models.ts            # Shared domain types (Currency, Group, Expense, Settlement…)
│  ├─ permissions.ts       # Permission functions (owner/member/creator/counterparty)
│  ├─ invitations.ts       # Invitation state derivation + expiry options
│  └─ finance/
│     ├─ money.ts          # Minor-unit arithmetic, parsing, formatting, validation
│     ├─ split.ts          # Equal / exact / percentage split algorithms
│     ├─ balances.ts       # Net balances + greedy suggested settlements
│     ├─ summary.ts        # Plain-text copyable group summary
│     └─ index.ts          # Public financial engine entry point
├─ data/                   # Data-access boundary (Swap Supabase ↔ local mock here)
│  ├─ contracts.ts         # SplitlyRepository interface
│  ├─ errors.ts            # AppError + codes + messages
│  ├─ index.ts             # Chooses repository from env; exports mode flags
│  ├─ mock/                # localStorage repository + seeded demo data
│  └─ supabase/            # Supabase adapter, row mappers, generated DB types
├─ app/                    # Cross-cutting app state
│  ├─ AuthProvider.tsx     # Session state, sign in/up/out, password reset
│  ├─ ThemeProvider.tsx    # light/dark/system preference
│  ├─ OnlineProvider.tsx   # navigator.onLine + refetch on reconnect
│  ├─ ToastProvider.tsx    # Accessible transient notifications
│  ├─ queryClient.ts       # TanStack Query defaults
│  ├─ queryKeys.ts         # Query key factory
│  ├─ hooks.ts             # Query hooks, live-sync hook, title hook
│  └─ AppProviders.tsx
├─ components/             # Reusable, presentation-focused UI
│  ├─ ui/                  # Button, Field, Modal/ConfirmDialog, Feedback, CopyButton…
│  └─ layout/              # AppShell (sidebar + mobile bottom nav), AuthLayout
├─ features/               # Vertical slices: UI + feature-specific form logic
│  ├─ auth/                # Login, SignUp, Forgot/Reset password, GuestOnly
│  ├─ groups/              # Dashboard, group detail + Overview/Expenses/Balances/Members/Settings tabs
│  ├─ expenses/            # ExpenseFormModal + pure form model (expenseFormModel.ts)
│  ├─ settlements/         # SettlementModal
│  ├─ invitations/         # InviteDialog, JoinPage
│  ├─ account/             # Profile, appearance, session
│  └─ routing/             # ProtectedRoute, RootRedirect, NotFoundPage
├─ lib/                    # Small shared helpers (cn, dates, navigation guards)
├─ styles/index.css        # Tailwind v4 theme tokens, base styles, keyframes
├─ test/                   # Vitest setup + renderApp integration harness
├─ App.tsx                 # Route table
└─ main.tsx
```

**Dependency rule:** `domain/` imports nothing from React, Supabase, or `data/`. `data/` implements `SplitlyRepository` using `domain` types and calculations. `features/` talk to `app/` hooks and UI components, never to Supabase directly. Presentational components receive data and callbacks via props.

### Financial engine

- `parseAmountToMinor(input, currency)` converts user input (string) to integer minor units without floating point: TOMAN accepts whole numbers only; USD/EUR accept up to two decimals. Enforces a safe maximum shared with the database.
- `calculateSplit(amountMinor, split, members)` returns canonical shares:
  - **Equal:** base share `floor(amount / n)` to every participant; the remaining `amount % n` minor units go one each in earliest-`joinSeq` order.
  - **Exact:** allocations must be positive and sum exactly to the amount.
  - **Percentage:** input is basis points (2 decimal places of a percent, e.g. `33.33%` → `3333`), must sum to exactly `10,000`; shares use the largest-remainder method with `joinSeq` as the deterministic tie-breaker.
- `computeGroupFinancials(group, members, expenses, settlements)` computes per-member paid/share/net and filters to `active` expenses and `confirmed` settlements only. Net = paid − share + confirmed sent − confirmed received; the sum of nets is always zero for valid data.
- Suggested settlements use a deterministic greedy pass: repeatedly match the largest debtor with the largest creditor (ties broken by join order). The UI explicitly says this is a convenient plan, **not** a guarantee of the fewest transfers.

The same canonicalisation is implemented in SQL (`private.canonical_shares` in migration `…0002_rpc.sql`) so a tampered client cannot write inconsistent shares. Keep the TypeScript and SQL implementations in sync if you change the algorithms; the SQL functions are intended to be diffed against the engine and exercised with SQL tests before production use.

### Permissions (v1)

| Action | Owner | Member | Non-member |
| --- | --- | --- | --- |
| View group data | Yes | Yes | No |
| Rename group | Yes | No | No |
| Create invitation | Yes | Yes | No |
| Revoke invitation | Any invitation | Own invitations | No |
| Add expense | Yes | Yes | No |
| Edit / delete expense | Any expense | Own expenses only | No |
| Record pending settlement | If a party | If a party | No |
| Confirm / reject pending settlement | Counterparty only | Counterparty only | No |
| Cancel pending settlement | Creator only | Creator only | No |
| Edit own display name | Yes | Yes | No |

Deliberately **not** in v1: leaving a group, removing members, ownership transfer, group deletion, changing a group's currency, deleting accounts. Memberships and confirmed settlements are append-only so balances remain auditable.

### State, caching, and failure handling

- **Server state** lives in TanStack Query (`staleTime` 15 s, `gcTime` 5 min). Failures are retried once only for transient/non-domain errors; mutations are never retried automatically. Creation requests carry a `clientRequestId` UUID so a manual retry is still idempotent.
- **Auth state** is held by `AuthProvider`, which wraps `repository.auth` and subscribes to auth changes.
- **Theme** is a three-way preference (`light`/`dark`/`system`) stored under `splitly.theme` and applied as `data-theme` on `<html>`; the CSS uses Tailwind's `@custom-variant dark` and semantic tokens (`--bg`, `--surface`, `--surface-2`, `--accent`, `--ink`, `--muted`, `--line`, `--positive`, `--negative`, `--warning`, etc.).
- **Online state** comes from `navigator.onLine` plus `online`/`offline` events. Going online invalidates all queries. Mutation entry points check `online` and explain why they are disabled instead of queueing.
- **Conflicts:** `update_expense` / `delete_expense` send the loaded `version`. A stale version produces `CONFLICT`; the expense form and delete dialog show a conflict notice with **Reload latest**, which discards the stale base and refetches. No silent overwrite.
- **Invalidation:** `useGroupLiveSync(groupIds, …)` subscribes via the repository. In Supabase mode this is a private Broadcast channel per group; in demo mode it is a `storage` event listener keyed by group id. Both simply invalidate query keys so the UI refetches.
- **Invitations:** `JoinPage` guards against double-redeem in React StrictMode with an `inFlight` ref, preserves `/join/:token` through login/sign-up via `?next=`, treats existing members as no-ops, and shows the same message for invalid, used, revoked, or expired tokens.
- **Routing:** `/reset-password` sits outside `GuestOnly` so Supabase recovery sessions can set a new password. Protected routes redirect to `/login?next=<path + query>`; `safeNextPath` rejects absolute, protocol-relative, backslash, and `://` targets.

### Design system

- Bright violet/sky/mint/coral palette on cool paper-white surfaces (`#f6f8ff` canvas) in light mode and deep indigo surfaces (`#0a0f1f` canvas) in dark mode, defined as CSS custom properties in `src/styles/index.css` and mapped to Tailwind v4 `@theme inline` tokens. Text/background pairs and every avatar tone were checked for WCAG AA contrast (≥ 4.5:1) in both themes.
- Manrope for UI text, Instrument Serif for display headings.
- Shared utilities: `.font-display`, `.tabular` (tabular numerals), `.safe-bottom`, `.skeleton`, `.scrollbar-none`, `.bg-accent-gradient`, `.bg-canvas-glow`, `.bg-hero-mesh`, `.bg-sunrise-gradient`, `.bg-sky-gradient`, `.dot-grid`, `.glass-card`, `.tilt-card`, `.orb-3d`, and chart bar/donut animation helpers.
- Motion: `rise`, `fade`, `sheet`, `toast`, `scale-in`, directional `tab-forward` / `tab-backward`, `float`, bar-grow and donut-draw animations; all are disabled under `prefers-reduced-motion: reduce`.
- **Highlights slider:** `HighlightsSlider` sits under the top bar in `AppShell`. It has three illustrative slides, 6.5 s autoplay, pause/play, previous/next, and hit-area-friendly dot buttons. It pauses on hover, focus, manual pause, hidden tab, or reduced motion; inactive slides are `aria-hidden` and `inert`.
- **Charts:** `src/components/charts/Charts.tsx` exports `DonutChart`, `DivergingBars`, and `PaidVsShareChart`, used on the Overview, Balances, and Groups screens. Charts use theme-aware `--chart-1..6` colors, HTML legends/values (`div role="list"` / `role="listitem"`), SVG rings marked `aria-hidden`, and concise `role="img"` labels or summaries. Group-level exposure is scaled within each group's own spending, never across currencies.
- **3D touches:** `TiltCard` applies a pointer-driven CSS perspective tilt on mouse/pen pointers only (skipped for reduced motion and never capturing clicks); login's decorative preview uses it alongside CSS orb spheres and mesh glow.
- **Transitions:** `GroupDetailPage` tracks tab direction, animates the incoming panel with `tab-forward` / `tab-backward`, and slides a gradient pill behind the active tab while keeping `?tab=` URL replacement intact.
- UI primitives (`Button`, `Field`, `Modal`, `ConfirmDialog`, `SegmentedControl`, `Badge`, `EmptyState`, `ErrorState`, `OfflineBanner`, `CopyButton`, `ThemeToggle`, `PasswordInput`) centralize focus styles, disabled states, and ARIA wiring.
- Dialogs are rendered in a portal with `role="dialog"`, `aria-modal="true"`, `aria-labelledby`/`aria-describedby`, an initial focus target (`data-autofocus`), a Tab focus trap, focus restoration on close, and Escape/backdrop dismissal (unless `dismissible` is false while saving).

---

## Testing

| Layer | Tool | Location | What it covers |
| --- | --- | --- | --- |
| Financial engine & permissions | Vitest | `src/domain/finance/finance.test.ts` | Money parsing/formatting per currency, equal/exact/percentage splits, remainder determinism, largest-remainder percentages, balances, confirmed-only settlements, greedy suggestion determinism and tie-breaks, invariant checks, summary text |
| Expense form model | Vitest | `src/features/expenses/expenseFormModel.test.ts` | Building splits from form state, participant selection, distribute-evenly, validation errors, Toman decimal rejection |
| Repository behaviour | Vitest | `src/data/mock/MockRepository.test.ts` | Auth, groups, invitations (expiry, single use, revoke, hash-only storage), expenses (version conflict, soft delete, idempotency), settlements (counterparty confirmation rules, immutability), permissions |
| UI integration flows | Vitest + RTL | `src/features/auth/AuthFlows.test.tsx`, `src/features/groups/GroupFlows.test.tsx` | Realistic multi-step flows through the real router/providers/repository: login redirect + demo quick-fill, bad credentials, invite join as Mia (single use), group create/open, add/edit/delete expense, stale-version conflict + reload, confirm/record settlement, offline save blocking, owner settings/invites, non-owner read-only notice |
| URL, navigation & redirect helpers | Vitest | `src/lib/appUrls.test.ts`, `src/lib/navigation.test.ts` | Base-path-aware auth/invite URLs for GitHub Pages project sites (`/splitly/`), `?next=` round-tripping and rejection of external targets, signup confirmation redirect composition |
| Browser E2E + accessibility | Playwright + axe | `e2e/auth.spec.ts`, `e2e/expenses.spec.ts`, `e2e/balances.spec.ts`, `e2e/groups.spec.ts` | Desktop Chromium and Pixel 7 projects: auth + validation + demo sign-up, route protection, expenses (equal remainder, exact split, edit/delete, offline, cross-tab live sync), settlements (confirm, record/cancel, suggested prefill, overpayment warning that still allows saving), group creation (Toman), invite link format + revoke + revoked link rejection, owner rename vs non-owner, copy summary, tabs, automatable WCAG A/AA checks (light + dark) |

Unit/integration tests run against the demo repository in jsdom. Playwright tests run against the production build served by `vite preview`. Multi-user scenarios are covered at the repository and RTL integration level; Playwright uses the seeded counterparty state and cross-tab syncing because separate browser contexts do not share the demo `localStorage` database.

See [`docs/verification.md`](docs/verification.md) for the exact commands and output from the latest verification run in this environment, including what could **not** be verified here.

---

## Deployment (GitHub Pages — self-hosted)

**Live site:** https://mmatinmobini.github.io/splitly/

The app is deployed as a static site by [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) on every push to `main`:

1. Install with `npm ci`, lint, run the Vitest suite, and build (`npm run build` type-checks first).
2. Build with `VITE_BASE_PATH=/splitly/` so Vite emits assets under `/splitly/` and `import.meta.env.BASE_URL` carries the base path. `BrowserRouter` uses the same base as its `basename`, and auth redirects and invite links are generated with `absoluteAppUrl()` so they keep the base path too.
3. Copy `dist/index.html` to `dist/404.html` so GitHub Pages serves the SPA shell for deep links like `/splitly/groups/:id` and `/splitly/join/:token` on a hard refresh.
4. Upload the `dist` artifact and deploy with the official Pages actions.

**Supabase mode is optional.** Set repository variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Settings → Secrets and variables → Actions → Variables**; when they are unset, the live site runs in Demo mode. In Supabase Auth, add `https://<user>.github.io/splitly/**` (including `/splitly/reset-password`) as redirect URLs.

To reproduce the Pages build locally:

```powershell
$env:VITE_BASE_PATH = '/splitly/'
npm run build
Copy-Item dist\index.html dist\404.html
npm run preview   # serves at http://localhost:4173/splitly/
```

Change `VITE_BASE_PATH` in the workflow (or set it to `/`) for a renamed repository, a custom domain, or a `<user>.github.io` user site. E2E keeps running against the root-base build served by `vite preview`.

---

## Deployment (Vercel — alternative)

`vercel.json` configures the Vite framework preset, `npm run build`, `dist` output, and an SPA rewrite so deep links like `/groups/:id` and `/join/:token` resolve to `index.html`.

1. Import the repository into Vercel.
2. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Project Settings → Environment Variables (leave both unset to deploy Demo mode).
3. Deploy. `npm run build` type-checks first, so type errors fail the deployment.
4. Add the production domain (and preview domains if desired) to Supabase Auth redirect URLs as described above.

### Bundle layout

`vite.config.ts` splits the build into stable vendor chunks (`react`, `supabase`, `vendor`) plus the app chunk so repeat visitors keep cached dependencies and no single chunk exceeds Vite's 500 kB warning threshold. In Demo-mode builds (no Supabase env vars) the Supabase SDK branch is statically eliminated and tree-shaken out entirely; when both env vars are present at build time, the SDK is emitted as its own `supabase` chunk (~219 kB minified, ~57 kB gzip). Exact sizes from the latest builds are recorded in `docs/verification.md`.

---

## Scope, limitations, and honest notes

- **Implemented and exercised here:** the full demo-mode app, financial engine, mock repository, integration flows, production build, and Playwright/axe suite against the demo repository.
- **Written but not executed here:** the Supabase SQL migrations and the `SupabaseRepository` adapter. This machine had no Supabase CLI, Docker, `psql`, or hosted project credentials. Before presenting this as a live Supabase deployment, run `supabase db push`, regenerate types, and smoke-test: sign-up email confirmation, invite join, expense create/update conflict, settlement confirm, cross-client realtime invalidation, and direct-REST checks that RLS blocks cross-group reads and that clients cannot write financial tables outside RPCs.
- **RLS/RPC review still advised:** security-definer functions are written with explicit `search_path` pinning and membership checks, and internal helpers live in a non-exposed `private` schema with execute revoked from `public`. Review the migrations with `supabase db lint` / a second engineer before trusting them with real data.
- **Demo-mode storage:** demo data, including demo passwords and raw invite tokens, is stored unencrypted in `localStorage`. That is acceptable only for the local demo; Supabase mode stores neither.
- **Out of scope for v1:** leaving/removing members, ownership transfer, group deletion, account deletion, currency changes, editing/deleting confirmed settlements, offline writes, OAuth/MFA/avatars, Persian/RTL localization, notifications/reminders, real payments.
- **Accessibility:** automated axe checks pass on the scanned screens (login, dashboard, group overview/expenses/balances/members/settings, dark theme). That is not a substitute for a manual screen-reader and keyboard-only audit, which has not been done here.
- **Performance:** no numeric Lighthouse/Core Web Vitals measurements have been taken in this environment; claims are limited to build size and the architectural choices above.
- **Playwright browsers:** Playwright's bundled Chromium download was unreachable in this environment, so E2E was executed using the installed Google Chrome via `PLAYWRIGHT_CHANNEL=chrome`. The tests themselves are browser-channel agnostic.

---

## Documentation

- [`docs/phase-1-plan.md`](docs/phase-1-plan.md) — product decisions (D1–D6), permission matrix, functional requirements, business invariants, state models, and the architecture that was implemented.
- [`docs/verification.md`](docs/verification.md) — exact commands, results, and known gaps from the latest verification run.
- [`docs/resume-bullets.md`](docs/resume-bullets.md) — portfolio/resume bullets grounded only in implemented and verified work.
- [`CHANGELOG.md`](CHANGELOG.md) — release history, starting with version 0.2.0.
