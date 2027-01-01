import type { CSSProperties } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { Layers, ShieldCheck, Wallet } from 'lucide-react';
import { Brand } from '../Brand';
import { ThemeToggle } from '../ui/ThemeToggle';
import { TiltCard } from '../ui/TiltCard';
import { formatMoney } from '../../domain/finance';
import { Avatar } from '../ui/Feedback';

const PREVIEW_ROWS = [
  { userId: 'preview-alex', name: 'Alex', amountMinor: 3330 },
  { userId: 'preview-sam', name: 'Sam', amountMinor: -3330 },
  { userId: 'preview-jordan', name: 'Jordan', amountMinor: 0 },
];

const PREVIEW_MIX = [
  { label: 'Stay', percent: 46, color: 'var(--chart-1)' },
  { label: 'Food', percent: 28, color: 'var(--chart-2)' },
  { label: 'Trams', percent: 26, color: 'var(--chart-3)' },
];

const HERO_HIGHLIGHTS = [
  { icon: Wallet, label: 'EUR · USD · TOMAN' },
  { icon: Layers, label: 'Equal, exact & percentage' },
  { icon: ShieldCheck, label: 'Two-sided confirmation' },
];

function PreviewCard() {
  return (
    <div
      aria-hidden="true"
      className="relative w-full max-w-sm overflow-hidden rounded-[2rem] border border-line/70 bg-surface/95 p-6 shadow-float backdrop-blur-xl"
    >
      <span
        aria-hidden="true"
        className="bg-accent-gradient absolute inset-x-0 top-0 h-1.5"
      />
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

      <div className="mt-5 flex items-center gap-4 rounded-2xl border border-line/70 bg-surface-2/50 p-3.5">
        <div
          className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full shadow-card"
          style={{
            background:
              'conic-gradient(var(--chart-1) 0 46%, var(--chart-2) 46% 74%, var(--chart-3) 74% 100%)',
          }}
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-[0.6rem] font-bold text-ink">
            €724
          </span>
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          {PREVIEW_MIX.map((slice) => (
            <p
              key={slice.label}
              className="flex items-center gap-2 text-xs font-semibold text-ink"
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: slice.color }}
              />
              <span className="flex-1">{slice.label}</span>
              <span className="tabular text-muted">{slice.percent}%</span>
            </p>
          ))}
        </div>
      </div>

      <div className="mt-4 space-y-3">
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

      <div className="mt-5 rounded-2xl bg-accent-soft px-4 py-3">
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
      <aside className="relative hidden overflow-hidden border-r border-line/70 p-10 lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div aria-hidden="true" className="bg-hero-mesh absolute inset-0" />
        <div
          aria-hidden="true"
          className="dot-grid pointer-events-none absolute inset-0 opacity-30"
        />
        <span
          aria-hidden="true"
          className="orb-3d top-20 right-12 h-28 w-28 xl:h-36 xl:w-36"
          style={{ '--orb': 'var(--violet)' } as CSSProperties}
        />
        <span
          aria-hidden="true"
          className="orb-3d top-1/2 -right-6 h-16 w-16"
          style={{ '--orb': 'var(--sky)', animationDelay: '-3s' } as CSSProperties}
        />
        <span
          aria-hidden="true"
          className="orb-3d bottom-20 right-24 h-12 w-12"
          style={{ '--orb': 'var(--amber)', animationDelay: '-5s' } as CSSProperties}
        />

        <Link
          to="/"
          aria-label="Splitly home"
          className="relative z-10 w-fit rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
        >
          <Brand markClassName="h-10 w-10" wordmarkClassName="text-[2rem]" />
        </Link>

        <div className="relative z-10 my-auto max-w-md py-6">
          <div className="rounded-[2rem] border border-line/60 bg-surface/85 p-6 shadow-card backdrop-blur-xl">
            <p className="text-[0.7rem] font-bold tracking-[0.16em] text-accent uppercase">
              Expenses, minus the awkwardness
            </p>
            <h1 className="mt-3 font-display text-[clamp(2.35rem,3.8vw,3.4rem)] leading-[0.98] tracking-[-0.025em] text-ink">
              Good trips.
              <br />
              Fair splits.
              <br />
              <span className="text-accent italic">Zero mental math.</span>
            </h1>
            <p className="mt-4 max-w-md text-[0.95rem] leading-relaxed text-muted">
              Track shared costs in one currency, split them equally, exactly, or by
              percentage, and settle up with a confirmation from both sides.
            </p>
            <ul className="mt-5 flex flex-wrap gap-2">
              {HERO_HIGHLIGHTS.map(({ icon: Icon, label }) => (
                <li
                  key={label}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line/80 bg-surface/95 px-2.5 py-1 text-[0.68rem] font-bold text-ink shadow-card"
                >
                  <Icon className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  {label}
                </li>
              ))}
            </ul>
          </div>

          <div aria-hidden="true" className="relative mt-5 hidden xl:block">
            <TiltCard maxTilt={7}>
              <PreviewCard />
            </TiltCard>
          </div>
        </div>

        <p className="relative z-10 text-xs font-medium text-muted">
          Illustrative preview. No bank connections, no hidden transfers.
        </p>
      </aside>

      <div className="relative flex min-h-dvh flex-col">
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
