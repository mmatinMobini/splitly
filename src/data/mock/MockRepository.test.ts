import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computeGroupFinancials } from '../../domain/finance';
import type { CreateExpenseInput, Group } from '../../domain/models';
import { AppError, INVITE_INVALID_MESSAGE } from '../errors';
import { MockRepository } from './MockRepository';
import { MOCK_DB_KEY, MOCK_SESSION_KEY, type MockDb } from './types';

const PASSWORD = 'splitly123';

let repo: MockRepository;

beforeEach(() => {
  window.localStorage.clear();
  repo = new MockRepository();
});

function signInAs(email: string, password = PASSWORD) {
  return repo.signIn(email, password);
}

async function createGroupWithThreeMembers(
  currency: 'EUR' | 'USD' | 'TOMAN' = 'EUR',
): Promise<Group> {
  await signInAs('alex@splitly.demo');
  const group = await repo.createGroup({ name: 'Weekend', currency });

  const samInvite = await repo.createInvitation(group.id, 7);
  await signInAs('sam@splitly.demo');
  await repo.joinGroupByInvite(samInvite.token);

  const jordanInvite = await repo.createInvitation(group.id, 7);
  await signInAs('jordan@splitly.demo');
  await repo.joinGroupByInvite(jordanInvite.token);

  await signInAs('alex@splitly.demo');
  return group;
}

function readDb(): MockDb {
  return JSON.parse(window.localStorage.getItem(MOCK_DB_KEY) ?? '{}') as MockDb;
}

function writeDb(db: MockDb): void {
  window.localStorage.setItem(MOCK_DB_KEY, JSON.stringify(db));
}

describe('MockRepository auth', () => {
  it('starts signed out and reports validation failures for bad credentials', async () => {
    await expect(repo.getCurrentUser()).resolves.toBeNull();
    await expect(repo.signIn('alex@splitly.demo', 'wrong-password')).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Incorrect email or password.',
    });
    await expect(repo.signIn('nobody@splitly.demo', PASSWORD)).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Incorrect email or password.',
    });
    await expect(repo.getCurrentUser()).resolves.toBeNull();
  });

  it('signs in with a normalized email and persists the session across repository instances', async () => {
    const user = await signInAs('  ALEX@Splitly.Demo ');
    expect(user).toEqual({
      id: 'u-alex',
      email: 'alex@splitly.demo',
      displayName: 'Alex Morgan',
    });
    expect(window.localStorage.getItem(MOCK_SESSION_KEY)).toBe('u-alex');

    const fresh = new MockRepository();
    await expect(fresh.getCurrentUser()).resolves.toEqual(user);

    await fresh.signOut();
    await expect(fresh.getCurrentUser()).resolves.toBeNull();
    expect(window.localStorage.getItem(MOCK_SESSION_KEY)).toBeNull();
  });

  it('validates sign-up input and prevents duplicate emails', async () => {
    await expect(
      repo.signUp({ displayName: '   ', email: 'new@example.com', password: 'longenough' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: 'Display name must be 1–50 characters.' });

    await expect(
      repo.signUp({ displayName: 'New Friend', email: 'not-an-email', password: 'longenough' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: 'Enter a valid email address.' });

    await expect(
      repo.signUp({ displayName: 'New Friend', email: 'new@example.com', password: 'short' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: 'Password must be at least 8 characters.' });

    await expect(
      repo.signUp({ displayName: 'Alex Again', email: 'Alex@Splitly.Demo', password: PASSWORD }),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'An account with this email already exists. Try signing in.',
    });

    const result = await repo.signUp({
      displayName: '  New Friend ',
      email: 'New@Example.com',
      password: 'longenough',
    });
    expect(result).toEqual({ requiresEmailConfirmation: false });
    const current = await repo.getCurrentUser();
    expect(current).toMatchObject({ email: 'new@example.com', displayName: 'New Friend' });
    expect(current?.id).toBeTruthy();
  });

  it('updates display name with validation, refreshes snapshots, and notifies only member groups', async () => {
    await signInAs('mia@splitly.demo');
    await expect(repo.updateDisplayName('')).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Display name must be 1–50 characters.',
    });

    const handler = vi.fn();
    const unsubscribe = repo.subscribeToGroupInvalidations(
      ['g-lisbon', 'g-apartment', 'g-birthday'],
      handler,
    );
    await repo.updateDisplayName('  Mia C. ');
    expect(handler.mock.calls.map(([groupId]) => groupId)).toEqual(['g-birthday']);
    unsubscribe();

    const birthday = await repo.getGroupSnapshot('g-birthday');
    expect(birthday.members.find((member) => member.userId === 'u-mia')?.displayName).toBe('Mia C.');
    expect((await repo.getCurrentUser())?.displayName).toBe('Mia C.');
  });

  it('updates password only for an authenticated user with a long-enough password', async () => {
    await expect(repo.updatePassword('newpassword')).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });
    await signInAs('alex@splitly.demo');
    await expect(repo.updatePassword('short')).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Password must be at least 8 characters.',
    });
    await repo.updatePassword('newpassword123');
    await repo.signOut();
    await expect(signInAs('alex@splitly.demo')).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(signInAs('alex@splitly.demo', 'newpassword123')).resolves.toMatchObject({
      id: 'u-alex',
    });
  });

  it('notifies auth listeners on sign-in, sign-up, and sign-out and supports unsubscribe', async () => {
    const events = vi.fn();
    const unsubscribe = repo.onAuthStateChange(events);
    await signInAs('alex@splitly.demo');
    await repo.signOut();
    await repo.signUp({ displayName: 'Tester', email: 'tester@example.com', password: 'longenough' });
    expect(events).toHaveBeenCalledTimes(3);
    unsubscribe();
    await repo.signOut();
    expect(events).toHaveBeenCalledTimes(3);
    await expect(repo.requestPasswordReset('alex@splitly.demo')).resolves.toBeUndefined();
  });
});

describe('MockRepository groups and invitations', () => {
  it('requires authentication and only lists groups the user belongs to', async () => {
    await expect(repo.listGroupSnapshots()).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    await expect(repo.getGroupSnapshot('g-lisbon')).rejects.toMatchObject({
      code: 'UNAUTHENTICATED',
    });

    await signInAs('alex@splitly.demo');
    const alexGroups = await repo.listGroupSnapshots();
    expect(alexGroups.map((snapshot) => snapshot.group.id).sort()).toEqual([
      'g-apartment',
      'g-birthday',
      'g-lisbon',
    ]);

    await signInAs('mia@splitly.demo');
    const miaGroups = await repo.listGroupSnapshots();
    expect(miaGroups.map((snapshot) => snapshot.group.id)).toEqual(['g-birthday']);
    await expect(repo.getGroupSnapshot('g-lisbon')).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Group not found, or you no longer have access.',
    });
  });

  it('creates a group with an owner membership at join sequence 1 and validates input', async () => {
    await signInAs('alex@splitly.demo');
    await expect(repo.createGroup({ name: '  ', currency: 'EUR' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Group name must be 1–60 characters.',
    });
    await expect(
      repo.createGroup({ name: 'Bad currency', currency: 'GBP' as never }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: 'Choose a supported currency.' });

    const handler = vi.fn();
    const group = await repo.createGroup({ name: '  Ski Trip  ', currency: 'USD' });
    const unsubscribe = repo.subscribeToGroupInvalidations([group.id], handler);
    expect(group).toMatchObject({ name: 'Ski Trip', currency: 'USD', ownerId: 'u-alex' });

    const snapshot = await repo.getGroupSnapshot(group.id);
    expect(snapshot.members).toEqual([
      expect.objectContaining({
        groupId: group.id,
        userId: 'u-alex',
        role: 'owner',
        joinSeq: 1,
        displayName: 'Alex Morgan',
      }),
    ]);
    expect(snapshot.expenses).toEqual([]);
    expect(snapshot.settlements).toEqual([]);

    await repo.renameGroup(group.id, '  Ski Trip 2027 ');
    expect(handler).toHaveBeenCalledWith(group.id);
    unsubscribe();
    expect((await repo.getGroupSnapshot(group.id)).group.name).toBe('Ski Trip 2027');
  });

  it('restricts renaming to the group owner', async () => {
    await signInAs('sam@splitly.demo');
    await expect(repo.renameGroup('g-lisbon', 'Hijacked')).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Only the group owner can rename this group.',
    });

    await signInAs('mia@splitly.demo');
    await expect(repo.renameGroup('g-lisbon', 'Hijacked')).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Group not found.',
    });

    await signInAs('alex@splitly.demo');
    await expect(repo.renameGroup('g-lisbon', 'x'.repeat(61))).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Group name must be 1–60 characters.',
    });
    await expect(repo.renameGroup('missing-group', 'Name')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await repo.renameGroup('g-lisbon', 'Lisbon & Porto');
    expect((await repo.getGroupSnapshot('g-lisbon')).group.name).toBe('Lisbon & Porto');
  });

  it('creates single-use invitations with a 64-character token and list views hide it', async () => {
    await signInAs('sam@splitly.demo');
    await expect(repo.createInvitation('g-lisbon', 2 as never)).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Invitation expiry must be 1, 7, or 30 days.',
    });

    const before = Date.now();
    const created = await repo.createInvitation('g-lisbon', 7);
    expect(created.token).toMatch(/^[0-9a-f]{64}$/);
    expect(created.invitation).toMatchObject({
      groupId: 'g-lisbon',
      createdBy: 'u-sam',
      maxUses: 1,
      useCount: 0,
      revokedAt: null,
    });
    const expiresIn = new Date(created.invitation.expiresAt).getTime() - before;
    expect(expiresIn).toBeGreaterThanOrEqual(7 * 24 * 60 * 60 * 1000 - 5_000);
    expect(expiresIn).toBeLessThanOrEqual(7 * 24 * 60 * 60 * 1000 + 5_000);

    const listed = await repo.listInvitations('g-lisbon');
    expect(listed).toHaveLength(1);
    expect(listed[0]).toEqual(created.invitation);
    expect('token' in listed[0]).toBe(false);

    await signInAs('mia@splitly.demo');
    await expect(repo.createInvitation('g-lisbon', 7)).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Only group members can create invitations.',
    });
    await expect(repo.listInvitations('g-lisbon')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('joins a group once via an invitation token and does not consume it for existing members', async () => {
    await signInAs('alex@splitly.demo');
    const created = await repo.createInvitation('g-lisbon', 7);

    // Existing member: token stays valid and is not consumed.
    await signInAs('sam@splitly.demo');
    await expect(repo.joinGroupByInvite(created.token)).resolves.toBe('g-lisbon');
    await expect(repo.joinGroupByInvite(created.token)).resolves.toBe('g-lisbon');
    expect((await repo.listInvitations('g-lisbon'))[0]?.useCount).toBe(0);

    // New member consumes the single use and joins at the next join sequence.
    await signInAs('mia@splitly.demo');
    const handler = vi.fn();
    const unsubscribe = repo.subscribeToGroupInvalidations(['g-lisbon'], handler);
    await expect(repo.joinGroupByInvite(`  ${created.token}  `)).resolves.toBe('g-lisbon');
    expect(handler).toHaveBeenCalledWith('g-lisbon');
    unsubscribe();

    const snapshot = await repo.getGroupSnapshot('g-lisbon');
    const mia = snapshot.members.find((member) => member.userId === 'u-mia');
    expect(mia).toMatchObject({ role: 'member', joinSeq: 5, displayName: 'Mia Chen' });
    expect((await repo.listInvitations('g-lisbon'))[0]?.useCount).toBe(1);

    // Second use is rejected for everyone, even an existing member.
    await expect(repo.joinGroupByInvite(created.token)).rejects.toMatchObject({
      code: 'INVITE_INVALID',
      message: INVITE_INVALID_MESSAGE,
    });
    await signInAs('sam@splitly.demo');
    await expect(repo.joinGroupByInvite(created.token)).rejects.toMatchObject({
      code: 'INVITE_INVALID',
      message: INVITE_INVALID_MESSAGE,
    });

    await signInAs('priya@splitly.demo');
    await expect(repo.joinGroupByInvite('not-a-real-token')).rejects.toBeInstanceOf(AppError);
    await expect(repo.joinGroupByInvite('   ')).rejects.toMatchObject({
      code: 'INVITE_INVALID',
      message: INVITE_INVALID_MESSAGE,
    });
  });

  it('rejects expired and revoked invitations', async () => {
    await signInAs('alex@splitly.demo');
    const expiring = await repo.createInvitation('g-lisbon', 1);
    const db = readDb();
    const stored = db.invitations.find((invitation) => invitation.id === expiring.invitation.id);
    if (!stored) throw new Error('Invitation missing from mock database');
    stored.expiresAt = new Date(Date.now() - 60_000).toISOString();
    writeDb(db);

    await signInAs('mia@splitly.demo');
    await expect(repo.joinGroupByInvite(expiring.token)).rejects.toMatchObject({
      code: 'INVITE_INVALID',
      message: INVITE_INVALID_MESSAGE,
    });

    await signInAs('alex@splitly.demo');
    const revocable = await repo.createInvitation('g-lisbon', 7);
    await repo.revokeInvitation(revocable.invitation.id);
    const listed = (await repo.listInvitations('g-lisbon')).find(
      (invitation) => invitation.id === revocable.invitation.id,
    );
    expect(listed?.revokedAt).not.toBeNull();

    await signInAs('mia@splitly.demo');
    await expect(repo.joinGroupByInvite(revocable.token)).rejects.toMatchObject({
      code: 'INVITE_INVALID',
      message: INVITE_INVALID_MESSAGE,
    });
  });

  it('allows only the invitation creator or group owner to revoke, and revocation is idempotent', async () => {
    await signInAs('sam@splitly.demo');
    const created = await repo.createInvitation('g-lisbon', 7);

    // Another non-owner member cannot revoke Sam's invitation.
    await signInAs('jordan@splitly.demo');
    await expect(repo.revokeInvitation(created.invitation.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Only the invitation creator or group owner can revoke it.',
    });

    // Non-members see not found; unknown ids are not found.
    await signInAs('mia@splitly.demo');
    await expect(repo.revokeInvitation(created.invitation.id)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(repo.revokeInvitation('inv-missing')).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Invitation not found.',
    });

    // Creator can revoke; a second revoke does not error or change the timestamp.
    await signInAs('sam@splitly.demo');
    const handler = vi.fn();
    const unsubscribe = repo.subscribeToGroupInvalidations(['g-lisbon'], handler);
    await repo.revokeInvitation(created.invitation.id);
    const first = (await repo.listInvitations('g-lisbon'))[0]?.revokedAt;
    expect(handler).toHaveBeenCalledTimes(1);
    await repo.revokeInvitation(created.invitation.id);
    expect((await repo.listInvitations('g-lisbon'))[0]?.revokedAt).toBe(first);
    expect(handler).toHaveBeenCalledTimes(1);
    unsubscribe();

    // The group owner can revoke an invitation created by someone else.
    const second = await repo.createInvitation('g-lisbon', 1);
    await signInAs('alex@splitly.demo');
    await repo.revokeInvitation(second.invitation.id);
    expect(
      (await repo.listInvitations('g-lisbon')).find(
        (invitation) => invitation.id === second.invitation.id,
      )?.revokedAt,
    ).not.toBeNull();
  });
});

describe('MockRepository expenses', () => {
  it('creates an equal-split expense with deterministic remainder distribution', async () => {
    const group = await createGroupWithThreeMembers('EUR');
    const handler = vi.fn();
    const unsubscribe = repo.subscribeToGroupInvalidations([group.id], handler);

    const expenseId = await repo.createExpense({
      groupId: group.id,
      description: '  Dinner  ',
      amountMinor: 1000,
      expenseDate: '2026-12-30',
      payerId: 'u-alex',
      split: { method: 'equal', userIds: ['u-alex', 'u-sam', 'u-jordan'] },
      clientRequestId: 'req-1',
    });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(group.id);
    unsubscribe();

    const snapshot = await repo.getGroupSnapshot(group.id);
    expect(snapshot.expenses).toHaveLength(1);
    expect(snapshot.expenses[0]).toMatchObject({
      id: expenseId,
      groupId: group.id,
      description: 'Dinner',
      amountMinor: 1000,
      expenseDate: '2026-12-30',
      payerId: 'u-alex',
      splitMethod: 'equal',
      createdBy: 'u-alex',
      deletedAt: null,
      deletedBy: null,
      version: 1,
    });
    // Earliest join order receives the leftover cent: Alex 3.34, Sam 3.33, Jordan 3.33.
    expect(snapshot.expenses[0]?.shares).toEqual([
      { userId: 'u-alex', shareMinor: 334, percentageBps: null },
      { userId: 'u-sam', shareMinor: 333, percentageBps: null },
      { userId: 'u-jordan', shareMinor: 333, percentageBps: null },
    ]);

    const financials = computeGroupFinancials(snapshot);
    expect(financials.totalExpensesMinor).toBe(1000);
    expect(financials.members.map((member) => member.netMinor)).toEqual([666, -333, -333]);
  });

  it('supports exact and percentage splits through the repository boundary', async () => {
    const group = await createGroupWithThreeMembers('USD');
    const exactId = await repo.createExpense({
      groupId: group.id,
      description: 'Groceries',
      amountMinor: 5000,
      expenseDate: '2026-12-01',
      payerId: 'u-sam',
      split: {
        method: 'exact',
        allocations: [
          { userId: 'u-alex', amountMinor: 2000 },
          { userId: 'u-jordan', amountMinor: 3000 },
        ],
      },
    });
    const percentageId = await repo.createExpense({
      groupId: group.id,
      description: 'Taxi',
      amountMinor: 1000,
      expenseDate: '2026-12-02',
      payerId: 'u-jordan',
      split: {
        method: 'percentage',
        allocations: [
          { userId: 'u-alex', percentageBps: 3333 },
          { userId: 'u-sam', percentageBps: 3333 },
          { userId: 'u-jordan', percentageBps: 3334 },
        ],
      },
    });

    const snapshot = await repo.getGroupSnapshot(group.id);
    // Sorted by expense date descending.
    expect(snapshot.expenses.map((expense) => expense.id)).toEqual([percentageId, exactId]);
    const exact = snapshot.expenses.find((expense) => expense.id === exactId);
    expect(exact?.splitMethod).toBe('exact');
    expect(exact?.shares).toEqual([
      { userId: 'u-alex', shareMinor: 2000, percentageBps: null },
      { userId: 'u-jordan', shareMinor: 3000, percentageBps: null },
    ]);
    const percentage = snapshot.expenses.find((expense) => expense.id === percentageId);
    expect(percentage?.splitMethod).toBe('percentage');
    expect(percentage?.shares).toEqual([
      { userId: 'u-alex', shareMinor: 333, percentageBps: 3333 },
      { userId: 'u-sam', shareMinor: 333, percentageBps: 3333 },
      { userId: 'u-jordan', shareMinor: 334, percentageBps: 3334 },
    ]);
  });

  it('rejects non-members and invalid drafts with domain error codes and messages', async () => {
    const group = await createGroupWithThreeMembers('EUR');
    const base: CreateExpenseInput = {
      groupId: group.id,
      description: 'Valid',
      amountMinor: 1000,
      expenseDate: '2026-12-30',
      payerId: 'u-alex',
      split: { method: 'equal', userIds: ['u-alex', 'u-sam'] },
    };

    await expect(repo.createExpense({ ...base, description: '  ' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Description must be 1–120 characters.',
    });
    await expect(
      repo.createExpense({ ...base, description: 'x'.repeat(121) }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: 'Description must be 1–120 characters.' });
    await expect(repo.createExpense({ ...base, amountMinor: 0 })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Enter a valid expense amount.',
    });
    await expect(repo.createExpense({ ...base, amountMinor: 10.5 })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Enter a valid expense amount.',
    });
    await expect(repo.createExpense({ ...base, expenseDate: '2026-02-30' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Enter a valid expense date.',
    });
    await expect(repo.createExpense({ ...base, payerId: 'u-mia' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'The payer must be a member of this group.',
    });
    await expect(
      repo.createExpense({
        ...base,
        split: {
          method: 'exact',
          allocations: [
            { userId: 'u-alex', amountMinor: 500 },
            { userId: 'u-sam', amountMinor: 400 },
          ],
        },
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(
      repo.createExpense({
        ...base,
        amountMinor: 1000,
        split: { method: 'equal', userIds: ['u-alex', 'u-mia'] },
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });

    // Non-member of the group.
    await signInAs('mia@splitly.demo');
    await expect(repo.createExpense(base)).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Only group members can add expenses.',
    });
    await expect(repo.getGroupSnapshot(group.id)).rejects.toMatchObject({ code: 'NOT_FOUND' });

    // Unauthenticated calls are rejected before touching data.
    await repo.signOut();
    await expect(repo.createExpense(base)).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('treats clientRequestId as an idempotency key for expense creation', async () => {
    const group = await createGroupWithThreeMembers('EUR');
    const input = {
      groupId: group.id,
      description: 'Museum',
      amountMinor: 3000,
      expenseDate: '2026-12-30',
      payerId: 'u-alex' as const,
      split: { method: 'equal' as const, userIds: ['u-alex', 'u-sam', 'u-jordan'] },
      clientRequestId: 'same-request',
    };
    const first = await repo.createExpense(input);
    const retry = await repo.createExpense(input);
    expect(retry).toBe(first);
    expect((await repo.getGroupSnapshot(group.id)).expenses).toHaveLength(1);

    // The same key from a different creator is a separate request scope.
    await signInAs('sam@splitly.demo');
    const samExpense = await repo.createExpense({
      ...input,
      clientRequestId: 'same-request',
    });
    expect(samExpense).not.toBe(first);

    // A distinct key creates another expense.
    await signInAs('alex@splitly.demo');
    const second = await repo.createExpense({ ...input, clientRequestId: 'other-request' });
    expect(second).not.toBe(first);
    expect((await repo.getGroupSnapshot(group.id)).expenses).toHaveLength(3);
  });

  it('updates expenses with optimistic version checks and creator/owner permissions', async () => {
    const group = await createGroupWithThreeMembers('EUR');
    await signInAs('jordan@splitly.demo');
    const expenseId = await repo.createExpense({
      groupId: group.id,
      description: 'Museum',
      amountMinor: 3000,
      expenseDate: '2026-12-30',
      payerId: 'u-jordan',
      split: { method: 'equal', userIds: ['u-alex', 'u-sam', 'u-jordan'] },
    });
    const draft = {
      description: 'Museum & gardens',
      amountMinor: 4000,
      expenseDate: '2026-12-29',
      payerId: 'u-jordan',
      split: {
        method: 'exact' as const,
        allocations: [
          { userId: 'u-alex', amountMinor: 1000 },
          { userId: 'u-sam', amountMinor: 1000 },
          { userId: 'u-jordan', amountMinor: 2000 },
        ],
      },
    };

    // A different non-owner member cannot edit Jordan's expense.
    await signInAs('sam@splitly.demo');
    await expect(repo.updateExpense(expenseId, 1, draft)).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Only the expense creator or group owner can change this expense.',
    });

    // Creator edits successfully; version increments.
    await signInAs('jordan@splitly.demo');
    const handler = vi.fn();
    const unsubscribe = repo.subscribeToGroupInvalidations([group.id], handler);
    await expect(repo.updateExpense(expenseId, 1, draft)).resolves.toBe(2);
    expect(handler).toHaveBeenCalledWith(group.id);
    unsubscribe();

    const afterEdit = (await repo.getGroupSnapshot(group.id)).expenses[0];
    expect(afterEdit).toMatchObject({
      id: expenseId,
      description: 'Museum & gardens',
      amountMinor: 4000,
      expenseDate: '2026-12-29',
      payerId: 'u-jordan',
      splitMethod: 'exact',
      version: 2,
    });
    expect(afterEdit?.shares).toEqual([
      { userId: 'u-alex', shareMinor: 1000, percentageBps: null },
      { userId: 'u-sam', shareMinor: 1000, percentageBps: null },
      { userId: 'u-jordan', shareMinor: 2000, percentageBps: null },
    ]);

    // Stale version is a conflict and leaves the stored expense untouched.
    await expect(
      repo.updateExpense(expenseId, 1, { ...draft, description: 'Stale write' }),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message:
        'This expense changed since you opened it. Reload the latest version and try again.',
    });

    // Owner can edit another member's expense.
    await signInAs('alex@splitly.demo');
    await expect(
      repo.updateExpense(expenseId, 2, { ...draft, description: 'Owner edit' }),
    ).resolves.toBe(3);

    // Validation still runs on updates and does not bump the version.
    await expect(
      repo.updateExpense(expenseId, 3, { ...draft, amountMinor: -1 }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: 'Enter a valid expense amount.' });
    await expect(repo.updateExpense('missing-expense', 1, draft)).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Expense not found. It may have been deleted.',
    });
    expect((await repo.getGroupSnapshot(group.id)).expenses[0]?.version).toBe(3);
  });

  it('soft-deletes expenses, hides them from snapshots, and keeps versions monotonic', async () => {
    const group = await createGroupWithThreeMembers('EUR');
    await signInAs('sam@splitly.demo');
    const expenseId = await repo.createExpense({
      groupId: group.id,
      description: 'Tram tickets',
      amountMinor: 900,
      expenseDate: '2026-12-30',
      payerId: 'u-sam',
      split: { method: 'equal', userIds: ['u-alex', 'u-sam', 'u-jordan'] },
    });

    // A non-owner member cannot delete someone else's expense.
    await signInAs('jordan@splitly.demo');
    await expect(repo.deleteExpense(expenseId, 1)).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Only the expense creator or group owner can change this expense.',
    });

    // Owner deletes Sam's expense.
    await signInAs('alex@splitly.demo');
    const handler = vi.fn();
    const unsubscribe = repo.subscribeToGroupInvalidations([group.id], handler);
    await expect(repo.deleteExpense(expenseId, 1)).resolves.toBe(2);
    expect(handler).toHaveBeenCalledWith(group.id);
    unsubscribe();

    const snapshot = await repo.getGroupSnapshot(group.id);
    expect(snapshot.expenses).toEqual([]);
    expect(computeGroupFinancials(snapshot).totalExpensesMinor).toBe(0);

    // Deleted records remain stored with audit fields and an incremented version.
    const stored = readDb().expenses.find((expense) => expense.id === expenseId);
    expect(stored).toMatchObject({ deletedBy: 'u-alex', version: 2 });
    expect(stored?.deletedAt).toBeTruthy();

    // Further edit/delete attempts report not found.
    await expect(repo.deleteExpense(expenseId, 2)).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Expense not found. It may have been deleted.',
    });
    await expect(
      repo.updateExpense(expenseId, 2, {
        description: 'Ghost',
        amountMinor: 900,
        expenseDate: '2026-12-30',
        payerId: 'u-sam',
        split: { method: 'equal', userIds: ['u-alex', 'u-sam', 'u-jordan'] },
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    // Creator can delete their own expense with a fresh version.
    const secondId = await repo.createExpense({
      groupId: group.id,
      description: 'Snacks',
      amountMinor: 500,
      expenseDate: '2026-12-30',
      payerId: 'u-alex',
      split: { method: 'equal', userIds: ['u-alex', 'u-sam'] },
    });
    await expect(repo.deleteExpense(secondId, 99)).rejects.toMatchObject({
      code: 'CONFLICT',
      message:
        'This expense changed since you opened it. Reload the latest version and try again.',
    });
    await expect(repo.deleteExpense(secondId, 1)).resolves.toBe(2);
    expect((await repo.getGroupSnapshot(group.id)).expenses).toEqual([]);
  });
});

describe('MockRepository settlements', () => {
  it('validates settlement creation and only allows involved members to record one', async () => {
    await signInAs('alex@splitly.demo');
    const base = {
      groupId: 'g-lisbon',
      fromUserId: 'u-alex',
      toUserId: 'u-sam',
      amountMinor: 1000,
    };

    await expect(
      repo.recordSettlement({ ...base, toUserId: 'u-alex' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: 'Choose two different members.' });
    await expect(
      repo.recordSettlement({ ...base, toUserId: 'u-mia' }),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Both parties must be members of this group.',
    });
    await expect(
      repo.recordSettlement({ ...base, fromUserId: 'u-sam', toUserId: 'u-jordan' }),
    ).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'You can only record a settlement that involves you.',
    });
    await expect(repo.recordSettlement({ ...base, amountMinor: 0 })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Enter a valid settlement amount.',
    });
    await expect(repo.recordSettlement({ ...base, amountMinor: 12.5 })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Enter a valid settlement amount.',
    });
    await expect(repo.recordSettlement({ ...base, groupId: 'g-missing' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Only group members can record settlements.',
    });

    await signInAs('mia@splitly.demo');
    await expect(repo.recordSettlement(base)).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await signInAs('alex@splitly.demo');
    const handler = vi.fn();
    const unsubscribe = repo.subscribeToGroupInvalidations(['g-lisbon', 'g-apartment'], handler);
    const settlementId = await repo.recordSettlement({ ...base, clientRequestId: 'settle-1' });
    expect(handler.mock.calls).toEqual([['g-lisbon']]);
    unsubscribe();

    const snapshot = await repo.getGroupSnapshot('g-lisbon');
    expect(snapshot.settlements.find((item) => item.id === settlementId)).toMatchObject({
      groupId: 'g-lisbon',
      fromUserId: 'u-alex',
      toUserId: 'u-sam',
      amountMinor: 1000,
      status: 'pending',
      createdBy: 'u-alex',
      resolvedBy: null,
      resolvedAt: null,
    });
  });

  it('uses clientRequestId as an idempotency key and rejects payload reuse with a conflict', async () => {
    await signInAs('alex@splitly.demo');
    const input = {
      groupId: 'g-lisbon',
      fromUserId: 'u-alex',
      toUserId: 'u-sam',
      amountMinor: 1500,
      clientRequestId: 'settle-idem',
    };
    const first = await repo.recordSettlement(input);
    await expect(repo.recordSettlement(input)).resolves.toBe(first);
    await expect(
      repo.recordSettlement({ ...input, amountMinor: 1600 }),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'This request was already used for a different settlement.',
    });
    const stored = (await repo.getGroupSnapshot('g-lisbon')).settlements.filter(
      (item) => item.amountMinor === 1500,
    );
    expect(stored).toHaveLength(1);
  });

  it('requires counterparty confirmation, lets the creator cancel, and only confirmed rows move balances', async () => {
    // Seeded pending settlement: Jordan (creator) -> Alex, €80.00.
    const before = await (async () => {
      await signInAs('alex@splitly.demo');
      return repo.getGroupSnapshot('g-lisbon');
    })();
    const beforeFinancials = computeGroupFinancials(before);
    const net = (userId: string) =>
      beforeFinancials.members.find((member) => member.userId === userId)?.netMinor ?? 0;
    const alexBefore = net('u-alex');
    const jordanBefore = net('u-jordan');

    // Creator cannot confirm their own settlement; unrelated members cannot either.
    await signInAs('jordan@splitly.demo');
    await expect(repo.resolveSettlement('s-lisbon-jordan-alex', 'confirm')).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Only the other party can confirm or reject this settlement.',
    });
    await signInAs('priya@splitly.demo');
    await expect(repo.resolveSettlement('s-lisbon-jordan-alex', 'confirm')).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await signInAs('mia@splitly.demo');
    await expect(repo.resolveSettlement('s-lisbon-jordan-alex', 'confirm')).rejects.toMatchObject({
      code: 'NOT_FOUND',
      message: 'Settlement not found.',
    });

    // Counterparty Alex confirms; balances move from the confirmed record.
    await signInAs('alex@splitly.demo');
    const handler = vi.fn();
    const unsubscribe = repo.subscribeToGroupInvalidations(['g-lisbon'], handler);
    await expect(repo.resolveSettlement('s-lisbon-jordan-alex', 'confirm')).resolves.toBe(
      'confirmed',
    );
    expect(handler).toHaveBeenCalledTimes(1);
    unsubscribe();

    const confirmed = (await repo.getGroupSnapshot('g-lisbon')).settlements.find(
      (item) => item.id === 's-lisbon-jordan-alex',
    );
    expect(confirmed).toMatchObject({ status: 'confirmed', resolvedBy: 'u-alex' });
    expect(confirmed?.resolvedAt).toBeTruthy();

    const after = computeGroupFinancials(await repo.getGroupSnapshot('g-lisbon'));
    const afterNet = (userId: string) =>
      after.members.find((member) => member.userId === userId)?.netMinor ?? 0;
    expect(afterNet('u-alex')).toBe(alexBefore - 8000);
    expect(afterNet('u-jordan')).toBe(jordanBefore + 8000);

    // Finalized settlements are immutable: same actor + same target is idempotent,
    // anything else is a conflict.
    await expect(repo.resolveSettlement('s-lisbon-jordan-alex', 'confirm')).resolves.toBe(
      'confirmed',
    );
    await expect(repo.resolveSettlement('s-lisbon-jordan-alex', 'reject')).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'This settlement has already been finalized. Refresh to see its current status.',
    });
    await signInAs('jordan@splitly.demo');
    await expect(repo.resolveSettlement('s-lisbon-jordan-alex', 'cancel')).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    await expect(repo.resolveSettlement('s-lisbon-jordan-alex', 'confirm')).rejects.toMatchObject({
      code: 'CONFLICT',
    });
  });

  it('rejects pending settlements without changing balances, and creator can cancel', async () => {
    await signInAs('alex@splitly.demo');
    const before = computeGroupFinancials(await repo.getGroupSnapshot('g-lisbon'));
    const alexBefore = before.members.find((member) => member.userId === 'u-alex')?.netMinor;

    // Counterparty Alex rejects the seeded pending Jordan -> Alex settlement.
    await expect(repo.resolveSettlement('s-lisbon-jordan-alex', 'reject')).resolves.toBe(
      'rejected',
    );
    const rejected = (await repo.getGroupSnapshot('g-lisbon')).settlements.find(
      (item) => item.id === 's-lisbon-jordan-alex',
    );
    expect(rejected).toMatchObject({ status: 'rejected', resolvedBy: 'u-alex' });

    const after = computeGroupFinancials(await repo.getGroupSnapshot('g-lisbon'));
    expect(after.members.find((member) => member.userId === 'u-alex')?.netMinor).toBe(alexBefore);
    await expect(repo.resolveSettlement('s-lisbon-jordan-alex', 'confirm')).rejects.toMatchObject({
      code: 'CONFLICT',
    });

    // Creator cancels a fresh pending settlement; counterparty cannot cancel it.
    const settlementId = await repo.recordSettlement({
      groupId: 'g-lisbon',
      fromUserId: 'u-alex',
      toUserId: 'u-sam',
      amountMinor: 2500,
    });
    await signInAs('sam@splitly.demo');
    await expect(repo.resolveSettlement(settlementId, 'cancel')).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'Only the creator can cancel this settlement.',
    });
    await expect(repo.resolveSettlement(settlementId, 'confirm')).resolves.toBe('confirmed');
    await signInAs('alex@splitly.demo');
    await expect(repo.resolveSettlement(settlementId, 'cancel')).rejects.toMatchObject({
      code: 'CONFLICT',
    });

    const cancellableId = await repo.recordSettlement({
      groupId: 'g-lisbon',
      fromUserId: 'u-alex',
      toUserId: 'u-sam',
      amountMinor: 500,
    });
    await expect(repo.resolveSettlement(cancellableId, 'cancel')).resolves.toBe('cancelled');
    await signInAs('sam@splitly.demo');
    await expect(repo.resolveSettlement(cancellableId, 'confirm')).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    await expect(repo.resolveSettlement('s-missing', 'confirm')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });
});

describe('MockRepository invalidation signals', () => {
  it('deduplicates group subscriptions and unsubscribes cleanly', async () => {
    await signInAs('alex@splitly.demo');
    const calls: string[] = [];
    const unsubscribe = repo.subscribeToGroupInvalidations(
      ['g-lisbon', 'g-lisbon', 'g-apartment'],
      (groupId) => calls.push(groupId),
    );

    await repo.recordSettlement({
      groupId: 'g-lisbon',
      fromUserId: 'u-alex',
      toUserId: 'u-sam',
      amountMinor: 100,
    });
    expect(calls).toEqual(['g-lisbon']);

    await repo.recordSettlement({
      groupId: 'g-apartment',
      fromUserId: 'u-alex',
      toUserId: 'u-sam',
      amountMinor: 200,
    });
    expect(calls).toEqual(['g-lisbon', 'g-apartment']);

    await repo.recordSettlement({
      groupId: 'g-birthday',
      fromUserId: 'u-alex',
      toUserId: 'u-priya',
      amountMinor: 300,
    });
    expect(calls).toEqual(['g-lisbon', 'g-apartment']);

    unsubscribe();
    await repo.recordSettlement({
      groupId: 'g-lisbon',
      fromUserId: 'u-alex',
      toUserId: 'u-sam',
      amountMinor: 400,
    });
    expect(calls).toEqual(['g-lisbon', 'g-apartment']);

    // Resubscribing after unsubscribe still works.
    const second = vi.fn();
    const unsubscribeSecond = repo.subscribeToGroupInvalidations(['g-lisbon'], second);
    await repo.recordSettlement({
      groupId: 'g-lisbon',
      fromUserId: 'u-alex',
      toUserId: 'u-sam',
      amountMinor: 500,
    });
    expect(second).toHaveBeenCalledTimes(1);
    unsubscribeSecond();
  });

  it('does not notify group subscribers for auth-only changes', async () => {
    const invalidations = vi.fn();
    const authEvents = vi.fn();
    const unsubscribeGroups = repo.subscribeToGroupInvalidations(['g-lisbon'], invalidations);
    const unsubscribeAuth = repo.onAuthStateChange(authEvents);

    await signInAs('alex@splitly.demo');
    await repo.signOut();
    await repo.requestPasswordReset('alex@splitly.demo');

    expect(authEvents).toHaveBeenCalledTimes(2);
    expect(invalidations).not.toHaveBeenCalled();
    unsubscribeGroups();
    unsubscribeAuth();
  });

  it('re-emits cross-tab storage events to auth listeners and every subscribed group', async () => {
    const authEvents = vi.fn();
    const groupEvents: string[] = [];
    const unsubscribeAuth = repo.onAuthStateChange(authEvents);
    const unsubscribeGroups = repo.subscribeToGroupInvalidations(
      ['g-lisbon', 'g-apartment'],
      (groupId) => groupEvents.push(groupId),
    );

    window.dispatchEvent(new StorageEvent('storage', { key: 'unrelated-key' }));
    expect(authEvents).not.toHaveBeenCalled();
    expect(groupEvents).toEqual([]);

    window.dispatchEvent(new StorageEvent('storage', { key: MOCK_DB_KEY }));
    expect(authEvents).toHaveBeenCalledTimes(1);
    expect(groupEvents).toEqual(['g-lisbon', 'g-apartment']);

    window.dispatchEvent(new StorageEvent('storage', { key: MOCK_SESSION_KEY }));
    expect(authEvents).toHaveBeenCalledTimes(2);

    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(authEvents).toHaveBeenCalledTimes(3);

    unsubscribeGroups();
    unsubscribeAuth();
  });
});
