export const CURRENCIES = ['TOMAN', 'USD', 'EUR'] as const;
export type Currency = (typeof CURRENCIES)[number];

export const SPLIT_METHODS = ['equal', 'exact', 'percentage'] as const;
export type SplitMethod = (typeof SPLIT_METHODS)[number];

export const GROUP_ROLES = ['owner', 'member'] as const;
export type GroupRole = (typeof GROUP_ROLES)[number];

export const SETTLEMENT_STATUSES = [
  'pending',
  'confirmed',
  'rejected',
  'cancelled',
] as const;
export type SettlementStatus = (typeof SETTLEMENT_STATUSES)[number];

export type SettlementAction = 'confirm' | 'reject' | 'cancel';
export type InvitationExpiryDays = 1 | 7 | 30;

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
}

export interface Profile {
  id: string;
  displayName: string;
}

export interface Group {
  id: string;
  name: string;
  currency: Currency;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface GroupMember {
  groupId: string;
  userId: string;
  role: GroupRole;
  /** Stable, immutable join order used for deterministic remainder allocation and tie-breaking. */
  joinSeq: number;
  joinedAt: string;
  displayName: string;
}

export interface ExpenseShare {
  userId: string;
  shareMinor: number;
  percentageBps: number | null;
}

export interface Expense {
  id: string;
  groupId: string;
  description: string;
  amountMinor: number;
  expenseDate: string;
  payerId: string;
  splitMethod: SplitMethod;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  deletedBy: string | null;
  version: number;
  shares: ExpenseShare[];
}

export interface Settlement {
  id: string;
  groupId: string;
  fromUserId: string;
  toUserId: string;
  amountMinor: number;
  status: SettlementStatus;
  createdBy: string;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Invitation {
  id: string;
  groupId: string;
  createdBy: string;
  expiresAt: string;
  maxUses: number;
  useCount: number;
  revokedAt: string | null;
  createdAt: string;
}

export interface CreatedInvitation {
  invitation: Invitation;
  token: string;
}

export interface EqualSplitInput {
  method: 'equal';
  userIds: string[];
}

export interface ExactSplitInput {
  method: 'exact';
  allocations: Array<{ userId: string; amountMinor: number }>;
}

export interface PercentageSplitInput {
  method: 'percentage';
  allocations: Array<{ userId: string; percentageBps: number }>;
}

export type SplitInput =
  | EqualSplitInput
  | ExactSplitInput
  | PercentageSplitInput;

export interface GroupSnapshot {
  group: Group;
  members: GroupMember[];
  expenses: Expense[];
  settlements: Settlement[];
}

export interface GroupSummary {
  group: Group;
  memberCount: number;
  expenseCount: number;
  totalMinor: number;
  myNetMinor: number;
}

export interface ExpenseDraft {
  description: string;
  amountMinor: number;
  expenseDate: string;
  payerId: string;
  split: SplitInput;
}

export interface CreateExpenseInput extends ExpenseDraft {
  groupId: string;
  clientRequestId?: string;
}

export interface CreateSettlementInput {
  groupId: string;
  fromUserId: string;
  toUserId: string;
  amountMinor: number;
  clientRequestId?: string;
}

export interface InvalidationEvent {
  groupId: string;
  entity: 'group' | 'member' | 'expense' | 'settlement';
  entityId: string;
  operation: string;
}

export interface SignUpResult {
  requiresEmailConfirmation: boolean;
}
