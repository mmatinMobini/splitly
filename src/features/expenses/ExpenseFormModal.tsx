import { useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Calculator, RefreshCw, WifiOff } from 'lucide-react';
import { useAuth } from '../../app/AuthProvider';
import { useOnline } from '../../app/OnlineProvider';
import { useToast } from '../../app/ToastProvider';
import { repository } from '../../data';
import { errorMessage, isAppError } from '../../data/errors';
import {
  CURRENCY_META,
  formatMoney,
  formatPercentageBps,
  parseAmountToMinor,
  parsePercentageToBps,
} from '../../domain/finance';
import type {
  Currency,
  Expense,
  GroupSnapshot,
  SplitInput,
  SplitMethod,
} from '../../domain/models';
import { newRequestId, todayDateOnly } from '../../lib/cn';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Field';
import {
  Avatar,
  InlineNotice,
  SegmentedControl,
} from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';
import {
  buildExpenseDraft,
  createInitialExpenseFormState,
  distributeEvenly,
  previewExpenseSplit,
  selectedMemberIds,
  toFormMembers,
  type ExpenseFormErrors,
  type ExpenseFormState,
  type FormMember,
} from './expenseFormModel';

export interface ExpenseFormModalProps {
  open: boolean;
  onClose: () => void;
  snapshot: GroupSnapshot;
  expense?: Expense | null;
  onSaved: () => Promise<void> | void;
}

const METHOD_OPTIONS: Array<{ value: SplitMethod; label: string }> = [
  { value: 'equal', label: 'Equally' },
  { value: 'exact', label: 'Exact amounts' },
  { value: 'percentage', label: 'Percentage' },
];

const METHOD_HINT: Record<SplitMethod, string> = {
  equal: 'The total is divided evenly. Any leftover minor unit is assigned in join order.',
  exact: 'Enter each participant’s exact share. Shares must add up to the full amount.',
  percentage: 'Enter percentages to two decimals. They must total exactly 100%.',
};

function splitInputFromState(
  state: ExpenseFormState,
  currency: Currency,
  members: FormMember[],
): SplitInput | null {
  const selected = selectedMemberIds(state, members);
  if (state.method === 'equal') {
    return selected.length > 0 ? { method: 'equal', userIds: selected } : null;
  }
  if (state.method === 'exact') {
    const allocations: Array<{ userId: string; amountMinor: number }> = [];
    for (const userId of selected) {
      const parsed = parseAmountToMinor(state.rows[userId]?.value ?? '', currency);
      if (!parsed.ok) return null;
      allocations.push({ userId, amountMinor: parsed.value });
    }
    return { method: 'exact', allocations };
  }
  const allocations: Array<{ userId: string; percentageBps: number }> = [];
  for (const userId of selected) {
    const parsed = parsePercentageToBps(state.rows[userId]?.value ?? '');
    if (!parsed.ok) return null;
    allocations.push({ userId, percentageBps: parsed.value });
  }
  return { method: 'percentage', allocations };
}

function runningStatus(
  state: ExpenseFormState,
  currency: Currency,
  members: FormMember[],
): string {
  if (state.method === 'equal') {
    const count = selectedMemberIds(state, members).length;
    return `${count} participant${count === 1 ? '' : 's'} selected`;
  }
  const split = splitInputFromState(state, currency, members);
  if (!split) return 'Enter a value for every selected participant to see the running total.';
  if (split.method === 'exact') {
    const allocated = split.allocations.reduce((sum, item) => sum + item.amountMinor, 0);
    const amount = parseAmountToMinor(state.amount, currency);
    if (!amount.ok) return `Allocated: ${formatMoney(allocated, currency)}`;
    const diff = amount.value - allocated;
    if (diff === 0) return `Allocated exactly: ${formatMoney(allocated, currency)}`;
    return diff > 0
      ? `Allocated ${formatMoney(allocated, currency)} · ${formatMoney(diff, currency)} left to assign`
      : `Allocated ${formatMoney(allocated, currency)} · ${formatMoney(-diff, currency)} over the total`;
  }
  if (split.method !== 'percentage') return '';
  const totalBps = split.allocations.reduce((sum, item) => sum + item.percentageBps, 0);
  const totalLabel = formatPercentageBps(totalBps);
  if (totalBps === 10_000) return `Allocated exactly: ${totalLabel}`;
  return totalBps < 10_000
    ? `Allocated ${totalLabel} · ${formatPercentageBps(10_000 - totalBps)} remaining`
    : `Allocated ${totalLabel} · ${formatPercentageBps(totalBps - 10_000)} over 100%`;
}

function ExpenseFormDialog({
  onClose,
  snapshot,
  expense,
  onSaved,
}: Omit<ExpenseFormModalProps, 'open'>) {
  const { user } = useAuth();
  const online = useOnline();
  const { notify } = useToast();
  const currency = snapshot.group.currency;
  const meta = CURRENCY_META[currency];
  const members = useMemo(() => toFormMembers(snapshot.members), [snapshot.members]);
  const currentUserId = user?.id ?? '';

  const [state, setState] = useState<ExpenseFormState>(() =>
    createInitialExpenseFormState(
      snapshot.members,
      currentUserId,
      currency,
      todayDateOnly(),
      expense
        ? {
            description: expense.description,
            amountMinor: expense.amountMinor,
            expenseDate: expense.expenseDate,
            payerId: expense.payerId,
            splitMethod: expense.splitMethod,
            shares: expense.shares,
          }
        : null,
    ),
  );
  const [errors, setErrors] = useState<ExpenseFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const requestId = useMemo(() => newRequestId(), []);

  const preview = useMemo(
    () => previewExpenseSplit(state, currency, members),
    [state, currency, members],
  );
  const shareByUser = useMemo(() => {
    if (!preview || !preview.ok) return new Map<string, string>();
    return new Map(
      preview.shares.map((share) => [share.userId, formatMoney(share.shareMinor, currency)]),
    );
  }, [preview, currency]);

  function patch(next: Partial<ExpenseFormState>) {
    setState((current) => ({ ...current, ...next }));
  }

  function setRow(userId: string, next: Partial<{ selected: boolean; value: string }>) {
    setState((current) => ({
      ...current,
      rows: {
        ...current.rows,
        [userId]: {
          selected: current.rows[userId]?.selected ?? false,
          value: current.rows[userId]?.value ?? '',
          ...next,
        },
      },
    }));
  }

  function changeMethod(method: SplitMethod) {
    if (method === state.method) return;
    setState((current) => {
      const rows: ExpenseFormState['rows'] = {};
      for (const member of members) {
        const row = current.rows[member.userId] ?? { selected: true, value: '' };
        rows[member.userId] = { selected: row.selected, value: '' };
      }
      return { ...current, method, rows };
    });
    setErrors({});
  }

  function handleDistribute() {
    if (state.method === 'equal') return;
    const values = distributeEvenly(
      state.method,
      state.amount,
      currency,
      members,
      selectedMemberIds(state, members),
    );
    if (!values) {
      setErrors((current) => ({
        ...current,
        split:
          state.amount.trim().length === 0
            ? 'Enter the total amount first.'
            : 'Enter a valid total amount and select at least one participant.',
      }));
      return;
    }
    setState((current) => {
      const rows = { ...current.rows };
      for (const [userId, value] of Object.entries(values)) {
        rows[userId] = { selected: true, value };
      }
      return { ...current, rows };
    });
    setErrors((current) => ({ ...current, split: undefined, rowErrors: undefined }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitError(null);
    setConflict(false);
    if (!online) {
      setSubmitError('You are offline. Reconnect before saving this expense.');
      return;
    }
    const result = buildExpenseDraft(state, currency, members);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      if (expense) {
        await repository.updateExpense(expense.id, expense.version, result.draft);
        notify('Expense updated.');
      } else {
        await repository.createExpense({
          ...result.draft,
          groupId: snapshot.group.id,
          clientRequestId: requestId,
        });
        notify('Expense added.');
      }
      await onSaved();
      onClose();
    } catch (error) {
      if (isAppError(error) && error.code === 'CONFLICT') {
        setConflict(true);
        setSubmitError(errorMessage(error));
      } else {
        setSubmitError(errorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  }

  const footer = (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
      <Button variant="secondary" onClick={onClose} disabled={submitting}>
        Cancel
      </Button>
      <Button
        type="submit"
        form="expense-form"
        loading={submitting}
        disabled={!online || members.length === 0}
      >
        {submitting ? 'Saving…' : expense ? 'Save changes' : 'Add expense'}
      </Button>
    </div>
  );

  return (
    <Modal
      open
      onClose={onClose}
      title={expense ? 'Edit expense' : 'Add an expense'}
      description={`${snapshot.group.name} · all amounts in ${meta.label} (${currency})`}
      size="lg"
      dismissible={!submitting}
      footer={footer}
    >
      <form id="expense-form" onSubmit={handleSubmit} noValidate className="space-y-5">
        {!online ? (
          <InlineNotice tone="warning">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>You are offline. Saving is disabled until the connection returns.</span>
          </InlineNotice>
        ) : null}

        {submitError ? (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-2xl border border-negative/25 bg-negative-soft px-4 py-3 text-sm font-medium text-negative sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {submitError}
            </span>
            {conflict ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  void onSaved();
                  onClose();
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Reload latest
              </Button>
            ) : null}
          </div>
        ) : null}

        <Input
          label="Description"
          placeholder="e.g. Dinner at the harbour"
          autoComplete="off"
          maxLength={140}
          value={state.description}
          onChange={(event) => patch({ description: event.target.value })}
          error={errors.description}
          data-autofocus
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={`Amount (${currency})`}
            inputMode="decimal"
            placeholder={meta.minorDigits === 0 ? '0' : '0.00'}
            value={state.amount}
            onChange={(event) => patch({ amount: event.target.value })}
            hint={meta.description}
            error={errors.amount}
            trailing={
              <span className="pr-2 text-xs font-bold text-muted">{meta.symbol ?? 'Toman'}</span>
            }
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Date"
              type="date"
              value={state.expenseDate}
              onChange={(event) => patch({ expenseDate: event.target.value })}
              error={errors.expenseDate}
            />
            <Select
              label="Paid by"
              value={state.payerId}
              onChange={(event) => patch({ payerId: event.target.value })}
              error={errors.payerId}
            >
              {members.map((member) => (
                <option key={member.userId} value={member.userId}>
                  {member.displayName}
                  {member.userId === currentUserId ? ' (you)' : ''}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold text-ink">Split method</legend>
          <SegmentedControl
            label="Split method"
            value={state.method}
            options={METHOD_OPTIONS}
            onChange={changeMethod}
          />
          <p className="text-xs leading-relaxed text-muted">{METHOD_HINT[state.method]}</p>
        </fieldset>

        <fieldset className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <legend className="text-sm font-semibold text-ink">Participants</legend>
            {state.method !== 'equal' ? (
              <Button variant="subtle" size="sm" onClick={handleDistribute}>
                <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
                Distribute evenly
              </Button>
            ) : null}
          </div>

          <ul className="divide-y divide-line/70 overflow-hidden rounded-2xl border border-line bg-surface">
            {members.map((member) => {
              const row = state.rows[member.userId] ?? { selected: false, value: '' };
              const inputId = `participant-${member.userId}`;
              const rowError =
                state.method === 'exact'
                  ? errors.rowErrors?.[`${member.userId}:exact`]
                  : state.method === 'percentage'
                    ? errors.rowErrors?.[`${member.userId}:percentage`]
                    : undefined;
              const shareLabel = row.selected ? shareByUser.get(member.userId) : undefined;
              return (
                <li key={member.userId} className="px-3.5 py-3 sm:px-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <label
                      htmlFor={inputId}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      <input
                        id={inputId}
                        type="checkbox"
                        checked={row.selected}
                        onChange={(event) =>
                          setRow(member.userId, { selected: event.target.checked })
                        }
                        className="h-[18px] w-[18px] shrink-0 accent-[var(--accent)]"
                      />
                      <Avatar userId={member.userId} name={member.displayName} size="sm" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-ink">
                          {member.displayName}
                        </span>
                        {member.userId === currentUserId ? (
                          <span className="block text-[0.7rem] font-semibold text-accent">
                            You
                          </span>
                        ) : null}
                      </span>
                    </label>

                    <div className="flex flex-col items-end gap-1">
                      {state.method !== 'equal' && row.selected ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={
                              state.method === 'exact'
                                ? `Exact amount for ${member.displayName}`
                                : `Percentage for ${member.displayName}`
                            }
                            aria-invalid={rowError ? true : undefined}
                            placeholder={state.method === 'exact' ? '0.00' : '0'}
                            value={row.value}
                            onChange={(event) =>
                              setRow(member.userId, { value: event.target.value })
                            }
                            className="h-9 w-24 rounded-xl border border-line bg-surface px-2.5 text-right text-sm font-semibold text-ink tabular placeholder:text-muted/60 focus:border-accent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus aria-[invalid=true]:border-negative"
                          />
                          <span className="w-9 text-xs font-bold text-muted">
                            {state.method === 'exact' ? currency : '%'}
                          </span>
                        </div>
                      ) : null}
                      {shareLabel ? (
                        <span className="text-xs font-semibold text-muted tabular">
                          {shareLabel}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  {rowError ? (
                    <p className="mt-1.5 pl-7 text-xs font-medium text-negative">{rowError}</p>
                  ) : null}
                </li>
              );
            })}
          </ul>

          <p className="text-xs leading-relaxed text-muted">
            {runningStatus(state, currency, members)}
          </p>
          {errors.split ? (
            <p role="alert" className="text-sm font-medium text-negative">
              {errors.split}
            </p>
          ) : null}
        </fieldset>
      </form>
    </Modal>
  );
}

export function ExpenseFormModal({ open, ...rest }: ExpenseFormModalProps) {
  if (!open) return null;
  return <ExpenseFormDialog {...rest} />;
}
