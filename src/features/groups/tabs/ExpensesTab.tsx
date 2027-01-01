import { useState } from 'react';
import { Pencil, Plus, ReceiptText, Trash2 } from 'lucide-react';
import { useOnline } from '../../../app/OnlineProvider';
import { useToast } from '../../../app/ToastProvider';
import { repository } from '../../../data';
import { errorMessage } from '../../../data/errors';
import { formatMoney, formatPercentageBps } from '../../../domain/finance';
import type { Expense, GroupSnapshot } from '../../../domain/models';
import { getMembership, canEditExpense } from '../../../domain/permissions';
import { formatDateLabel } from '../../../lib/cn';
import { Button } from '../../../components/ui/Button';
import { Badge, EmptyState } from '../../../components/ui/Feedback';
import { ConfirmDialog } from '../../../components/ui/Modal';

interface ExpensesTabProps {
  snapshot: GroupSnapshot;
  currentUserId: string;
  onAddExpense: () => void;
  onEditExpense: (expense: Expense) => void;
  onChanged: () => Promise<void>;
}

const METHOD_LABEL = {
  equal: 'Equal split',
  exact: 'Exact amounts',
  percentage: 'Percentage split',
} as const;

export function ExpensesTab({
  snapshot,
  currentUserId,
  onAddExpense,
  onEditExpense,
  onChanged,
}: ExpensesTabProps) {
  const { group, members, expenses } = snapshot;
  const online = useOnline();
  const { notify } = useToast();
  const [pendingDelete, setPendingDelete] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const membership = getMembership(members, currentUserId);
  const names = new Map(members.map((member) => [member.userId, member.displayName]));
  const nameOf = (userId: string) => names.get(userId) ?? 'Unknown member';

  const ordered = [...expenses]
    .filter((expense) => expense.deletedAt === null)
    .sort(
      (a, b) =>
        b.expenseDate.localeCompare(a.expenseDate) ||
        b.createdAt.localeCompare(a.createdAt),
    );

  async function handleDelete() {
    if (!pendingDelete) return;
    if (!online) {
      setDeleteError('You are offline. Reconnect before deleting an expense.');
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    try {
      await repository.deleteExpense(pendingDelete.id, pendingDelete.version);
      notify('Expense deleted.');
      setPendingDelete(null);
      await onChanged();
    } catch (error) {
      setDeleteError(errorMessage(error));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {ordered.length === 0
            ? 'No expenses recorded yet.'
            : `${ordered.length} expense${ordered.length === 1 ? '' : 's'} in ${group.currency}`}
        </p>
        <Button onClick={onAddExpense}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add expense
        </Button>
      </div>

      {ordered.length === 0 ? (
        <EmptyState
          icon={<ReceiptText className="h-5 w-5" aria-hidden="true" />}
          title="Nothing recorded yet"
          description="Add the first shared cost. You can split it equally, enter exact amounts, or assign percentages — shares always add up to the total."
          action={
            <Button onClick={onAddExpense}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add the first expense
            </Button>
          }
        />
      ) : (
        <ul className="space-y-3">
          {ordered.map((expense) => {
            const editable = canEditExpense(expense, membership);
            const myShare = expense.shares.find((share) => share.userId === currentUserId);
            return (
              <li
                key={expense.id}
                className="group relative overflow-hidden rounded-3xl border border-line bg-surface/85 p-4 shadow-card backdrop-blur-xl transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-accent/30 hover:shadow-float sm:p-5"
              >
                <span
                  aria-hidden="true"
                  className="bg-accent-gradient pointer-events-none absolute inset-y-0 left-0 w-1 opacity-80"
                />
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="text-[0.98rem] leading-snug font-bold text-ink">
                      {expense.description}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      {formatDateLabel(expense.expenseDate)} · Paid by{' '}
                      <span className="font-semibold text-ink">
                        {expense.payerId === currentUserId
                          ? 'you'
                          : nameOf(expense.payerId)}
                      </span>
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <Badge tone="accent">{METHOD_LABEL[expense.splitMethod]}</Badge>
                      {myShare ? (
                        <span className="text-xs font-semibold text-muted tabular">
                          Your share: {formatMoney(myShare.shareMinor, group.currency)}
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-muted">
                          You are not in this split
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-2">
                    <p className="tabular text-lg leading-none font-bold tracking-[-0.02em] text-ink">
                      {formatMoney(expense.amountMinor, group.currency)}
                    </p>
                    {editable ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditExpense(expense)}
                          aria-label={`Edit ${expense.description}`}
                          title="Edit expense"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setPendingDelete(expense);
                          }}
                          aria-label={`Delete ${expense.description}`}
                          title="Delete expense"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted transition-colors hover:bg-negative-soft hover:text-negative focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="mt-3 border-t border-line/60 pt-3">
                  <p className="text-xs leading-relaxed text-muted">
                    <span className="font-semibold text-ink">Shares:</span>{' '}
                    {expense.shares
                      .slice()
                      .sort((a, b) => b.shareMinor - a.shareMinor)
                      .map((share) => {
                        const percentage =
                          expense.splitMethod === 'percentage' && share.percentageBps !== null
                            ? ` (${formatPercentageBps(share.percentageBps)})`
                            : '';
                        return `${nameOf(share.userId)}${percentage} ${formatMoney(share.shareMinor, group.currency, { showCode: false })}`;
                      })
                      .join(' · ')}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this expense?"
        description={
          pendingDelete
            ? `“${pendingDelete.description}” (${formatMoney(pendingDelete.amountMinor, group.currency)}) will be removed from all balances.`
            : ''
        }
        confirmLabel="Delete expense"
        loading={deleting}
        error={deleteError}
        onConfirm={() => void handleDelete()}
        onClose={() => {
          if (!deleting) {
            setPendingDelete(null);
            setDeleteError(null);
          }
        }}
      />
    </div>
  );
}
