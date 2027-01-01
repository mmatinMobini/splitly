import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LogIn, Sparkles } from 'lucide-react';
import { useAuth } from '../../app/AuthProvider';
import { useDocumentTitle } from '../../app/hooks';
import { repository, repositoryMode } from '../../data';
import { errorMessage } from '../../data/errors';
import { DEMO_ACCOUNTS, DEMO_PASSWORD_HINT } from '../../data/mock/seed';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Field';
import { PasswordInput } from '../../components/ui/PasswordInput';
import { InlineNotice } from '../../components/ui/Feedback';
import { isJoinNext, safeNextPath } from '../../lib/navigation';
import { AuthHeading, FormError } from './AuthCard';
import { loginSchema, type LoginValues } from './authSchemas';

export function LoginPage() {
  useDocumentTitle('Sign in');
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = safeNextPath(searchParams.get('next'));
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  async function onSubmit(values: LoginValues) {
    setFormError(null);
    try {
      await repository.signIn(values.email, values.password);
      await refresh();
      navigate(next, { replace: true });
    } catch (error) {
      setFormError(errorMessage(error));
    }
  }

  function fillDemoAccount(email: string) {
    setValue('email', email, { shouldValidate: true, shouldDirty: true });
    setValue('password', DEMO_PASSWORD_HINT, { shouldValidate: true, shouldDirty: true });
  }

  return (
    <div>
      <AuthHeading
        eyebrow="Welcome back"
        title="Sign in to settle up"
        subtitle="Pick up where your group left off — every balance is calculated from the group's recorded expenses and confirmed payments."
      />

      {isJoinNext(next) ? (
        <InlineNotice tone="info" className="mb-5">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Sign in or create an account to accept your group invitation.</span>
        </InlineNotice>
      ) : null}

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
        <div>
          <PasswordInput
            label="Password"
            autoComplete="current-password"
            placeholder="Your password"
            error={errors.password?.message}
            {...register('password')}
          />
          <div className="mt-2 text-right">
            <Link
              to="/forgot-password"
              className="rounded text-sm font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              Forgot password?
            </Link>
          </div>
        </div>

        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {!isSubmitting ? <LogIn className="h-4 w-4" aria-hidden="true" /> : null}
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        New to Splitly?{' '}
        <Link
          to={`/signup?next=${encodeURIComponent(next)}`}
          className="rounded font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Create an account
        </Link>
      </p>

      {repositoryMode === 'demo' ? (
        <section
          aria-labelledby="demo-accounts-heading"
          className="relative mt-8 overflow-hidden rounded-3xl border border-line bg-surface/85 p-4 shadow-card backdrop-blur-xl sm:p-5"
        >
          <span
            aria-hidden="true"
            className="bg-sunrise-gradient pointer-events-none absolute -top-16 -right-12 h-40 w-40 rounded-full opacity-20 blur-2xl"
          />
          <div className="relative flex items-center justify-between gap-2">
            <h2
              id="demo-accounts-heading"
              className="flex items-center gap-1.5 text-sm font-bold text-ink"
            >
              <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />
              Explore with a demo account
            </h2>
            <span className="rounded-full bg-warning-soft px-2.5 py-1 text-[0.68rem] font-bold text-warning">
              Demo mode
            </span>
          </div>
          <p className="relative mt-1 text-xs leading-relaxed text-muted">
            Shared password:{' '}
            <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[0.72rem] text-ink">
              {DEMO_PASSWORD_HINT}
            </code>
            . Data stays in this browser.
          </p>
          <ul className="relative mt-3 space-y-2">
            {DEMO_ACCOUNTS.map((account) => (
              <li
                key={account.email}
                className="flex items-center justify-between gap-3 rounded-2xl border border-line/60 bg-surface px-3 py-2.5 transition-colors duration-150 hover:border-accent/35"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-ink">{account.name}</p>
                  <p className="truncate text-xs text-muted">
                    {account.email} · {account.role}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => fillDemoAccount(account.email)}
                  aria-label={`Use demo account for ${account.name}`}
                >
                  Use
                </Button>
              </li>
            ))}
          </ul>
          <p className="relative mt-3 text-xs leading-relaxed text-muted">
            Tip: open a second browser window to see realtime updates between accounts.
          </p>
        </section>
      ) : null}

      <p className="mt-6 text-center text-xs text-muted">
        Trouble signing in?{' '}
        <Link to="/forgot-password" className="underline underline-offset-2">
          Reset your password
        </Link>
      </p>
    </div>
  );
}
