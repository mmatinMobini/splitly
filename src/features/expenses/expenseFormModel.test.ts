import { describe, expect, it } from 'vitest';
import type { GroupMember } from '../../domain/models';
import {
  buildExpenseDraft,
  createInitialExpenseFormState,
  distributeEvenly,
  isValidDateOnly,
  previewExpenseSplit,
  selectedMemberIds,
  toFormMembers,
  type ExpenseFormState,
} from './expenseFormModel';

// Deliberately unsorted: join order is a (seq 1), b (seq 2), c (seq 3).
const members: GroupMember[] = [
  {
    groupId: 'g',
    userId: 'c',
    role: 'member',
    joinSeq: 3,
    joinedAt: '2026-01-03T00:00:00Z',
    displayName: 'Cara',
  },
  {
    groupId: 'g',
    userId: 'a',
    role: 'owner',
    joinSeq: 1,
    joinedAt: '2026-01-01T00:00:00Z',
    displayName: 'Alex',
  },
  {
    groupId: 'g',
    userId: 'b',
    role: 'member',
    joinSeq: 2,
    joinedAt: '2026-01-02T00:00:00Z',
    displayName: 'Bo',
  },
];

const ordered = toFormMembers(members);

function baseState(overrides: Partial<ExpenseFormState> = {}): ExpenseFormState {
  return {
    description: 'Museum tickets',
    amount: '10',
    expenseDate: '2026-12-30',
    payerId: 'a',
    method: 'equal',
    rows: {
      a: { selected: true, value: '' },
      b: { selected: true, value: '' },
      c: { selected: true, value: '' },
    },
    ...overrides,
  };
}

describe('expense form model', () => {
  it('sorts members by join order for deterministic forms', () => {
    expect(ordered.map((member) => member.userId)).toEqual(['a', 'b', 'c']);
    expect(ordered.map((member) => member.displayName)).toEqual(['Alex', 'Bo', 'Cara']);
  });

  it('validates date-only strings strictly', () => {
    expect(isValidDateOnly('2026-12-30')).toBe(true);
    expect(isValidDateOnly('2024-02-29')).toBe(true);
    expect(isValidDateOnly('2026-02-30')).toBe(false);
    expect(isValidDateOnly('2026-2-3')).toBe(false);
    expect(isValidDateOnly('')).toBe(false);
    expect(isValidDateOnly('not-a-date')).toBe(false);
  });

  it('builds initial state for a new expense with everyone selected', () => {
    const state = createInitialExpenseFormState(members, 'b', 'EUR', '2026-12-30');
    expect(state).toEqual({
      description: '',
      amount: '',
      expenseDate: '2026-12-30',
      payerId: 'b',
      method: 'equal',
      rows: {
        a: { selected: true, value: '' },
        b: { selected: true, value: '' },
        c: { selected: true, value: '' },
      },
    });

    // A signed-in user who is not on the member list falls back to the first member.
    const fallback = createInitialExpenseFormState(members, 'outsider', 'USD', '2026-12-30');
    expect(fallback.payerId).toBe('a');
  });

  it('hydrates an existing percentage expense into editable rows', () => {
    const state = createInitialExpenseFormState(
      members,
      'a',
      'USD',
      '2026-12-30',
      {
        description: 'Dinner',
        amountMinor: 1000,
        expenseDate: '2026-12-01',
        payerId: 'b',
        splitMethod: 'percentage',
        shares: [
          { userId: 'a', shareMinor: 334, percentageBps: 3334 },
          { userId: 'b', shareMinor: 333, percentageBps: 3333 },
        ],
      },
    );

    expect(state.description).toBe('Dinner');
    expect(state.amount).toBe('10.00');
    expect(state.expenseDate).toBe('2026-12-01');
    expect(state.payerId).toBe('b');
    expect(state.method).toBe('percentage');
    expect(state.rows).toEqual({
      a: { selected: true, value: '33.34' },
      b: { selected: true, value: '33.33' },
      c: { selected: false, value: '' },
    });
  });

  it('hydrates an existing exact expense with ungrouped minor-unit amounts', () => {
    const state = createInitialExpenseFormState(
      members,
      'a',
      'TOMAN',
      '2026-12-30',
      {
        description: 'Taxi',
        amountMinor: 450_000,
        expenseDate: '2026-12-05',
        payerId: 'a',
        splitMethod: 'exact',
        shares: [
          { userId: 'a', shareMinor: 150_000, percentageBps: null },
          { userId: 'c', shareMinor: 300_000, percentageBps: null },
        ],
      },
    );

    expect(state.amount).toBe('450000');
    expect(state.rows).toEqual({
      a: { selected: true, value: '150000' },
      b: { selected: false, value: '' },
      c: { selected: true, value: '300000' },
    });
  });

  it('builds a valid equal-split draft in join order', () => {
    const result = buildExpenseDraft(baseState({ description: '  Museum tickets  ' }), 'USD', ordered);
    expect(result).toEqual({
      ok: true,
      draft: {
        description: 'Museum tickets',
        amountMinor: 1000,
        expenseDate: '2026-12-30',
        payerId: 'a',
        split: { method: 'equal', userIds: ['a', 'b', 'c'] },
      },
    });
  });

  it('reports field errors for description, amount, date, payer, and empty participants', () => {
    const emptyDesc = buildExpenseDraft(baseState({ description: '   ' }), 'USD', ordered);
    expect(emptyDesc.ok).toBe(false);
    if (!emptyDesc.ok) {
      expect(emptyDesc.errors).toEqual({ description: 'Add a short description.' });
    }

    const longDesc = buildExpenseDraft(baseState({ description: 'x'.repeat(121) }), 'USD', ordered);
    expect(longDesc.ok).toBe(false);
    if (!longDesc.ok) {
      expect(longDesc.errors.description).toBe('Keep the description to 120 characters or fewer.');
    }

    const badToman = buildExpenseDraft(baseState({ amount: '10.5' }), 'TOMAN', ordered);
    expect(badToman.ok).toBe(false);
    if (!badToman.ok) {
      expect(badToman.errors.amount).toBe('Toman amounts cannot include decimals.');
    }

    const badDate = buildExpenseDraft(baseState({ expenseDate: '2026-02-30' }), 'USD', ordered);
    expect(badDate.ok).toBe(false);
    if (!badDate.ok) {
      expect(badDate.errors.expenseDate).toBe('Choose a valid date.');
    }

    const badPayer = buildExpenseDraft(baseState({ payerId: 'z' }), 'USD', ordered);
    expect(badPayer.ok).toBe(false);
    if (!badPayer.ok) {
      expect(badPayer.errors.payerId).toBe('Choose who paid.');
    }

    const noParticipants = buildExpenseDraft(
      baseState({
        rows: {
          a: { selected: false, value: '' },
          b: { selected: false, value: '' },
          c: { selected: false, value: '' },
        },
      }),
      'USD',
      ordered,
    );
    expect(noParticipants.ok).toBe(false);
    if (!noParticipants.ok) {
      expect(noParticipants.errors.split).toBe('Select at least one participant.');
    }
  });

  it('validates exact splits: totals, row errors, and success', () => {
    const under = buildExpenseDraft(
      baseState({
        method: 'exact',
        rows: {
          a: { selected: true, value: '6.00' },
          b: { selected: true, value: '3.00' },
          c: { selected: false, value: '' },
        },
      }),
      'USD',
      ordered,
    );
    expect(under.ok).toBe(false);
    if (!under.ok) {
      expect(under.errors.split).toBe(
        'Shares add up to $9.00 of $10.00 — $1.00 left to assign.',
      );
    }

    const over = buildExpenseDraft(
      baseState({
        method: 'exact',
        rows: {
          a: { selected: true, value: '7.00' },
          b: { selected: true, value: '4.00' },
          c: { selected: false, value: '' },
        },
      }),
      'USD',
      ordered,
    );
    expect(over.ok).toBe(false);
    if (!over.ok) {
      expect(over.errors.split).toBe('Shares add up to $11.00 of $10.00 — $1.00 over.');
    }

    const invalidRow = buildExpenseDraft(
      baseState({
        method: 'exact',
        rows: {
          a: { selected: true, value: 'abc' },
          b: { selected: true, value: '10' },
          c: { selected: false, value: '' },
        },
      }),
      'USD',
      ordered,
    );
    expect(invalidRow.ok).toBe(false);
    if (!invalidRow.ok) {
      expect(invalidRow.errors.split).toBe('Fix the highlighted shares.');
      expect(invalidRow.errors.rowErrors).toEqual({ 'a:exact': 'Enter a valid amount.' });
    }

    const valid = buildExpenseDraft(
      baseState({
        amount: '10',
        method: 'exact',
        rows: {
          a: { selected: true, value: '3.34' },
          b: { selected: true, value: '3.33' },
          c: { selected: true, value: '3.33' },
        },
      }),
      'EUR',
      ordered,
    );
    expect(valid).toEqual({
      ok: true,
      draft: {
        description: 'Museum tickets',
        amountMinor: 1000,
        expenseDate: '2026-12-30',
        payerId: 'a',
        split: {
          method: 'exact',
          allocations: [
            { userId: 'a', amountMinor: 334 },
            { userId: 'b', amountMinor: 333 },
            { userId: 'c', amountMinor: 333 },
          ],
        },
      },
    });
  });

  it('validates percentage splits: totals, row errors, and success', () => {
    const under = buildExpenseDraft(
      baseState({
        method: 'percentage',
        rows: {
          a: { selected: true, value: '50' },
          b: { selected: true, value: '49.99' },
          c: { selected: false, value: '' },
        },
      }),
      'USD',
      ordered,
    );
    expect(under.ok).toBe(false);
    if (!under.ok) {
      expect(under.errors.split).toBe(
        'Percentages total 99.99%. Assign the remaining 0.01%.',
      );
    }

    const over = buildExpenseDraft(
      baseState({
        method: 'percentage',
        rows: {
          a: { selected: true, value: '50' },
          b: { selected: true, value: '50' },
          c: { selected: true, value: '0.01' },
        },
      }),
      'USD',
      ordered,
    );
    expect(over.ok).toBe(false);
    if (!over.ok) {
      expect(over.errors.split).toBe('Percentages total 100.01%. Remove 0.01%.');
    }

    const invalidRow = buildExpenseDraft(
      baseState({
        method: 'percentage',
        rows: {
          a: { selected: true, value: '33.333' },
          b: { selected: true, value: '66.67' },
          c: { selected: false, value: '' },
        },
      }),
      'USD',
      ordered,
    );
    expect(invalidRow.ok).toBe(false);
    if (!invalidRow.ok) {
      expect(invalidRow.errors.split).toBe('Fix the highlighted percentages.');
      expect(invalidRow.errors.rowErrors).toEqual({
        'a:percentage': 'Use at most 2 decimal places.',
      });
    }

    const zeroRow = buildExpenseDraft(
      baseState({
        method: 'percentage',
        rows: {
          a: { selected: true, value: '0' },
          b: { selected: true, value: '100' },
          c: { selected: false, value: '' },
        },
      }),
      'USD',
      ordered,
    );
    expect(zeroRow.ok).toBe(false);
    if (!zeroRow.ok) {
      expect(zeroRow.errors.rowErrors).toEqual({
        'a:percentage': 'Percentage must be greater than zero.',
      });
    }

    const valid = buildExpenseDraft(
      baseState({
        method: 'percentage',
        rows: {
          a: { selected: true, value: '33.33' },
          b: { selected: true, value: '33.33' },
          c: { selected: true, value: '33.34' },
        },
      }),
      'USD',
      ordered,
    );
    expect(valid).toEqual({
      ok: true,
      draft: {
        description: 'Museum tickets',
        amountMinor: 1000,
        expenseDate: '2026-12-30',
        payerId: 'a',
        split: {
          method: 'percentage',
          allocations: [
            { userId: 'a', percentageBps: 3333 },
            { userId: 'b', percentageBps: 3333 },
            { userId: 'c', percentageBps: 3334 },
          ],
        },
      },
    });
  });

  it('previews shares only when the split input is valid', () => {
    expect(previewExpenseSplit(baseState({ amount: '' }), 'USD', ordered)).toBeNull();
    expect(
      previewExpenseSplit(baseState({ amount: '10', rows: {
        a: { selected: true, value: '50' },
        b: { selected: true, value: '40' },
        c: { selected: false, value: '' },
      }, method: 'percentage' }), 'USD', ordered),
    ).toBeNull();

    expect(previewExpenseSplit(baseState(), 'USD', ordered)).toEqual({
      ok: true,
      shares: [
        { userId: 'a', shareMinor: 334, percentageBps: null },
        { userId: 'b', shareMinor: 333, percentageBps: null },
        { userId: 'c', shareMinor: 333, percentageBps: null },
      ],
    });

    expect(
      previewExpenseSplit(
        baseState({
          method: 'percentage',
          rows: {
            a: { selected: true, value: '33.33' },
            b: { selected: true, value: '33.33' },
            c: { selected: true, value: '33.34' },
          },
        }),
        'USD',
        ordered,
      ),
    ).toEqual({
      ok: true,
      shares: [
        { userId: 'a', shareMinor: 333, percentageBps: 3333 },
        { userId: 'b', shareMinor: 333, percentageBps: 3333 },
        { userId: 'c', shareMinor: 334, percentageBps: 3334 },
      ],
    });
  });

  it('distributes evenly with the same deterministic remainders as the engine', () => {
    expect(distributeEvenly('exact', '10', 'USD', ordered, ['a', 'b', 'c'])).toEqual({
      a: '3.34',
      b: '3.33',
      c: '3.33',
    });
    expect(distributeEvenly('percentage', '10', 'USD', ordered, ['c', 'b', 'a'])).toEqual({
      a: '33.34',
      b: '33.33',
      c: '33.33',
    });
    expect(distributeEvenly('exact', '1000', 'TOMAN', ordered, ['a', 'c'])).toEqual({
      a: '500',
      c: '500',
    });
    expect(distributeEvenly('exact', 'abc', 'USD', ordered, ['a'])).toBeNull();
    expect(distributeEvenly('exact', '10', 'USD', ordered, [])).toBeNull();

    // Selecting a subset keeps join order for remainder assignment.
    expect(distributeEvenly('percentage', '10', 'USD', ordered, ['c', 'b'])).toEqual({
      b: '50',
      c: '50',
    });
    expect(distributeEvenly('percentage', '10', 'USD', ordered, ['c', 'a', 'b'])).toEqual({
      a: '33.34',
      b: '33.33',
      c: '33.33',
    });
  });

  it('selects only checked participants in the supplied member order', () => {
    const state = baseState({
      rows: {
        a: { selected: false, value: '' },
        b: { selected: true, value: '' },
        c: { selected: true, value: '' },
      },
    });
    expect(selectedMemberIds(state, ordered)).toEqual(['b', 'c']);
  });
});
