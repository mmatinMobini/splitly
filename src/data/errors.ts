export type AppErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'VALIDATION'
  | 'INVITE_INVALID'
  | 'NETWORK'
  | 'UNKNOWN';

export class AppError extends Error {
  readonly code: AppErrorCode;

  constructor(code: AppErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'AppError';
    this.code = code;
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof Error) {
    return new AppError('UNKNOWN', error.message || 'Something went wrong.', {
      cause: error,
    });
  }
  return new AppError('UNKNOWN', 'Something went wrong.', { cause: error });
}

export function errorMessage(error: unknown): string {
  return toAppError(error).message;
}

export const INVITE_INVALID_MESSAGE =
  'This invitation is invalid or is no longer available. Ask a group member for a new link.';
