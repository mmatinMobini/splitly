import { describe, expect, it } from 'vitest';
import type {
  Expense,
  ExpenseShare,
  GroupMember,
  GroupSnapshot,
  Settlement,
} from '../models';
import {
  buildGroupSummary,
  calculateSplit,
  computeGroupFinancials,
  formatAmountForInput,
  formatMoney,
  formatPercentageBps,
  MAX_MINOR_AMOUNT,
  parseAmountToMinor,
  parsePercentageToBps,
  suggestSettlements,
  type MemberFinancials,
} from './index';

const members = [
  { userId: 'c', joinSeq: 3 },
  { userId: 'a', joinSeq: 1 },
  { userId: 'b', joinSeq: 2 },
];

describe('money helpers', () => {
  it('parses USD and EUR into integer minor units without floating point', () => {
    expect(parseAmountToMinor('19.99', 'USD')).toEqual({ ok: true, value: 1999 });
    expect(parseAmountToMinor('1,234.5', 'EUR')).toEqual({
      ok: true,
      value: 123450,
    });
    expect(parseAmountToMinor('0.10', 'USD')).toEqual({ ok: true, value: 10 });
    expect(parseAmountToMinor('10.', 'EUR')).toEqual({ ok: true, value: 1000 });
    expect(parseAmountToMinor('0.01', 'USD')).toEqual({ ok: true, value: 1 });
  });

  it('rejects invalid or excessive precision amounts', () => {
    expect(parseAmountToMinor('1.005', 'USD').ok).toBe(false);
    expect(parseAmountToMinor('-5', 'USD').ok).toBe(false);
    expect(parseAmountToMinor('abc', 'EUR').ok).toBe(false);
    expect(parseAmountToMinor('0', 'USD').ok).toBe(false);
    expect(parseAmountToMinor(' ', 'USD').ok).toBe(false);
  });

  it('parses Toman only as whole numbers and enforces the cap', () => {
    expect(parseAmountToMinor('12,500', 'TOMAN')).toEqual({
      ok: true,
      value: 12500,
    });
    expect(parseAmountToMinor('10.5', 'TOMAN').ok).toBe(false);
    expect(parseAmountToMinor(String(MAX_MINOR_AMOUNT + 1), 'TOMAN').ok).toBe(false);
    expect(parseAmountToMinor(String(MAX_MINOR_AMOUNT), 'TOMAN')).toEqual({
      ok: true,
      value: MAX_MINOR_AMOUNT,
    });
  });

  it('formats currencies consistently', () => {
    expect(formatMoney(123456, 'USD')).toBe('$1,234.56');
    expect(formatMoney(123456, 'EUR')).toBe('€1,234.56');
    expect(formatMoney(12500, 'TOMAN')).toBe('12,500 Toman');
    expect(formatMoney(-5000, 'USD')).toBe('-$50.00');
    expect(formatMoney(5000, 'EUR', { plus: true })).toBe('+€50.00');
    expect(formatMoney(0, 'TOMAN')).toBe('0 Toman');
    expect(formatMoney(100, 'USD', { showCode: true })).toBe('$1.00 USD');
  });

  it('round-trips input formatting and percentage formatting', () => {
    expect(formatAmountForInput(1050, 'USD')).toBe('10.50');
    expect(formatAmountForInput(12500, 'TOMAN')).toBe('12500');
    expect(formatPercentageBps(3333)).toBe('33.33%');
    expect(formatPercentageBps(5000)).toBe('50%');
    expect(formatPercentageBps(3334)).toBe('33.34%');
  });

  it('parses percentages into basis points', () => {
    expect(parsePercentageToBps('33.33')).toEqual({ ok: true, value: 3333 });
    expect(parsePercentageToBps('100')).toEqual({ ok: true, value: 10000 });
    expect(parsePercentageToBps('0.5')).toEqual({ ok: true, value: 50 });
    expect(parsePercentageToBps('33.333').ok).toBe(false);
    expect(parsePercentageToBps('100.01').ok).toBe(false);
    expect(parsePercentageToBps('0').ok).toBe(false);
  });
});

describe('split engine', () => {
  it('allocates €10.00 equally as 3.34, 3.33, 3.33 in join order', () => {
    const result = calculateSplit(
      1000,
      { method: 'equal', userIds: ['c', 'b', 'a'] },
      members,
    );
    expect(result).toEqual({
      ok: true,
      shares: [
        { userId: 'a', shareMinor: 334, percentageBps: null },
        { userId: 'b', shareMinor: 333, percentageBps: null },
        { userId: 'c', shareMinor: 333, percentageBps: null },
      ],
    });
  });

  it('handles equal splits that divide evenly and rejects zero shares', () => {
    expect(
      calculateSplit(300, { method: 'equal', userIds: ['a', 'b', 'c'] }, members),
    ).toEqual({
      ok: true,
      shares: [
        { userId: 'a', shareMinor: 100, percentageBps: null },
        { userId: 'b', shareMinor: 100, percentageBps: null },
        { userId: 'c', shareMinor: 100, percentageBps: null },
      ],
    });

    const tooSmall = calculateSplit(
      2,
      { method: 'equal', userIds: ['a', 'b', 'c'] },
      members,
    );
    expect(tooSmall.ok).toBe(false);
  });

  it('validates exact splits and returns them in join order', () => {
    expect(
      calculateSplit(
        1000,
        {
          method: 'exact',
          allocations: [
            { userId: 'c', amountMinor: 333 },
            { userId: 'a', amountMinor: 334 },
            { userId: 'b', amountMinor: 333 },
          ],
        },
        members,
      ),
    ).toEqual({
      ok: true,
      shares: [
        { userId: 'a', shareMinor: 334, percentageBps: null },
        { userId: 'b', shareMinor: 333, percentageBps: null },
        { userId: 'c', shareMinor: 333, percentageBps: null },
      ],
    });

    expect(
      calculateSplit(
        1000,
        {
          method: 'exact',
          allocations: [
            { userId: 'a', amountMinor: 500 },
            { userId: 'b', amountMinor: 400 },
          ],
        },
        members,
      ).ok,
    ).toBe(false);

    expect(
      calculateSplit(
        100,
        {
          method: 'exact',
          allocations: [{ userId: 'a', amountMinor: 0 }],
        },
        members,
      ).ok,
    ).toBe(false);
  });

  it('uses largest remainder for percentages and breaks ties by join order', () => {
    const result = calculateSplit(
      1000,
      {
        method: 'percentage',
        allocations: [
          { userId: 'a', percentageBps: 3333 },
          { userId: 'b', percentageBps: 3333 },
          { userId: 'c', percentageBps: 3334 },
        ],
      },
      members,
    );

    expect(result).toEqual({
      ok: true,
      shares: [
        { userId: 'a', shareMinor: 333, percentageBps: 3333 },
        { userId: 'b', shareMinor: 333, percentageBps: 3333 },
        { userId: 'c', shareMinor: 334, percentageBps: 3334 },
      ],
    });

    const tie = calculateSplit(
      101,
      {
        method: 'percentage',
        allocations: [
          { userId: 'b', percentageBps: 5000 },
          { userId: 'a', percentageBps: 5000 },
        ],
      },
      members,
    );
    expect(tie).toEqual({
      ok: true,
      shares: [
        { userId: 'a', shareMinor: 51, percentageBps: 5000 },
        { userId: 'b', shareMinor: 50, percentageBps: 5000 },
      ],
    });
  });

  it('rejects percentages that do not total 100% or produce zero shares', () => {
    expect(
      calculateSplit(
        1000,
        {
          method: 'percentage',
          allocations: [
            { userId: 'a', percentageBps: 5000 },
            { userId: 'b', percentageBps: 4999 },
          ],
        },
        members,
      ).ok,
    ).toBe(false);

    expect(
      calculateSplit(
        1,
        {
          method: 'percentage',
          allocations: [
            { userId: 'a', percentageBps: 5000 },
            { userId: 'b', percentageBps: 5000 },
          ],
        },
        members,
      ).ok,
    ).toBe(false);
  });

  it('rejects duplicates, empty participant lists, and non-members', () => {
    expect(
      calculateSplit(100, { method: 'equal', userIds: [] }, members).ok,
    ).toBe(false);
    expect(
      calculateSplit(100, { method: 'equal', userIds: ['a', 'a'] }, members).ok,
    ).toBe(false);
    expect(
      calculateSplit(100, { method: 'equal', userIds: ['z'] }, members).ok,
    ).toBe(false);
  });
});

const groupMembers: GroupMember[] = [
  {
    groupId: 'g',
    userId: 'alex',
    role: 'owner',
    joinSeq: 1,
    joinedAt: '2026-01-01T00:00:00Z',
    displayName: 'Alex',
  },
  {
    groupId: 'g',
    userId: 'sam',
    role: 'member',
    joinSeq: 2,
    joinedAt: '2026-01-02T00:00:00Z',
    displayName: 'Sam',
  },
  {
    groupId: 'g',
    userId: 'jordan',
    role: 'member',
    joinSeq: 3,
    joinedAt: '2026-01-03T00:00:00Z',
    displayName: 'Jordan',
  },
];

function expense(overrides: Partial<Expense> = {}): Expense {
  return {
    id: 'e1',
    groupId: 'g',
    description: 'Dinner',
    amountMinor: 1000,
    expenseDate: '2026-03-01',
    payerId: 'alex',
    splitMethod: 'equal',
    createdBy: 'alex',
    createdAt: '2026-03-01T10:00:00Z',
    updatedAt: '2026-03-01T10:00:00Z',
    deletedAt: null,
    deletedBy: null,
    version: 1,
    shares: [
      { userId: 'alex', shareMinor: 334, percentageBps: null },
      { userId: 'sam', shareMinor: 333, percentageBps: null },
      { userId: 'jordan', shareMinor: 333, percentageBps: null },
    ],
    ...overrides,
  };
}

function settlement(overrides: Partial<Settlement> = {}): Settlement {
  return {
    id: 's1',
    groupId: 'g',
    fromUserId: 'sam',
    toUserId: 'alex',
    amountMinor: 333,
    status: 'confirmed',
    createdBy: 'sam',
    resolvedBy: 'alex',
    resolvedAt: '2026-03-02T10:00:00Z',
    createdAt: '2026-03-02T09:00:00Z',
    updatedAt: '2026-03-02T10:00:00Z',
    ...overrides,
  };
}

describe('balances and suggested settlements', () => {
  it('computes paid, owed, net balances and applies only confirmed settlements', () => {
    const snapshot: Pick<GroupSnapshot, 'members' | 'expenses' | 'settlements'> = {
      members: groupMembers,
      expenses: [
        expense(),
        expense({
          id: 'deleted',
          amountMinor: 99999,
          deletedAt: '2026-03-03T00:00:00Z',
          deletedBy: 'alex',
          shares: [
            { userId: 'alex', shareMinor: 99999, percentageBps: null },
          ],
        }),
      ],
      settlements: [
        settlement(),
        settlement({
          id: 'pending',
          fromUserId: 'jordan',
          toUserId: 'alex',
          amountMinor: 500,
          status: 'pending',
          resolvedBy: null,
          resolvedAt: null,
        }),
        settlement({
          id: 'rejected',
          amountMinor: 200,
          status: 'rejected',
        }),
      ],
    };

    const result = computeGroupFinancials(snapshot);
    expect(result.totalExpensesMinor).toBe(1000);

    const byId = Object.fromEntries(
      result.members.map((member) => [member.userId, member.netMinor]),
    );
    // Alex paid 1000, owes 334, received 333 => +333. Sam owes 333, paid 333 => 0.
    expect(byId).toEqual({ alex: 333, sam: 0, jordan: -333 });
    expect(result.members.reduce((sum, member) => sum + member.netMinor, 0)).toBe(0);
    expect(result.suggestions).toEqual([
      { fromUserId: 'jordan', toUserId: 'alex', amountMinor: 333 },
    ]);
  });

  it('throws when expense shares do not reconcile', () => {
    const brokenShares: ExpenseShare[] = [
      { userId: 'alex', shareMinor: 500, percentageBps: null },
    ];
    expect(() =>
      computeGroupFinancials({
        members: groupMembers,
        expenses: [expense({ shares: brokenShares })],
        settlements: [],
      }),
    ).toThrow(/do not add up/i);
  });

  it('uses a deterministic greedy plan that is not always transaction-optimal', () => {
    const base = (userId: string, joinSeq: number, netMinor: number): MemberFinancials => ({
      userId,
      joinSeq,
      netMinor,
      paidMinor: 0,
      shareMinor: 0,
      settlementPaidMinor: 0,
      settlementReceivedMinor: 0,
    });

    // Debtors: A=8, F=7, G=1. Creditors: B=7, C=4, D=4, E=1.
    // Optimal plan: A→C 4, A→D 4, F→B 7, G→E 1 (4 transfers).
    const balances = [
      base('A', 1, -8),
      base('B', 2, 7),
      base('C', 3, 4),
      base('D', 4, 4),
      base('E', 5, 1),
      base('F', 6, -7),
      base('G', 7, -1),
    ];

    const suggestions = suggestSettlements(balances);
    expect(suggestions).toHaveLength(5);
    expect(suggestions).toEqual([
      { fromUserId: 'A', toUserId: 'B', amountMinor: 7 },
      { fromUserId: 'F', toUserId: 'C', amountMinor: 4 },
      { fromUserId: 'F', toUserId: 'D', amountMinor: 3 },
      { fromUserId: 'A', toUserId: 'D', amountMinor: 1 },
      { fromUserId: 'G', toUserId: 'E', amountMinor: 1 },
    ]);

    const paid = new Map<string, number>();
    for (const s of suggestions) {
      paid.set(s.fromUserId, (paid.get(s.fromUserId) ?? 0) + s.amountMinor);
    }
    expect(paid.get('A')).toBe(8);
    expect(paid.get('F')).toBe(7);
    expect(paid.get('G')).toBe(1);

    // Determinism under reordered input.
    expect(suggestSettlements([...balances].reverse())).toEqual(suggestions);
  });

  it('builds a copyable summary with balances, warning, and no emails', () => {
    const snapshot: GroupSnapshot = {
      group: {
        id: 'g',
        name: 'Lisbon Trip',
        currency: 'EUR',
        ownerId: 'alex',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      members: groupMembers,
      expenses: [expense()],
      settlements: [settlement()],
    };

    const text = buildGroupSummary(snapshot, 'alex', new Date('2026-12-30T12:00:00Z'));
    expect(text).toContain('Splitly — Lisbon Trip (EUR)');
    expect(text).toContain('Total expenses: €10.00');
    expect(text).toContain('Alex (you): +€3.33');
    expect(text).toContain('Jordan: -€3.33');
    expect(text).toContain('greedy plan, not guaranteed to use the fewest transfers');
    expect(text).toContain('Jordan → Alex: €3.33');
    expect(text).toContain('Generated Dec 30, 2026');
    expect(text).not.toContain('@');
  });
});
