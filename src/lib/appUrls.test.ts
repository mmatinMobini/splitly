import { describe, expect, it } from 'vitest';
import { absoluteAppUrl, routerBasename, withBasePath } from './appUrls';

describe('app URL helpers', () => {
  it('keeps routes at the domain root when the base path is /', () => {
    expect(withBasePath('/login', '/')).toBe('/login');
    expect(withBasePath('login', '/')).toBe('/login');
    expect(
      absoluteAppUrl('/reset-password', {
        origin: 'https://splitly.example',
        baseUrl: '/',
      }),
    ).toBe('https://splitly.example/reset-password');
  });

  it('preserves the deployment base path for GitHub Pages project sites', () => {
    expect(withBasePath('/login', '/splitly/')).toBe('/splitly/login');
    expect(withBasePath('/login', '/splitly')).toBe('/splitly/login');
    expect(withBasePath('/join/abc123', '/splitly/')).toBe('/splitly/join/abc123');
    expect(
      absoluteAppUrl('/reset-password', {
        origin: 'https://mmatinmobini.github.io',
        baseUrl: '/splitly/',
      }),
    ).toBe('https://mmatinmobini.github.io/splitly/reset-password');
  });

  it('tolerates missing or messy base values', () => {
    expect(withBasePath('/login', '')).toBe('/login');
    expect(withBasePath('///login', 'splitly/')).toBe('/splitly/login');
  });

  it('defaults to the Vite base URL', () => {
    expect(withBasePath('/login')).toBe('/login');
    expect(absoluteAppUrl('/login', { origin: 'https://app.test' })).toBe(
      'https://app.test/login',
    );
  });

  it('formats a React Router basename without trailing slashes', () => {
    expect(routerBasename('/')).toBe('/');
    expect(routerBasename('')).toBe('/');
    expect(routerBasename('/splitly/')).toBe('/splitly');
    expect(routerBasename('/splitly')).toBe('/splitly');
  });
});
