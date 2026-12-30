import { useState, type FormEvent } from 'react';
import { Link2, ShieldCheck, WifiOff } from 'lucide-react';
import { useOnline } from '../../app/OnlineProvider';
import { useToast } from '../../app/ToastProvider';
import { repository } from '../../data';
import { errorMessage } from '../../data/errors';
import {
  DEFAULT_INVITATION_EXPIRY_DAYS,
  INVITATION_EXPIRY_OPTIONS,
  isInvitationExpiryDays,
} from '../../domain/invitations';
import type { CreatedInvitation, InvitationExpiryDays } from '../../domain/models';
import { absoluteAppUrl } from '../../lib/appUrls';
import { formatDateTimeLabel } from '../../lib/cn';
import { Button } from '../../components/ui/Button';
import { CopyButton } from '../../components/ui/CopyButton';
import { Select } from '../../components/ui/Field';
import { InlineNotice } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';

export interface InviteDialogProps {
  open: boolean;
  onClose: () => void;
  groupId: string;
  groupName: string;
  onCreated: () => Promise<void> | void;
}

function InviteDialogInner({
  onClose,
  groupId,
  groupName,
  onCreated,
}: Omit<InviteDialogProps, 'open'>) {
  const online = useOnline();
  const { notify } = useToast();
  const [expiryDays, setExpiryDays] = useState<InvitationExpiryDays>(
    DEFAULT_INVITATION_EXPIRY_DAYS,
  );
  const [created, setCreated] = useState<CreatedInvitation | null>(null);
  const [assigning, setAssigning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const link = created ? absoluteAppUrl(`/join/${created.token}`) : '';

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!online) {
      setError('You are offline. Reconnect before creating an invitation link.');
      return;
    }
    setAssigning(true);
    try {
      const result = await repository.createInvitation(groupId, expiryDays);
      setCreated(result);
      await onCreated();
      notify('Invitation link created. Copy it now — it will not be shown again.');
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setAssigning(false);
    }
  }

  if (created) {
    return (
      <Modal
        open
        onClose={onClose}
        title="Your invite link is ready"
        description={`Single-use link for ${groupName}. It expires ${formatDateTimeLabel(created.invitation.expiresAt)}.`}
        size="md"
        footer={
          <div className="flex justify-end">
            <Button onClick={onClose}>Done</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <InlineNotice tone="info">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Copy this link now. For your group&apos;s security, Splitly stores only a
              hash of the token — it cannot be shown again. If you lose it, revoke the
              invitation and create a new one.
            </span>
          </InlineNotice>

          <div>
            <label
              htmlFor="invite-link"
              className="mb-1.5 block text-sm font-semibold text-ink"
            >
              Invitation link
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="invite-link"
                readOnly
                value={link}
                onFocus={(event) => event.currentTarget.select()}
                className="h-11 min-w-0 flex-1 rounded-2xl border border-line bg-surface-2/50 px-3.5 font-mono text-xs text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus"
              />
              <CopyButton
                text={link}
                label="Copy link"
                copiedLabel="Link copied"
                variant="primary"
                className="shrink-0"
              />
            </div>
          </div>

          <ul className="space-y-1.5 rounded-2xl bg-surface-2/60 px-4 py-3 text-xs leading-relaxed text-muted">
            <li>• Works once — the first person to open it joins as a member.</li>
            <li>• They will be asked to sign in or create an account first.</li>
            <li>• You can revoke it any time before it is used.</li>
          </ul>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Invite someone"
      description={`Create a single-use link to join ${groupName}. Anyone with the link can join, so share it privately.`}
      size="sm"
      dismissible={!assigning}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={assigning}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="invite-form"
            loading={assigning}
            disabled={!online}
          >
            {!assigning ? <Link2 className="h-4 w-4" aria-hidden="true" /> : null}
            {assigning ? 'Creating link…' : 'Create invite link'}
          </Button>
        </div>
      }
    >
      <form id="invite-form" onSubmit={handleCreate} noValidate className="space-y-4">
        {!online ? (
          <InlineNotice tone="warning">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>You are offline. Creating a link is disabled until you reconnect.</span>
          </InlineNotice>
        ) : null}
        {error ? (
          <p
            role="alert"
            className="rounded-2xl border border-negative/25 bg-negative-soft px-4 py-3 text-sm font-medium text-negative"
          >
            {error}
          </p>
        ) : null}

        <Select
          label="Link expires after"
          value={String(expiryDays)}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (isInvitationExpiryDays(next)) setExpiryDays(next);
          }}
          hint="Expired or revoked links stop working immediately."
          data-autofocus
        >
          {INVITATION_EXPIRY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>

        <p className="text-xs leading-relaxed text-muted">
          You will see the link once after creating it. Only its hash is stored, so it
          cannot be recovered later.
        </p>
      </form>
    </Modal>
  );
}

export function InviteDialog({ open, ...rest }: InviteDialogProps) {
  if (!open) return null;
  return <InviteDialogInner {...rest} />;
}
