import { useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, HandCoins, RefreshCw, WifiOff } from 'lucide-react';
import { useAuth } from '../../app/AuthProvider';
import { useOnline } from '../../app/OnlineProvider';
import { useToast } from '../../app/ToastProvider';
import { repository } from '../../data';
import { errorMessage, isAppError } from '../../data/errors';
import {
  CURRENCY_META,
  computeGroupFinancials,
  formatAmountForInput,
  parseAmountToMinor,
} from '../../domain/finance';
import type { GroupSnapshot } from '../../domain/models';
import { canRecordSettlement } from '../../domain/permissions';
import { newRequestId } from '../../lib/cn';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Field';
import { InlineNotice } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';

export interface SettlementDraft {
  fromUserId: string;
  toUserId: string;
  amountMinor: number;
}

export interface SettlementModalProps {
  open: boolean;
  onClose: () => void;
  snapshot: GroupSnapshot;
  initial?: SettlementDraft | null;
  onSaved: () => Promise<void> | void;
}

function SettlementDialog({
  onClose,
  snapshot,
  initial,
  onSaved,
}: Omit<SettlementModalProps, 'open'>) {
  const { user } = useAuth();
  const online = useOnline();
  const { notify } = useToast();
  const currency = snapshot.group.currency;
  const meta = CURRENCY_META[currency];
  const currentUserId = user?.id ?? '';
  const ordered = useMemo(
    () => [...snapshot.members].sort((a, b) => a.joinSeq - b.joinSeq),
    [snapshot.members],
  );
  const fallbackTo = ordered.find((member) => member.userId !== currentUserId)?.userId ?? '';
  const financials = useMemo(() => computeGroupFinancials(snapshot), [snapshot]);

  const [fromUserId, setFromUserId] = useState(
    initial?.fromUserId ?? (ordered.some((m) => m.userId === currentUserId) ? currentUserId : ''),
  );
  const [toUserId, setToUserId] = useState(initial?.toUserId ?? fallbackTo);
  const [amount, setAmount] = useState(
    initial ? formatAmountForInput(initial.amountMinor, currency) : '',
  );
  const [amountError, setAmountError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const requestId = useMemo(() => newRequestId(), []);

  const fromName = ordered.find((m) => m.userId === fromUserId)?.displayName ?? 'Unknown';
  const toName = ordered.find((m) => m.userId === toUserId)?.displayName ?? 'Unknown';

  // A payment is "within balances" when the payer is a net debtor, the recipient is a
  // net creditor, and the amount fits inside both outstanding net positions. Anything
  // else is allowed but flagged, because it can reverse who owes whom (FR-SET-2).
  const parsedAmount = parseAmountToMinor(amount, currency);
  const fromNet = financials.members.find((m) => m.userId === fromUserId)?.netMinor ?? 0;
  const toNet = financials.members.find((m) => m.userId === toUserId)?.netMinor ?? 0;
  const overpaymentWarning =
    parsedAmount.ok &&
    fromUserId !== '' &&
    toUserId !== '' &&
    fromUserId !== toUserId &&
    !(fromNet < 0 && toNet > 0 && parsedAmount.value <= Math.min(-fromNet, toNet));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setConflict(false);
    setAmountError(undefined);

    if (!online) {
      setFormError('You are offline. Reconnect before recording a payment.');
      return;
    }
    if (fromUserId === toUserId) {
      setFormError('Choose two different members.');
      return;
    }
    if (!canRecordSettlement(currentUserId, fromUserId, toUserId)) {
      setFormError(
        'At least one party to the payment must be you. For a payment between two other members, ask one of them to record it.',
      );
      return;
    }
    const parsed = parseAmountToMinor(amount, currency);
    if (!parsed.ok) {
      setAmountError(parsed.error);
      return;
    }

    setSubmitting(true);
    try {
      await repository.recordSettlement({
        groupId: snapshot.group.id,
        fromUserId,
        toUserId,
        amountMinor: parsed.value,
        clientRequestId: requestId,
      });
      const counterpartyId = fromUserId === currentUserId ? toUserId : fromUserId;
      const counterpartyName =
        ordered.find((member) => member.userId === counterpartyId)?.displayName ??
        'the other party';
      notify(`Payment recorded. Waiting for ${counterpartyName} to confirm.`);
      await onSaved();
      onClose();
    } catch (error) {
      setFormError(errorMessage(error));
      if (isAppError(error) && error.code === 'CONFLICT') setConflict(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Record a payment"
      description="Payments are pending until the other party confirms them. Only confirmed payments change balances."
      size="md"
      dismissible={!submitting}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="settlement-form"
            loading={submitting}
            disabled={!online || ordered.length < 2}
          >
            {submitting ? 'Recording…' : 'Record payment'}
          </Button>
        </div>
      }
    >
      <form id="settlement-form" onSubmit={handleSubmit} noValidate className="space-y-5">
        {!online ? (
          <InlineNotice tone="warning">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Saving is disabled while you are offline.</span>
          </InlineNotice>
        ) : null}

        {formError ? (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-2xl border border-negative/25 bg-negative-soft px-4 py-3 text-sm font-medium text-negative sm:flex-row sm:items-center sm:justify-between"
          >
            <span className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {formError}
            </span>
            {conflict ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  void onSaved();
                  onClose();
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Reload latest
              </Button>
            ) : null}
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Who paid"
            value={fromUserId}
            onChange={(event) => setFromUserId(event.target.value)}
            data-autofocus
          >
            {ordered.map((member) => (
              <option key={member.userId} value={member.userId}>
                {member.displayName}
                {member.userId === currentUserId ? ' (you)' : ''}
              </option>
            ))}
          </Select>
          <Select
            label="Who received"
            value={toUserId}
            onChange={(event) => setToUserId(event.target.value)}
          >
            {ordered.map((member) => (
              <option key={member.userId} value={member.userId}>
                {member.displayName}
                {member.userId === currentUserId ? ' (you)' : ''}
              </option>
            ))}
          </Select>
        </div>

        <Input
          label={`Amount (${currency})`}
          inputMode="decimal"
          placeholder={meta.minorDigits === 0 ? '0' : '0.00'}
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          hint={meta.description}
          error={amountError}
          leading={<HandCoins className="h-4 w-4" aria-hidden="true" />}
        />

        {overpaymentWarning ? (
          <InlineNotice tone="warning" className="text-xs">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              More than the current net balances suggest is owed from {fromName} to {toName}.
              You can still record it — overpaying can reverse a balance — but both of you
              should agree before it is confirmed.
            </span>
          </InlineNotice>
        ) : null}

        <div className="rounded-2xl bg-surface-2/70 px-4 py-3 text-sm leading-relaxed text-muted">
          <span className="font-semibold text-ink">
            {fromName} pays {toName}
          </span>{' '}
          {amount.trim().length > 0 ? `· ${amount.trim()} ${currency}` : ''}
          <p className="mt-1 text-xs">
            You can record a payment only when you are the payer or the recipient. The other
            party confirms or rejects it.
          </p>
        </div>
      </form>
    </Modal>
  );
}

export function SettlementModal({ open, ...rest }: SettlementModalProps) {
  if (!open) return null;
  return <SettlementDialog {...rest} />;
}
