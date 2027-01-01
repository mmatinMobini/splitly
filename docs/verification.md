# Splitly — Verification Record

**Date:** 2026-12-30
**Scope:** Final verification pass after implementing all phases and fixing the last E2E/accessibility findings.
**Rule followed:** Only commands actually run and their observed output are recorded below. Everything that could not be verified in this environment is listed explicitly in [Not verified here](#not-verified-here).
**Update (2027-01-01):** Git history, additional bug fixes, and the GitHub Pages deployment are recorded in [Follow-up pass — 2027-01-01](#follow-up-pass--2027-01-01). The statements below about git, Vercel, and test counts describe the 2026-12-30 pass only. The later UI redesign is recorded in [UI redesign pass — 2027-01-01](#ui-redesign-pass--2027-01-01).

---

## Environment

| Item | Value |
| --- | --- |
| OS / shell | Windows, PowerShell |
| Node / npm | Node `v24.21.0`, npm `11.19.0` |
| Browser used for E2E | System Google Chrome `159.0.8154.113` via `PLAYWRIGHT_CHANNEL=chrome` |
| Not available | Supabase CLI, Docker, `psql`, Vercel CLI, hosted Supabase project credentials, Playwright bundled Chromium download |
| Git | No repository initialized; nothing committed or pushed |

---

## Summary of results

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `npm run typecheck` | **Pass** — `tsc --noEmit`, exit code 0 |
| Lint | `npm run lint` | **Pass** — ESLint, exit code 0, no warnings |
| Unit + integration tests | `npm test` | **Pass** — 5 files, **68 tests passed** (latest run 23.39 s) |
| Production build | `npm run build` | **Pass** — `tsc --noEmit` + Vite build, 2,501 modules, built in 3.90 s, no chunk-size warning |
| Supabase-mode build check | Dummy `VITE_SUPABASE_*` env + `npx vite build --outDir dist-supabase-check --emptyOutDir` | **Pass** — exit 0, built in 3.83 s; verifies bundling only; temp output removed |
| Browser E2E + a11y | `$env:PLAYWRIGHT_CHANNEL='chrome'; npx playwright test --reporter=list` | **Pass** — **36 passed** (18 scenarios × 2 projects, 3.1 min) |

---

## Unit and integration tests (`npm test`)

Vitest 5.1.2, jsdom, React Testing Library, jest-dom, user-event. Tests run against the seeded local `MockRepository` through the real router, providers, and UI.

| File | Tests | What it covers |
| --- | ---: | --- |
| `src/domain/finance/finance.test.ts` | 16 | Minor-unit parsing/formatting per currency (Toman 0 decimals, USD/EUR 2 decimals), max bounds, equal splits with deterministic remainder, exact splits, percentage splits in basis points with largest-remainder rounding and join-order tie-breaks, zero-sum balances, confirmed-only settlements, greedy suggestion determinism/tie-breaks, summary text |
| `src/features/expenses/expenseFormModel.test.ts` | 12 | Building split requests from form state, participant toggles, distribute-evenly, exact/percentage validation errors, Toman decimal rejection |
| `src/data/mock/MockRepository.test.ts` | 26 | Auth, groups, permissions, invitations (expiry 1/7/30 days, single use, revocation, raw token returned once, only hash stored), expenses (optimistic version conflict, soft delete, idempotency key), settlements (pending/confirmed/rejected/cancelled rules, counterparty-only confirm/reject, creator-only cancel, immutability, idempotency) |
| `src/features/auth/AuthFlows.test.tsx` | 4 | Login redirect/return path, demo quick-fill, incorrect credentials, auth form behavior through the real app providers |
| `src/features/groups/GroupFlows.test.tsx` | 10 | Group creation/open, adding/editing/deleting expenses, stale-version conflict with reload, confirming and recording settlements, offline save blocking, owner settings and invitations, invite join as a second seeded user (single use), non-owner read-only notice |
| **Total** | **68** | **5 files, all passed** |

Latest output:

```
 Test Files  5 passed (5)
      Tests  68 passed (68)
   Duration  23.39s
```

---

## Production build (`npm run build`)

```
✓ 2501 modules transformed.
dist/index.html                                                     1.90 kB │ gzip:  0.81 kB
dist/assets/vendor-D3Z6KsK8.css                                    16.46 kB │ gzip: 10.11 kB
dist/assets/index-DMsJRJ5l.css                                     45.23 kB │ gzip:  8.73 kB
dist/assets/rolldown-runtime-Dl_DZoUm.js                            0.59 kB │ gzip:  0.35 kB
dist/assets/index-CrwewIX3.js                                     150.68 kB │ gzip: 37.49 kB
dist/assets/vendor-CjPyleY3.js                                    168.40 kB │ gzip: 51.74 kB
dist/assets/react-B6iJ_ddL.js                                     256.85 kB │ gzip: 81.65 kB
✓ built in 3.90s
```

(Plus 12 self-hosted Manrope / Instrument Serif `woff2` files, 5.86–23.58 kB each. Hashes change between builds.)

- No chunk-size warning. The largest JavaScript chunk is `react` at 256.85 kB minified / 81.65 kB gzip.
- In this Demo-mode build (no Supabase env vars) the Supabase SDK is statically eliminated and tree-shaken, so no `supabase-*.js` chunk is emitted.

### Supabase-mode build check

To confirm the Supabase branch still compiles and splits cleanly when configured, the production bundle was also built once with placeholder env values:

```
$env:VITE_SUPABASE_URL='https://example.supabase.co'
$env:VITE_SUPABASE_ANON_KEY='test-anon-key'
npx vite build --outDir dist-supabase-check --emptyOutDir
```

Result: exit 0, built in 3.83 s, with these JS chunks:

| Chunk | Minified | gzip |
| --- | ---: | ---: |
| `index-*.js` (app) | 140.25 kB | 35.57 kB |
| `vendor-*.js` | 168.40 kB | 51.74 kB |
| `supabase-*.js` | 218.68 kB | 56.64 kB |
| `react-*.js` | 256.85 kB | 81.65 kB |
| `rolldown-runtime-*.js` | 0.59 kB | 0.35 kB |

The placeholder output directory was deleted afterwards. This verifies bundling only — not the runtime behavior of `SupabaseRepository` (see below).

---

## Browser E2E and accessibility (`npx playwright test`)

Playwright 1.66.1, production build served by `vite preview` on `127.0.0.1:4173`, `reducedMotion: 'reduce'`. Two projects: `chromium` (Desktop Chrome) and `mobile-chromium` (Pixel 7).

Run with the system Chrome channel because Playwright's browser download stalled in this environment:

```powershell
$env:PLAYWRIGHT_CHANNEL='chrome'
npx playwright test --reporter=list
```

**Result: 36 passed** (18 tests × 2 projects, 3.1 minutes, exit code 0).

| Spec | Tests per project | Runs | Coverage |
| --- | ---: | ---: | --- |
| `e2e/auth.spec.ts` | 4 | 8 | Protected-route redirect, demo sign-in and sign-out, bad credentials error, sign-up validation and demo account creation into an empty workspace, axe scan of the login page |
| `e2e/expenses.spec.ts` | 5 | 10 | Equal split with deterministic remainder (€10.00 / 3 → €3.34, €3.33, €3.33), exact split validation + Distribute evenly + save, edit expense, soft-delete expense, offline save blocking and reconnect, cross-tab live invalidation via `storage` event |
| `e2e/balances.spec.ts` | 4 | 8 | Counterparty confirms pending payment, record pending payment + creator cancel, overpayment warning (advisory; still recordable), prefill from suggested transfer |
| `e2e/groups.spec.ts` | 5 | 10 | Create Toman group, generate single-use invite link and revoke it, revoked link rejected on `/join/:token`, owner renames group while non-owner sees read-only notice, group tabs + copyable summary + mobile bottom nav (desktop sidebar on desktop), axe scans of core screens, dark-theme axe scan |
| **Total** | **18** | **36** | |

### Automated accessibility scans

Tool: `@axe-core/playwright` with rule tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`.

Scanned and passing on **both** desktop and Pixel 7 projects:

- Login page
- Groups dashboard (`/groups`)
- Group overview (`/groups/g-lisbon`)
- Group tabs: `expenses`, `balances`, `members`, `settings`
- Group overview in dark theme (`data-theme="dark"`)

Two real issues were found and fixed during this verification pass:

1. **WCAG 2.5.3 Label in Name (login page):** demo buttons had visible text "Use" but `aria-label` beginning with "Fill demo credentials…". `aria-label` now starts with the visible text ("Use demo account for {name}"), and tests were updated.
2. **`scrollable-region-focusable` (mobile balances tab):** the member-balances table's horizontal scroll container was not keyboard-focusable on small screens. It is now a focusable `<div role="region" aria-label="Member balances table" tabIndex={0}>` with a visible focus ring, so keyboard users can scroll the table.

Scans outside these screens (e.g., every dialog state, forgot/reset password pages, error states) were not run.

---

## Not verified here

These items are implemented or configured in the repository but were **not executed or measured** in this environment. Do not present them as verified:

1. **Supabase database migrations** (`supabase/migrations/20261230000001_schema.sql`, `20261230000002_rpc.sql`): never run. No Supabase CLI, Docker, `psql`, or project credentials were available. Tables, constraints, triggers, RLS policies, `SECURITY DEFINER` RPCs, and the `realtime.send` / `realtime.messages` broadcast policy have not been applied to Postgres.
2. **`SupabaseRepository` runtime behavior**: SQL is never exercised. Auth calls, RPC argument names, row mapping (`rows.ts`), SQLSTATE-to-`AppError` mapping (`errors.ts`), and private Broadcast subscription (`group:<id>`) are unverified against a live project.
3. **Live multi-user realtime**: realtime invalidation was tested only through the Demo repository's `storage` event across two tabs of one browser. Two separate devices/users against Supabase Realtime were not tested.
4. **Email delivery flows**: Supabase email confirmation and password-reset redirects were not tested against a hosted project. The Forgot Password and Reset Password screens exist but have no automated tests; the Demo repository's reset flow is local-only.
5. **RLS negative tests**: no direct-REST/PostgREST tests were run to prove cross-group reads, non-member writes, or direct table writes are rejected.
6. **Vercel deployment**: `vercel.json` and `.env.example` are included and `npm run build` passes locally, but nothing was deployed; the SPA rewrite and production env handling are unverified on Vercel.
7. **Playwright bundled Chromium**: the browser download stalled in this environment, so E2E ran through system Chrome. Edge was detected as an alternative channel but not used for the full suite.
8. **Performance metrics**: no Lighthouse, Core Web Vitals, memory, or network profiling was run. Only bundle sizes are measured.
9. **Manual accessibility audit**: no screen-reader (NVDA/VoiceOver) or manual keyboard-only pass was performed; results are limited to automated axe checks on the screens listed above.
10. **Git history / commit**: no repository was initialized and no commit or push was made.

### Recommended first steps on a machine with Supabase access

```bash
supabase link --project-ref <ref>
supabase db push
npm run db:types
```

Then smoke-test in a browser with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` set:

- Sign up (with and without email confirmation), sign in, sign out, password reset to `/reset-password`.
- Create a group, create an invite, join from a second account, confirm the invite is single-use and that revocation works.
- Add/edit/delete an expense; confirm shares stored in `expense_shares` match the client preview; edit the same expense from two browsers to see the stale-version conflict.
- Record a settlement from one account and confirm/reject it from the other; verify pending settlements do not move balances.
- Confirm realtime updates arrive in the second browser with private channels enabled, and that duplicate/out-of-order signals only cause refetches.
- With the anon key, verify via REST/PostgREST that a non-member cannot read another group's rows or write directly to `expenses`, `expense_shares`, or `settlements`.

---

## Follow-up pass — 2027-01-01

**Scope:** Bug fixes found while preparing a self-hosted deployment, test hardening, and live verification of the GitHub Pages site.

### Repository and branches

The project is now a public GitHub repository: **https://github.com/mmatinMobini/splitly**

| Branch | Purpose | Head commit |
| --- | --- | --- |
| `main` | Baseline plus `--no-ff` merges of every fix and the deployment config | `247a085` |
| `fix/base-path-aware-app-urls` | Base-path-aware auth redirect and invite URL helpers | `4e05ec3` |
| `fix/test-timeout-hardening` | Async query and test timeout hardening for parallel jsdom workers | `108b729` |
| `fix/signup-confirmation-next` | Preserve `?next=` through sign-up email confirmation redirect | `f028b2d` |
| `deploy/github-pages` | GitHub Pages workflow, `VITE_BASE_PATH` support, router basename, docs | `94f4825` |

### Bugs fixed

1. **Redirects and invite links dropped the deploy base path.**
   - *Reproduced by inspection:* the app was going to be served from `/splitly/`, but sign-up `emailRedirectTo`, password-reset `redirectTo`, and generated invite links all used root-relative or bare `window.location.origin` URLs, so they pointed at `/login`, `/reset-password`, and `/join/<token>` outside the project site.
   - *Fix:* new `src/lib/appUrls.ts` (`withBasePath`, `absoluteAppUrl`, `routerBasename`) built on `import.meta.env.BASE_URL`; `SignUpPage`, `SupabaseRepository.requestPasswordReset`, and `InviteDialog` now use it. Unit tests in `src/lib/appUrls.test.ts` (5 tests) cover `/`, `/splitly/`, messy base strings, the default Vite base, and router basename normalization.
   - *Live guard:* the deployed site check confirmed generated invite links have the form `https://mmatinmobini.github.io/splitly/join/<64 hex chars>`.
2. **Full test runs flaked under parallel CPU load.**
   - *Reproduced:* two concurrent `npx vitest run --reporter=verbose` runs on this 4-CPU machine both failed in `AuthFlows.test.tsx` with `TestingLibraryElementError: Unable to find role="heading" and name "Your groups"` / `"Lisbon Trip"` — the default 1 s Testing Library `asyncUtilTimeout` and 5 s Vitest timeout expired under contention.
   - *Fix:* `src/test/setup.ts` sets `configure({ asyncUtilTimeout: 5000 })`; `vite.config.ts` sets `testTimeout: 15000` with a comment.
   - *Guard:* two concurrent full runs then both exited 0 with 68/68 passing (47.02 s and 46.87 s). Later full run after all changes: 7 files, **77/77 passed**.
3. **Email confirmation discarded the post-login destination.**
   - *Reproduced by inspection:* `SignUpPage` sent `emailRedirectTo` to `/login`, dropping the `?next=` parameter (used for group invite links) even though the confirmation screen links and the Supabase Auth flow preserve `next`.
   - *Fix:* `emailRedirectTo` is now `absoluteAppUrl(buildLoginPath(next))`; the "Already have an account?" link reuses `buildLoginPath(next)`. Tests in `src/lib/navigation.test.ts` (4 tests) cover round-tripping, base-path composition (`https://mmatinmobini.github.io/splitly/login?next=%2Fjoin%2Ftoken-123`), rejection of external/malformed `next` targets, and invite-path detection.
   - *Not live-verified:* actual confirmation email delivery still requires a hosted Supabase project.

### Local checks (after all fixes, on `main`)

| Check | Command | Result |
| --- | --- | --- |
| TypeScript + Lint | `npm run typecheck`, `npm run lint` | **Pass** — exit 0 |
| Unit + integration tests | `npm test` | **Pass** — 7 files, **77 tests passed** (49.68 s) |
| Default production build (base `/`) | `npm run build` | **Pass** — exit 0 |
| Pages build (base `/splitly/`) | `$env:VITE_BASE_PATH='/splitly/'; npm run build` | **Pass** — `dist/index.html` references `/splitly/assets/...` and `/splitly/favicon.svg` |
| Browser E2E + a11y | `$env:PLAYWRIGHT_CHANNEL='chrome'; npx playwright test --reporter=list` | **Pass** — **36 passed** (3.0 min), run against the default-base preview build |

### GitHub Pages deployment

- Repository Pages was enabled with `build_type=workflow` (`gh api --method POST repos/mmatinMobini/splitly/pages -f build_type=workflow`).
- `.github/workflows/deploy-pages.yml` runs on pushes to `main` (and `workflow_dispatch`): `npm ci` → `npm run lint` → `npm test` → `npm run build` with `VITE_BASE_PATH=/splitly/` → copy `dist/index.html` to `dist/404.html` → configure, upload, and deploy with the official Pages actions. Supabase vars are read from repository variables and are currently unset, so the deployment runs in Demo mode.
- Workflow run **`53104538614`** on commit `247a085`: **success** — build job 32 s, deploy job 10 s.
- **Live site:** https://mmatinmobini.github.io/splitly/

Live checks run against the deployed site:

| Check | Observed |
| --- | --- |
| `GET /splitly/` | HTTP 200, references `/splitly/assets/index-*.js` |
| `GET /splitly/favicon.svg` | HTTP 200 |
| `GET /splitly/login` and `GET /splitly/groups/g-lisbon?tab=expenses` | HTTP 404 with the SPA shell (`id="root"`, `/splitly/assets/`), which is expected: GitHub Pages serves `404.html` as the fallback document |
| Browser check (Playwright + system Chrome) on `/splitly/login` | Login screen renders from the 404 fallback; demo sign-in navigates to `https://mmatinmobini.github.io/splitly/groups` |
| Group navigation and hard refresh of `/splitly/groups/g-lisbon?tab=settings` | Group page ("Lisbon Trip") renders and URL stays under `/splitly/` |
| Invite link generation on the live site | `https://mmatinmobini.github.io/splitly/join/<64 hex chars>` |
| `/splitly/account` then Sign out | Profile renders; sign-out lands on `https://mmatinmobini.github.io/splitly/login` |
| Browser console/page errors during the live check | None (ignoring the expected document 404 status for deep-link navigations) |

### Still not verified in this pass

- Live Supabase mode on the deployed site: no hosted project credentials exist, the workflow variables are unset, and the live checks above ran entirely in Demo mode. Email confirmation/reset redirects and invite links under Supabase Auth must be smoke-tested once real credentials are configured (redirect allow-list must include `https://mmatinmobini.github.io/splitly/**`, including `/splitly/reset-password` and `/splitly/login`).
- GitHub Actions test results on Linux were observed only as a passing job; the detailed test counts above are from the local Windows run.
- A custom domain, renamed repository, or `<user>.github.io` user-site deployment (which would use `VITE_BASE_PATH=/`) was not deployed or tested.
- The Supabase-mode build and the Vercel alternative deployment remain unverified on those platforms.

---

## UI redesign pass — 2027-01-01

**Scope:** Visual and interaction redesign on branch `feature/ui-redesign`: bright light/dark design system, highlights slider under the navigation bar, charts, glass cards, CSS 3D accents, and tab transitions. No new npm dependencies were added.

### Changes

- **Design tokens and utilities (`src/styles/index.css`, `index.html`, `public/favicon.svg`):** bright violet/sky/mint/coral palette with cool paper-white light surfaces and deep indigo dark surfaces; matching chart colors, glass/gradient canvas utilities, bar/donut animation helpers, 3D orb and pointer-tilt utilities, directional tab keyframes, and a global `prefers-reduced-motion` override. Theme-color meta tags and a gradient split-mark favicon were updated to match.
- **Highlights slider (`src/components/layout/HighlightsSlider.tsx`, mounted in `AppShell` above the routed page):** three illustrative slides, 6.5 s autoplay, pause/play, previous/next, dot buttons, hover/focus/hidden-tab pause, `aria-hidden`+`inert` inactive slides, pause control hidden and autoplay off under reduced motion.
- **Charts (`src/components/charts/Charts.tsx`, `chartColors.ts`):** dependency-free accessible `DonutChart`, `DivergingBars`, and `PaidVsShareChart` using HTML legends/values and theme variables. Overview shows "Spending by member" and "Paid vs share"; Balances shows "Net balance by member"; Groups shows "Your balance by group" with exposure scaled within each group's own spending so currencies are never combined.
- **Tab transitions (`GroupDetailPage.tsx`):** directional `animate-tab-forward` / `animate-tab-backward` panel animations and a sliding gradient pill indicator, preserving existing tab names, `?tab=` URL replacement, and E2E selectors.
- **Restyling:** `AppShell`, `AuthLayout` (gradient mesh, CSS orbs, `TiltCard` preview), `LoginPage`, `AuthCard`, `AccountPage`, `GroupsPage`, `GroupCard`, `Button`, `Feedback`, `ExpensesTab`, `MembersTab`, and `SettingsTab` share the new bright tokens while preserving existing accessible names, visible copy, and functional behavior.

### Local checks (on `feature/ui-redesign` working tree)

| Check | Command | Result |
| --- | --- | --- |
| TypeScript + Lint | `npm run typecheck`, `npm run lint` | **Pass** — exit 0 (fixed a `react-refresh/only-export-components` lint error by moving chart color helpers to `chartColors.ts`) |
| Unit + integration tests | `npm test` | **Pass** — 7 files, **77 tests passed** (35.47 s) |
| Default production build (base `/`) | `npm run build` | **Pass** — exit 0; JS chunks `react` 256.85 kB (81.65 kB gzip), `index` 176.01 kB (43.17 kB gzip), `vendor` 169.96 kB (52.26 kB gzip); CSS `index` 57.30 kB (10.72 kB gzip), `vendor` 16.46 kB (10.11 kB gzip) |
| Pages build (base `/splitly/`) | `$env:VITE_BASE_PATH='/splitly/'; npm run build` | **Pass** — `dist/index.html` references `/splitly/assets/...` and `/splitly/favicon.svg` |
| Browser E2E + a11y + reduced motion | `$env:PLAYWRIGHT_CHANNEL='chrome'; npx playwright test --reporter=list` | **Pass** — **36 passed** (2.7 min), desktop Chromium and Pixel 7, including light/dark axe scans and reduced-motion run |
| Interaction + visual QA (Playwright + system Chrome against local preview) | custom scripts (not committed) | Carousel: initial slide 1, dot navigation, next/previous, pause/play toggle, autoplay advances after 6.5 s with pointer outside, reduced-motion context hides pause and does not autoplay. Tabs: `animate-tab-forward` on Overview→Expenses and `animate-tab-backward` on return. Screenshots reviewed for login (light/dark), groups (light/dark, full page), group Overview/Balances/Expenses (light/dark), Account (light/dark), and mobile 390×844 login/groups/group. No page errors or console errors were reported. |

### Accessibility and selector safeguards verified

- Chart legends and chart rows use `div role="list"` / `div role="listitem"` (never `ul`/`li`), chart SVG has no `<text>`, and decorative shapes are `aria-hidden`, so existing `li` filters, `getByText`, and strict `Lisbon Trip` link queries are unaffected.
- Contrast tokens and all six avatar tones meet WCAG AA (≥ 4.5:1) on both themes; axe scans in E2E pass on light and dark screens.
- The carousel contains no headings or colliding call-to-action names, and its pause control is absent under `prefers-reduced-motion: reduce`.

### GitHub Pages deployment and live checks

- Merge commit **`2dc559f`** on `main` (`merge: bright UI redesign with charts, highlights slider, and tab transitions`); `feature/ui-redesign` was pushed at `12c6eb3`. README and verification docs were updated before the merge.
- Workflow run **`53115572449`** (`Deploy to GitHub Pages`): **success** in 43 s. The deployed asset hashes (`index-BF_ky3K1.js`, `index-CNp9KOuG.css`, `vendor-Cl5BsJtr.js`) match the local `VITE_BASE_PATH=/splitly/` build.
- Live checks against https://mmatinmobini.github.io/splitly/ with Playwright + system Chrome:
  - `/splitly/` returns HTTP 200 with light/dark `theme-color` metas, `/splitly/favicon.svg` (HTTP 200), and `/splitly/assets/...` references.
  - Existing live check passed: deep-link `/splitly/login`, demo sign-in → `/splitly/groups`, group navigation, hard refresh on `/splitly/groups/g-lisbon?tab=settings`, invite link `https://mmatinmobini.github.io/splitly/join/<64 hex>`, `/splitly/account`, and sign-out → `/splitly/login`.
  - Redesign-specific live check passed with no browser console/page errors (ignoring expected deep-link document 404 statuses): login headline "Zero mental math." visible; carousel region "Splitly highlights" with pause control present; groups "Your balance by group" chart; Overview "Spending by member" and "Paid vs share" charts; Balances "Net balance by member" chart; Account dark-theme switch produces body background `rgb(10, 15, 31)`.
- A docs-only commit recording these results was pushed to `main` after verification.
