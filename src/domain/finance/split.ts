import type { SplitInput } from '../models';
import { MAX_MINOR_AMOUNT, splitMinorByBps } from './money';

export interface MemberOrder {
  userId: string;
  joinSeq: number;
}

export interface AllocatedShare {
  userId: string;
  shareMinor: number;
  percentageBps: number | null;
}

export type SplitOutcome =
  | { ok: true; shares: AllocatedShare[] }
  | { ok: false; error: string };

type IndexedMember = MemberOrder;

function buildMemberIndex(members: MemberOrder[]): Map<string, IndexedMember> {
  const map = new Map<string, IndexedMember>();
  for (const member of members) {
    map.set(member.userId, { ...member });
  }
  return map;
}

function canonicalCompare(a: IndexedMember, b: IndexedMember): number {
  return a.joinSeq - b.joinSeq || a.userId.localeCompare(b.userId);
}

function containsDuplicates(ids: string[]): boolean {
  return new Set(ids).size !== ids.length;
}

export function calculateSplit(
  amountMinor: number,
  input: SplitInput,
  members: MemberOrder[],
): SplitOutcome {
  if (
    !Number.isSafeInteger(amountMinor) ||
    amountMinor <= 0 ||
    amountMinor > MAX_MINOR_AMOUNT
  ) {
    return { ok: false, error: 'Enter a valid expense amount.' };
  }

  const memberIndex = buildMemberIndex(members);

  if (input.method === 'equal') {
    if (input.userIds.length === 0) {
      return { ok: false, error: 'Select at least one participant.' };
    }
    if (containsDuplicates(input.userIds)) {
      return { ok: false, error: 'A participant can only appear once.' };
    }

    const participants: IndexedMember[] = [];
    for (const userId of input.userIds) {
      const member = memberIndex.get(userId);
      if (!member) {
        return {
          ok: false,
          error: 'All participants must be members of this group.',
        };
      }
      participants.push(member);
    }

    participants.sort(canonicalCompare);
    const count = participants.length;
    const base = Math.floor(amountMinor / count);
    const remainder = amountMinor % count;

    if (base === 0) {
      return {
        ok: false,
        error: `This amount is too small to split equally among ${count} people.`,
      };
    }

    const shares = participants.map((member, index) => ({
      userId: member.userId,
      shareMinor: base + (index < remainder ? 1 : 0),
      percentageBps: null,
    }));

    return { ok: true, shares };
  }

  if (input.method === 'exact') {
    if (input.allocations.length === 0) {
      return { ok: false, error: 'Select at least one participant.' };
    }
    if (containsDuplicates(input.allocations.map((a) => a.userId))) {
      return { ok: false, error: 'A participant can only appear once.' };
    }

    let total = 0;
    const entries: Array<{ member: IndexedMember; amountMinor: number }> = [];

    for (const allocation of input.allocations) {
      const member = memberIndex.get(allocation.userId);
      if (!member) {
        return {
          ok: false,
          error: 'All participants must be members of this group.',
        };
      }
      if (
        !Number.isSafeInteger(allocation.amountMinor) ||
        allocation.amountMinor <= 0
      ) {
        return {
          ok: false,
          error: 'Every participant needs a positive exact share.',
        };
      }
      total += allocation.amountMinor;
      if (!Number.isSafeInteger(total)) {
        return { ok: false, error: 'Shares are too large to add safely.' };
      }
      entries.push({ member, amountMinor: allocation.amountMinor });
    }

    if (total !== amountMinor) {
      return {
        ok: false,
        error: 'Exact shares must add up to the total amount.',
      };
    }

    entries.sort((a, b) => canonicalCompare(a.member, b.member));
    return {
      ok: true,
      shares: entries.map((entry) => ({
        userId: entry.member.userId,
        shareMinor: entry.amountMinor,
        percentageBps: null,
      })),
    };
  }

  // Percentage split: basis points, largest remainder method, join order tie-break.
  if (input.allocations.length === 0) {
    return { ok: false, error: 'Select at least one participant.' };
  }
  if (containsDuplicates(input.allocations.map((a) => a.userId))) {
    return { ok: false, error: 'A participant can only appear once.' };
  }

  let bpsTotal = 0;
  const percentageEntries: Array<{
    member: IndexedMember;
    percentageBps: number;
    floor: number;
    remainder: number;
  }> = [];

  for (const allocation of input.allocations) {
    const member = memberIndex.get(allocation.userId);
    if (!member) {
      return {
        ok: false,
        error: 'All participants must be members of this group.',
      };
    }
    if (
      !Number.isInteger(allocation.percentageBps) ||
      allocation.percentageBps <= 0 ||
      allocation.percentageBps > 10_000
    ) {
      return {
        ok: false,
        error: 'Each percentage must be greater than 0% and at most 100%.',
      };
    }
    bpsTotal += allocation.percentageBps;
    const { floor, remainder } = splitMinorByBps(
      amountMinor,
      allocation.percentageBps,
    );
    percentageEntries.push({
      member,
      percentageBps: allocation.percentageBps,
      floor,
      remainder,
    });
  }

  if (bpsTotal !== 10_000) {
    return {
      ok: false,
      error: 'Percentages must add up to exactly 100%.',
    };
  }

  const floorTotal = percentageEntries.reduce(
    (sum, entry) => sum + entry.floor,
    0,
  );
  const leftover = amountMinor - floorTotal;

  const ranked = [...percentageEntries].sort(
    (a, b) =>
      b.remainder - a.remainder || canonicalCompare(a.member, b.member),
  );

  const bonus = new Map<string, number>();
  for (let i = 0; i < leftover; i += 1) {
    const entry = ranked[i % ranked.length];
    bonus.set(entry.member.userId, (bonus.get(entry.member.userId) ?? 0) + 1);
  }

  const shares = ranked
    .map((entry) => ({
      userId: entry.member.userId,
      shareMinor: entry.floor + (bonus.get(entry.member.userId) ?? 0),
      percentageBps: entry.percentageBps,
    }))
    .sort((a, b) => {
      const memberA = memberIndex.get(a.userId);
      const memberB = memberIndex.get(b.userId);
      if (!memberA || !memberB) return 0;
      return canonicalCompare(memberA, memberB);
    });

  if (shares.some((share) => share.shareMinor <= 0)) {
    return {
      ok: false,
      error:
        'This split leaves a participant with a zero share. Increase the amount or adjust the percentages.',
    };
  }

  return { ok: true, shares };
}
