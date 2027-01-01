import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Coins,
  Link2,
  Lock,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { useInvalidateGroup, useInvitationsQuery } from '../../../app/hooks';
import { useOnline } from '../../../app/OnlineProvider';
import { useToast } from '../../../app/ToastProvider';
import { repository } from '../../../data';
import { errorMessage, isAppError } from '../../../data/errors';
import { CURRENCY_META } from '../../../domain/finance';
import {
  getInvitationState,
  type InvitationState,
} from '../../../domain/invitations';
import type { GroupSnapshot, Invitation } from '../../../domain/models';
import {
  canCreateInvitation,
  canRenameGroup,
  canRevokeInvitation,
  getMembership,
} from '../../../domain/permissions';
import { formatDateTimeLabel } from '../../../lib/cn';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Field';
import {
  Badge,
  InlineNotice,
  Skeleton,
  type BadgeTone,
} from '../../../components/ui/Feedback';
import {
  renameGroupSchema,
  type RenameGroupValues,
} from '../../auth/authSchemas';

interface SettingsTabProps {
  snapshot: GroupSnapshot;
  currentUserId: string;
  onInvite: () => void;
  onChanged: () => Promise<void>;
}

const INVITATION_BADGE: Record<InvitationState, { label: string; tone: BadgeTone }> = {
  active: { label: 'Active', tone: 'positive' },
  used: { label: 'Used', tone: 'neutral' },
  expired: { label: 'Expired', tone: 'warning' },
  revoked: { label: 'Revoked', tone: 'negative' },
};

const INVITATION_ROWS = ['i1', 'i2'];

function InvitationsSkeleton() {
  return (
    <div className="space-y-2" aria-hidden="true">
      {INVITATION_ROWS.map((key) => (
        <div
          key={key}
          className="flex items-center justify-between gap-3 rounded-2xl border border-line/70 px-4 py-3"
        >
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-3 w-48" />
          </div>
          <Skeleton className="h-6 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

function InvitationRow({
  invitation,
  creatorName,
  canRevoke,
  busy,
  disabled,
  onRevoke,
}: {
  invitation: Invitation;
  creatorName: string;
  canRevoke: boolean;
  busy: boolean;
  disabled: boolean;
  onRevoke: () => void;
}) {
  const state = getInvitationState(invitation);
  const badge = INVITATION_BADGE[state];
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line/70 bg-surface-2/30 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-ink">
          <span className="truncate">Invitation · single use</span>
          <Badge tone={badge.tone}>{badge.label}</Badge>
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Created {formatDateTimeLabel(invitation.createdAt)} by {creatorName} · Expires{' '}
          {formatDateTimeLabel(invitation.expiresAt)} · Used {invitation.useCount}/
          {invitation.maxUses}
        </p>
      </div>
      {state === 'active' && canRevoke ? (
        <Button
          variant="secondary"
          size="sm"
          loading={busy}
          disabled={disabled || busy}
          onClick={onRevoke}
          aria-label="Revoke invitation"
        >
          {!busy ? <Lock className="h-3.5 w-3.5" aria-hidden="true" /> : null}
          Revoke
        </Button>
      ) : null}
    </li>
  );
}

export function SettingsTab({
  snapshot,
  currentUserId,
  onInvite,
  onChanged,
}: SettingsTabProps) {
  const { group, members } = snapshot;
  const online = useOnline();
  const { notify } = useToast();
  const invalidateGroup = useInvalidateGroup();
  const membership = getMembership(members, currentUserId);
  const owner = members.find((member) => member.role === 'owner');
  const isOwner = canRenameGroup(membership);
  const canInvite = canCreateInvitation(membership);
  const meta = CURRENCY_META[group.currency];

  const [renameError, setRenameError] = useState<string | null>(null);
  const [renameConflict, setRenameConflict] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const invitationsQuery = useInvitationsQuery(group.id, canInvite);
  const invitations = invitationsQuery.data ?? [];

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<RenameGroupValues>({
    resolver: zodResolver(renameGroupSchema),
    defaultValues: { name: group.name },
  });

  useEffect(() => {
    if (!isDirty) reset({ name: group.name });
  }, [group.name, isDirty, reset]);

  const nameValue = useWatch({ control, name: 'name' }) ?? '';

  async function submitRename(values: RenameGroupValues) {
    setRenameError(null);
    setRenameConflict(false);
    if (!online) {
      setRenameError('You are offline. Reconnect before renaming the group.');
      return;
    }
    try {
      await repository.renameGroup(group.id, values.name);
      reset({ name: values.name.trim() });
      notify('Group name updated.');
      await onChanged();
    } catch (error) {
      setRenameError(errorMessage(error));
      if (isAppError(error) && error.code === 'CONFLICT') setRenameConflict(true);
    }
  }

  async function revoke(invitation: Invitation) {
    if (!online) {
      notify('You are offline. Reconnect before revoking an invitation.', 'error');
      return;
    }
    setRevokingId(invitation.id);
    try {
      await repository.revokeInvitation(invitation.id);
      notify('Invitation revoked. The link no longer works.');
      await invalidateGroup(group.id);
    } catch (error) {
      notify(errorMessage(error), 'error');
    } finally {
      setRevokingId(null);
    }
  }

  const nameOf = (userId: string) =>
    members.find((member) => member.userId === userId)?.displayName ?? 'Unknown member';

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="settings-general-heading"
        className="relative overflow-hidden rounded-3xl border border-line bg-surface/85 p-5 shadow-card backdrop-blur-xl sm:p-6"
      >
        <span
          aria-hidden="true"
          className="bg-accent-gradient pointer-events-none absolute -top-16 -right-12 h-40 w-40 rounded-full opacity-15 blur-2xl"
        />
        <h2
          id="settings-general-heading"
          className="font-display text-[1.75rem] leading-none text-ink"
        >
          Group details
        </h2>
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-muted">
          Only the group owner can rename the group. The currency is fixed for the life
          of the group so past expenses never change meaning.
        </p>

        <div className="mt-5 grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            {isOwner ? (
              <form onSubmit={handleSubmit(submitRename)} noValidate className="space-y-3">
                {renameError ? (
                  <div
                    role="alert"
                    className="flex flex-col gap-2 rounded-2xl border border-negative/25 bg-negative-soft px-4 py-3 text-sm font-medium text-negative sm:flex-row sm:items-center sm:justify-between"
                  >
                    <span>{renameError}</span>
                    {renameConflict ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setRenameError(null);
                          void onChanged();
                        }}
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Reload latest
                      </Button>
                    ) : null}
                  </div>
                ) : null}
                <Input
                  label="Group name"
                  maxLength={60}
                  error={errors.name?.message}
                  hint="Up to 60 characters. Everyone in the group will see the new name."
                  {...register('name')}
                />
                <div className="flex items-center gap-3">
                  <Button
                    type="submit"
                    loading={isSubmitting}
                    disabled={!online || !isDirty || nameValue.trim() === group.name}
                  >
                    {isSubmitting ? 'Saving…' : 'Save name'}
                  </Button>
                  {isDirty ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        reset({ name: group.name });
                        setRenameError(null);
                      }}
                      disabled={isSubmitting}
                    >
                      Discard
                    </Button>
                  ) : null}
                </div>
              </form>
            ) : (
              <div className="rounded-2xl border border-line/70 bg-surface-2/40 px-4 py-3.5">
                <p className="text-[0.68rem] font-bold tracking-[0.12em] text-muted uppercase">
                  Group name
                </p>
                <p className="mt-1 text-lg font-bold text-ink">{group.name}</p>
                <p className="mt-1.5 flex items-start gap-2 text-xs leading-relaxed text-muted">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Only the group owner{owner ? ` (${owner.displayName})` : ''} can rename
                    this group.
                  </span>
                </p>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-line/70 bg-surface-2/40 px-4 py-3.5">
            <p className="flex items-center gap-2 text-[0.68rem] font-bold tracking-[0.12em] text-muted uppercase">
              <Coins className="h-3.5 w-3.5" aria-hidden="true" />
              Currency
            </p>
            <p className="mt-1.5 flex flex-wrap items-center gap-2 text-lg font-bold text-ink">
              {meta.label}
              <Badge tone="accent">{group.currency}</Badge>
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              {meta.name} · {meta.description}. Fixed at creation — Splitly never converts
              between currencies or combines totals across groups.
            </p>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="settings-invitations-heading"
        className="rounded-3xl border border-line bg-surface/85 p-5 shadow-card backdrop-blur-xl sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2
              id="settings-invitations-heading"
              className="font-display text-[1.75rem] leading-none text-ink"
            >
              Invitations
            </h2>
            <p className="mt-2 max-w-2xl text-xs leading-relaxed text-muted">
              Invite links are single-use and expire after 1, 7, or 30 days. You see a new
              link once; only a hash is stored. Revoke a link any time before it is used.
            </p>
          </div>
          {canInvite ? (
            <Button onClick={onInvite} disabled={!online}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              New invite link
            </Button>
          ) : null}
        </div>

        <div className="mt-5">
          {invitationsQuery.isPending ? (
            <div role="status" aria-label="Loading invitations">
              <span className="sr-only">Loading invitations…</span>
              <InvitationsSkeleton />
            </div>
          ) : invitationsQuery.isError && invitations.length === 0 ? (
            <InlineNotice tone="danger">
              <span className="flex-1">
                Invitations could not be loaded: {errorMessage(invitationsQuery.error)}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void invitationsQuery.refetch()}
              >
                Try again
              </Button>
            </InlineNotice>
          ) : invitations.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line bg-surface-2/30 px-4 py-6 text-center text-sm text-muted">
              No invitations yet. Create a link to bring a friend into this group.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {invitations.map((invitation) => (
                <InvitationRow
                  key={invitation.id}
                  invitation={invitation}
                  creatorName={nameOf(invitation.createdBy)}
                  canRevoke={canRevokeInvitation(invitation, membership)}
                  busy={revokingId === invitation.id}
                  disabled={!online}
                  onRevoke={() => void revoke(invitation)}
                />
              ))}
            </ul>
          )}
        </div>

        <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
          <span>
            Each link can add exactly one member. If someone joins with a link you shared,
            the invitation is marked used and can no longer be accepted.
          </span>
        </p>

        {!canInvite ? (
          <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted">
            <Link2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Only active group members can create invitations.</span>
          </p>
        ) : null}
      </section>

      <section className="rounded-3xl border border-line/80 bg-surface-2/50 px-5 py-4 text-xs leading-relaxed text-muted">
        <p className="font-bold text-ink">Not in this version</p>
        <p className="mt-1">
          Leaving a group, removing members, transferring ownership, deleting a group, and
          changing a group&apos;s currency are intentionally out of scope for v1.
          Memberships and confirmed payments are kept as an append-only history so
          balances stay auditable.
        </p>
      </section>
    </div>
  );
}
