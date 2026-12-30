import { Link, Outlet } from 'react-router-dom';
import { Brand } from '../Brand';
import { ThemeToggle } from '../ui/ThemeToggle';
import { formatMoney } from '../../domain/finance';
import { Avatar } from '../ui/Feedback';

const PREVIEW_ROWS = [
  { userId: 'preview-alex', name: 'Alex', amountMinor: 3330 },
  { userId: 'preview-sam', name: 'Sam', amountMinor: -3330 },
  { userId: 'preview-jordan', name: 'Jordan', amountMinor: 0 },
];

function PreviewCard() {
  return (
    <div
      aria-hidden="true"
      className="relative w-full max-w-sm rounded-[2rem] border border-line/70 bg-surface/90 p-6 shadow-float backdrop-blur"
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[0.7rem] font-bold tracking-[0.12em] text-muted uppercase">
            Group preview
          </p>
          <p className="mt-1 font-display text-[1.7rem] leading-none text-ink">
            Lisbon Trip
          </p>
        </div>
        <span className="rounded-full bg-accent-soft px-3 py-1 text-xs font-bold text-accent">
          EUR
        </span>
      </div>

      <div className="mt-6 space-y-3">
        {PREVIEW_ROWS.map((row) => (
          <div key={row.userId} className="flex items-center gap-3">
            <Avatar userId={row.userId} name={row.name} />
            <span className="text-sm font-semibold text-ink">{row.name}</span>
            <span
              className={
                row.amountMinor > 0
                  ? 'tabular ml-auto text-sm font-bold text-positive'
                  : row.amountMinor < 0
                    ? 'tabular ml-auto text-sm font-bold text-negative'
                    : 'tabular ml-auto text-sm font-bold text-muted'
              }
            >
              {row.amountMinor === 0
                ? 'Settled'
                : formatMoney(row.amountMinor, 'EUR', { plus: true })}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-6 rounded-2xl bg-accent-soft px-4 py-3">
        <p className="text-[0.7rem] font-bold tracking-[0.12em] text-accent uppercase">
          Suggested transfer
        </p>
        <p className="mt-1 text-sm font-bold text-ink">Sam pays Alex €33.30</p>
      </div>
    </div>
  );
}

export function AuthLayout() {
  return (
    <div className="grid min-h-dvh bg-canvas-glow lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden border-r border-line/70 bg-surface/40 p-10 lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full border border-accent/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full border border-accent/10"
        />

        <Link
          to="/"
          aria-label="Splitly home"
          className="w-fit rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
        >
          <Brand markClassName="h-10 w-10" wordmarkClassName="text-[2rem]" />
        </Link>

        <div className="relative max-w-xl py-10">
          <p className="text-[0.72rem] font-bold tracking-[0.16em] text-accent uppercase">
            Expenses, minus the awkwardness
          </p>
          <h1 className="mt-4 font-display text-[clamp(2.75rem,4.6vw,4.25rem)] leading-[0.98] tracking-[-0.025em] text-ink">
            Good trips.
            <br />
            Fair splits.
            <br />
            <span className="text-accent italic">Zero mental math.</span>
          </h1>
          <p className="mt-5 max-w-md text-[0.98rem] leading-relaxed text-muted">
            Track shared costs in one currency, split them equally, exactly, or by
            percentage, and settle up with a confirmation from both sides.
          </p>
          <div className="mt-9">
            <PreviewCard />
          </div>
        </div>

        <p className="relative text-xs text-muted">
          Illustrative preview. No bank connections, no hidden transfers.
        </p>
      </aside>

      <div className="flex min-h-dvh flex-col">
        <header className="flex items-center justify-between px-5 pt-5 sm:px-8 lg:hidden">
          <Link
            to="/"
            aria-label="Splitly home"
            className="rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
          >
            <Brand markClassName="h-8 w-8" wordmarkClassName="text-[1.55rem]" />
          </Link>
          <ThemeToggle />
        </header>
        <div className="hidden justify-end px-8 pt-6 lg:flex">
          <ThemeToggle />
        </div>
        <main
          id="main-content"
          className="flex flex-1 items-start justify-center px-5 py-8 sm:px-8 lg:items-center lg:py-10"
        >
          <div className="w-full max-w-[26rem] animate-rise">
            <Outlet />
          </div>
        </main>
        <footer className="px-5 pb-6 text-center text-xs text-muted sm:px-8">
          Splitly · Built with React, TypeScript &amp; PostgreSQL
        </footer>
      </div>
    </div>
  );
}
