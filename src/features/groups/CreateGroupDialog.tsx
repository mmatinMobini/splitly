import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { PlusCircle } from 'lucide-react';
import { useOnline } from '../../app/OnlineProvider';
import { useToast } from '../../app/ToastProvider';
import { repository } from '../../data';
import { errorMessage } from '../../data/errors';
import { CURRENCIES, type Currency } from '../../domain/models';
import { CURRENCY_META } from '../../domain/finance';
import { useInvalidateGroup } from '../../app/hooks';
import { createGroupSchema, type CreateGroupValues } from '../auth/authSchemas';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Field';
import { InlineNotice } from '../../components/ui/Feedback';
import { Modal } from '../../components/ui/Modal';

export function CreateGroupDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [formError, setFormError] = useState<string | null>(null);
  const online = useOnline();
  const { notify } = useToast();
  const navigate = useNavigate();
  const invalidateGroup = useInvalidateGroup();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateGroupValues>({
    resolver: zodResolver(createGroupSchema),
    defaultValues: { name: '', currency: 'EUR' },
  });

  function close() {
    if (isSubmitting) return;
    reset();
    setFormError(null);
    onClose();
  }

  async function onSubmit(values: CreateGroupValues) {
    setFormError(null);
    if (!online) {
      setFormError('You are offline. Reconnect before creating a group.');
      return;
    }
    try {
      const group = await repository.createGroup({
        name: values.name,
        currency: values.currency as Currency,
      });
      await invalidateGroup(group.id);
      notify(`“${group.name}” is ready. Invite your friends next.`);
      reset();
      onClose();
      navigate(`/groups/${group.id}?tab=members`);
    } catch (error) {
      setFormError(errorMessage(error));
    }
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title="Start a new group"
      description="One group, one currency. Choose carefully — the currency cannot be changed later."
      size="md"
      dismissible={!isSubmitting}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={close} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="create-group-form"
            loading={isSubmitting}
            disabled={!online}
          >
            {!isSubmitting ? <PlusCircle className="h-4 w-4" aria-hidden="true" /> : null}
            {isSubmitting ? 'Creating…' : 'Create group'}
          </Button>
        </div>
      }
    >
      <form
        id="create-group-form"
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="space-y-4"
      >
        {!online ? (
          <InlineNotice tone="warning">
            <span>You are offline. Creating a group is disabled until you reconnect.</span>
          </InlineNotice>
        ) : null}
        {formError ? (
          <p
            role="alert"
            className="rounded-2xl border border-negative/25 bg-negative-soft px-4 py-3 text-sm font-medium text-negative"
          >
            {formError}
          </p>
        ) : null}

        <Input
          label="Group name"
          placeholder="e.g. Ski weekend"
          maxLength={60}
          error={errors.name?.message}
          data-autofocus
          {...register('name')}
        />
        <Select label="Currency" error={errors.currency?.message} {...register('currency')}>
          {CURRENCIES.map((code) => (
            <option key={code} value={code}>
              {code} · {CURRENCY_META[code].label} — {CURRENCY_META[code].description}
            </option>
          ))}
        </Select>
        <p className="text-xs leading-relaxed text-muted">
          Every expense in this group is recorded in this currency. Splitly never converts
          between currencies and never combines totals across groups.
        </p>
      </form>
    </Modal>
  );
}
