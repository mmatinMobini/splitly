import {
  calculateSplit,
  isMinorAmount,
  MAX_MINOR_AMOUNT,
} from '../../domain/finance';
import {
  CURRENCIES,
  type AuthUser,
  type CreateExpenseInput,
  type CreateSettlementInput,
  type CreatedInvitation,
  type Currency,
  type Expense,
  type ExpenseDraft,
  type ExpenseShare,
  type Group,
  type GroupSnapshot,
  type Invitation,
  type InvitationExpiryDays,
  type Settlement,
  type SettlementAction,
  type SettlementStatus,
  type SignUpResult,
} from '../../domain/models';
import type { SignUpInput, SplitlyRepository } from '../contracts';
import { AppError, INVITE_INVALID_MESSAGE } from '../errors';
import { createSeedDb } from './seed';
import {
  MOCK_DB_KEY,
  MOCK_SESSION_KEY,
  type DbExpense,
  type DbInvitation,
  type DbSettlement,
  type MockDb,
  type MockUser,
} from './types';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function nowIso(): string {
  return new Date().toISOString();
}

function randomUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

function randomToken(): string {
  const bytes = new Uint8Array(32);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function isValidDateOnly(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function normalizeDisplayName(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > 50) {
    throw new AppError('VALIDATION', 'Display name must be 1–50 characters.');
  }
  return trimmed;
}

function normalizeGroupName(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length < 1 || trimmed.length > 60) {
    throw new AppError('VALIDATION', 'Group name must be 1–60 characters.');
  }
  return trimmed;
}

function publicUser(user: MockUser): AuthUser {
  return { id: user.id, email: user.email, displayName: user.displayName };
}

function publicExpense(expense: DbExpense): Expense {
  return {
    id: expense.id,
    groupId: expense.groupId,
    description: expense.description,
    amountMinor: expense.amountMinor,
    expenseDate: expense.expenseDate,
    payerId: expense.payerId,
    splitMethod: expense.splitMethod,
    createdBy: expense.createdBy,
    createdAt: expense.createdAt,
    updatedAt: expense.updatedAt,
    deletedAt: expense.deletedAt,
    deletedBy: expense.deletedBy,
    version: expense.version,
    shares: expense.shares.map((share) => ({ ...share })),
  };
}

function publicSettlement(settlement: DbSettlement): Settlement {
  return {
    id: settlement.id,
    groupId: settlement.groupId,
    fromUserId: settlement.fromUserId,
    toUserId: settlement.toUserId,
    amountMinor: settlement.amountMinor,
    status: settlement.status,
    createdBy: settlement.createdBy,
    resolvedBy: settlement.resolvedBy,
    resolvedAt: settlement.resolvedAt,
    createdAt: settlement.createdAt,
    updatedAt: settlement.updatedAt,
  };
}

function publicInvitation(invitation: DbInvitation): Invitation {
  return {
    id: invitation.id,
    groupId: invitation.groupId,
    createdBy: invitation.createdBy,
    expiresAt: invitation.expiresAt,
    maxUses: invitation.maxUses,
    useCount: invitation.useCount,
    revokedAt: invitation.revokedAt,
    createdAt: invitation.createdAt,
  };
}

function buildSnapshot(db: MockDb, group: Group): GroupSnapshot {
  const usersById = new Map(db.users.map((user) => [user.id, user]));

  const members = db.groupMembers
    .filter((member) => member.groupId === group.id)
    .map((member) => ({
      groupId: member.groupId,
      userId: member.userId,
      role: member.role,
      joinSeq: member.joinSeq,
      joinedAt: member.joinedAt,
      displayName: usersById.get(member.userId)?.displayName ?? 'Unknown member',
    }))
    .sort((a, b) => a.joinSeq - b.joinSeq);

  const expenses = db.expenses
    .filter((expense) => expense.groupId === group.id && expense.deletedAt === null)
    .map(publicExpense)
    .sort(
      (a, b) =>
        b.expenseDate.localeCompare(a.expenseDate) ||
        b.createdAt.localeCompare(a.createdAt),
    );

  const settlements = db.settlements
    .filter((settlement) => settlement.groupId === group.id)
    .map(publicSettlement)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return { group: { ...group }, members, expenses, settlements };
}

interface ValidatedExpenseDraft {
  description: string;
  amountMinor: number;
  expenseDate: string;
  payerId: string;
  splitMethod: ExpenseDraft['split']['method'];
  shares: ExpenseShare[];
}

function validateDraft(
  db: MockDb,
  groupId: string,
  draft: ExpenseDraft,
): ValidatedExpenseDraft {
  const description = draft.description.trim();
  if (description.length < 1 || description.length > 120) {
    throw new AppError('VALIDATION', 'Description must be 1–120 characters.');
  }
  if (
    !isMinorAmount(draft.amountMinor) ||
    draft.amountMinor <= 0 ||
    draft.amountMinor > MAX_MINOR_AMOUNT
  ) {
    throw new AppError('VALIDATION', 'Enter a valid expense amount.');
  }
  if (!isValidDateOnly(draft.expenseDate)) {
    throw new AppError('VALIDATION', 'Enter a valid expense date.');
  }

  const groupMembers = db.groupMembers.filter((m) => m.groupId === groupId);
  if (!groupMembers.some((m) => m.userId === draft.payerId)) {
    throw new AppError('VALIDATION', 'The payer must be a member of this group.');
  }

  const splitResult = calculateSplit(
    draft.amountMinor,
    draft.split,
    groupMembers.map((m) => ({ userId: m.userId, joinSeq: m.joinSeq })),
  );
  if (!splitResult.ok) {
    throw new AppError('VALIDATION', splitResult.error);
  }

  return {
    description,
    amountMinor: draft.amountMinor,
    expenseDate: draft.expenseDate,
    payerId: draft.payerId,
    splitMethod: draft.split.method,
    shares: splitResult.shares,
  };
}

export class MockRepository implements SplitlyRepository {
  private authListeners = new Set<() => void>();
  private invalidationListeners = new Map<
    string,
    Set<(groupId: string) => void>
  >();

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (event) => {
        if (
          event.key === null ||
          event.key === MOCK_DB_KEY ||
          event.key === MOCK_SESSION_KEY
        ) {
          for (const listener of [...this.authListeners]) listener();
          for (const groupId of [...this.invalidationListeners.keys()]) {
            this.notifyGroup(groupId);
          }
        }
      });
    }
  }

  private loadDb(): MockDb {
    const raw = window.localStorage.getItem(MOCK_DB_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<MockDb>;
        if (
          parsed.version === 1 &&
          Array.isArray(parsed.users) &&
          Array.isArray(parsed.groups) &&
          Array.isArray(parsed.groupMembers) &&
          Array.isArray(parsed.invitations) &&
          Array.isArray(parsed.expenses) &&
          Array.isArray(parsed.settlements)
        ) {
          return parsed as MockDb;
        }
      } catch {
        // Corrupt demo data is replaced with a clean seed below.
      }
    }
    const seeded = createSeedDb();
    this.saveDb(seeded);
    return seeded;
  }

  private saveDb(db: MockDb): void {
    window.localStorage.setItem(MOCK_DB_KEY, JSON.stringify(db));
  }

  private sessionUserId(): string | null {
    return window.localStorage.getItem(MOCK_SESSION_KEY);
  }

  private setSessionUserId(userId: string | null): void {
    if (userId) {
      window.localStorage.setItem(MOCK_SESSION_KEY, userId);
    } else {
      window.localStorage.removeItem(MOCK_SESSION_KEY);
    }
  }

  private requireUser(db: MockDb): MockUser {
    const userId = this.sessionUserId();
    if (!userId) {
      throw new AppError('UNAUTHENTICATED', 'Please sign in to continue.');
    }
    const user = db.users.find((candidate) => candidate.id === userId);
    if (!user) {
      this.setSessionUserId(null);
      throw new AppError('UNAUTHENTICATED', 'Please sign in to continue.');
    }
    return user;
  }

  private groupMemberIds(db: MockDb, groupId: string): string[] {
    return db.groupMembers
      .filter((member) => member.groupId === groupId)
      .map((member) => member.userId);
  }

  private notifyAuth(): void {
    for (const listener of [...this.authListeners]) listener();
  }

  private notifyGroup(groupId: string): void {
    const listeners = this.invalidationListeners.get(groupId);
    if (!listeners) return;
    for (const listener of [...listeners]) listener(groupId);
  }

  private memberGroupIds(db: MockDb, userId: string): string[] {
    return db.groupMembers
      .filter((member) => member.userId === userId)
      .map((member) => member.groupId);
  }

  async getCurrentUser(): Promise<AuthUser | null> {
    const db = this.loadDb();
    const userId = this.sessionUserId();
    if (!userId) return null;
    const user = db.users.find((candidate) => candidate.id === userId);
    if (!user) {
      this.setSessionUserId(null);
      return null;
    }
    return publicUser(user);
  }

  async signIn(email: string, password: string): Promise<AuthUser> {
    const db = this.loadDb();
    const normalized = email.trim().toLowerCase();
    const user = db.users.find((candidate) => candidate.email === normalized);
    if (!user || user.password !== password) {
      throw new AppError('VALIDATION', 'Incorrect email or password.');
    }
    this.setSessionUserId(user.id);
    this.notifyAuth();
    return publicUser(user);
  }

  async signUp(input: SignUpInput): Promise<SignUpResult> {
    const db = this.loadDb();
    const displayName = normalizeDisplayName(input.displayName);
    const email = input.email.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      throw new AppError('VALIDATION', 'Enter a valid email address.');
    }
    if (input.password.length < 8) {
      throw new AppError('VALIDATION', 'Password must be at least 8 characters.');
    }
    if (db.users.some((user) => user.email === email)) {
      throw new AppError(
        'VALIDATION',
        'An account with this email already exists. Try signing in.',
      );
    }

    const user: MockUser = {
      id: `u-${randomUuid()}`,
      email,
      password: input.password,
      displayName,
    };
    db.users.push(user);
    this.saveDb(db);
    this.setSessionUserId(user.id);
    this.notifyAuth();
    return { requiresEmailConfirmation: false };
  }

  async signOut(): Promise<void> {
    this.setSessionUserId(null);
    this.notifyAuth();
  }

  async requestPasswordReset(email: string): Promise<void> {
    void email;
    // Demo mode has no email delivery. The UI always shows the same generic message.
  }

  async updatePassword(newPassword: string): Promise<void> {
    const db = this.loadDb();
    const user = this.requireUser(db);
    if (newPassword.length < 8) {
      throw new AppError('VALIDATION', 'Password must be at least 8 characters.');
    }
    user.password = newPassword;
    this.saveDb(db);
  }

  async updateDisplayName(displayName: string): Promise<void> {
    const db = this.loadDb();
    const user = this.requireUser(db);
    user.displayName = normalizeDisplayName(displayName);
    this.saveDb(db);
    for (const groupId of this.memberGroupIds(db, user.id)) {
      this.notifyGroup(groupId);
    }
  }

  onAuthStateChange(handler: () => void): () => void {
    this.authListeners.add(handler);
    return () => this.authListeners.delete(handler);
  }

  async listGroupSnapshots(): Promise<GroupSnapshot[]> {
    const db = this.loadDb();
    const user = this.requireUser(db);
    const groupIds = new Set(
      db.groupMembers
        .filter((member) => member.userId === user.id)
        .map((member) => member.groupId),
    );
    return db.groups
      .filter((group) => groupIds.has(group.id))
      .map((group) => buildSnapshot(db, group));
  }

  async getGroupSnapshot(groupId: string): Promise<GroupSnapshot> {
    const db = this.loadDb();
    const user = this.requireUser(db);
    const group = db.groups.find((candidate) => candidate.id === groupId);
    const isMember = db.groupMembers.some(
      (member) => member.groupId === groupId && member.userId === user.id,
    );
    if (!group || !isMember) {
      throw new AppError('NOT_FOUND', 'Group not found, or you no longer have access.');
    }
    return buildSnapshot(db, group);
  }

  async createGroup(input: { name: string; currency: Currency }): Promise<Group> {
    const db = this.loadDb();
    const user = this.requireUser(db);
    const name = normalizeGroupName(input.name);
    if (!CURRENCIES.includes(input.currency)) {
      throw new AppError('VALIDATION', 'Choose a supported currency.');
    }
    const timestamp = nowIso();
    const group: Group = {
      id: `g-${randomUuid()}`,
      name,
      currency: input.currency,
      ownerId: user.id,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    db.groups.push(group);
    db.groupMembers.push({
      groupId: group.id,
      userId: user.id,
      role: 'owner',
      joinSeq: 1,
      joinedAt: timestamp,
    });
    this.saveDb(db);
    this.notifyGroup(group.id);
    return { ...group };
  }

  async renameGroup(groupId: string, name: string): Promise<void> {
    const db = this.loadDb();
    const user = this.requireUser(db);
    const cleaned = normalizeGroupName(name);
    const group = db.groups.find((candidate) => candidate.id === groupId);
    const membership = db.groupMembers.find(
      (member) => member.groupId === groupId && member.userId === user.id,
    );
    if (!group || !membership) {
      throw new AppError('NOT_FOUND', 'Group not found.');
    }
    if (membership.role !== 'owner') {
      throw new AppError('FORBIDDEN', 'Only the group owner can rename this group.');
    }
    group.name = cleaned;
    group.updatedAt = nowIso();
    this.saveDb(db);
    this.notifyGroup(groupId);
  }

  async createInvitation(
    groupId: string,
    expiresInDays: InvitationExpiryDays,
  ): Promise<CreatedInvitation> {
    const db = this.loadDb();
    const user = this.requireUser(db);
    const membership = db.groupMembers.find(
      (member) => member.groupId === groupId && member.userId === user.id,
    );
    if (!membership) {
      throw new AppError('FORBIDDEN', 'Only group members can create invitations.');
    }
    if (![1, 7, 30].includes(expiresInDays)) {
      throw new AppError('VALIDATION', 'Invitation expiry must be 1, 7, or 30 days.');
    }
    const createdAt = nowIso();
    const invitation: DbInvitation = {
      id: `inv-${randomUuid()}`,
      groupId,
      createdBy: user.id,
      expiresAt: new Date(
        Date.now() + expiresInDays * 24 * 60 * 60 * 1000,
      ).toISOString(),
      maxUses: 1,
      useCount: 0,
      revokedAt: null,
      createdAt,
      token: randomToken(),
    };
    db.invitations.push(invitation);
    this.saveDb(db);
    this.notifyGroup(groupId);
    return { invitation: publicInvitation(invitation), token: invitation.token };
  }

  async listInvitations(groupId: string): Promise<Invitation[]> {
    const db = this.loadDb();
    const user = this.requireUser(db);
    const membership = db.groupMembers.find(
      (member) => member.groupId === groupId && member.userId === user.id,
    );
    if (!membership) {
      throw new AppError('NOT_FOUND', 'Group not found.');
    }
    return db.invitations
      .filter((invitation) => invitation.groupId === groupId)
      .map(publicInvitation)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async revokeInvitation(invitationId: string): Promise<void> {
    const db = this.loadDb();
    const user = this.requireUser(db);
    const invitation = db.invitations.find((candidate) => candidate.id === invitationId);
    if (!invitation) {
      throw new AppError('NOT_FOUND', 'Invitation not found.');
    }
    const membership = db.groupMembers.find(
      (member) =>
        member.groupId === invitation.groupId && member.userId === user.id,
    );
    if (!membership) {
      throw new AppError('NOT_FOUND', 'Invitation not found.');
    }
    if (invitation.createdBy !== user.id && membership.role !== 'owner') {
      throw new AppError(
        'FORBIDDEN',
        'Only the invitation creator or group owner can revoke it.',
      );
    }
    if (!invitation.revokedAt) {
      invitation.revokedAt = nowIso();
      this.saveDb(db);
      this.notifyGroup(invitation.groupId);
    }
  }

  async joinGroupByInvite(token: string): Promise<string> {
    const db = this.loadDb();
    const user = this.requireUser(db);
    const cleaned = token.trim();
    const invitation = db.invitations.find(
      (candidate) => candidate.token === cleaned && cleaned.length > 0,
    );
    const now = Date.now();
    if (
      !invitation ||
      invitation.revokedAt !== null ||
      new Date(invitation.expiresAt).getTime() <= now ||
      invitation.useCount >= invitation.maxUses
    ) {
      throw new AppError('INVITE_INVALID', INVITE_INVALID_MESSAGE);
    }
    const group = db.groups.find((candidate) => candidate.id === invitation.groupId);
    if (!group) {
      throw new AppError('INVITE_INVALID', INVITE_INVALID_MESSAGE);
    }

    const existing = db.groupMembers.find(
      (member) => member.groupId === group.id && member.userId === user.id,
    );
    if (existing) {
      return group.id;
    }

    const maxSeq = db.groupMembers
      .filter((member) => member.groupId === group.id)
      .reduce((max, member) => Math.max(max, member.joinSeq), 0);

    db.groupMembers.push({
      groupId: group.id,
      userId: user.id,
      role: 'member',
      joinSeq: maxSeq + 1,
      joinedAt: nowIso(),
    });
    invitation.useCount += 1;
    this.saveDb(db);
    this.notifyGroup(group.id);
    return group.id;
  }

  async createExpense(input: CreateExpenseInput): Promise<string> {
    const db = this.loadDb();
    const user = this.requireUser(db);
    const membership = db.groupMembers.find(
      (member) => member.groupId === input.groupId && member.userId === user.id,
    );
    if (!membership) {
      throw new AppError('FORBIDDEN', 'Only group members can add expenses.');
    }

    if (input.clientRequestId) {
      const existing = db.expenses.find(
        (expense) =>
          expense.createdBy === user.id &&
          expense.clientRequestId === input.clientRequestId,
      );
      if (existing) return existing.id;
    }

    if (!db.groups.some((group) => group.id === input.groupId)) {
      throw new AppError('NOT_FOUND', 'Group not found.');
    }

    const validated = validateDraft(db, input.groupId, input);
    const timestamp = nowIso();
    const id = `e-${randomUuid()}`;
    const expense: DbExpense = {
      id,
      groupId: input.groupId,
      description: validated.description,
      amountMinor: validated.amountMinor,
      expenseDate: validated.expenseDate,
      payerId: validated.payerId,
      splitMethod: validated.splitMethod,
      createdBy: user.id,
      createdAt: timestamp,
      updatedAt: timestamp,
      deletedAt: null,
      deletedBy: null,
      version: 1,
      clientRequestId: input.clientRequestId ?? null,
      shares: validated.shares.map((share) => ({ ...share })),
    };
    db.expenses.push(expense);
    this.saveDb(db);
    this.notifyGroup(input.groupId);
    return id;
  }

  private findActiveExpense(db: MockDb, expenseId: string): DbExpense {
    const expense = db.expenses.find((candidate) => candidate.id === expenseId);
    if (!expense || expense.deletedAt !== null) {
      throw new AppError('NOT_FOUND', 'Expense not found. It may have been deleted.');
    }
    return expense;
  }

  private assertExpensePermission(
    db: MockDb,
    expense: DbExpense,
    userId: string,
  ): void {
    const membership = db.groupMembers.find(
      (member) => member.groupId === expense.groupId && member.userId === userId,
    );
    if (!membership) {
      throw new AppError('NOT_FOUND', 'Expense not found.');
    }
    if (expense.createdBy !== userId && membership.role !== 'owner') {
      throw new AppError(
        'FORBIDDEN',
        'Only the expense creator or group owner can change this expense.',
      );
    }
  }

  async updateExpense(
    expenseId: string,
    expectedVersion: number,
    draft: ExpenseDraft,
  ): Promise<number> {
    const db = this.loadDb();
    const user = this.requireUser(db);
    const expense = this.findActiveExpense(db, expenseId);
    this.assertExpensePermission(db, expense, user.id);
    if (expense.version !== expectedVersion) {
      throw new AppError(
        'CONFLICT',
        'This expense changed since you opened it. Reload the latest version and try again.',
      );
    }

    const validated = validateDraft(db, expense.groupId, draft);
    expense.description = validated.description;
    expense.amountMinor = validated.amountMinor;
    expense.expenseDate = validated.expenseDate;
    expense.payerId = validated.payerId;
    expense.splitMethod = validated.splitMethod;
    expense.shares = validated.shares.map((share) => ({ ...share }));
    expense.version += 1;
    expense.updatedAt = nowIso();
    this.saveDb(db);
    this.notifyGroup(expense.groupId);
    return expense.version;
  }

  async deleteExpense(expenseId: string, expectedVersion: number): Promise<number> {
    const db = this.loadDb();
    const user = this.requireUser(db);
    const expense = this.findActiveExpense(db, expenseId);
    this.assertExpensePermission(db, expense, user.id);
    if (expense.version !== expectedVersion) {
      throw new AppError(
        'CONFLICT',
        'This expense changed since you opened it. Reload the latest version and try again.',
      );
    }
    const timestamp = nowIso();
    expense.deletedAt = timestamp;
    expense.deletedBy = user.id;
    expense.updatedAt = timestamp;
    expense.version += 1;
    this.saveDb(db);
    this.notifyGroup(expense.groupId);
    return expense.version;
  }

  async recordSettlement(input: CreateSettlementInput): Promise<string> {
    const db = this.loadDb();
    const user = this.requireUser(db);
    const memberIds = new Set(this.groupMemberIds(db, input.groupId));
    if (!memberIds.has(user.id)) {
      throw new AppError('FORBIDDEN', 'Only group members can record settlements.');
    }
    if (!db.groups.some((group) => group.id === input.groupId)) {
      throw new AppError('NOT_FOUND', 'Group not found.');
    }
    if (input.fromUserId === input.toUserId) {
      throw new AppError('VALIDATION', 'Choose two different members.');
    }
    if (!memberIds.has(input.fromUserId) || !memberIds.has(input.toUserId)) {
      throw new AppError('VALIDATION', 'Both parties must be members of this group.');
    }
    if (user.id !== input.fromUserId && user.id !== input.toUserId) {
      throw new AppError(
        'FORBIDDEN',
        'You can only record a settlement that involves you.',
      );
    }
    if (
      !isMinorAmount(input.amountMinor) ||
      input.amountMinor <= 0 ||
      input.amountMinor > MAX_MINOR_AMOUNT
    ) {
      throw new AppError('VALIDATION', 'Enter a valid settlement amount.');
    }

    if (input.clientRequestId) {
      const existing = db.settlements.find(
        (settlement) =>
          settlement.createdBy === user.id &&
          settlement.clientRequestId === input.clientRequestId,
      );
      if (existing) {
        if (
          existing.groupId !== input.groupId ||
          existing.fromUserId !== input.fromUserId ||
          existing.toUserId !== input.toUserId ||
          existing.amountMinor !== input.amountMinor
        ) {
          throw new AppError(
            'CONFLICT',
            'This request was already used for a different settlement.',
          );
        }
        return existing.id;
      }
    }

    const timestamp = nowIso();
    const settlement: DbSettlement = {
      id: `s-${randomUuid()}`,
      groupId: input.groupId,
      fromUserId: input.fromUserId,
      toUserId: input.toUserId,
      amountMinor: input.amountMinor,
      status: 'pending',
      createdBy: user.id,
      resolvedBy: null,
      resolvedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
      clientRequestId: input.clientRequestId ?? null,
    };
    db.settlements.push(settlement);
    this.saveDb(db);
    this.notifyGroup(input.groupId);
    return settlement.id;
  }

  async resolveSettlement(
    settlementId: string,
    action: SettlementAction,
  ): Promise<SettlementStatus> {
    const db = this.loadDb();
    const user = this.requireUser(db);
    const settlement = db.settlements.find(
      (candidate) => candidate.id === settlementId,
    );
    if (!settlement) {
      throw new AppError('NOT_FOUND', 'Settlement not found.');
    }
    const memberIds = new Set(this.groupMemberIds(db, settlement.groupId));
    if (!memberIds.has(user.id)) {
      throw new AppError('NOT_FOUND', 'Settlement not found.');
    }

    const target: SettlementStatus =
      action === 'confirm'
        ? 'confirmed'
        : action === 'reject'
          ? 'rejected'
          : 'cancelled';

    if (settlement.status !== 'pending') {
      if (settlement.status === target && settlement.resolvedBy === user.id) {
        return settlement.status;
      }
      throw new AppError(
        'CONFLICT',
        'This settlement has already been finalized. Refresh to see its current status.',
      );
    }

    const isParty = user.id === settlement.fromUserId || user.id === settlement.toUserId;
    if (action === 'cancel') {
      if (settlement.createdBy !== user.id) {
        throw new AppError('FORBIDDEN', 'Only the creator can cancel this settlement.');
      }
    } else {
      if (!isParty || user.id === settlement.createdBy) {
        throw new AppError(
          'FORBIDDEN',
          'Only the other party can confirm or reject this settlement.',
        );
      }
    }

    const timestamp = nowIso();
    settlement.status = target;
    settlement.resolvedBy = user.id;
    settlement.resolvedAt = timestamp;
    settlement.updatedAt = timestamp;
    this.saveDb(db);
    this.notifyGroup(settlement.groupId);
    return target;
  }

  subscribeToGroupInvalidations(
    groupIds: string[],
    handler: (groupId: string) => void,
  ): () => void {
    const unique = [...new Set(groupIds)];
    for (const groupId of unique) {
      const set =
        this.invalidationListeners.get(groupId) ??
        new Set<(groupId: string) => void>();
      set.add(handler);
      this.invalidationListeners.set(groupId, set);
    }
    return () => {
      for (const groupId of unique) {
        const set = this.invalidationListeners.get(groupId);
        if (!set) continue;
        set.delete(handler);
        if (set.size === 0) this.invalidationListeners.delete(groupId);
      }
    };
  }
}
