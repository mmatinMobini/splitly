# Splitly — Verification Record

**Date:** 2026-12-30
**Scope:** Final verification pass after implementing all phases and fixing the last E2E/accessibility findings.
**Rule followed:** Only commands actually run and their observed output are recorded below. Everything that could not be verified in this environment is listed explicitly in [Not verified here](#not-verified-here).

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
