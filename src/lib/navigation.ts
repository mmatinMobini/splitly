/**
 * Only allow same-origin path redirects. Prevents open-redirect abuse through `?next=`.
 */
export function safeNextPath(raw: string | null | undefined, fallback = '/groups'): string {
  if (!raw) return fallback;
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return fallback;
  if (raw.includes('://')) return fallback;
  return raw;
}

export function buildLoginPath(next: string): string {
  return `/login?next=${encodeURIComponent(next)}`;
}

export function isJoinNext(next: string): boolean {
  return next.startsWith('/join/');
}
