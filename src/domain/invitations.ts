import type { Invitation, InvitationExpiryDays } from './models';

export type InvitationState = 'active' | 'used' | 'expired' | 'revoked';

export const INVITATION_EXPIRY_OPTIONS: Array<{
  value: InvitationExpiryDays;
  label: string;
}> = [
  { value: 1, label: '1 day' },
  { value: 7, label: '7 days' },
  { value: 30, label: '30 days' },
];

export const DEFAULT_INVITATION_EXPIRY_DAYS: InvitationExpiryDays = 7;

/**
 * Derives the effective state of an invitation. Revocation wins over usage, usage
 * wins over expiry, and anything else still inside its window is active.
 */
export function getInvitationState(
  invitation: Pick<Invitation, 'revokedAt' | 'expiresAt' | 'useCount' | 'maxUses'>,
  now: Date = new Date(),
): InvitationState {
  if (invitation.revokedAt !== null) return 'revoked';
  if (invitation.useCount >= invitation.maxUses) return 'used';
  const expiresAt = new Date(invitation.expiresAt).getTime();
  if (Number.isNaN(expiresAt) || expiresAt <= now.getTime()) return 'expired';
  return 'active';
}

export function isInvitationExpiryDays(value: number): value is InvitationExpiryDays {
  return value === 1 || value === 7 || value === 30;
}
