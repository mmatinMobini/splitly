import { useState } from 'react';
import { Plus, UsersRound } from 'lucide-react';
import { useAuth } from '../../app/AuthProvider';
import { useDocumentTitle, useGroupLiveSync, useGroupsQuery } from '../../app/hooks';
import { errorMessage } from '../../data/errors';
import { formatMoney, summarizeGroup } from '../../domain/finance';
import type { GroupSnapshot } from '../../domain/models';
import { Button } from '../../components/ui/Button';
import {
  Badge,
  EmptyState,
  ErrorState,
  InlineNotice,
  Skeleton,
} from '../../components/ui/Feedback';
import { DivergingBars } from '../../components/charts/Charts';
import { GroupCard } from './GroupCard';
import { CreateGroupDialog } from './CreateGroupDialog';

const SKELETON_KEYS = ['s1', 's2', 's3', 's4'];

function GroupsSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2" aria-hidden="true">
      {SKELETON_KEYS.map((key) => (
        <div
          key={key}
          className="rounded-3xl border border-line bg-surface p-6 shadow-card"
        >
          <Skeleton className="h-5 w-14 rounded-full" />
          <Skeleton className="mt-4 h-8 w-3/5" />
          <div className="mt-6 grid grid-cols-2 gap-4">
            <div>
              <Skeleton className="h-3 w-20" />
              <Skeleton className="mt-2 h-5 w-28" />
            </div>
            <div>
              <Skeleton className="h-3 w-20" />
              <Skeleton className="mt-2 h-5 w-24" />
            </div>
          </div>
          <Skeleton className="mt-6 h-7 w-40 rounded-full" />
        </div>
      ))}
    </div>
  );
}

function GroupBalanceChart({
  snapshots,
  currentUserId,
}: {
  snapshots: GroupSnapshot[];
  currentUserId: string;
}) {
  const summaries = snapshots.map((snapshot) => summarizeGroup(snapshot, currentUserId));
  // Each group's exposure is expressed as a share of its own spending, then the
  // largest share is scaled to fill the half-track. This never compares raw
  // amounts across currencies; it only compares relative exposure within each
  // group's own ledger.
  const exposures = summaries.map((summary) =>
    summary.totalMinor > 0
      ? Math.min(1, Math.abs(summary.myNetMinor) / summary.totalMinor)
      : 0,
  );
  const largestExposure = Math.max(0, ...exposures);
  const items = summaries.map((summary, index) => {
    const currency = summary.group.currency;
    const exposure = exposures[index] ?? 0;
    return {
      key: summary.group.id,
      label: summary.group.name,
      sublabel: currency,
      value: summary.myNetMinor,
      displayValue:
        summary.myNetMinor === 0
          ? formatMoney(0, currency)
          : formatMoney(summary.myNetMinor, currency, { plus: true }),
      barFraction: largestExposure > 0 ? exposure / largestExposure : 0,
    };
  });
  const ariaLabel = `Your balance by group: ${summaries
    .map(
      (summary) =>
        `${summary.group.name} ${
          summary.myNetMinor === 0
            ? 'settled up'
            : formatMoney(summary.myNetMinor, summary.group.currency, { plus: true })
        }`,
    )
    .join(', ')}`;

  return (
    <section
      aria-labelledby="groups-balance-heading"
      className="relative mb-5 overflow-hidden rounded-3xl border border-line bg-surface/85 p-5 shadow-card backdrop-blur-xl sm:p-6"
    >
      <span
        aria-hidden="true"
        className="bg-accent-gradient pointer-events-none absolute -top-20 -right-16 h-48 w-48 rounded-full opacity-15 blur-3xl"
      />
      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="groups-balance-heading"
            className="font-display text-[1.75rem] leading-none text-ink"
          >
            Your balance by group
          </h2>
          <p className="mt-2 max-w-2xl text-xs leading-relaxed text-muted">
            Each bar is scaled to that group&rsquo;s own spending, so groups in different
            currencies stay separate and are never combined.
          </p>
        </div>
        <Badge tone="accent">Live snapshot</Badge>
      </div>
      <DivergingBars
        className="relative mt-4"
        items={items}
        ariaLabel={ariaLabel}
        zeroLeftLabel="You owe"
        zeroRightLabel="You are owed"
      />
    </section>
  );
}

export function GroupsPage() {
  useDocumentTitle('Your groups');
  const { user } = useAuth();
  const [createOpen, setCreateOpen] = useState(false);
  const query = useGroupsQuery();
  const snapshots = query.data ?? [];
  useGroupLiveSync(snapshots.map((snapshot) => snapshot.group.id));

  const currentUserId = user?.id ?? '';

  return (
    <div className="animate-rise">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[0.7rem] font-bold tracking-[0.14em] text-accent uppercase">
            Overview
          </p>
          <h1 className="mt-2 font-display text-[clamp(2.4rem,5vw,3.4rem)] leading-[0.98] tracking-[-0.02em] text-ink">
            Your groups
          </h1>
          <p className="mt-3 max-w-xl text-[0.95rem] leading-relaxed text-muted">
            {user ? `Welcome back, ${user.displayName.split(' ')[0]}. ` : ''}
            Every group keeps its own currency and ledger. Open one to add expenses, see
            who owes whom, or settle up.
          </p>
        </div>
        <Button size="lg" onClick={() => setCreateOpen(true)} className="shrink-0">
          <Plus className="h-4 w-4" aria-hidden="true" />
          New group
        </Button>
      </div>

      <div className="mt-8">
        {query.isPending ? (
          <div role="status" aria-label="Loading groups">
            <span className="sr-only">Loading your groups…</span>
            <GroupsSkeleton />
          </div>
        ) : query.isError && snapshots.length === 0 ? (
          <ErrorState
            title="Your groups did not load"
            message={errorMessage(query.error)}
            onRetry={() => void query.refetch()}
            retrying={query.isFetching}
          />
        ) : snapshots.length === 0 ? (
          <EmptyState
            icon={<UsersRound className="h-5 w-5" aria-hidden="true" />}
            title="No groups yet"
            description="Create a group for a trip, a shared apartment, or a night out. You can invite friends with a link right after."
            action={
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create your first group
              </Button>
            }
          />
        ) : (
          <>
            {query.isError ? (
              <InlineNotice tone="warning" className="mb-4">
                <span>
                  Showing the last loaded groups. Refreshing failed: {errorMessage(query.error)}
                </span>
              </InlineNotice>
            ) : null}
            <GroupBalanceChart snapshots={snapshots} currentUserId={currentUserId} />
            <div className="grid gap-4 sm:grid-cols-2">
              {snapshots.map((snapshot) => (
                <GroupCard
                  key={snapshot.group.id}
                  snapshot={snapshot}
                  currentUserId={currentUserId}
                />
              ))}
            </div>
            <p className="mt-6 text-xs leading-relaxed text-muted">
              Totals are never combined across groups because each group may use a different
              currency. Open a group to copy a shareable summary.
            </p>
          </>
        )}
      </div>

      <CreateGroupDialog open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}
