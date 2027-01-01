import { describe, expect, it } from 'vitest';
import { absoluteAppUrl } from './appUrls';
import { buildLoginPath, isJoinNext, safeNextPath } from './navigation';

describe('navigation helpers', () => {
  it('round-trips the next path through the login redirect', () => {
    const path = buildLoginPath('/join/token with space');
    expect(path).toBe('/login?next=%2Fjoin%2Ftoken%20with%20space');

    const parsed = new URL(path, 'https://app.test');
    expect(safeNextPath(parsed.searchParams.get('next'))).toBe('/join/token with space');
  });

  it('keeps the confirmation redirect inside the deploy base path and on the next route', () => {
    const next = safeNextPath('/join/token-123');
    expect(
      absoluteAppUrl(buildLoginPath(next), {
        origin: 'https://mmatinmobini.github.io',
        baseUrl: '/splitly/',
      }),
    ).toBe(
      'https://mmatinmobini.github.io/splitly/login?next=%2Fjoin%2Ftoken-123',
    );
  });

  it('rejects external or malformed next targets', () => {
    expect(safeNextPath('https://evil.test')).toBe('/groups');
    expect(safeNextPath('//evil.test')).toBe('/groups');
    expect(safeNextPath('/\\evil.test')).toBe('/groups');
    expect(safeNextPath('/join/abc')).toBe('/join/abc');
  });

  it('detects invitation return paths', () => {
    expect(isJoinNext('/join/abc')).toBe(true);
    expect(isJoinNext('/groups')).toBe(false);
  });
});
