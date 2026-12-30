# Splitly — Resume Bullets

Every claim below maps to code in this repository. Numbers come from the verification run recorded in [`verification.md`](verification.md). Items that were written but could not be executed in this environment (hosted Supabase, Vercel deployment) are labeled as such.

---

## Project entry (long form)

**Splitly — Expense-sharing web app for friends** · *Portfolio project*
React 19 · TypeScript (strict) · Vite · Tailwind CSS v4 · TanStack Query · React Router · Supabase (Postgres, Auth, Realtime) · Vitest · Playwright

- Built a mobile-first expense-sharing SPA supporting email/password auth, multi-currency groups (Toman as whole integers, USD/EUR as cents), expiring single-use invitation links, expense CRUD, equal/exact/percentage splits, group balances, and counterparty-confirmed settlements.
- Designed a pure, framework-free TypeScript financial engine on integer minor units with deterministic remainder allocation (largest-remainder for percentages, earliest-join order for ties), zero-sum balance reconciliation, and greedy suggested settlements — covered by 16 domain unit tests.
- Modeled a Supabase/PostgreSQL backend (normalized tables, composite foreign keys, check constraints, partial unique indexes, RLS policies, and `SECURITY DEFINER` RPCs for atomic multi-row writes) with SHA-256-hashed invite tokens, optimistic `version` concurrency control, and idempotency keys; isolated all data access behind a typed `SplitlyRepository` contract with a seeded in-browser demo adapter and a Supabase adapter.
- Implemented realtime cache invalidation (minimal private Broadcast signals with no financial payload that trigger TanStack Query refetches) and honest offline behavior: writes are disabled with an explanation while offline, previously loaded data stays visible, reconnecting refetches, and stale edits surface a conflict with a reload option rather than overwriting newer data.
- Built an accessible, token-driven design system with light/dark/system themes, a responsive desktop sidebar → mobile bottom-nav shell, focus-trapped dialogs, keyboard-scrollable financial tables, and `prefers-reduced-motion` support; automated axe-core WCAG 2.0/2.1/2.2 A/AA scans pass on the login page, groups dashboard, every group tab, and the dark theme on desktop and Pixel 7 mobile profiles.
- Verified with **68 Vitest + React Testing Library tests** across 5 files and **36 Playwright end-to-end runs** (18 scenarios × desktop Chromium and Pixel 7), including cross-tab live sync, offline save blocking, settlement confirmation rules, stale-edit conflicts, invitation lifecycle, and accessibility scans. Production build: largest chunk ~257 kB minified (~82 kB gzip), with the Supabase SDK emitted as a separate ~219 kB (~57 kB gzip) chunk when enabled.

---

## Short version (for a compact resume)

**Splitly — Expense-sharing web app** — React 19, TypeScript, Tailwind CSS v4, TanStack Query, Supabase, Playwright

- Built a mobile-first expense-sharing app with multi-currency groups, expiring single-use invite links, equal/exact/percentage splits, zero-sum balances, and counterparty-confirmed settlements.
- Architected a framework-free integer financial engine (deterministic remainder handling, greedy settlement suggestions) behind a typed repository boundary, with a seeded local demo adapter and a Supabase adapter backed by RLS and security-definer RPCs for atomic, permission-checked writes.
- Verified with 68 Vitest/RTL tests and 36 Playwright E2E runs (desktop + Pixel 7) including automated WCAG A/AA axe scans in light and dark themes; production build has no JavaScript chunk above 500 kB.

---

## Three strongest, skills-first bullets

- **Financial correctness:** Built an integer-only TypeScript financial engine for three split methods with deterministic remainder distribution, percentage basis-point arithmetic, and zero-sum balance invariants, mirrored by PostgreSQL validation functions.
- **Secure full-stack design:** Authored a Supabase schema and RPC layer enforcing a two-role permission matrix through RLS and `SECURITY DEFINER` functions, with hashed invite tokens, idempotent creates, soft deletes, and optimistic concurrency — abstracted behind a swappable repository interface.
- **Quality and accessibility:** Reached 68 unit/integration tests and 36 Playwright runs across desktop and mobile profiles, with axe-core WCAG A/AA scans passing across core screens in both themes, plus offline, conflict, cross-tab realtime, and reduced-motion coverage.

---

## Do NOT claim (not verified here)

Use these honest caveats in interviews if asked; do not add the excluded claims to a resume.

- ❌ **Live Supabase deployment, hosted RLS enforcement, or live realtime.** The SQL migrations and `SupabaseRepository` are written but were **never executed** — this machine had no Supabase CLI, Docker, `psql`, or project credentials. They need `supabase db push` plus smoke tests first.
- ❌ **Production deployment on Vercel or a live URL.** `vercel.json` and env configuration are included, and the production build succeeds, but no deployment was performed here.
- ❌ **Lighthouse / Core Web Vitals scores.** No numeric performance audit was run. Only measured bundle sizes are reported.
- ❌ **Manual screen-reader audit.** Automated axe scans pass on the tested screens; a manual screen-reader/keyboard audit was not performed.
- ❌ **Bundled Playwright Chromium.** Playwright's browser download was unavailable here; E2E was executed via system Google Chrome (`PLAYWRIGHT_CHANNEL=chrome`).
- ❌ **"Minimum" settlement algorithm.** The app explicitly states suggestions are convenient, not guaranteed to minimize transfer count.
- ❌ **Offline writes / PWA / native app.** Offline mode intentionally blocks writes; there is no service worker or offline queue.

---

## Likely interview follow-up questions (be ready)

1. **Why integer minor units?** Floating-point cannot represent most decimal money exactly; integer arithmetic plus explicit rounding rules makes splits deterministic and auditable. Toman has 0 decimals, USD/EUR have 2; all three map to integer minor units with a shared maximum.
2. **How are remainders allocated?** Equal splits give `floor(total / n)` to everyone and one extra minor unit to the earliest-joined participants; percentages convert to basis points summing to 10,000 and use the largest-remainder method with join order as a deterministic tie-breaker. The database recomputes canonical shares inside the write RPC.
3. **Why counterparty-confirmed settlements?** Neither party can unilaterally alter group balances. Pending records are inert; the counterparty confirms or rejects; the creator may cancel; confirmed records are immutable and corrected with an opposite settlement.
4. **Why refetch on realtime signals instead of applying payloads?** The database is the source of truth. Signals carry no financial amounts, so duplicated, delayed, or out-of-order signals only cause a safe refetch.
5. **How do conflicts work?** Expenses carry a `version`; updates and deletes require the loaded version. A stale write returns a conflict and the UI offers "Reload latest" rather than silently overwriting.
6. **What would you do before production?** Run migrations against a real Supabase project, add SQL/RLS integration tests (including negative cross-group access and trigger checks), configure auth redirect URLs and email confirmation, enable backups, run Lighthouse/CWV measurements, and perform a manual accessibility audit.
