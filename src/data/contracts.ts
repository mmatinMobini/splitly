import type {
  AuthUser,
  CreateExpenseInput,
  CreateSettlementInput,
  CreatedInvitation,
  Currency,
  ExpenseDraft,
  Group,
  GroupSnapshot,
  Invitation,
  InvitationExpiryDays,
  SettlementAction,
  SettlementStatus,
  SignUpResult,
} from '../domain/models';
import type { InvalidationEvent } from '../domain/models';

export type { InvalidationEvent };

export interface SignUpInput {
  displayName: string;
  email: string;
  password: string;
  /** Optional absolute URL for post-confirmation redirect (Supabase mode). */
  emailRedirectTo?: string;
}

export interface SplitlyRepository {
  // Auth + profile
  getCurrentUser(): Promise<AuthUser | null>;
  signIn(email: string, password: string): Promise<AuthUser>;
  signUp(input: SignUpInput): Promise<SignUpResult>;
  signOut(): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  updatePassword(newPassword: string): Promise<void>;
  updateDisplayName(displayName: string): Promise<void>;
  onAuthStateChange(handler: () => void): () => void;

  // Groups + invitations
  listGroupSnapshots(): Promise<GroupSnapshot[]>;
  getGroupSnapshot(groupId: string): Promise<GroupSnapshot>;
  createGroup(input: { name: string; currency: Currency }): Promise<Group>;
  renameGroup(groupId: string, name: string): Promise<void>;
  createInvitation(
    groupId: string,
    expiresInDays: InvitationExpiryDays,
  ): Promise<CreatedInvitation>;
  listInvitations(groupId: string): Promise<Invitation[]>;
  revokeInvitation(invitationId: string): Promise<void>;
  joinGroupByInvite(token: string): Promise<string>;

  // Expenses
  createExpense(input: CreateExpenseInput): Promise<string>;
  updateExpense(
    expenseId: string,
    expectedVersion: number,
    draft: ExpenseDraft,
  ): Promise<number>;
  deleteExpense(expenseId: string, expectedVersion: number): Promise<number>;

  // Settlements
  recordSettlement(input: CreateSettlementInput): Promise<string>;
  resolveSettlement(
    settlementId: string,
    action: SettlementAction,
  ): Promise<SettlementStatus>;

  /**
   * Realtime invalidation signals (no financial payloads are trusted or read).
   * The handler receives the group id whose data may have changed.
   */
  subscribeToGroupInvalidations(
    groupIds: string[],
    handler: (groupId: string) => void,
  ): () => void;
}
