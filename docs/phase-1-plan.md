# Splitly — Phase 1: Planning and System Design

**Status:** Approved and implemented as Splitly v1. Sections 1–3 are the approved plan, retained as written; §4 records how the shipped implementation aligns with it and what remains unverified. See the [README](../README.md) for setup and as-built architecture, and [verification.md](verification.md) for test evidence.

**Date:** 2026-12-30

**Purpose of this document:** Define what Splitly will build, how it will be structured, how money and permissions remain correct, and which product decisions must be settled before implementation begins.

---

## 1. Executive Summary

Splitly is a mobile-first expense-sharing web app for friends. A group chooses one currency, invites members through expiring shareable links, records shared expenses with equal, exact, or percentage splits, and sees who owes whom. Members can record settlements, but a settlement only changes balances after the counterparty confirms it.

The product is intentionally smaller than Splitwise: one payer per expense, one currency per group, no currency conversion, no automatic payments, and no offline write queue. The quality bar is higher than the feature count: money arithmetic must always reconcile, permissions must be enforced in PostgreSQL rather than only in the UI, realtime must not be trusted as a data source, and every core flow must work with keyboard, screen readers, slow networks, and failures.

### 1.1 Goals

- Make “who owes whom?” immediately understandable on a phone.
- Keep every financial total exact, integer-based, deterministic, and validated by the database.
- Demonstrate production-minded React/TypeScript architecture and Supabase security.
- Ship a polished, accessible, responsive interface suitable for a portfolio case study.

### 1.2 MVP scope

- Email/password registration, sign-in, sign-out, email confirmation, and password reset.
- Groups with a name and one immutable currency: Toman (`TOMAN`, 0 decimals), US dollars (`USD`, 2 decimals), or euros (`EUR`, 2 decimals).
- Group membership with `owner` and `member` roles.
- Shareable invitation links with server-side expiry, revocation, and single-use joining.
- Add, view, edit, and soft-delete expenses: description, amount, date, one payer, and participating members.
- Split methods: equal, exact amounts, and percentages. Remainders are allocated deterministically and shares always sum to the expense amount.
- Group totals, per-member paid/owed/net balances, and greedy suggested settlements.
- Settlement lifecycle: pending, confirmed, rejected, cancelled. Only confirmed settlements affect balances.
- Realtime updates for group-scoped changes, with refetching, duplicate-event tolerance, reconnection, and conflict handling.
- Dark/light themes, copyable text summary, mobile bottom navigation, desktop sidebar, and complete loading, empty, error, and offline states.
- Reusable design tokens and accessible forms and dialogs.

### 1.3 Explicitly out of scope for v1

- Currency conversion or aggregating money across different currencies.
- Multiple payers, itemized receipts, recurring expenses, attachments, comments, notifications, or reminders.
- Member removal, leaving a group, ownership transfer, group deletion, or account deletion.
- Confirmed-settlement editing or deletion (corrections use a new opposite settlement).
- Offline writes, background sync, or a PWA install/offline cache.
- OAuth providers, MFA, avatars, public user search, or contacting non-members.
- Persian/RTL localization; v1 is English/LTR.
- Push notifications, email digests, or a global activity feed.
- Real payment processing.

These exclusions are deliberate scope control. Several can be added later without redesigning the core model; member removal is the most delicate and is discussed in §3.5.

### 1.4 Definition of done for the project

A reviewer can run the app, complete the invite-to-settlement flow on a phone-sized viewport, and verify in automated tests that: splits sum exactly, balances reconcile to zero, unauthorized users are blocked by the database, concurrent edits cannot silently overwrite each other, and the UI meets WCAG 2.2 AA expectations for the implemented flows.

---

## 2. Product Decisions Required Before Implementation

These are proposals, not settled requirements. Each has a recommended default so work can begin once approved. **D1 must be explicit before any settlement code or schema is finalized.**

| ID | Decision | Recommended default | Main trade-off |
| --- | --- | --- | --- |
| D1 | When does a settlement affect balances? | **Counterparty-confirmed.** Either party creates a pending settlement. The other party must confirm before it affects balances. The creator may cancel; the counterparty may reject. Confirmed records are immutable. | Prevents one person unilaterally declaring a debt paid, at the cost of an extra pending state and a confirmation inbox. |
| D2 | Roles and permissions | **Two roles.** Owner can rename the group and edit/delete any expense. Any active member can add expenses and create invitations. An expense may be edited/deleted only by its creator or the owner. Only the settlement creator can cancel; only the counterparty can confirm/reject. | Clear and enforceable, but a payer who did not create an expense must ask its creator or the owner to correct it. |
| D3 | Invitation behavior | **Single-use links.** Expiry selectable as 1, 7, or 30 days (default 7), revocable. The schema includes `max_uses` so multi-use links can be enabled later. Raw token is shown once. | Single-use links are safer and simpler to reason about; a link cannot be reused for several friends. |
| D4 | Authentication and locale | **Email/password only** with email confirmation and reset. **English/LTR**, `en-US` number/date formatting, Toman displayed as “Toman.” No OAuth, MFA, or avatar upload. | Limits accessibility for some users and delays Persian/RTL support, but keeps v1 focused. |
| D5 | Member removal and history | **Defer leave/remove/ownership transfer out of v1.** Membership rows are never removed in the shipped feature set. A future removal feature will require explicit historical-balance rules. | Avoids ambiguous debts and frozen historical expenses; groups cannot expel a member without database/admin intervention. |
| D6 | Realtime and offline behavior | **Private Broadcast invalidation signals + refetch; no offline write queue.** Cached data may stay visible while offline, and mutations are disabled with a clear message. On reconnect, refetch and surface edit conflicts. | Strong consistency and simpler code, but no offline expense entry and slightly more network traffic after each event. |

### 2.1 Why D1 needs an explicit choice

“Record a settlement” can mean three different products:

1. **Sender-declared:** whoever records the payment changes balances immediately. Fast, but either party can unilaterally alter what everyone owes.
2. **Counterparty-confirmed (recommended):** the record stays pending and affects nothing until the other party confirms. It can be rejected or cancelled. This is a small, auditable two-party agreement.
3. **Receiver-only record:** only the receiver can mark a payment received. Simple, but the payer cannot initiate a request and cannot correct a forgotten confirmation.

The recommended model allows either party to initiate while ensuring neither can unilaterally change balances. It requires a `pending` settlement status, explicit transition rules, a pending list visible on mobile and desktop, and realtime invalidation when a status changes.

### 2.2 Permission matrix (with recommended defaults)

| Action | Owner | Member | Not a member | Notes |
| --- | --- | --- | --- | --- |
| View group, members, expenses, balances, settlements | Yes | Yes | No | Enforced by RLS. |
| Rename group | Yes | No | No | Currency is immutable for everyone. |
| Create invitation | Yes | Yes | No | Raw token returned once to creator. |
| View invitation metadata; revoke | Yes | View; revoke only own | No | Owner can revoke any invitation. Raw tokens are never listed. |
| Add expense | Yes | Yes | No | Payer and participants must be active group members. |
| Edit or delete expense | Any | Only if creator | No | Soft delete; optimistic `version` required. |
| Create pending settlement | Yes, if party | Yes, if party | No | Caller must be `from_user` or `to_user`. |
| Confirm or reject pending settlement | Only as counterparty | Only as counterparty | No | Owner role grants no override. |
| Cancel pending settlement | Only as creator | Only as creator | No | Confirmed settlements cannot be changed. |
| Edit own display name | Yes | Yes | No | Only own profile. |
| Remove member, leave group, transfer ownership, delete group | No | No | No | Out of v1. |

---

## 3. Product Requirements

### 3.1 Functional requirements

**Authentication and profile**

- `FR-AUTH-1`: A visitor can register with display name, email, and password; sign in; sign out; request a password reset; and set a new password from the reset link.
- `FR-AUTH-2`: Email confirmation and reset redirects return the user to the correct in-app route without losing an invitation flow.
- `FR-AUTH-3`: Authenticated users can edit their display name (1–50 trimmed characters). Display names are not unique. Emails are never shown to other members.
- `FR-AUTH-4`: Protected routes redirect unauthenticated users to sign-in and return them after authentication. Authenticated users visiting auth pages are redirected to the app.

**Groups and members**

- `FR-GRP-1`: A signed-in user can create a group with a name (1–60 trimmed characters) and a currency; they become its owner.
- `FR-GRP-2`: Users see only groups they belong to. The list shows name, currency, member count, and the user’s net balance for that group.
- `FR-GRP-3`: A group has one currency fixed at creation. The UI explains that currency cannot be changed.
- `FR-GRP-4`: All active members can view the member list with display names and roles. Only the owner can rename the group.
- `FR-GRP-5`: A group’s details, expenses, shares, and settlements are readable only by its active members, enforced in PostgreSQL.

**Invitations**

- `FR-INV-1`: Any active member can create an invitation link. The creator selects expiry of 1, 7, or 30 days; 7 is the default.
- `FR-INV-2`: The raw token appears once in a copyable URL and is never retrievable again. Only a SHA-256 hash is stored.
- `FR-INV-3`: The link works only for an authenticated user, is usable once, and stops working when expired, revoked, or already used.
- `FR-INV-4`: Opening the link while signed out routes through sign-in/registration and then completes the join automatically.
- `FR-INV-5`: An existing active member opening a valid link is returned to the group without consuming the invitation.
- `FR-INV-6`: The creator or owner can revoke an unused invitation. Expired, revoked, and exhausted invitations cannot be revived.
- `FR-INV-7`: Invalid, expired, revoked, and used links show the same generic failure message.

**Expenses and splits**

- `FR-EXP-1`: Any active member can add an expense with description (1–120 trimmed characters), amount greater than zero in the group currency, expense date, one payer, at least one participating member, and a split method.
- `FR-EXP-2`: The payer must be an active member but need not be a participant. Every participant must be an active member and receive a positive share.
- `FR-EXP-3`: Equal split divides the amount as evenly as possible in minor units; leftover minor units go one each to the earliest-joined participants.
- `FR-EXP-4`: Exact split lets the user enter each participant’s amount in the group currency; the shares must sum exactly to the total before saving.
- `FR-EXP-5`: Percentage split accepts at most two decimal places per participant; percentages must sum to exactly 100.00%; resulting minor-unit shares use the largest-remainder method with earliest join order as tie-breaker.
- `FR-EXP-6`: The form previews each share and any remaining amount as the user types. The database independently recomputes and stores the canonical shares; client-computed values are not trusted.
- `FR-EXP-7`: The expense creator or owner can edit an expense. The form loads current values, and saving requires the version the user loaded.
- `FR-EXP-8`: The creator or owner can delete an expense after confirmation. Deletion is a soft delete; the expense disappears from reads and totals immediately. Confirmed historical rows remain for audit.
- `FR-EXP-9`: Editing or deleting a stale expense returns a conflict. The UI never silently overwrites newer data; it explains the conflict and offers to reload.
- `FR-EXP-10`: A retried create request with the same client request ID returns the originally created expense rather than creating a duplicate.

**Balances, suggested settlements, and summary**

- `FR-BAL-1`: The group overview shows total active expenses, the user’s paid total, the user’s owed share total, the user’s net balance, and net balances for all members.
- `FR-BAL-2`: Net balance = expenses paid − shares owed + confirmed settlements paid − confirmed settlements received. Positive means the member is owed money; negative means the member owes money.
- `FR-BAL-3`: The sum of all member net balances is always zero for valid data. Balances and suggestions update after expense, membership, or confirmed-settlement changes.
- `FR-BAL-4`: Suggested settlements are produced by a deterministic greedy algorithm. The UI states that suggestions are a convenient plan, not guaranteed to use the fewest possible transfers.
- `FR-BAL-5`: Only `confirmed` settlements affect balances. `pending`, `rejected`, and `cancelled` records are visible in settlement history but excluded from net balances.
- `FR-BAL-6`: Any member can copy a plain-text group summary containing group name, currency, total active expenses, member net balances, and suggested transfers. It never includes invite tokens or emails.

**Settlements**

- `FR-SET-1`: A member who is a party to a settlement can record a pending payment from one active member to another active member for a positive amount. From and to must differ.
- `FR-SET-2`: The form may be prefilled from a suggested transfer or entered manually. If the amount exceeds what is owed between the parties, the UI warns before creation but allows it because overpayment can legitimately reverse a balance.
- `FR-SET-3`: The non-creator party sees pending requests in a “Pending” view and on the group page, and can confirm or reject. The creator sees a cancel action.
- `FR-SET-4`: Confirming applies the transfer immediately: sender’s net increases by the amount, receiver’s net decreases. Rejecting or cancelling has no balance effect.
- `FR-SET-5`: The first terminal transition wins. Concurrent confirm/reject/cancel requests return the current state or a conflict, never a second contradictory transition.
- `FR-SET-6`: Confirmed settlements cannot be edited or deleted. A correction is recorded as a new settlement in the opposite direction and follows the same confirmation flow.
- `FR-SET-7`: Pending settlement creation is idempotent per client request ID, so a retry after a lost response does not create a duplicate request.

**Realtime, offline, and resilience**

- `FR-RT-1`: While signed in, group-scoped expense, share, membership, group name, and settlement changes trigger invalidation or refetch of affected data without a manual page reload.
- `FR-RT-2`: Duplicate, delayed, or out-of-order realtime signals never corrupt displayed financial data because signals carry no financial amounts and clients refetch from PostgreSQL.
- `FR-RT-3`: When connectivity is lost, the app shows an offline indicator, keeps already-rendered data visible but marked as potentially stale, disables saving, and explains why. No financial mutation is queued locally.
- `FR-RT-4`: On reconnection, active queries refetch; open edit forms keep the user’s draft but save against the originally loaded version, surfacing a conflict if the record changed.
- `FR-RT-5`: Loading uses skeletons without layout jumps; empty states explain the next action; errors are human-readable and offer retry where safe.

### 3.2 Business rules and invariants

| ID | Rule | Where enforced |
| --- | --- | --- |
| BR-1 | Money is stored and calculated as integer minor units only. No floating-point arithmetic for money or percentages. | TypeScript engine, SQL `bigint`, shared fixtures |
| BR-2 | `amount_minor > 0` and below a documented maximum that fits safely in a JavaScript safe integer and PostgreSQL `bigint`. | DB `CHECK`, client validation |
| BR-3 | Every active expense has at least one share; every share is positive; shares sum exactly to `amount_minor`. | Write functions and deferred constraint trigger |
| BR-4 | Percentage shares use integer basis points summing to 10,000 and match the canonical largest-remainder result. | Write functions and deferred constraint trigger |
| BR-5 | An active group member set is append-only in v1. Payer, participants, creator, and settlement parties must belong to the same group. | Composite foreign keys + write functions |
| BR-6 | Expense shares and settlement records are written atomically with their parent record. No partial financial record can commit. | Single transaction inside security-definer RPC |
| BR-7 | Currency is immutable after group creation; no conversion exists anywhere in the product. | No update path; trigger rejects changes |
| BR-8 | Settlement `from_user_id` and `to_user_id` differ; creator is one of them; amount is positive. | DB `CHECK` + RPC checks |
| BR-9 | Pending settlements have no resolver. Confirmed/rejected records are resolved by the counterparty. Cancelled records are resolved by the creator. | RPC transition checks + `CHECK` |
| BR-10 | Confirmed settlements are immutable in amount and parties, and are never deleted. | Revoked write grants + guard trigger |
| BR-11 | Deleted expenses are excluded from reads and totals; their data remains in storage with `deleted_at` and `deleted_by`. | RLS select policy + financial engine filter |
| BR-12 | Invitation tokens are 256-bit random values stored only as hashes; use count increments atomically and never exceeds `max_uses`. | RPC with row lock |
| BR-13 | No member can change their own role. A group always has exactly one owner. | Role write path absent; partial unique index |
| BR-14 | `expense_date` is a calendar date with no time or timezone. Display formatting never shifts it by timezone. | SQL `date`, string date transport |

### 3.3 State models

**Invitation**

| State | Condition | Can join? | Can revoke? |
| --- | --- | --- | --- |
| Active | `revoked_at IS NULL`, `expires_at > now()`, `use_count < max_uses` | Yes | Yes |
| Expired | `expires_at <= now()` and not revoked | No | No need; may still set revoked for audit |
| Revoked | `revoked_at IS NOT NULL` | No | No |
| Exhausted | `use_count >= max_uses` | No | No need |

**Expense**

- `active` (`deleted_at IS NULL`) → editable/deletable with matching version.
- `deleted` (`deleted_at IS NOT NULL`) → hidden from members, excluded from totals, immutable except internal audit fields.

**Settlement**

| From → To | Actor | Balance effect |
| --- | --- | --- |
| — → `pending` | Creator, who must be `from` or `to` | None |
| `pending` → `confirmed` | Counterparty (non-creator party) | Sender’s net +amount; receiver’s net −amount |
| `pending` → `rejected` | Counterparty | None |
| `pending` → `cancelled` | Creator | None |
| Terminal states | Nobody | Immutable; correction is a new settlement |

### 3.4 Non-functional requirements

- **Accessibility:** Target WCAG 2.2 AA for all implemented flows: keyboard operability, visible focus, semantic landmarks, labeled inputs, associated errors, accessible dialogs with focus management, sufficient contrast, no color-only meaning, reduced-motion support, and minimum 44×44 CSS-pixel touch targets.
- **Responsive design:** Work from 320 CSS pixels upward. Primary design review widths: 360×800 and 390×844 mobile, 768 tablet, 1280+ desktop. No horizontal scrolling of the page; wide financial tables use accessible card/row adaptations.
- **Performance targets (to be measured in Phase 6–7, not yet measured):** fast first meaningful view on a mid-tier mobile profile, route-level code splitting for secondary screens, no obvious layout shift from skeletons, and bounded refetching after realtime signals. No numeric performance claims are made in Phase 1.
- **Security:** RLS on every exposed table, default deny, no service-role key in client code, security-definer functions hardened and authorization-checked, invitation tokens hashed, secrets excluded from git, and negative authorization tests.
- **Reliability:** PostgreSQL is the source of truth. UI never applies an unconfirmed financial mutation as if it succeeded. Network retries are idempotent where they create records.
- **Maintainability:** Strict TypeScript, feature-based boundaries, pure financial engine, typed repository contracts, database types generated from migrations, and no database calls in presentational components.
- **Privacy:** Members see only display names, never other users’ emails. Profiles are visible only to co-members. No analytics or third-party trackers are planned for v1.

### 3.5 Deferred membership removal (decision D5)

Removing a member after they have expenses creates hard questions: Do they still see the group? Does their balance remain collectible? Can an old expense involving them be edited? Can they be re-invited? Answering these safely requires a dedicated policy for settled-before-leaving, frozen historical expenses, and access after removal. None of that is required for the core experience, so v1 does not include leaving, removal, or ownership transfer.

If removal is requested for v1, the recommended policy would be: removal only when net balance is zero and no pending settlements involve the member; mark membership inactive rather than delete it; preserve shares and expenses; revoke all read access; block editing/deleting expenses involving inactive members unless the owner performs an explicit audited correction; disallow re-invite except by owner reactivation. This is intentionally **not** in the MVP plan.

---

## 4. Implementation status (as built)

All six product decisions (D1–D6) were implemented using the recommended defaults.

| Area | Where it lives | Status |
| --- | --- | --- |
| D1 counterparty-confirmed settlements | `src/domain/permissions.ts`, `src/features/settlements/`, `resolve_settlement` RPC | Implemented; exercised by repository, RTL, and Playwright tests in Demo mode |
| D2 roles and permissions | `src/domain/permissions.ts`, UI guards, RPC checks, RLS policies | Implemented in client/mock and written into the SQL migrations; DB policies not executed here |
| D3 invitations | `src/domain/invitations.ts`, `InviteDialog`, `JoinPage`, invitation RPCs | Implemented; single-use, 1/7/30-day expiry, revocation, SHA-256-hashed tokens. Demo mode keeps raw tokens locally; Supabase mode stores only hashes |
| D4 auth and locale | `src/features/auth/`, `src/data/supabase/SupabaseRepository.ts`, `src/features/account/` | UI flows and Demo auth exercised by tests; Supabase Auth adapter written but not run against a hosted project |
| D5 membership lifecycle | `group_members` (append-only), no leave/remove UI | As planned |
| D6 realtime and offline | `SplitlyRepository.subscribeToGroupInvalidations`, `useGroupLiveSync`, `OnlineProvider` | Demo-mode cross-tab sync, offline save blocking, and reconnect refetch tested in Playwright; Supabase Broadcast adapter written but not run live |

**Phases delivered**

1. **Planning/design** — this document.
2. **Setup** — Vite, React 19, strict TypeScript, Tailwind CSS v4, React Router v7, TanStack Query, React Hook Form + Zod, ESLint, Vitest, Playwright.
3. **Financial engine** — `src/domain/finance/` with unit tests for money parsing/formatting, equal/exact/percentage splits, largest-remainder rounding, balances, greedy suggestions, and summary text.
4. **Frontend on local mock data** — feature slices under `src/features/`, shared UI primitives, and `MockRepository` behind `SplitlyRepository`.
5. **Supabase integration** — `SupabaseRepository` adapter plus `supabase/migrations/20261230000001_schema.sql` and `20261230000002_rpc.sql` (written, **not executed** in this environment).
6. **Polish** — token-based light/dark design system, skeletons and empty/error/offline states, focus-managed dialogs, accessible scrollable table region, overpayment warning, production bundle splitting.
7. **Testing** — Vitest unit/integration suite and Playwright E2E + axe-core scans on desktop and mobile profiles; exact counts and commands are in [verification.md](verification.md).
8. **Deploy/docs** — `README.md`, `vercel.json`, `.env.example`, this plan, verification report, and resume bullets. Not deployed here.

**Clarifications and deviations from the plan text**

- `FR-SET-2` overpayment warning: implemented with a net-balance criterion. A payment is considered within current balances when the payer is a net debtor, the recipient is a net creditor, and the amount fits inside both outstanding net positions. Any other valid positive amount shows an advisory warning in the settlement dialog but remains recordable, because overpayment can legitimately reverse a balance.
- Performance targets in §3.4 were intentionally not turned into numeric claims. No Lighthouse/Core Web Vitals run was performed in this environment; only measured production bundle sizes are reported in [verification.md](verification.md).
- The SQL migrations and Supabase adapter have not been run against a live Postgres/Supabase project here (no Supabase CLI, Docker, `psql`, or credentials were available). Treat the first `supabase db push` as unverified until the smoke tests listed in `README.md` are completed.
- Playwright's bundled Chromium could not be downloaded in this environment, so E2E was executed through the installed system Chrome (`PLAYWRIGHT_CHANNEL=chrome`). The test code itself is browser-channel agnostic.

---
