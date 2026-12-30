import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { useAuth } from '../../app/AuthProvider';
import { useDocumentTitle } from '../../app/hooks';
import { useOnline } from '../../app/OnlineProvider';
import { useToast } from '../../app/ToastProvider';
import { queryKeys } from '../../app/queryKeys';
import { repository } from '../../data';
import { errorMessage, isAppError } from '../../data/errors';
import { Button } from '../../components/ui/Button';
import { ErrorState, PageLoader } from '../../components/ui/Feedback';

type JoinPhase = 'joining' | 'error';

export function JoinPage() {
  useDocumentTitle('Join a group');
  const { token } = useParams<{ token: string }>();
  const { user } = useAuth();
  const online = useOnline();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const [phase, setPhase] = useState<JoinPhase>('joining');
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [attemptKey, setAttemptKey] = useState(0);
  const inFlight = useRef(false);
  const mounted = useRef(true);

  const userId = user?.id;
  const missingToken = !token;
  const blockedOffline = !missingToken && !online;
  const failed = missingToken || blockedOffline || phase === 'error';

  useEffect(() => {
    // `mounted` doubles as a "this component instance is still current" flag.
    // It survives StrictMode's simulated unmount/remount, while `inFlight`
    // makes sure a single-use invite is never redeemed twice concurrently.
    mounted.current = true;

    if (token && online && userId && !inFlight.current) {
      inFlight.current = true;
      const inviteToken = token;

      void (async () => {
        try {
          const groupId = await repository.joinGroupByInvite(inviteToken);
          if (!mounted.current) return;
          await queryClient.invalidateQueries({ queryKey: queryKeys.groups });
          if (!mounted.current) return;
          notify('You joined the group.');
          navigate(`/groups/${groupId}`, { replace: true });
        } catch (caught) {
          if (!mounted.current) return;
          setPhase('error');
          setError(
            isAppError(caught)
              ? errorMessage(caught)
              : 'We could not accept this invitation. Check your connection and try again.',
          );
        } finally {
          inFlight.current = false;
          if (mounted.current) setRetrying(false);
        }
      })();
    }

    return () => {
      mounted.current = false;
    };
  }, [attemptKey, navigate, notify, online, queryClient, token, userId]);

  function retry() {
    setRetrying(true);
    setPhase('joining');
    setError(null);
    setAttemptKey((key) => key + 1);
  }

  if (!failed) {
    return (
      <div className="mx-auto flex min-h-[55dvh] max-w-lg flex-col items-center justify-center">
        <div className="w-full rounded-3xl border border-line bg-surface p-8 text-center shadow-card">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </div>
          <PageLoader label="Joining your group" />
        </div>
      </div>
    );
  }

  const message = missingToken
    ? 'This invitation link is missing its token.'
    : blockedOffline
      ? 'You are offline. Reconnect to accept this invitation.'
      : (error ??
        'This invitation link is invalid, expired, already used, or was revoked. Ask a group member for a fresh link.');

  return (
    <div className="mx-auto flex min-h-[55dvh] max-w-lg flex-col justify-center gap-4">
      <ErrorState
        title="This invitation can't be used"
        message={message}
        onRetry={online && token ? retry : undefined}
        retrying={retrying}
      />
      <p className="text-center text-xs leading-relaxed text-muted">
        Invitation links are single-use and expire. If someone already gave you a new
        link, open that link instead.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="secondary" onClick={() => navigate('/groups')}>
          Go to your groups
        </Button>
      </div>
    </div>
  );
}
