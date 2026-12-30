import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound } from 'lucide-react';
import { useAuth } from '../../app/AuthProvider';
import { useDocumentTitle } from '../../app/hooks';
import { useToast } from '../../app/ToastProvider';
import { repository, repositoryMode } from '../../data';
import { errorMessage } from '../../data/errors';
import { Button } from '../../components/ui/Button';
import { PasswordInput } from '../../components/ui/PasswordInput';
import { PageLoader } from '../../components/ui/Feedback';
import { AuthHeading, AuthSuccess, FormError } from './AuthCard';
import { resetPasswordSchema, type ResetPasswordValues } from './authSchemas';

export function ResetPasswordPage() {
  useDocumentTitle('Choose a new password');
  const { user, status, refresh } = useAuth();
  const navigate = useNavigate();
  const { notify } = useToast();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  async function onSubmit(values: ResetPasswordValues) {
    setFormError(null);
    try {
      await repository.updatePassword(values.password);
      await refresh();
      notify('Password updated. You are signed in.');
      navigate('/groups', { replace: true });
    } catch (error) {
      setFormError(errorMessage(error));
    }
  }

  if (status === 'loading') {
    return <PageLoader label="Verifying your reset link" />;
  }

  if (!user) {
    return (
      <div>
        <AuthSuccess title="Reset link needed">
          <p>
            This password reset link is invalid or has expired. Request a fresh one and
            open it from the same browser.
          </p>
          {repositoryMode === 'demo' ? (
            <p className="rounded-2xl bg-warning-soft px-3.5 py-2.5 text-xs font-medium text-warning">
              Demo mode does not send email. Sign in with a demo account to explore the
              app.
            </p>
          ) : null}
          <div className="mt-2 flex flex-wrap gap-3">
            <Link
              to="/forgot-password"
              className="rounded font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              Request a new link
            </Link>
            <Link
              to="/login"
              className="rounded font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              Back to sign in
            </Link>
          </div>
        </AuthSuccess>
      </div>
    );
  }

  return (
    <div>
      <AuthHeading
        eyebrow={`Signed in as ${user.email}`}
        title="Choose a new password"
        subtitle="Pick something at least 8 characters long that you have not used here before."
      />
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormError message={formError} />
        <PasswordInput
          label="New password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          error={errors.password?.message}
          {...register('password')}
        />
        <PasswordInput
          label="Confirm new password"
          autoComplete="new-password"
          placeholder="Repeat your new password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {!isSubmitting ? <KeyRound className="h-4 w-4" aria-hidden="true" /> : null}
          {isSubmitting ? 'Updating…' : 'Update password'}
        </Button>
      </form>
    </div>
  );
}
