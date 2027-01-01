# Changelog

All notable changes to Splitly are documented in this file.

## [0.2.0] — 2027-01-01

The first tagged release: a full-featured demo-mode expense-sharing app with a bright, motion-rich interface, self-hosted on GitHub Pages.

### Added

- **Bright design system** — violet/sky/mint/coral palette with cool paper-white light surfaces and deep indigo dark surfaces, glass cards, gradient accents, new theme-color metadata, and a gradient favicon. Contrast tokens and all avatar tones meet WCAG AA (≥ 4.5:1) in both themes.
- **Highlights slider** — three illustrative slides under the top bar with 6.5 s autoplay, pause/play, previous/next, and dot controls. Pauses on hover, focus, manual pause, hidden tab, or reduced motion; inactive slides are `aria-hidden` and `inert`.
- **Accessible charts without new dependencies** — spending-by-member donut and paid-vs-share bars on Overview, net-balance diverging bars on Balances, and a per-group balance exposure chart on Groups (scaled within each group's own spending, never across currencies).
- **Transitions and 3D touches** — directional tab panel animations with a sliding gradient indicator, pointer-driven CSS `TiltCard`, and CSS orb/mesh decorations. All motion respects `prefers-reduced-motion`.
- **Restyled core screens** — AppShell, auth screens, groups overview, group cards, group tabs (Overview, Expenses, Balances, Members, Settings), and Account page.
- **Documentation** — expanded README design-system notes, verification record in `docs/verification.md`, and this changelog.

### Fixed

- Auth redirects and invite links now keep the `/splitly/` deploy base path (`src/lib/appUrls.ts` + tests).
- Sign-up email confirmation preserves the `?next=` destination (unit tests).
- Async query and test timeouts hardened for parallel jsdom workers (`asyncUtilTimeout: 5000`, `testTimeout: 15000`).

### Deployment & verification

- Self-hosted on GitHub Pages via `.github/workflows/deploy-pages.yml` at https://mmatinmobini.github.io/splitly/ with SPA deep-link fallback (`404.html`) and `/splitly/` asset base.
- Verified with 7 Vitest files / 77 tests, 36 Playwright E2E tests (desktop Chromium and Pixel 7, light/dark axe scans, reduced motion), default and `/splitly/` production builds, and live browser checks against GitHub Pages.

[0.2.0]: https://github.com/mmatinMobini/splitly/releases/tag/v0.2.0
