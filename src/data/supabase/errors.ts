import { AppError } from '../errors';

export interface PostgrestErrorLike {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
}

export interface AuthErrorLike {
  name?: string;
  code?: string | null;
  status?: number;
  message?: string | null;
}

/**
 * Maps database and RPC errors to the app's stable error codes.
 * RPCs raise explicit SQLSTATEs (PT403/PT404/PT409/PT422) with user-safe messages.
 */
export function mapPostgrestError(
  error: PostgrestErrorLike,
  fallback = 'Something went wrong. Please try again.',
): AppError {
  const code = error.code ?? '';
  const message = (error.message ?? '').trim();

  if (code === 'PT422') {
    return new AppError('VALIDATION', message || 'Check the values and try again.');
  }
  if (code === 'PT409' || code === '40001' || code === '23505') {
    return new AppError(
      'CONFLICT',
      message || 'This record changed. Refresh and try again.',
    );
  }
  if (code === 'PT404' || code === 'PGRST116') {
    return new AppError('NOT_FOUND', message || 'This item is no longer available.');
  }
  if (code === 'PT403' || code === '42501') {
    return new AppError('FORBIDDEN', message || 'You do not have permission to do that.');
  }
  if (code === 'PGRST301' || code === 'PGRST302' || code === 'PGRST303') {
    return new AppError('UNAUTHENTICATED', 'Please sign in to continue.');
  }
  if (code === '' || /fetch|network|load failed/i.test(message)) {
    return new AppError(
      'NETWORK',
      'Network problem. Check your connection and try again.',
      { cause: error },
    );
  }
  return new AppError('UNKNOWN', message || fallback, { cause: error });
}

export function mapAuthError(
  error: AuthErrorLike | null | undefined,
  fallback = 'Something went wrong. Please try again.',
): AppError {
  if (!error) return new AppError('UNKNOWN', fallback);
  const name = error.name ?? '';
  const status = error.status ?? 0;
  const code = error.code ?? '';
  const message = (error.message ?? '').trim();

  if (name === 'AuthRetryableFetchError' || status === 0 || /fetch|network|load failed/i.test(message)) {
    return new AppError(
      'NETWORK',
      'Network problem. Check your connection and try again.',
      { cause: error },
    );
  }
  if (code === 'invalid_credentials') {
    return new AppError('VALIDATION', 'Incorrect email or password.');
  }
  if (code === 'email_not_confirmed') {
    return new AppError('VALIDATION', 'Confirm your email address before signing in.');
  }
  if (code === 'user_already_exists' || code === 'email_exists') {
    return new AppError(
      'VALIDATION',
      'An account with this email already exists. Try signing in.',
    );
  }
  if (code === 'weak_password') {
    return new AppError('VALIDATION', 'Choose a stronger password (at least 8 characters).');
  }
  if (code === 'over_request_rate_limit' || status === 429) {
    return new AppError('VALIDATION', 'Too many attempts. Wait a moment and try again.');
  }
  if (code === 'same_password') {
    return new AppError('VALIDATION', 'Choose a password you have not used before.');
  }
  if (status >= 400 && status < 500) {
    return new AppError('VALIDATION', message || fallback, { cause: error });
  }
  return new AppError('UNKNOWN', message || fallback, { cause: error });
}
