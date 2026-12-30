import type { GroupMember, GroupRole, Invitation, Settlement } from './models';

/** Narrowed snapshot shape so permission helpers stay independent of UI state. */
export interface MembershipContext {
  userId: string;
  role: GroupRole;
}

export function getMembership(
  members: GroupMember[],
  userId: string,
): GroupMember | undefined {
  return members.find((member) => member.userId === userId);
}

export function canRenameGroup(membership: MembershipContext | undefined): boolean {
  return membership?.role === 'owner';
}

export function canCreateInvitation(membership: MembershipContext | undefined): boolean {
  return Boolean(membership);
}

export function canEditExpense(
  expense: { createdBy: string },
  membership: MembershipContext | undefined,
): boolean {
  if (!membership) return false;
  return expense.createdBy === membership.userId || membership.role === 'owner';
}

export function canRevokeInvitation(
  invitation: Pick<Invitation, 'createdBy'>,
  membership: MembershipContext | undefined,
): boolean {
  if (!membership) return false;
  return invitation.createdBy === membership.userId || membership.role === 'owner';
}

export interface SettlementPermissions {
  canConfirm: boolean;
  canReject: boolean;
  canCancel: boolean;
}

export function getSettlementPermissions(
  settlement: Pick<Settlement, 'status' | 'fromUserId' | 'toUserId' | 'createdBy'>,
  userId: string,
): SettlementPermissions {
  if (settlement.status !== 'pending') {
    return { canConfirm: false, canReject: false, canCancel: false };
  }
  const isParty = settlement.fromUserId === userId || settlement.toUserId === userId;
  const isCounterparty = isParty && settlement.createdBy !== userId;
  const isCreator = settlement.createdBy === userId;
  return {
    canConfirm: isCounterparty,
    canReject: isCounterparty,
    canCancel: isCreator,
  };
}

export function canRecordSettlement(userId: string, fromUserId: string, toUserId: string): boolean {
  return (
    fromUserId !== toUserId && (userId === fromUserId || userId === toUserId)
  );
}
