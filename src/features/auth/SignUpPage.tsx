import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MailCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../../app/AuthProvider';
import { useDocumentTitle } from '../../app/hooks';
import { repository, repositoryMode } from '../../data';
import { errorMessage } from '../../data/errors';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Field';
import { PasswordInput } from '../../components/ui/PasswordInput';
import { InlineNotice } from '../../components/ui/Feedback';
import { absoluteAppUrl } from '../../lib/appUrls';
import { buildLoginPath, isJoinNext, safeNextPath } from '../../lib/navigation';
import { AuthHeading, AuthSuccess, FormError } from './AuthCard';
import { signUpSchema, type SignUpValues } from './authSchemas';

export function SignUpPage() {
  useDocumentTitle('Create account');
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = safeNextPath(searchParams.get('next'));
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { displayName: '', email: '', password: '', confirmPassword: '' },
  });

  async function onSubmit(values: SignUpValues) {
    setFormError(null);
    try {
      const result = await repository.signUp({
        displayName: values.displayName,
        email: values.email,
        password: values.password,
        emailRedirectTo:
          typeof window !== 'undefined'
            ? absoluteAppUrl(buildLoginPath(next))
            : undefined,
      });
      if (result.requiresEmailConfirmation) {
        setPendingEmail(values.email.trim().toLowerCase());
        return;
      }
      await refresh();
      navigate(next, { replace: true });
    } catch (error) {
      setFormError(errorMessage(error));
    }
  }

  if (pendingEmail) {
    return (
      <div>
        <AuthSuccess title="Check your inbox">
          <p>
            We sent a confirmation link to{' '}
            <strong className="font-bold text-ink">{pendingEmail}</strong>. Open it to
            activate your account, then come back and sign in.
          </p>
          <p>
            Nothing arrived after a minute? Check spam, or try registering again to send a
            fresh link.
          </p>
          <Button variant="secondary" className="mt-2 w-full" onClick={() => navigate('/login')}>
            Back to sign in
          </Button>
        </AuthSuccess>
      </div>
    );
  }

  return (
    <div>
      <AuthHeading
        eyebrow="Get started"
        title="Create your account"
        subtitle="One account for every group you split with. No social logins, no fuss."
      />

      {isJoinNext(next) ? (
        <InlineNotice tone="info" className="mb-5">
          <MailCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Create your account and you will be taken straight to the invitation.</span>
        </InlineNotice>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormError message={formError} />
        <Input
          label="Display name"
          autoComplete="name"
          placeholder="Alex Morgan"
          hint="This is what other group members will see."
          error={errors.displayName?.message}
          {...register('displayName')}
        />
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="you@example.com"
          error={errors.email?.message}
          {...register('email')}
        />
        <PasswordInput
          label="Password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          hint="Use 8–72 characters."
          error={errors.password?.message}
          {...register('password')}
        />
        <PasswordInput
          label="Confirm password"
          autoComplete="new-password"
          placeholder="Repeat your password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {!isSubmitting ? <UserPlus className="h-4 w-4" aria-hidden="true" /> : null}
          {isSubmitting ? 'Creating your account…' : 'Create account'}
        </Button>
      </form>

      {repositoryMode === 'demo' ? (
        <p className="mt-4 text-center text-xs leading-relaxed text-muted">
          Demo mode has no email delivery, so new accounts are signed in immediately and
          stored only in this browser.
        </p>
      ) : (
        <p className="mt-4 text-center text-xs leading-relaxed text-muted">
          By creating an account you agree to keep your login details private. We will
          email you a link to confirm your address.
        </p>
      )}

      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{' '}
        <Link
          to={buildLoginPath(next)}
          className="rounded font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
