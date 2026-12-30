/**
 * URL helpers that keep links pointing inside the deployed app.
 *
 * Vite exposes the deploy base as `import.meta.env.BASE_URL` (for example `/`
 * locally or `/splitly/` on a GitHub Pages project site). Building auth
 * redirects and invite links through these helpers stops them from dropping
 * the base path and landing on the domain root instead.
 */

function normalizeBasePath(baseUrl: string | undefined): string {
  const trimmed = (baseUrl ?? '').trim();
  const clean = trimmed.replace(/^\/+|\/+$/g, '');
  return clean ? `/${clean}/` : '/';
}

/** Joins an app-relative path onto the deployed base path. */
export function withBasePath(
  path: string,
  baseUrl: string | undefined = import.meta.env.BASE_URL,
): string {
  const base = normalizeBasePath(baseUrl);
  const cleanPath = path.replace(/^\/+/, '');
  return `${base}${cleanPath}`;
}

/**
 * Builds an absolute URL for an app route that works from emails and shared
 * links, preserving the deploy base path. Defaults to the current origin and
 * the Vite base URL.
 */
export function absoluteAppUrl(
  path: string,
  options: { origin?: string; baseUrl?: string } = {},
): string {
  const origin =
    options.origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  return `${origin}${withBasePath(path, options.baseUrl)}`;
}

/** Returns the base path in the shape React Router expects for `basename`. */
export function routerBasename(
  baseUrl: string | undefined = import.meta.env.BASE_URL,
): string {
  const base = normalizeBasePath(baseUrl);
  return base === '/' ? '/' : base.slice(0, -1);
}
