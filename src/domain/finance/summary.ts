import type { GroupSnapshot } from '../models';
import { computeGroupFinancials } from './balances';
import { formatMoney } from './money';

export function buildGroupSummary(
  snapshot: GroupSnapshot,
  currentUserId: string,
  now: Date = new Date(),
): string {
  const financials = computeGroupFinancials(snapshot);
  const names = new Map(
    snapshot.members.map((member) => [member.userId, member.displayName]),
  );
  const nameOf = (userId: string) => names.get(userId) ?? 'Unknown member';

  const lines: string[] = [];
  lines.push(`Splitly — ${snapshot.group.name} (${snapshot.group.currency})`);
  lines.push(
    `Total expenses: ${formatMoney(financials.totalExpensesMinor, snapshot.group.currency)}`,
  );
  lines.push('');
  lines.push('Member balances (positive = is owed, negative = owes):');
  for (const member of financials.members) {
    const you = member.userId === currentUserId ? ' (you)' : '';
    lines.push(
      `• ${nameOf(member.userId)}${you}: ${formatMoney(member.netMinor, snapshot.group.currency, { plus: true })}`,
    );
  }
  lines.push('');
  if (financials.suggestions.length === 0) {
    lines.push('Suggested settlements: everyone is settled up.');
  } else {
    lines.push(
      'Suggested settlements (greedy plan, not guaranteed to use the fewest transfers):',
    );
    for (const suggestion of financials.suggestions) {
      lines.push(
        `• ${nameOf(suggestion.fromUserId)} → ${nameOf(suggestion.toUserId)}: ${formatMoney(suggestion.amountMinor, snapshot.group.currency)}`,
      );
    }
  }
  lines.push('');
  lines.push(
    `Generated ${new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(now)}`,
  );

  return lines.join('\n');
}
