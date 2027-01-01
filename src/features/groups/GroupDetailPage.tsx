import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  LayoutDashboard,
  Plus,
  ReceiptText,
  Scale,
  Settings,
  UsersRound,
} from 'lucide-react';
import { useAuth } from '../../app/AuthProvider';
import {
  useDocumentTitle,
  useGroupLiveSync,
  useGroupQuery,
  useInvalidateGroup,
} from '../../app/hooks';
import { errorMessage } from '../../data/errors';
import {
  buildGroupSummary,
  CURRENCY_META,
  type SettlementSuggestion,
} from '../../domain/finance';
import type { Expense, GroupSnapshot } from '../../domain/models';
import { getMembership } from '../../domain/permissions';
import { cn } from '../../lib/cn';
import { Button } from '../../components/ui/Button';
import { CopyButton } from '../../components/ui/CopyButton';
import {
  Badge,
  ErrorState,
  InlineNotice,
  Skeleton,
} from '../../components/ui/Feedback';
import { ExpenseFormModal } from '../expenses/ExpenseFormModal';
import { SettlementModal } from '../settlements/SettlementModal';
import { InviteDialog } from '../invitations/InviteDialog';
import { OverviewTab } from './tabs/OverviewTab';
import { ExpensesTab } from './tabs/ExpensesTab';
import { BalancesTab } from './tabs/BalancesTab';
import { MembersTab } from './tabs/MembersTab';
import { SettingsTab } from './tabs/SettingsTab';

const TAB_IDS = ['overview', 'expenses', 'balances', 'members', 'settings'] as const;
type TabId = (typeof TAB_IDS)[number];

const TABS: Array<{
  id: TabId;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'expenses', label: 'Expenses', icon: ReceiptText },
  { id: 'balances', label: 'Balances', icon: Scale },
  { id: 'members', label: 'Members', icon: UsersRound },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const TAB_KEYS = ['t1', 't2', 't3', 't4', 't5'];

function isTabId(value: string | null): value is TabId {
  return value !== null && (TAB_IDS as readonly string[]).includes(value);
}

function GroupDetailSkeleton() {
  return (
    <div role="status" aria-label="Loading group">
      <span className="sr-only">Loading group…</span>
      <div aria-hidden="true">
        <Skeleton className="h-4 w-24" />
        <div className="mt-5 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <Skeleton className="h-6 w-20 rounded-full" />
            <Skeleton className="mt-3 h-12 w-72 max-w-full" />
            <Skeleton className="mt-3 h-4 w-56 max-w-full" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-11 w-36 rounded-2xl" />
            <Skeleton className="h-11 w-32 rounded-2xl" />
          </div>
        </div>
        <div className="mt-7 flex gap-4 border-b border-line/80 pb-3">
          {TAB_KEYS.map((key) => (
            <Skeleton key={key} className="h-6 w-20" />
          ))}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          {TAB_KEYS.slice(0, 4).map((key) => (
            <div
              key={key}
              className="rounded-3xl border border-line bg-surface p-5 shadow-card"
            >
              <Skeleton className="h-3 w-20" />
              <Skeleton className="mt-3 h-7 w-28" />
              <Skeleton className="mt-2 h-3 w-24" />
            </div>
          ))}
        </div>
        <div className="mt-6 grid gap-6 xl:grid-cols-2">
          <div className="rounded-3xl border border-line bg-surface p-6 shadow-card">
            <Skeleton className="h-7 w-48" />
            <div className="mt-5 space-y-3">
              <Skeleton className="h-14 w-full rounded-2xl" />
              <Skeleton className="h-14 w-full rounded-2xl" />
              <Skeleton className="h-14 w-full rounded-2xl" />
            </div>
          </div>
          <div className="rounded-3xl border border-line bg-surface p-6 shadow-card">
            <Skeleton className="h-7 w-40" />
            <div className="mt-5 space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function GroupDetailContent({ snapshot }: { snapshot: GroupSnapshot }) {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const invalidateGroup = useInvalidateGroup();
  const { group, members, expenses } = snapshot;
  const meta = CURRENCY_META[group.currency];
  const currentUserId = user?.id ?? '';

  const tabParam = searchParams.get('tab');
  const tab: TabId = isTabId(tabParam) ? tabParam : 'overview';
  const activeIndex = TAB_IDS.indexOf(tab);
  const [direction, setDirection] = useState<'forward' | 'backward'>('forward');

  const [expenseDialog, setExpenseDialog] = useState<{ expense: Expense | null } | null>(
    null,
  );
  const [settlementDialog, setSettlementDialog] = useState<{
    initial: SettlementSuggestion | null;
  } | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);

  const refresh = useCallback(
    () => invalidateGroup(group.id),
    [group.id, invalidateGroup],
  );

  const activeExpenses = useMemo(
    () => expenses.filter((expense) => expense.deletedAt === null).length,
    [expenses],
  );

  function selectTab(next: TabId) {
    if (next !== tab) {
      setDirection(TAB_IDS.indexOf(next) > activeIndex ? 'forward' : 'backward');
    }
    setSearchParams(
      (previous) => {
        const params = new URLSearchParams(previous);
        if (next === 'overview') params.delete('tab');
        else params.set('tab', next);
        return params;
      },
      { replace: true },
    );
  }

  const owner = members.find((member) => member.role === 'owner');

  return (
    <div className="animate-rise">
      <Link
        to="/groups"
        className="inline-flex items-center gap-1.5 rounded-lg text-sm font-semibold text-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        All groups
      </Link>

      <header className="relative mt-5 overflow-hidden rounded-3xl border border-line/80 bg-surface/80 p-5 shadow-card backdrop-blur-xl sm:p-6">
        <span
          aria-hidden="true"
          className="bg-accent-gradient pointer-events-none absolute -top-16 -right-12 h-44 w-44 rounded-full opacity-20 blur-3xl"
        />
        <span
          aria-hidden="true"
          className="dot-grid pointer-events-none absolute top-0 right-0 h-24 w-32 opacity-40"
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent">
                {meta.label} · {group.currency}
              </Badge>
              {owner ? (
                <Badge tone="neutral">
                  {owner.userId === currentUserId
                    ? 'You own this group'
                    : `Owner: ${owner.displayName}`}
                </Badge>
              ) : null}
            </div>
            <h1 className="mt-3 font-display text-[clamp(2.4rem,5vw,3.5rem)] leading-[0.98] tracking-[-0.02em] break-words text-ink">
              {group.name}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              {members.length} member{members.length === 1 ? '' : 's'} · {activeExpenses}{' '}
              expense{activeExpenses === 1 ? '' : 's'} · All amounts in {meta.label}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <CopyButton
              text={buildGroupSummary(snapshot, currentUserId)}
              label="Copy summary"
              copiedLabel="Summary copied"
              variant="secondary"
            />
            <Button onClick={() => setExpenseDialog({ expense: null })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add expense
            </Button>
          </div>
        </div>
      </header>

      <div className="scrollbar-none mt-6 overflow-x-auto pb-1">
        <nav
          aria-label="Group sections"
          className="relative grid min-w-[35rem] grid-cols-5 rounded-2xl border border-line/80 bg-surface/85 p-1.5 shadow-card backdrop-blur-xl"
        >
          <span
            aria-hidden="true"
            className="bg-accent-gradient pointer-events-none absolute inset-y-1.5 left-1.5 rounded-xl shadow-glow transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              width: 'calc((100% - 0.75rem) / 5)',
              transform: `translateX(${activeIndex * 100}%)`,
            }}
          />
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = id === tab;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => selectTab(id)}
                className={cn(
                  'relative z-10 inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
                  active ? 'text-accent-ink' : 'text-muted hover:text-ink',
                )}
              >
                <Icon
                  className={cn(
                    'h-4 w-4 transition-transform duration-200',
                    active ? 'scale-110 text-accent-ink' : 'text-muted',
                  )}
                  aria-hidden="true"
                />
                {label}
              </button>
            );
          })}
        </nav>
      </div>

      <div
        key={tab}
        className={cn(
          'mt-6',
          direction === 'forward' ? 'animate-tab-forward' : 'animate-tab-backward',
        )}
      >
        {tab === 'overview' ? (
          <OverviewTab
            snapshot={snapshot}
            currentUserId={currentUserId}
            onAddExpense={() => setExpenseDialog({ expense: null })}
            onRecordSettlement={(initial) => setSettlementDialog({ initial })}
            onGoToTab={selectTab}
          />
        ) : null}

        {tab === 'expenses' ? (
          <ExpensesTab
            snapshot={snapshot}
            currentUserId={currentUserId}
            onAddExpense={() => setExpenseDialog({ expense: null })}
            onEditExpense={(expense) => setExpenseDialog({ expense })}
            onChanged={refresh}
          />
        ) : null}

        {tab === 'balances' ? (
          <BalancesTab
            snapshot={snapshot}
            currentUserId={currentUserId}
            onRecordSettlement={(initial) =>
              setSettlementDialog({ initial: initial ?? null })
            }
            onChanged={refresh}
          />
        ) : null}

        {tab === 'members' ? (
          <MembersTab
            snapshot={snapshot}
            currentUserId={currentUserId}
            onInvite={() => setInviteOpen(true)}
          />
        ) : null}

        {tab === 'settings' ? (
          <SettingsTab
            snapshot={snapshot}
            currentUserId={currentUserId}
            onInvite={() => setInviteOpen(true)}
            onChanged={refresh}
          />
        ) : null}
      </div>

      <ExpenseFormModal
        open={expenseDialog !== null}
        expense={expenseDialog?.expense ?? null}
        snapshot={snapshot}
        onClose={() => setExpenseDialog(null)}
        onSaved={refresh}
      />

      <SettlementModal
        open={settlementDialog !== null}
        snapshot={snapshot}
        initial={settlementDialog?.initial ?? null}
        onClose={() => setSettlementDialog(null)}
        onSaved={refresh}
      />

      <InviteDialog
        open={inviteOpen}
        groupId={group.id}
        groupName={group.name}
        onClose={() => setInviteOpen(false)}
        onCreated={refresh}
      />
    </div>
  );
}

export function GroupDetailPage() {
  const { groupId } = useParams<{ groupId: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const query = useGroupQuery(groupId);
  const snapshot = query.data;

  const liveIds = useMemo(() => (snapshot ? [snapshot.group.id] : []), [snapshot]);
  useGroupLiveSync(liveIds);

  useDocumentTitle(snapshot ? snapshot.group.name : 'Group');

  if (query.isPending && !snapshot) {
    return <GroupDetailSkeleton />;
  }

  if (!snapshot) {
    const error = query.error;
    const isNotFound =
      error !== null &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: string }).code === 'NOT_FOUND';
    return (
      <div className="mx-auto max-w-2xl animate-rise space-y-4 py-6">
        <ErrorState
          title={isNotFound ? 'Group not available' : 'This group did not load'}
          message={
            query.isError
              ? errorMessage(error)
              : 'Group not found, or you no longer have access.'
          }
          onRetry={query.isError ? () => void query.refetch() : undefined}
          retrying={query.isFetching}
        />
        <div className="flex justify-center gap-2">
          <Button variant="secondary" onClick={() => navigate('/groups')}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to your groups
          </Button>
        </div>
      </div>
    );
  }

  const currentUserId = user?.id ?? '';
  const membership = getMembership(snapshot.members, currentUserId);
  if (!membership) {
    return (
      <div className="mx-auto max-w-2xl animate-rise space-y-4 py-6">
        <ErrorState
          title="Group not available"
          message="Group not found, or you no longer have access."
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
        <div className="flex justify-center">
          <Button variant="secondary" onClick={() => navigate('/groups')}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to your groups
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      {query.isError ? (
        <InlineNotice tone="warning" className="mb-5 items-center">
          <span className="flex-1">
            Showing the last loaded version. Refreshing failed: {errorMessage(query.error)}
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void query.refetch()}
            loading={query.isFetching}
          >
            Retry
          </Button>
        </InlineNotice>
      ) : null}
      <GroupDetailContent snapshot={snapshot} />
    </>
  );
}
