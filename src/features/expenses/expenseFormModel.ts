/**
 * Pure form model for the expense editor. Keeps amount parsing, split
 * construction, and validation out of the React component so the rules can be
 * unit-tested directly against the financial engine.
 */
import {
  calculateSplit,
  formatAmountForInput,
  formatBpsForInput,
  formatMoney,
  parseAmountToMinor,
  parsePercentageToBps,
  type SplitOutcome,
} from '../../domain/finance';
import type {
  Currency,
  ExpenseDraft,
  GroupMember,
  SplitInput,
  SplitMethod,
} from '../../domain/models';

export interface ExpenseFormRow {
  selected: boolean;
  /** Raw exact amount or percentage for this participant, depending on method. */
  value: string;
}

export type ExpenseFormRows = Record<string, ExpenseFormRow>;

export interface ExpenseFormState {
  description: string;
  amount: string;
  expenseDate: string;
  payerId: string;
  method: SplitMethod;
  rows: ExpenseFormRows;
}

export interface ExpenseFormErrors {
  description?: string;
  amount?: string;
  expenseDate?: string;
  payerId?: string;
  split?: string;
  /** Field-level messages keyed by `${userId}:exact` or `${userId}:percentage`. */
  rowErrors?: Record<string, string>;
}

export type BuildExpenseDraftResult =
  | { ok: true; draft: ExpenseDraft }
  | { ok: false; errors: ExpenseFormErrors };

export interface FormMember {
  userId: string;
  joinSeq: number;
  displayName: string;
}

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateOnly(value: string): boolean {
  if (!DATE_ONLY_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export function toFormMembers(members: GroupMember[]): FormMember[] {
  return [...members]
    .sort((a, b) => a.joinSeq - b.joinSeq || a.userId.localeCompare(b.userId))
    .map((member) => ({
      userId: member.userId,
      joinSeq: member.joinSeq,
      displayName: member.displayName,
    }));
}

export function createInitialExpenseFormState(
  members: GroupMember[],
  currentUserId: string,
  currency: Currency,
  today: string,
  expense?: {
    description: string;
    amountMinor: number;
    expenseDate: string;
    payerId: string;
    splitMethod: SplitMethod;
    shares: Array<{ userId: string; shareMinor: number; percentageBps: number | null }>;
  } | null,
): ExpenseFormState {
  const ordered = toFormMembers(members);
  const rows: ExpenseFormRows = {};

  if (expense) {
    const sharesByUser = new Map(expense.shares.map((share) => [share.userId, share]));
    for (const member of ordered) {
      const share = sharesByUser.get(member.userId);
      let value = '';
      if (share) {
        if (expense.splitMethod === 'exact') {
          value = formatAmountForInput(share.shareMinor, currency);
        } else if (expense.splitMethod === 'percentage') {
          value = formatBpsForInput(share.percentageBps ?? 0);
        }
      }
      rows[member.userId] = { selected: Boolean(share), value };
    }
    return {
      description: expense.description,
      amount: formatAmountForInput(expense.amountMinor, currency),
      expenseDate: expense.expenseDate,
      payerId: expense.payerId,
      method: expense.splitMethod,
      rows,
    };
  }

  for (const member of ordered) {
    rows[member.userId] = { selected: true, value: '' };
  }
  const payerId = ordered.some((member) => member.userId === currentUserId)
    ? currentUserId
    : (ordered[0]?.userId ?? '');
  return {
    description: '',
    amount: '',
    expenseDate: today,
    payerId,
    method: 'equal',
    rows,
  };
}

export function selectedMemberIds(state: ExpenseFormState, members: FormMember[]): string[] {
  return members
    .filter((member) => state.rows[member.userId]?.selected)
    .map((member) => member.userId);
}

function buildSplitInput(
  state: ExpenseFormState,
  amountMinor: number,
  currency: Currency,
  members: FormMember[],
): {
  split?: SplitInput;
  errors: ExpenseFormErrors;
} {
  const errors: ExpenseFormErrors = {};
  const rowErrors: Record<string, string> = {};
  const selected = selectedMemberIds(state, members);

  if (selected.length === 0) {
    errors.split = 'Select at least one participant.';
    return { errors: { ...errors, rowErrors } };
  }

  if (state.method === 'equal') {
    return { split: { method: 'equal', userIds: selected }, errors };
  }

  if (state.method === 'exact') {
    const allocations: Array<{ userId: string; amountMinor: number }> = [];
    for (const userId of selected) {
      const raw = state.rows[userId]?.value ?? '';
      const parsed = parseAmountToMinor(raw, currency);
      if (!parsed.ok) {
        rowErrors[`${userId}:exact`] = parsed.error;
        continue;
      }
      allocations.push({ userId, amountMinor: parsed.value });
    }
    if (Object.keys(rowErrors).length > 0) {
      errors.rowErrors = rowErrors;
      errors.split = 'Fix the highlighted shares.';
      return { errors };
    }
    const allocated = allocations.reduce((sum, item) => sum + item.amountMinor, 0);
    if (allocated !== amountMinor) {
      errors.split = `Shares add up to ${formatMoney(allocated, currency)} of ${formatMoney(amountMinor, currency)} — ${formatMoney(Math.abs(amountMinor - allocated), currency)} ${allocated < amountMinor ? 'left to assign' : 'over'}.`;
      return { errors };
    }
    return { split: { method: 'exact', allocations }, errors };
  }

  const allocations: Array<{ userId: string; percentageBps: number }> = [];
  for (const userId of selected) {
    const raw = state.rows[userId]?.value ?? '';
    const parsed = parsePercentageToBps(raw);
    if (!parsed.ok) {
      rowErrors[`${userId}:percentage`] = parsed.error;
      continue;
    }
    allocations.push({ userId, percentageBps: parsed.value });
  }
  if (Object.keys(rowErrors).length > 0) {
    errors.rowErrors = rowErrors;
    errors.split = 'Fix the highlighted percentages.';
    return { errors };
  }
  const totalBps = allocations.reduce((sum, item) => sum + item.percentageBps, 0);
  if (totalBps !== 10_000) {
    const totalPercent = (totalBps / 100).toFixed(2);
    errors.split =
      totalBps < 10_000
        ? `Percentages total ${totalPercent}%. Assign the remaining ${((10_000 - totalBps) / 100).toFixed(2)}%.`
        : `Percentages total ${totalPercent}%. Remove ${((totalBps - 10_000) / 100).toFixed(2)}%.`;
    return { errors };
  }
  return { split: { method: 'percentage', allocations }, errors };
}

export function buildExpenseDraft(
  state: ExpenseFormState,
  currency: Currency,
  membersInput: GroupMember[] | FormMember[],
): BuildExpenseDraftResult {
  const members: FormMember[] = membersInput.map((member) => ({
    userId: member.userId,
    joinSeq: member.joinSeq,
    displayName: 'displayName' in member ? member.displayName : '',
  }));
  const errors: ExpenseFormErrors = {};

  const description = state.description.trim();
  if (description.length === 0) {
    errors.description = 'Add a short description.';
  } else if (description.length > 120) {
    errors.description = 'Keep the description to 120 characters or fewer.';
  }

  const amount = parseAmountToMinor(state.amount, currency);
  if (!amount.ok) {
    errors.amount = amount.error;
  }

  if (!isValidDateOnly(state.expenseDate)) {
    errors.expenseDate = 'Choose a valid date.';
  }

  if (!members.some((member) => member.userId === state.payerId)) {
    errors.payerId = 'Choose who paid.';
  }

  if (Object.keys(errors).length > 0 || !amount.ok) {
    return { ok: false, errors };
  }

  const { split, errors: splitErrors } = buildSplitInput(
    state,
    amount.value,
    currency,
    members,
  );
  const allErrors: ExpenseFormErrors = { ...errors, ...splitErrors };
  if (!split || Object.keys(allErrors).length > 0) {
    return { ok: false, errors: allErrors };
  }

  const outcome = calculateSplit(amount.value, split, members);
  if (!outcome.ok) {
    return { ok: false, errors: { split: outcome.error } };
  }

  return {
    ok: true,
    draft: {
      description,
      amountMinor: amount.value,
      expenseDate: state.expenseDate,
      payerId: state.payerId,
      split,
    },
  };
}

/** Best-effort live preview. Returns null until the split input is valid. */
export function previewExpenseSplit(
  state: ExpenseFormState,
  currency: Currency,
  membersInput: GroupMember[] | FormMember[],
): SplitOutcome | null {
  const members: FormMember[] = membersInput.map((member) => ({
    userId: member.userId,
    joinSeq: member.joinSeq,
    displayName: 'displayName' in member ? member.displayName : '',
  }));
  const amount = parseAmountToMinor(state.amount, currency);
  if (!amount.ok) return null;
  const { split, errors } = buildSplitInput(state, amount.value, currency, members);
  if (!split || errors.split || (errors.rowErrors && Object.keys(errors.rowErrors).length > 0)) {
    return null;
  }
  return calculateSplit(amount.value, split, members);
}

/**
 * Fills the selected participants with an even allocation for the chosen method,
 * using the exact same deterministic remainder rules as the financial engine.
 */
export function distributeEvenly(
  method: Exclude<SplitMethod, 'equal'>,
  amountRaw: string,
  currency: Currency,
  members: FormMember[],
  selectedIds: string[],
): Record<string, string> | null {
  const amount = parseAmountToMinor(amountRaw, currency);
  if (!amount.ok || selectedIds.length === 0) return null;
  const outcome = calculateSplit(
    amount.value,
    { method: 'equal', userIds: selectedIds },
    members,
  );
  if (!outcome.ok) return null;

  const selectedSet = new Set(selectedIds);
  const orderedSelected = [...members]
    .filter((member) => selectedSet.has(member.userId))
    .sort((a, b) => a.joinSeq - b.joinSeq || a.userId.localeCompare(b.userId));

  const base = Math.floor(10_000 / outcome.shares.length);
  const remainder = 10_000 % outcome.shares.length;

  const values: Record<string, string> = {};
  for (const share of outcome.shares) {
    if (method === 'exact') {
      values[share.userId] = formatAmountForInput(share.shareMinor, currency);
    } else {
      const index = orderedSelected.findIndex((member) => member.userId === share.userId);
      const bps = base + (index >= 0 && index < remainder ? 1 : 0);
      values[share.userId] = formatBpsForInput(bps);
    }
  }
  return values;
}
