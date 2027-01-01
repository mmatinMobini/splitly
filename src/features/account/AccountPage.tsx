import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { LogOut, Palette, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../app/AuthProvider';
import { useDocumentTitle } from '../../app/hooks';
import { useOnline } from '../../app/OnlineProvider';
import { useTheme, type ThemePreference } from '../../app/ThemeProvider';
import { useToast } from '../../app/ToastProvider';
import { repository, repositoryMode } from '../../data';
import { errorMessage } from '../../data/errors';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Field';
import { SegmentedControl, Avatar, Badge } from '../../components/ui/Feedback';
import {
  displayNameSchema,
  type DisplayNameValues,
} from '../auth/authSchemas';

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
];

export function AccountPage() {
  useDocumentTitle('Account');
  const { user, refresh, signOut } = useAuth();
  const { preference, setPreference } = useTheme();
  const { notify } = useToast();
  const online = useOnline();
  const navigate = useNavigate();
  const [formError, setFormError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<DisplayNameValues>({
    resolver: zodResolver(displayNameSchema),
    defaultValues: { displayName: user?.displayName ?? '' },
  });

  const currentName = useWatch({ control, name: 'displayName' }) ?? '';

  async function submitDisplayName(values: DisplayNameValues) {
    setFormError(null);
    if (!online) {
      setFormError('You are offline. Reconnect before changing your profile.');
      return;
    }
    try {
      await repository.updateDisplayName(values.displayName);
      await refresh();
      reset({ displayName: values.displayName.trim() });
      notify('Display name updated.');
    } catch (error) {
      setFormError(errorMessage(error));
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      navigate('/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  }

  if (!user) return null;

  const unchanged = currentName.trim() === user.displayName;

  return (
    <div className="mx-auto max-w-2xl animate-rise">
      <p className="inline-flex items-center gap-1.5 rounded-full border border-accent/20 bg-accent-soft px-3 py-1 text-[0.68rem] font-bold tracking-[0.14em] text-accent uppercase">
        <span aria-hidden="true" className="bg-accent-gradient h-1.5 w-1.5 rounded-full" />
        Account
      </p>
      <h1 className="mt-3 font-display text-[clamp(2.4rem,5vw,3.2rem)] leading-[0.98] tracking-[-0.02em] text-ink">
        Your profile
      </h1>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted">
        This is how friends see you across every group. Your email is used only to sign
        in and is never shown on shared summaries.
      </p>

      <section
        aria-labelledby="profile-heading"
        className="relative mt-7 overflow-hidden rounded-3xl border border-line bg-surface/90 p-5 shadow-card backdrop-blur-xl sm:p-6"
      >
        <span
          aria-hidden="true"
          className="bg-accent-gradient absolute inset-x-0 top-0 h-1.5"
        />
        <span
          aria-hidden="true"
          className="bg-accent-gradient pointer-events-none absolute -top-16 -right-14 h-40 w-40 rounded-full opacity-15 blur-2xl"
        />
        <div className="relative flex items-center gap-3.5">
          <Avatar userId={user.id} name={user.displayName} size="lg" />
          <div className="min-w-0">
            <h2 id="profile-heading" className="text-base font-bold text-ink">
              {user.displayName}
            </h2>
            <p className="truncate text-sm text-muted">{user.email}</p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit(submitDisplayName)}
          noValidate
          className="mt-5 space-y-3 border-t border-line/70 pt-5"
        >
          {formError ? (
            <p
              role="alert"
              className="rounded-2xl border border-negative/25 bg-negative-soft px-4 py-3 text-sm font-medium text-negative"
            >
              {formError}
            </p>
          ) : null}
          <Input
            label="Display name"
            autoComplete="name"
            maxLength={50}
            error={errors.displayName?.message}
            hint="Up to 50 characters. Past expenses keep showing your current name."
            {...register('displayName')}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="submit"
              loading={isSubmitting}
              disabled={!online || !isDirty || unchanged}
            >
              {isSubmitting ? 'Saving…' : 'Save name'}
            </Button>
            {isDirty ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  reset({ displayName: user.displayName });
                  setFormError(null);
                }}
                disabled={isSubmitting}
              >
                Discard
              </Button>
            ) : null}
          </div>
        </form>
      </section>

      <section
        aria-labelledby="appearance-heading"
        className="mt-5 rounded-3xl border border-line bg-surface/90 p-5 shadow-card backdrop-blur-xl sm:p-6"
      >
        <div className="flex items-center gap-2">
          <span className="bg-accent-gradient shadow-glow flex h-7 w-7 items-center justify-center rounded-xl text-accent-ink">
            <Palette className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <h2 id="appearance-heading" className="text-base font-bold text-ink">
            Appearance
          </h2>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-muted">
          Choose a theme, or follow your device setting. The preference is saved on this
          browser only.
        </p>
        <SegmentedControl
          label="Theme preference"
          value={preference}
          options={THEME_OPTIONS}
          onChange={setPreference}
          className="mt-4 max-w-sm"
        />
      </section>

      <section
        aria-labelledby="session-heading"
        className="mt-5 rounded-3xl border border-line bg-surface/90 p-5 shadow-card backdrop-blur-xl sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="session-heading"
              className="flex items-center gap-2 text-base font-bold text-ink"
            >
              <span className="bg-accent-gradient shadow-glow flex h-7 w-7 items-center justify-center rounded-xl text-accent-ink">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              Session
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              {repositoryMode === 'demo'
                ? 'Demo mode keeps your account and groups in this browser only.'
                : 'You are signed in through Supabase Auth on this device.'}
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => void handleSignOut()}
            loading={signingOut}
          >
            {!signingOut ? <LogOut className="h-4 w-4" aria-hidden="true" /> : null}
            {signingOut ? 'Signing out…' : 'Sign out'}
          </Button>
        </div>
        {repositoryMode === 'demo' ? (
          <p className="mt-4 flex items-start gap-2 rounded-2xl bg-surface-2/70 px-4 py-3 text-xs leading-relaxed text-muted">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <span>
              <Badge tone="warning" className="mr-1.5 align-middle">
                Demo
              </Badge>
              Nothing leaves this browser. Clearing site data resets the demo groups.
            </span>
          </p>
        ) : null}
      </section>
    </div>
  );
}
