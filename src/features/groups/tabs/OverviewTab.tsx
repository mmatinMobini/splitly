import { ArrowRight, BellRing, CheckCircle2, Plus, ReceiptText } from 'lucide-react';
import { formatMoney } from '../../../domain/finance';
import type { GroupSnapshot } from '../../../domain/models';
import {
  computeGroupFinancials,
  type SettlementSuggestion,
} from '../../../domain/finance';
import { formatDateLabel } from '../../../lib/cn';
import { Avatar, Badge, EmptyState } from '../../../components/ui/Feedback';
import { Button } from '../../../components/ui/Button';
import { DonutChart, PaidVsShareChart } from '../../../components/charts/Charts';
import { chartColor } from '../../../components/charts/chartColors';

interface OverviewTabProps {
  snapshot: GroupSnapshot;
  currentUserId: string;
  onAddExpense: () => void;
  onRecordSettlement: (initial: SettlementSuggestion) => void;
  onGoToTab: (tab: 'expenses' | 'balances') => void;
}

function StatCard({
  label,
  value,
  sub,
  tone = 'default',
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'default' | 'positive' | 'negative' | 'accent';
}) {
  const toneClass =
    tone === 'positive'
      ? 'text-positive'
      : tone === 'negative'
        ? 'text-negative'
        : tone === 'accent'
          ? 'text-accent'
          : 'text-ink';
  const accentClass =
    tone === 'positive'
      ? 'bg-[linear-gradient(90deg,var(--positive),var(--mint))]'
      : tone === 'negative'
        ? 'bg-[linear-gradient(90deg,var(--negative),var(--coral))]'
        : tone === 'accent'
          ? 'bg-accent-gradient'
          : 'bg-[linear-gradient(90deg,var(--sky),var(--accent))]';
  return (
    <div className="relative overflow-hidden rounded-3xl border border-line bg-surface/85 p-4 shadow-card backdrop-blur-xl sm:p-5">
      <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 ${accentClass}`} />
      <p className="text-[0.68rem] font-bold tracking-[0.12em] text-muted uppercase">
        {label}
      </p>
      <p
        className={`tabular mt-2 text-[1.35rem] leading-tight font-bold tracking-[-0.02em] sm:text-2xl ${toneClass}`}
      >
        {value}
      </p>
      {sub ? <p className="mt-1.5 text-xs leading-relaxed text-muted">{sub}</p> : null}
    </div>
  );
}

export function OverviewTab({
  snapshot,
  currentUserId,
  onAddExpense,
  onRecordSettlement,
  onGoToTab,
}: OverviewTabProps) {
  const { group, members, expenses } = snapshot;
  const financials = computeGroupFinancials(snapshot);
  const mine = financials.members.find((member) => member.userId === currentUserId);
  const names = new Map(members.map((member) => [member.userId, member.displayName]));
  const nameOf = (userId: string) => names.get(userId) ?? 'Unknown member';

  const pendingForMe = snapshot.settlements.filter(
    (settlement) =>
      settlement.status === 'pending' &&
      settlement.createdBy !== currentUserId &&
      (settlement.fromUserId === currentUserId || settlement.toUserId === currentUserId),
  );

  const recentExpenses = [...expenses]
    .filter((expense) => expense.deletedAt === null)
    .sort(
      (a, b) =>
        b.expenseDate.localeCompare(a.expenseDate) ||
        b.createdAt.localeCompare(a.createdAt),
    )
    .slice(0, 4);

  const netMinor = mine?.netMinor ?? 0;
  const netLabel =
    netMinor > 0 ? 'You are owed' : netMinor < 0 ? 'You owe' : 'All settled';

  const memberChartRows = financials.members.map((row, index) => ({
    ...row,
    name: nameOf(row.userId),
    color: chartColor(index),
  }));

  const hasSpending = financials.totalExpensesMinor > 0;

  const donutSegments = memberChartRows
    .filter((row) => row.shareMinor > 0)
    .map((row) => ({
      key: row.userId,
      label: row.name,
      value: row.shareMinor,
      displayValue: formatMoney(row.shareMinor, group.currency),
      color: row.color,
    }));

  const donutAriaLabel = `Share of spending by member (${group.currency}): ${donutSegments
    .map((segment) => `${segment.label} ${segment.displayValue}`)
    .join(', ')}`;

  const paidShareItems = memberChartRows.map((row) => ({
    key: row.userId,
    label: row.name,
    paid: row.paidMinor,
    share: row.shareMinor,
    paidLabel: formatMoney(row.paidMinor, group.currency),
    shareLabel: formatMoney(row.shareMinor, group.currency),
  }));

  const paidShareAriaLabel = `Amounts paid and owed by member (${group.currency}): ${memberChartRows
    .map(
      (row) =>
        `${row.name} paid ${formatMoney(row.paidMinor, group.currency)}, share ${formatMoney(row.shareMinor, group.currency)}`,
    )
    .join('; ')}`;

  return (
    <div className="space-y-6">
      {pendingForMe.length > 0 ? (
        <button
          type="button"
          onClick={() => onGoToTab('balances')}
          className="flex w-full items-center gap-3 rounded-3xl border border-warning/30 bg-warning-soft px-4 py-3.5 text-left shadow-card transition-[filter,transform] hover:-translate-y-0.5 hover:brightness-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:px-5"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-surface/70 text-warning">
            <BellRing className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-ink">
              {pendingForMe.length === 1
                ? '1 payment is waiting for your confirmation'
                : `${pendingForMe.length} payments are waiting for your confirmation`}
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-warning">
              Pending payments do not change balances until you confirm or reject them.
            </span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
        </button>
      ) : null}

      <section aria-labelledby="overview-stats-heading">
        <h2 id="overview-stats-heading" className="sr-only">
          Group totals
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <StatCard
            label="Total spent"
            value={formatMoney(financials.totalExpensesMinor, group.currency)}
            sub={`${expenses.length} recorded expense${expenses.length === 1 ? '' : 's'}`}
          />
          <StatCard
            label="Your balance"
            value={
              netMinor === 0
                ? formatMoney(0, group.currency)
                : formatMoney(netMinor, group.currency, { plus: true })
            }
            sub={
              netMinor === 0
                ? 'You are settled up'
                : netMinor > 0
                  ? 'You are owed overall'
                  : 'You owe overall'
            }
            tone={netMinor > 0 ? 'positive' : netMinor < 0 ? 'negative' : 'default'}
          />
          <StatCard
            label="You paid"
            value={formatMoney(mine?.paidMinor ?? 0, group.currency)}
            sub="Expenses you covered"
            tone="accent"
          />
          <StatCard
            label="Your share"
            value={formatMoney(mine?.shareMinor ?? 0, group.currency)}
            sub={`${netLabel} after confirmed payments`}
          />
        </div>
      </section>

      <section aria-labelledby="overview-charts-heading" className="grid gap-4 lg:grid-cols-2">
        <h2 id="overview-charts-heading" className="sr-only">
          Spending breakdown
        </h2>
        {hasSpending ? (
          <>
            <article className="rounded-3xl border border-line bg-surface/85 p-5 shadow-card backdrop-blur-xl sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-[1.65rem] leading-none text-ink">
                  Spending by member
                </h3>
                <Badge tone="accent">Share</Badge>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                How this group&rsquo;s recorded expenses are divided between members.
              </p>
              <DonutChart
                className="mt-5"
                segments={donutSegments}
                centerValue={formatMoney(financials.totalExpensesMinor, group.currency)}
                centerLabel="Total"
                ariaLabel={donutAriaLabel}
              />
            </article>
            <article className="rounded-3xl border border-line bg-surface/85 p-5 shadow-card backdrop-blur-xl sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-[1.65rem] leading-none text-ink">
                  Paid vs share
                </h3>
                <Badge tone="neutral">Per member</Badge>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                What each member covered compared with their share of the costs.
              </p>
              <PaidVsShareChart
                className="mt-4"
                items={paidShareItems}
                ariaLabel={paidShareAriaLabel}
              />
            </article>
          </>
        ) : (
          <div className="rounded-3xl border border-dashed border-line bg-surface/70 p-6 text-center lg:col-span-2">
            <p className="text-sm font-bold text-ink">
              Charts appear once there is an expense
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
              Add the first shared cost and Splitly will chart who paid what and how the
              group&rsquo;s spending is divided.
            </p>
          </div>
        )}
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.05fr_1fr]">
        <section
          aria-labelledby="overview-settlements-heading"
          className="rounded-3xl border border-line bg-surface/85 p-5 shadow-card backdrop-blur-xl sm:p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="overview-settlements-heading"
                className="font-display text-[1.75rem] leading-none text-ink"
              >
                Suggested settlements
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                A greedy plan from the largest debtor to the largest creditor. It is easy
                to follow but is not guaranteed to use the fewest possible transfers.
              </p>
            </div>
          </div>

          <div className="mt-4">
            {financials.suggestions.length === 0 ? (
              <div className="flex items-center gap-3 rounded-2xl bg-positive-soft px-4 py-3.5 text-positive">
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <p className="text-sm font-semibold">
                  Everyone is settled up. Nothing left to transfer.
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {financials.suggestions.map((suggestion, index) => (
                  <li
                    key={`${suggestion.fromUserId}-${suggestion.toUserId}-${index}`}
                    className="flex flex-wrap items-center gap-3 rounded-2xl border border-line/80 bg-surface-2/50 px-3.5 py-3"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <Avatar
                        userId={suggestion.fromUserId}
                        name={nameOf(suggestion.fromUserId)}
                        size="sm"
                      />
                      <span className="min-w-0 text-sm leading-tight">
                        <span className="font-bold text-ink">
                          {nameOf(suggestion.fromUserId)}
                        </span>
                        <span className="mx-1.5 text-muted">pays</span>
                        <span className="font-bold text-ink">
                          {nameOf(suggestion.toUserId)}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted">
                          {suggestion.fromUserId === currentUserId
                            ? 'You pay'
                            : suggestion.toUserId === currentUserId
                              ? 'You receive'
                              : 'Between other members'}{' '}
                          ·{' '}
                          <span className="tabular font-semibold text-ink">
                            {formatMoney(suggestion.amountMinor, group.currency)}
                          </span>
                        </span>
                      </span>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onRecordSettlement(suggestion)}
                      aria-label={`Record payment from ${nameOf(suggestion.fromUserId)} to ${nameOf(suggestion.toUserId)}`}
                    >
                      Record
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <p className="mt-4 text-xs leading-relaxed text-muted">
            Only the payer or recipient can record a payment. The other party then confirms
            it before balances change.
          </p>
        </section>

        <section
          aria-labelledby="overview-recent-heading"
          className="rounded-3xl border border-line bg-surface/85 p-5 shadow-card backdrop-blur-xl sm:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <h2
              id="overview-recent-heading"
              className="font-display text-[1.75rem] leading-none text-ink"
            >
              Recent expenses
            </h2>
            {expenses.length > 0 ? (
              <button
                type="button"
                onClick={() => onGoToTab('expenses')}
                className="rounded-lg text-sm font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                View all
              </button>
            ) : null}
          </div>

          <div className="mt-4">
            {recentExpenses.length === 0 ? (
              <EmptyState
                className="border-line bg-surface-2/30 px-4 py-7"
                icon={<ReceiptText className="h-5 w-5" aria-hidden="true" />}
                title="No expenses yet"
                description="Add the first shared cost and Splitly will work out who owes what."
                action={
                  <Button size="sm" onClick={onAddExpense}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add expense
                  </Button>
                }
              />
            ) : (
              <ul className="divide-y divide-line/70">
                {recentExpenses.map((expense) => {
                  const myShare = expense.shares.find(
                    (share) => share.userId === currentUserId,
                  );
                  return (
                    <li
                      key={expense.id}
                      className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-ink">
                          {expense.description}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {formatDateLabel(expense.expenseDate)} ·{' '}
                          {expense.payerId === currentUserId
                            ? 'You paid'
                            : `${nameOf(expense.payerId)} paid`}
                        </p>
                        <div className="mt-1.5">
                          <Badge tone="neutral">
                            {expense.splitMethod === 'equal'
                              ? 'Equal split'
                              : expense.splitMethod === 'exact'
                                ? 'Exact amounts'
                                : 'Percentage split'}
                          </Badge>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="tabular text-sm font-bold text-ink">
                          {formatMoney(expense.amountMinor, group.currency)}
                        </p>
                        <p className="tabular mt-0.5 text-xs text-muted">
                          {myShare
                            ? `Your share ${formatMoney(myShare.shareMinor, group.currency)}`
                            : 'Not in this split'}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
