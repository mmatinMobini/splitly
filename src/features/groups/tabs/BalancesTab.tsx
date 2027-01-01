import { useState } from 'react';
import {
  ArrowRight,
  Ban,
  Check,
  CheckCircle2,
  HandCoins,
  X,
} from 'lucide-react';
import { useOnline } from '../../../app/OnlineProvider';
import { useToast } from '../../../app/ToastProvider';
import { repository } from '../../../data';
import { errorMessage } from '../../../data/errors';
import {
  computeGroupFinancials,
  formatMoney,
  type SettlementSuggestion,
} from '../../../domain/finance';
import type {
  GroupSnapshot,
  Settlement,
  SettlementAction,
  SettlementStatus,
} from '../../../domain/models';
import { getSettlementPermissions } from '../../../domain/permissions';
import { formatDateTimeLabel } from '../../../lib/cn';
import { Button } from '../../../components/ui/Button';
import { Avatar, Badge, type BadgeTone } from '../../../components/ui/Feedback';
import { DivergingBars } from '../../../components/charts/Charts';

interface BalancesTabProps {
  snapshot: GroupSnapshot;
  currentUserId: string;
  onRecordSettlement: (initial?: SettlementSuggestion) => void;
  onChanged: () => Promise<void>;
}

const STATUS_META: Record<SettlementStatus, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Pending confirmation', tone: 'warning' },
  confirmed: { label: 'Confirmed', tone: 'positive' },
  rejected: { label: 'Rejected', tone: 'negative' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

const ACTION_DONE: Record<SettlementAction, string> = {
  confirm: 'Payment confirmed. Balances are updated.',
  reject: 'Payment rejected. Balances are unchanged.',
  cancel: 'Pending payment cancelled.',
};

export function BalancesTab({
  snapshot,
  currentUserId,
  onRecordSettlement,
  onChanged,
}: BalancesTabProps) {
  const { group, members, settlements } = snapshot;
  const online = useOnline();
  const { notify } = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

  const financials = computeGroupFinancials(snapshot);
  const names = new Map(members.map((member) => [member.userId, member.displayName]));
  const nameOf = (userId: string) =>
    userId === currentUserId ? 'You' : (names.get(userId) ?? 'Unknown member');
  const memberName = (userId: string) => names.get(userId) ?? 'Unknown member';

  const orderedSettlements = [...settlements].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );

  const netBalanceItems = financials.members.map((row) => {
    const isYou = row.userId === currentUserId;
    return {
      key: row.userId,
      label: nameOf(row.userId),
      sublabel:
        row.netMinor > 0
          ? isYou
            ? 'are owed'
            : 'is owed'
          : row.netMinor < 0
            ? isYou
              ? 'owe'
              : 'owes'
            : 'settled',
      value: row.netMinor,
      displayValue:
        row.netMinor === 0
          ? formatMoney(0, group.currency)
          : formatMoney(row.netMinor, group.currency, { plus: true }),
    };
  });
  const netBalanceAriaLabel = `Net balance by member in ${group.currency}: ${financials.members
    .map(
      (row) =>
        `${nameOf(row.userId)} ${
          row.netMinor === 0
            ? 'settled'
            : formatMoney(row.netMinor, group.currency, { plus: true })
        }`,
    )
    .join(', ')}`;

  async function resolve(settlement: Settlement, action: SettlementAction) {
    if (!online) {
      notify('You are offline. Reconnect before updating a payment.', 'error');
      return;
    }
    setBusyId(settlement.id);
    try {
      await repository.resolveSettlement(settlement.id, action);
      notify(ACTION_DONE[action]);
      await onChanged();
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="balances-suggested-heading"
        className="rounded-3xl border border-line bg-surface p-5 shadow-card sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2
              id="balances-suggested-heading"
              className="font-display text-[1.75rem] leading-none text-ink"
            >
              Who owes whom
            </h2>
            <p className="mt-2 max-w-2xl text-xs leading-relaxed text-muted">
              Suggested transfers use a deterministic greedy match: the largest current
              debtor pays the largest current creditor, step by step. This plan is not
              guaranteed to use the minimum number of transfers.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => onRecordSettlement()}
            disabled={members.length < 2}
          >
            <HandCoins className="h-4 w-4" aria-hidden="true" />
            Record payment
          </Button>
        </div>

        <div className="mt-4">
          {financials.suggestions.length === 0 ? (
            <div className="flex items-center gap-3 rounded-2xl bg-positive-soft px-4 py-3.5 text-positive">
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <p className="text-sm font-semibold">
                Everyone is settled up based on recorded expenses and confirmed payments.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5">
              {financials.suggestions.map((suggestion, index) => (
                <li
                  key={`${suggestion.fromUserId}-${suggestion.toUserId}-${index}`}
                  className="flex flex-wrap items-center gap-3 rounded-2xl border border-line/80 bg-surface-2/40 px-3.5 py-3"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <Avatar
                      userId={suggestion.fromUserId}
                      name={memberName(suggestion.fromUserId)}
                      size="sm"
                    />
                    <span className="min-w-0 text-sm leading-snug">
                      <span className="font-bold text-ink">
                        {nameOf(suggestion.fromUserId)}
                      </span>
                      <span className="mx-1.5 inline-flex items-center gap-1 text-muted">
                        pays <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </span>
                      <span className="font-bold text-ink">
                        {nameOf(suggestion.toUserId)}
                      </span>
                      <span className="tabular mt-0.5 block text-sm font-bold text-ink">
                        {formatMoney(suggestion.amountMinor, group.currency)}
                      </span>
                    </span>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onRecordSettlement(suggestion)}
                    aria-label={`Record suggested payment from ${memberName(suggestion.fromUserId)} to ${memberName(suggestion.toUserId)}`}
                  >
                    Record
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section
        aria-labelledby="balances-ledger-heading"
        className="rounded-3xl border border-line bg-surface/85 p-5 shadow-card backdrop-blur-xl sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="balances-ledger-heading"
            className="font-display text-[1.75rem] leading-none text-ink"
          >
            Member balances
          </h2>
          <Badge tone="accent">Net position</Badge>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          Net balance = expenses paid − share of expenses + confirmed payments sent −
          confirmed payments received. Positive means the member is owed money.
        </p>

        <div className="mt-4 rounded-2xl border border-line/70 bg-surface-2/40 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h3 className="text-sm font-bold text-ink">Net balance by member</h3>
            <p aria-hidden="true" className="text-xs font-semibold text-muted">
              ← Owes · Owed →
            </p>
          </div>
          <DivergingBars
            className="mt-3.5"
            items={netBalanceItems}
            ariaLabel={netBalanceAriaLabel}
          />
        </div>

        {/* Keyboard users can focus the scroll container to pan the compact table on small screens. */}
        <div
          role="region"
          aria-label="Member balances table"
          tabIndex={0}
          className="mt-4 overflow-x-auto rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <table className="w-full min-w-[34rem] border-collapse text-left text-sm">
            <caption className="sr-only">
              Amounts paid, shares owed, and net balances for each group member in{' '}
              {group.currency}
            </caption>
            <thead>
              <tr className="border-b border-line text-[0.68rem] tracking-[0.1em] text-muted uppercase">
                <th scope="col" className="py-2 pr-3 font-bold">
                  Member
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-bold">
                  Paid
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-bold">
                  Share
                </th>
                <th scope="col" className="py-2 text-right font-bold">
                  Net balance
                </th>
              </tr>
            </thead>
            <tbody>
              {financials.members.map((row) => {
                const member = members.find((item) => item.userId === row.userId);
                const isYou = row.userId === currentUserId;
                return (
                  <tr
                    key={row.userId}
                    className="border-b border-line/60 last:border-b-0"
                  >
                    <th scope="row" className="py-3 pr-3 font-semibold">
                      <span className="flex items-center gap-2.5">
                        <Avatar
                          userId={row.userId}
                          name={member?.displayName ?? 'Unknown'}
                          size="sm"
                        />
                        <span className="min-w-0">
                          <span className="block truncate font-bold text-ink">
                            {member?.displayName ?? 'Unknown member'}
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
                            {isYou ? <Badge tone="accent">You</Badge> : null}
                            {member?.role === 'owner' ? (
                              <Badge tone="neutral">Owner</Badge>
                            ) : null}
                            {row.settlementPaidMinor > 0 || row.settlementReceivedMinor > 0 ? (
                              <span className="text-[0.68rem] font-medium text-muted">
                                Sent{' '}
                                {formatMoney(row.settlementPaidMinor, group.currency)} ·
                                received{' '}
                                {formatMoney(row.settlementReceivedMinor, group.currency)}
                              </span>
                            ) : null}
                          </span>
                        </span>
                      </span>
                    </th>
                    <td className="tabular py-3 pr-3 text-right font-semibold text-ink">
                      {formatMoney(row.paidMinor, group.currency)}
                    </td>
                    <td className="tabular py-3 pr-3 text-right font-semibold text-ink">
                      {formatMoney(row.shareMinor, group.currency)}
                    </td>
                    <td
                      className={`tabular py-3 text-right font-bold ${
                        row.netMinor > 0
                          ? 'text-positive'
                          : row.netMinor < 0
                            ? 'text-negative'
                            : 'text-muted'
                      }`}
                    >
                      {row.netMinor === 0
                        ? formatMoney(0, group.currency)
                        : formatMoney(row.netMinor, group.currency, { plus: true })}
                      <span className="mt-0.5 block text-[0.68rem] font-semibold text-muted">
                        {row.netMinor > 0
                          ? 'is owed'
                          : row.netMinor < 0
                            ? 'owes'
                            : 'settled'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section
        aria-labelledby="balances-history-heading"
        className="rounded-3xl border border-line bg-surface p-5 shadow-card sm:p-6"
      >
        <h2
          id="balances-history-heading"
          className="font-display text-[1.75rem] leading-none text-ink"
        >
          Payment history
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          Payments start as pending. The other party confirms or rejects them; only
          confirmed payments affect balances, and confirmed payments cannot be edited.
          Record a new opposite payment to correct a mistake.
        </p>

        <div className="mt-4">
          {orderedSettlements.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line bg-surface-2/30 px-4 py-6 text-center text-sm text-muted">
              No payments recorded yet. When someone pays another member, record it here so
              both sides can confirm it.
            </p>
          ) : (
            <ul className="space-y-3">
              {orderedSettlements.map((settlement) => {
                const meta = STATUS_META[settlement.status];
                const permissions = getSettlementPermissions(settlement, currentUserId);
                const busy = busyId === settlement.id;
                return (
                  <li
                    key={settlement.id}
                    className="rounded-2xl border border-line/80 bg-surface-2/30 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm leading-snug font-bold text-ink">
                          {nameOf(settlement.fromUserId)}
                          <span className="mx-1.5 font-medium text-muted">paid</span>
                          {nameOf(settlement.toUserId)}
                        </p>
                        <p className="tabular mt-1 text-base font-bold text-ink">
                          {formatMoney(settlement.amountMinor, group.currency)}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-muted">
                          Recorded {formatDateTimeLabel(settlement.createdAt)} by{' '}
                          {nameOf(settlement.createdBy)}
                          {settlement.resolvedAt
                            ? ` · ${settlement.status === 'confirmed' ? 'Confirmed' : settlement.status === 'rejected' ? 'Rejected' : 'Resolved'} ${formatDateTimeLabel(settlement.resolvedAt)}`
                            : ''}
                        </p>
                      </div>
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                    </div>

                    {settlement.status === 'pending' &&
                    (permissions.canConfirm || permissions.canReject || permissions.canCancel) ? (
                      <div className="mt-3 flex flex-wrap gap-2 border-t border-line/60 pt-3">
                        {permissions.canConfirm ? (
                          <Button
                            size="sm"
                            loading={busy}
                            disabled={!online || busy}
                            onClick={() => void resolve(settlement, 'confirm')}
                          >
                            {!busy ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                            Confirm payment
                          </Button>
                        ) : null}
                        {permissions.canReject ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={!online || busy}
                            onClick={() => void resolve(settlement, 'reject')}
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            Reject
                          </Button>
                        ) : null}
                        {permissions.canCancel ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={!online || busy}
                            onClick={() => void resolve(settlement, 'cancel')}
                          >
                            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                            Cancel pending payment
                          </Button>
                        ) : null}
                      </div>
                    ) : null}

                    {settlement.status === 'pending' && permissions.canCancel ? (
                      <p className="mt-2 text-xs leading-relaxed text-muted">
                        Waiting for{' '}
                        {nameOf(
                          settlement.fromUserId === currentUserId
                            ? settlement.toUserId
                            : settlement.fromUserId,
                        )}{' '}
                        to confirm or reject this payment.
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
