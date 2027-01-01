import { UserPlus, UsersRound } from 'lucide-react';
import type { GroupSnapshot } from '../../../domain/models';
import { formatDateLabel } from '../../../lib/cn';
import { Button } from '../../../components/ui/Button';
import { Avatar, Badge } from '../../../components/ui/Feedback';

export function MembersTab({
  snapshot,
  currentUserId,
  onInvite,
}: {
  snapshot: GroupSnapshot;
  currentUserId: string;
  onInvite: () => void;
}) {
  const members = [...snapshot.members].sort((a, b) => a.joinSeq - b.joinSeq);
  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-3xl border border-line bg-surface/85 p-5 shadow-card backdrop-blur-xl sm:p-6">
        <span
          aria-hidden="true"
          className="bg-accent-gradient pointer-events-none absolute -top-16 -right-12 h-40 w-40 rounded-full opacity-15 blur-2xl"
        />
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-[1.75rem] leading-none text-ink">
              Members
            </h2>
            <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted">
              {members.length === 1
                ? 'It is just you so far. Invite a friend with a single-use link.'
                : `${members.length} people share this group. Members can add expenses, create invitations, and confirm payments made to them.`}
            </p>
          </div>
          <Button onClick={onInvite}>
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Invite people
          </Button>
        </div>

        <ul className="relative mt-5 divide-y divide-line/70">
          {members.map((member) => {
            const isYou = member.userId === currentUserId;
            return (
              <li
                key={member.userId}
                className="flex items-center gap-3 rounded-2xl px-2 py-3 transition-colors first:pt-2 last:pb-2 hover:bg-surface-2/50"
              >
                <Avatar userId={member.userId} name={member.displayName} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-ink">
                    <span className="truncate">{member.displayName}</span>
                    {isYou ? <Badge tone="accent">You</Badge> : null}
                    {member.role === 'owner' ? <Badge tone="neutral">Owner</Badge> : null}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    Joined {formatDateLabel(member.joinedAt.slice(0, 10))} · Member #
                    {member.joinSeq}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="flex items-start gap-3 rounded-3xl border border-line/80 bg-surface-2/50 px-5 py-4 text-xs leading-relaxed text-muted">
        <UsersRound className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
        <p>
          <span className="font-bold text-ink">How roles work.</span> The owner can rename
          the group and edit or delete any expense. Every member can add expenses and invite
          others. Expense creators can always edit their own entries. Invitations, payment
          confirmations, and this membership are managed by the people involved.
        </p>
      </div>
    </div>
  );
}
