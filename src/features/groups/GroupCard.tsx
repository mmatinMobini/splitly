import { Link } from 'react-router-dom';
import { ArrowUpRight, ReceiptText, UsersRound } from 'lucide-react';
import { formatMoney } from '../../domain/finance';
import type { GroupSnapshot } from '../../domain/models';
import { summarizeGroup } from '../../domain/finance';
import { Avatar, Badge } from '../../components/ui/Feedback';

export function GroupCard({
  snapshot,
  currentUserId,
}: {
  snapshot: GroupSnapshot;
  currentUserId: string;
}) {
  const summary = summarizeGroup(snapshot, currentUserId);
  const { group, members } = snapshot;
  const netTone =
    summary.myNetMinor > 0
      ? 'text-positive'
      : summary.myNetMinor < 0
        ? 'text-negative'
        : 'text-muted';
  const visibleMembers = members.slice(0, 4);
  const extraCount = members.length - visibleMembers.length;
  const positionPercent =
    summary.totalMinor > 0
      ? Math.min(100, (Math.abs(summary.myNetMinor) / summary.totalMinor) * 100)
      : 0;

  return (
    <Link
      to={`/groups/${group.id}`}
      className="group relative flex flex-col overflow-hidden rounded-3xl border border-line bg-surface/90 p-5 shadow-card backdrop-blur-xl transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-1 hover:border-accent/40 hover:shadow-float focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:p-6"
    >
      <span
        aria-hidden="true"
        className="bg-accent-gradient absolute inset-x-0 top-0 h-1.5"
      />
      <span
        aria-hidden="true"
        className="bg-accent-gradient pointer-events-none absolute -top-16 -right-16 h-36 w-36 rounded-full opacity-15 blur-2xl transition-opacity duration-300 group-hover:opacity-30"
      />

      <div className="relative flex flex-1 flex-col">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5">
              <Badge tone="accent">{group.currency}</Badge>
              {members.length > 1 ? null : <Badge tone="neutral">Just you</Badge>}
            </span>
            <h2 className="mt-3 font-display text-[1.8rem] leading-[1.02] tracking-[-0.01em] text-ink">
              {group.name}
            </h2>
          </div>
          <span
            aria-hidden="true"
            className="bg-accent-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-accent-ink shadow-glow transition-transform duration-200 group-hover:scale-110 group-hover:rotate-6"
          >
            <ArrowUpRight className="h-4 w-4" />
          </span>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-4">
          <div>
            <dt className="text-[0.68rem] font-bold tracking-[0.12em] text-muted uppercase">
              Total spent
            </dt>
            <dd className="tabular mt-1 text-lg font-bold tracking-[-0.02em] text-ink">
              {formatMoney(summary.totalMinor, group.currency)}
            </dd>
          </div>
          <div>
            <dt className="text-[0.68rem] font-bold tracking-[0.12em] text-muted uppercase">
              Your balance
            </dt>
            <dd className={`tabular mt-1 text-lg font-bold tracking-[-0.02em] ${netTone}`}>
              {summary.myNetMinor === 0
                ? 'Settled up'
                : formatMoney(summary.myNetMinor, group.currency, { plus: true })}
            </dd>
          </div>
        </dl>

        <div
          aria-hidden="true"
          className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface-2"
        >
          {summary.myNetMinor > 0 ? (
            <span
              className="bar-anim block h-full rounded-full"
              style={{
                width: `${positionPercent}%`,
                background: 'linear-gradient(90deg, var(--positive), var(--mint))',
              }}
            />
          ) : summary.myNetMinor < 0 ? (
            <span
              className="bar-anim block h-full rounded-full"
              style={{
                width: `${positionPercent}%`,
                background: 'linear-gradient(90deg, var(--negative), var(--coral))',
              }}
            />
          ) : null}
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-line/70 pt-4">
          <div className="flex items-center gap-2">
            <div className="flex -space-x-2">
              {visibleMembers.map((member) => (
                <Avatar
                  key={member.userId}
                  userId={member.userId}
                  name={member.displayName}
                  size="sm"
                  className="ring-2 ring-surface"
                />
              ))}
              {extraCount > 0 ? (
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-surface-2 text-[0.65rem] font-bold text-muted ring-2 ring-surface">
                  +{extraCount}
                </span>
              ) : null}
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
              <UsersRound className="h-3.5 w-3.5" aria-hidden="true" />
              {members.length} member{members.length === 1 ? '' : 's'}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
            <ReceiptText className="h-3.5 w-3.5" aria-hidden="true" />
            {summary.expenseCount} expense{summary.expenseCount === 1 ? '' : 's'}
          </span>
        </div>
      </div>
    </Link>
  );
}
