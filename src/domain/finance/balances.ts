import type { Expense, GroupMember, GroupSnapshot, GroupSummary } from '../models';
import { MAX_MINOR_AMOUNT } from './money';

export interface MemberFinancials {
  userId: string;
  joinSeq: number;
  paidMinor: number;
  shareMinor: number;
  settlementPaidMinor: number;
  settlementReceivedMinor: number;
  netMinor: number;
}

export interface SettlementSuggestion {
  fromUserId: string;
  toUserId: string;
  amountMinor: number;
}

export interface GroupFinancials {
  totalExpensesMinor: number;
  members: MemberFinancials[];
  suggestions: SettlementSuggestion[];
}

type FinanceSnapshot = Pick<GroupSnapshot, 'members' | 'expenses' | 'settlements'>;

function canonicalMemberCompare(a: GroupMember, b: GroupMember): number {
  return a.joinSeq - b.joinSeq || a.userId.localeCompare(b.userId);
}

function verifyExpenseShares(expense: Expense, memberIds: Set<string>): void {
  if (expense.shares.length === 0) {
    throw new Error(`Expense "${expense.description}" has no shares.`);
  }
  let total = 0;
  for (const share of expense.shares) {
    if (!memberIds.has(share.userId)) {
      throw new Error(
        `Expense "${expense.description}" references a non-member participant.`,
      );
    }
    if (!Number.isSafeInteger(share.shareMinor) || share.shareMinor <= 0) {
      throw new Error(
        `Expense "${expense.description}" has an invalid share amount.`,
      );
    }
    total += share.shareMinor;
    if (!Number.isSafeInteger(total)) {
      throw new Error('Share total exceeds the safe integer range.');
    }
  }
  if (total !== expense.amountMinor) {
    throw new Error(
      `Expense "${expense.description}" shares do not add up to its total.`,
    );
  }
}

/**
 * Computes group totals and member net balances from authoritative records.
 * Positive net balance = the member is owed money.
 */
export function computeGroupFinancials(snapshot: FinanceSnapshot): GroupFinancials {
  const sortedMembers = [...snapshot.members].sort(canonicalMemberCompare);
  const memberIds = new Set(sortedMembers.map((member) => member.userId));

  const rows = new Map<string, MemberFinancials>();
  for (const member of sortedMembers) {
    rows.set(member.userId, {
      userId: member.userId,
      joinSeq: member.joinSeq,
      paidMinor: 0,
      shareMinor: 0,
      settlementPaidMinor: 0,
      settlementReceivedMinor: 0,
      netMinor: 0,
    });
  }

  let totalExpensesMinor = 0;

  for (const expense of snapshot.expenses) {
    if (expense.deletedAt !== null) continue;

    if (
      !Number.isSafeInteger(expense.amountMinor) ||
      expense.amountMinor <= 0 ||
      expense.amountMinor > MAX_MINOR_AMOUNT
    ) {
      throw new Error('An expense has an invalid amount.');
    }

    const payer = rows.get(expense.payerId);
    if (!payer) {
      throw new Error('An expense payer is not a member of the group.');
    }

    verifyExpenseShares(expense, memberIds);

    totalExpensesMinor += expense.amountMinor;
    if (!Number.isSafeInteger(totalExpensesMinor)) {
      throw new Error('Group total exceeds the safe integer range.');
    }

    payer.paidMinor += expense.amountMinor;
    for (const share of expense.shares) {
      const row = rows.get(share.userId);
      if (row) row.shareMinor += share.shareMinor;
    }
  }

  for (const settlement of snapshot.settlements) {
    if (settlement.status !== 'confirmed') continue;

    const sender = rows.get(settlement.fromUserId);
    const receiver = rows.get(settlement.toUserId);
    if (!sender || !receiver || sender === receiver) {
      throw new Error('A settlement references invalid group members.');
    }
    if (
      !Number.isSafeInteger(settlement.amountMinor) ||
      settlement.amountMinor <= 0
    ) {
      throw new Error('A settlement has an invalid amount.');
    }

    sender.settlementPaidMinor += settlement.amountMinor;
    receiver.settlementReceivedMinor += settlement.amountMinor;
  }

  let netTotal = 0;
  for (const row of rows.values()) {
    row.netMinor =
      row.paidMinor -
      row.shareMinor +
      row.settlementPaidMinor -
      row.settlementReceivedMinor;
    if (!Number.isSafeInteger(row.netMinor)) {
      throw new Error('A net balance exceeds the safe integer range.');
    }
    netTotal += row.netMinor;
  }

  if (netTotal !== 0) {
    throw new Error('Group balances do not reconcile to zero.');
  }

  const members = [...rows.values()].sort(
    (a, b) => a.joinSeq - b.joinSeq || a.userId.localeCompare(b.userId),
  );

  return {
    totalExpensesMinor,
    members,
    suggestions: suggestSettlements(members),
  };
}

interface GreedyEntry {
  userId: string;
  amountMinor: number;
  joinSeq: number;
}

function compareGreedy(a: GreedyEntry, b: GreedyEntry): number {
  return (
    b.amountMinor - a.amountMinor ||
    a.joinSeq - b.joinSeq ||
    a.userId.localeCompare(b.userId)
  );
}

/**
 * Deterministic greedy settlement suggestions:
 * repeatedly match the largest current debtor with the largest current creditor.
 * This is a convenience plan and is NOT guaranteed to minimize transaction count.
 */
export function suggestSettlements(members: MemberFinancials[]): SettlementSuggestion[] {
  const debtors: GreedyEntry[] = members
    .filter((member) => member.netMinor < 0)
    .map((member) => ({
      userId: member.userId,
      amountMinor: -member.netMinor,
      joinSeq: member.joinSeq,
    }));
  const creditors: GreedyEntry[] = members
    .filter((member) => member.netMinor > 0)
    .map((member) => ({
      userId: member.userId,
      amountMinor: member.netMinor,
      joinSeq: member.joinSeq,
    }));

  const suggestions: SettlementSuggestion[] = [];

  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort(compareGreedy);
    creditors.sort(compareGreedy);

    const debtor = debtors[0];
    const creditor = creditors[0];
    if (!debtor || !creditor) break;

    const amount = Math.min(debtor.amountMinor, creditor.amountMinor);

    suggestions.push({
      fromUserId: debtor.userId,
      toUserId: creditor.userId,
      amountMinor: amount,
    });

    debtor.amountMinor -= amount;
    creditor.amountMinor -= amount;

    if (debtor.amountMinor === 0) debtors.shift();
    if (creditor.amountMinor === 0) creditors.shift();
  }

  return suggestions;
}

export function summarizeGroup(
  snapshot: GroupSnapshot,
  currentUserId: string,
): GroupSummary {
  const financials = computeGroupFinancials(snapshot);
  const mine = financials.members.find((m) => m.userId === currentUserId);

  return {
    group: snapshot.group,
    memberCount: snapshot.members.length,
    expenseCount: snapshot.expenses.filter((expense) => expense.deletedAt === null)
      .length,
    totalMinor: financials.totalExpensesMinor,
    myNetMinor: mine?.netMinor ?? 0,
  };
}
