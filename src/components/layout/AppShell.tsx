import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LogOut, UserRound, UsersRound } from 'lucide-react';
import { useAuth } from '../../app/AuthProvider';
import { useOnline } from '../../app/OnlineProvider';
import { repositoryMode } from '../../data';
import { Avatar, Badge, OfflineBanner } from '../ui/Feedback';
import { ThemeToggle } from '../ui/ThemeToggle';
import { Brand } from '../Brand';
import { HighlightsSlider } from './HighlightsSlider';
import { cn } from '../../lib/cn';

const NAV_ITEMS = [
  { to: '/groups', label: 'Groups', icon: UsersRound },
  { to: '/account', label: 'Account', icon: UserRound },
] as const;

function SidebarNav() {
  return (
    <nav aria-label="Primary" className="space-y-1.5">
      {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition-[background-color,color,box-shadow,transform] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
              isActive
                ? 'bg-accent-gradient text-accent-ink shadow-glow'
                : 'text-muted hover:translate-x-0.5 hover:bg-surface-2 hover:text-ink',
            )
          }
        >
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

function MobileBottomNav() {
  return (
    <nav
      aria-label="Primary"
      className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line/80 bg-surface/90 backdrop-blur-xl lg:hidden"
    >
      <div className="mx-auto grid max-w-md grid-cols-2 px-6">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center gap-1 py-2.5 text-[0.7rem] font-bold tracking-[0.02em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus',
                isActive ? 'text-accent' : 'text-muted hover:text-ink',
              )
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={cn(
                    'flex h-7 w-12 items-center justify-center rounded-full transition-all duration-200',
                    isActive
                      ? 'bg-accent-gradient text-accent-ink shadow-glow'
                      : 'text-muted',
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
                {label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

export function AppShell() {
  const { user, signOut } = useAuth();
  const online = useOnline();
  const navigate = useNavigate();

  async function handleSignOut() {
    await signOut();
    navigate('/login', { replace: true });
  }

  return (
    <div className="flex min-h-dvh flex-col bg-canvas-glow">
      {!online ? (
        <div className="sticky top-0 z-40">
          <OfflineBanner />
        </div>
      ) : null}
      <div className="mx-auto flex w-full max-w-[1440px] flex-1">
        <aside className="sticky top-0 hidden h-dvh w-[272px] shrink-0 flex-col border-r border-line/70 bg-surface/55 px-5 py-6 backdrop-blur-xl lg:flex">
          <div className="relative overflow-hidden rounded-3xl border border-line/70 bg-surface/85 p-4 shadow-card">
            <span
              aria-hidden="true"
              className="bg-accent-gradient pointer-events-none absolute -top-10 -right-8 h-24 w-24 rounded-full opacity-25 blur-2xl"
            />
            <NavLink
              to="/groups"
              aria-label="Splitly home"
              className="relative inline-flex rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
            >
              <Brand />
            </NavLink>
            <p className="relative mt-1.5 text-[0.8rem] leading-relaxed text-muted">
              Fair splits, kept simple.
            </p>
          </div>

          <div className="mt-6 px-1">
            <SidebarNav />
          </div>

          <div className="mt-auto space-y-4 pt-6">
            {repositoryMode === 'demo' ? (
              <div className="rounded-2xl border border-warning/25 bg-warning-soft/60 px-3.5 py-3 text-xs leading-relaxed text-muted">
                <Badge tone="warning" className="mb-1.5">
                  Demo data
                </Badge>
                <p>
                  Everything here is stored only in this browser. No account or server is
                  involved.
                </p>
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-xs font-bold tracking-[0.08em] text-muted uppercase">
                Theme
              </span>
              <ThemeToggle />
            </div>

            {user ? (
              <div className="relative overflow-hidden rounded-2xl border border-line/80 bg-surface p-3 shadow-card">
                <span
                  aria-hidden="true"
                  className="bg-accent-gradient pointer-events-none absolute inset-x-0 top-0 h-1"
                />
                <div className="flex items-center gap-2.5">
                  <Avatar userId={user.id} name={user.displayName} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-ink">
                      {user.displayName}
                    </p>
                    <p className="truncate text-xs text-muted">{user.email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-line px-3 py-2 text-xs font-bold text-muted transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign out
                </button>
              </div>
            ) : null}
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b border-line/70 bg-canvas/85 backdrop-blur-xl lg:hidden">
            <div className="flex h-16 items-center justify-between px-4 sm:px-6">
              <NavLink
                to="/groups"
                aria-label="Splitly home"
                className="rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
              >
                <Brand markClassName="h-8 w-8" wordmarkClassName="text-[1.55rem]" />
              </NavLink>
              <ThemeToggle />
            </div>
          </header>

          <main
            id="main-content"
            className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-28 sm:px-6 sm:pt-7 lg:px-10 lg:pt-8 lg:pb-14"
          >
            <HighlightsSlider />
            <Outlet />
          </main>
        </div>
      </div>
      <MobileBottomNav />
    </div>
  );
}
