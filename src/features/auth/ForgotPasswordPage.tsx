import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Send } from 'lucide-react';
import { useDocumentTitle } from '../../app/hooks';
import { repository, repositoryMode } from '../../data';
import { errorMessage } from '../../data/errors';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Field';
import { AuthHeading, AuthSuccess, FormError } from './AuthCard';
import {
  forgotPasswordSchema,
  type ForgotPasswordValues,
} from './authSchemas';

export function ForgotPasswordPage() {
  useDocumentTitle('Reset password');
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  async function onSubmit(values: ForgotPasswordValues) {
    setFormError(null);
    try {
      await repository.requestPasswordReset(values.email);
      setSentTo(values.email.trim().toLowerCase());
    } catch (error) {
      // Network errors are worth showing; everything else stays deliberately generic
      // so this page never reveals whether an email address is registered.
      const message = errorMessage(error);
      if (/network|connection/i.test(message)) {
        setFormError(message);
      } else {
        setSentTo(values.email.trim().toLowerCase());
      }
    }
  }

  if (sentTo) {
    return (
      <AuthSuccess title="Check your email">
        <p>
          If an account exists for{' '}
          <strong className="font-bold text-ink">{sentTo}</strong>, we sent a link to
          reset the password. The link expires after a short time and can only be used
          once.
        </p>
        {repositoryMode === 'demo' ? (
          <p className="rounded-2xl bg-warning-soft px-3.5 py-2.5 text-xs font-medium text-warning">
            Demo mode does not send email. Sign in with one of the demo accounts instead.
          </p>
        ) : null}
        <Link
          to="/login"
          className="mt-2 inline-flex items-center gap-2 rounded text-sm font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to sign in
        </Link>
      </AuthSuccess>
    );
  }

  return (
    <div>
      <AuthHeading
        eyebrow="Account recovery"
        title="Reset your password"
        subtitle="Enter the email you signed up with and we will send you a secure reset link."
      />

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormError message={formError} />
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          error={errors.email?.message}
          {...register('email')}
        />
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {!isSubmitting ? <Send className="h-4 w-4" aria-hidden="true" /> : null}
          {isSubmitting ? 'Sending…' : 'Send reset link'}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm">
        <Link
          to="/login"
          className="inline-flex items-center gap-2 rounded font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
