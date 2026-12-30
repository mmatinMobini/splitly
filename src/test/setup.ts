import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';

// Testing Library's 1s default for findBy*/waitFor is too tight when Vitest runs
// several jsdom files in parallel on a busy machine: multi-step sign-in and
// invite flows can take over a second under CPU contention even though the app
// is behaving correctly. Keep generous headroom so a slow runner cannot fail a
// passing flow, while still surfacing genuinely missing UI within a few seconds.
configure({ asyncUtilTimeout: 5000 });

// jsdom does not implement matchMedia; components use it for theme + reduced motion.
if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}
