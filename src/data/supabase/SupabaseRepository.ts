import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import {
  CURRENCIES,
  SETTLEMENT_STATUSES,
  SPLIT_METHODS,
  type AuthUser,
  type CreateExpenseInput,
  type CreateSettlementInput,
  type CreatedInvitation,
  type Currency,
  type Expense,
  type ExpenseDraft,
  type ExpenseShare,
  type Group,
  type GroupMember,
  type GroupRole,
  type GroupSnapshot,
  type Invitation,
  type InvitationExpiryDays,
  type Settlement,
  type SettlementAction,
  type SettlementStatus,
  type SignUpResult,
  type SplitInput,
  type SplitMethod,
} from '../../domain/models';
import type { SignUpInput, SplitlyRepository } from '../contracts';
import { AppError, INVITE_INVALID_MESSAGE } from '../errors';
import { mapAuthError, mapPostgrestError, type PostgrestErrorLike } from './errors';
import type {
  CreatedInvitationRow,
  ExpenseRow,
  ExpenseShareRow,
  GroupMemberRow,
  GroupRow,
  InvitationRow,
  ProfileRow,
  SettlementRow,
} from './rows';

function assertOk(error: PostgrestErrorLike | null, fallback?: string): void {
  if (error) throw mapPostgrestError(error, fallback);
}

function toSafeInt(value: number | string, field: string): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(numeric)) {
    throw new AppError('UNKNOWN', `Unexpected numeric value for ${field}.`);
  }
  return numeric;
}

function parseCurrency(value: string): Currency {
  if ((CURRENCIES as readonly string[]).includes(value)) return value as Currency;
  throw new AppError('UNKNOWN', 'Unsupported currency on this group.');
}

function parseRole(value: string): GroupRole {
  return value === 'owner' ? 'owner' : 'member';
}

function parseSplitMethod(value: string): SplitMethod {
  if ((SPLIT_METHODS as readonly string[]).includes(value)) return value as SplitMethod;
  throw new AppError('UNKNOWN', 'Unsupported split method on this expense.');
}

function parseSettlementStatus(value: string): SettlementStatus {
  if ((SETTLEMENT_STATUSES as readonly string[]).includes(value)) {
    return value as SettlementStatus;
  }
  throw new AppError('UNKNOWN', 'Unsupported settlement status.');
}

function mapGroupRow(row: GroupRow): Group {
  return {
    id: row.id,
    name: row.name,
    currency: parseCurrency(row.currency),
    ownerId: row.owner_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapInvitationRow(row: InvitationRow): Invitation {
  return {
    id: row.id,
    groupId: row.group_id,
    createdBy: row.created_by,
    expiresAt: row.expires_at,
    maxUses: row.max_uses,
    useCount: row.use_count,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
  };
}

function mapSettlementRow(row: SettlementRow): Settlement {
  return {
    id: row.id,
    groupId: row.group_id,
    fromUserId: row.from_user_id,
    toUserId: row.to_user_id,
    amountMinor: toSafeInt(row.amount_minor, 'settlement amount'),
    status: parseSettlementStatus(row.status),
    createdBy: row.created_by,
    resolvedBy: row.resolved_by,
    resolvedAt: row.resolved_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapExpenseRow(row: ExpenseRow, shares: ExpenseShare[]): Expense {
  return {
    id: row.id,
    groupId: row.group_id,
    description: row.description,
    amountMinor: toSafeInt(row.amount_minor, 'expense amount'),
    expenseDate: row.expense_date,
    payerId: row.payer_id,
    splitMethod: parseSplitMethod(row.split_method),
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    deletedBy: row.deleted_by,
    version: row.version,
    shares,
  };
}

function serializeParticipants(
  split: SplitInput,
): Array<Record<string, string | number>> {
  switch (split.method) {
    case 'equal':
      return split.userIds.map((userId) => ({ user_id: userId }));
    case 'exact':
      return split.allocations.map((allocation) => ({
        user_id: allocation.userId,
        amount_minor: allocation.amountMinor,
      }));
    case 'percentage':
      return split.allocations.map((allocation) => ({
        user_id: allocation.userId,
        percentage_bps: allocation.percentageBps,
      }));
  }
}

function authUserFromUser(user: User): AuthUser {
  const metadata = user.user_metadata as Record<string, unknown> | undefined;
  const rawName = metadata?.display_name;
  const email = user.email ?? '';
  const displayName =
    typeof rawName === 'string' && rawName.trim().length > 0
      ? rawName.trim()
      : email.split('@')[0] || 'Member';
  return { id: user.id, email, displayName };
}

function isUuidLike(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export class SupabaseRepository implements SplitlyRepository {
  private readonly client: SupabaseClient;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Auth + profile
  // ---------------------------------------------------------------------------

  async getCurrentUser(): Promise<AuthUser | null> {
    try {
      const { data, error } = await this.client.auth.getSession();
      if (error) throw mapAuthError(error);
      const user = data.session?.user;
      return user ? authUserFromUser(user) : null;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw mapAuthError(error as { message?: string });
    }
  }

  async signIn(email: string, password: string): Promise<AuthUser> {
    const { data, error } = await this.client.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error || !data.user) {
      throw mapAuthError(error, 'Incorrect email or password.');
    }
    return authUserFromUser(data.user);
  }

  async signUp(input: SignUpInput): Promise<SignUpResult> {
    const { data, error } = await this.client.auth.signUp({
      email: input.email.trim().toLowerCase(),
      password: input.password,
      options: {
        data: { display_name: input.displayName.trim() },
        emailRedirectTo: input.emailRedirectTo,
      },
    });
    if (error) throw mapAuthError(error);
    return { requiresEmailConfirmation: !data.session };
  }

  async signOut(): Promise<void> {
    try {
      await this.client.auth.signOut();
    } catch {
      // Even if the network call fails, the local session must not linger.
      await this.client.auth.signOut({ scope: 'local' }).catch(() => undefined);
    }
  }

  async requestPasswordReset(email: string): Promise<void> {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const { error } = await this.client.auth.resetPasswordForEmail(
      email.trim().toLowerCase(),
      { redirectTo: `${origin}/reset-password` },
    );
    if (error) throw mapAuthError(error);
  }

  async updatePassword(newPassword: string): Promise<void> {
    const { error } = await this.client.auth.updateUser({ password: newPassword });
    if (error) throw mapAuthError(error);
  }

  async updateDisplayName(displayName: string): Promise<void> {
    const { data, error: userError } = await this.client.auth.getUser();
    if (userError || !data.user) {
      throw mapAuthError(userError, 'Please sign in to continue.');
    }
    const { error } = await this.client
      .from('profiles')
      .update({ display_name: displayName.trim() })
      .eq('id', data.user.id);
    assertOk(error, 'Could not update your display name.');
    const { error: metadataError } = await this.client.auth.updateUser({
      data: { display_name: displayName.trim() },
    });
    if (metadataError) throw mapAuthError(metadataError);
  }

  onAuthStateChange(handler: () => void): () => void {
    const { data } = this.client.auth.onAuthStateChange(() => {
      // Defer so handlers never call back into Supabase synchronously inside the callback.
      window.setTimeout(handler, 0);
    });
    return () => data.subscription.unsubscribe();
  }

  // ---------------------------------------------------------------------------
  // Reads
  // ---------------------------------------------------------------------------

  async listGroupSnapshots(): Promise<GroupSnapshot[]> {
    const groupsResult = await this.client
      .from('groups')
      .select('*')
      .order('created_at', { ascending: true })
      .overrideTypes<GroupRow[], { merge: false }>();
    assertOk(groupsResult.error, 'Could not load your groups.');
    const groups = groupsResult.data ?? [];
    if (groups.length === 0) return [];
    return this.loadSnapshots(groups);
  }

  async getGroupSnapshot(groupId: string): Promise<GroupSnapshot> {
    if (!isUuidLike(groupId)) {
      throw new AppError('NOT_FOUND', 'Group not found, or you no longer have access.');
    }
    const groupResult = await this.client
      .from('groups')
      .select('*')
      .eq('id', groupId)
      .limit(1)
      .overrideTypes<GroupRow[], { merge: false }>();
    const groupRow = groupResult.data?.[0];
    if (groupResult.error || !groupRow) {
      throw new AppError('NOT_FOUND', 'Group not found, or you no longer have access.', {
        cause: groupResult.error,
      });
    }
    const snapshots = await this.loadSnapshots([groupRow]);
    const snapshot = snapshots[0];
    if (!snapshot) {
      throw new AppError('NOT_FOUND', 'Group not found, or you no longer have access.');
    }
    return snapshot;
  }

  private async loadSnapshots(groups: GroupRow[]): Promise<GroupSnapshot[]> {
    const groupIds = groups.map((group) => group.id);

    const [membersResult, expensesResult, settlementsResult] = await Promise.all([
      this.client
        .from('group_members')
        .select('group_id, user_id, role, join_seq, joined_at')
        .in('group_id', groupIds)
        .order('join_seq', { ascending: true })
        .overrideTypes<GroupMemberRow[], { merge: false }>(),
      this.client
        .from('expenses')
        .select(
          'id, group_id, description, amount_minor, expense_date, payer_id, split_method, created_by, created_at, updated_at, deleted_at, deleted_by, version',
        )
        .in('group_id', groupIds)
        .is('deleted_at', null)
        .order('expense_date', { ascending: false })
        .order('created_at', { ascending: false })
        .overrideTypes<ExpenseRow[], { merge: false }>(),
      this.client
        .from('settlements')
        .select(
          'id, group_id, from_user_id, to_user_id, amount_minor, status, created_by, resolved_by, resolved_at, created_at, updated_at',
        )
        .in('group_id', groupIds)
        .order('created_at', { ascending: false })
        .overrideTypes<SettlementRow[], { merge: false }>(),
    ]);

    assertOk(membersResult.error, 'Could not load group members.');
    assertOk(expensesResult.error, 'Could not load expenses.');
    assertOk(settlementsResult.error, 'Could not load settlements.');

    const memberRows = membersResult.data ?? [];
    const expenseRows = expensesResult.data ?? [];
    const settlementRows = settlementsResult.data ?? [];

    const profileIds = [...new Set(memberRows.map((member) => member.user_id))];
    const profileNames = new Map<string, string>();
    if (profileIds.length > 0) {
      const profilesResult = await this.client
        .from('profiles')
        .select('id, display_name')
        .in('id', profileIds)
        .overrideTypes<ProfileRow[], { merge: false }>();
      assertOk(profilesResult.error, 'Could not load member profiles.');
      for (const profile of profilesResult.data ?? []) {
        profileNames.set(profile.id, profile.display_name);
      }
    }

    const expenseIds = expenseRows.map((expense) => expense.id);
    const sharesByExpense = new Map<string, ExpenseShare[]>();
    if (expenseIds.length > 0) {
      const sharesResult = await this.client
        .from('expense_shares')
        .select('expense_id, user_id, share_minor, percentage_bps')
        .in('expense_id', expenseIds)
        .overrideTypes<ExpenseShareRow[], { merge: false }>();
      assertOk(sharesResult.error, 'Could not load expense shares.');
      for (const share of sharesResult.data ?? []) {
        const list = sharesByExpense.get(share.expense_id) ?? [];
        list.push({
          userId: share.user_id,
          shareMinor: toSafeInt(share.share_minor, 'share amount'),
          percentageBps: share.percentage_bps,
        });
        sharesByExpense.set(share.expense_id, list);
      }
    }

    return groups.map((groupRow) => {
      const members: GroupMember[] = memberRows
        .filter((member) => member.group_id === groupRow.id)
        .map((member) => ({
          groupId: member.group_id,
          userId: member.user_id,
          role: parseRole(member.role),
          joinSeq: member.join_seq,
          joinedAt: member.joined_at,
          displayName: profileNames.get(member.user_id) ?? 'Unknown member',
        }))
        .sort((a, b) => a.joinSeq - b.joinSeq);

      const expenses: Expense[] = expenseRows
        .filter((expense) => expense.group_id === groupRow.id)
        .map((expense) =>
          mapExpenseRow(expense, sharesByExpense.get(expense.id) ?? []),
        );

      const settlements: Settlement[] = settlementRows
        .filter((settlement) => settlement.group_id === groupRow.id)
        .map(mapSettlementRow);

      return {
        group: mapGroupRow(groupRow),
        members,
        expenses,
        settlements,
      };
    });
  }

  // ---------------------------------------------------------------------------
  // Groups + invitations
  // ---------------------------------------------------------------------------

  async createGroup(input: { name: string; currency: Currency }): Promise<Group> {
    const result = await this.client.rpc('create_group', {
      p_name: input.name.trim(),
      p_currency: input.currency,
    });
    assertOk(result.error, 'Could not create the group.');
    const groupId = result.data;
    if (typeof groupId !== 'string') {
      throw new AppError('UNKNOWN', 'The server did not return the new group.');
    }
    const groupResult = await this.client
      .from('groups')
      .select('*')
      .eq('id', groupId)
      .limit(1)
      .overrideTypes<GroupRow[], { merge: false }>();
    assertOk(groupResult.error, 'Could not load the new group.');
    const groupRow = groupResult.data?.[0];
    if (!groupRow) {
      throw new AppError('UNKNOWN', 'The group was created but could not be loaded.');
    }
    return mapGroupRow(groupRow);
  }

  async renameGroup(groupId: string, name: string): Promise<void> {
    const result = await this.client.rpc('rename_group', {
      p_group_id: groupId,
      p_name: name.trim(),
    });
    assertOk(result.error, 'Could not rename the group.');
  }

  async createInvitation(
    groupId: string,
    expiresInDays: InvitationExpiryDays,
  ): Promise<CreatedInvitation> {
    const result = await this.client.rpc('create_invitation', {
      p_group_id: groupId,
      p_expires_in_days: expiresInDays,
    });
    assertOk(result.error, 'Could not create an invitation.');
    const raw = result.data as CreatedInvitationRow[] | CreatedInvitationRow | null;
    const row = Array.isArray(raw) ? raw[0] : raw;
    if (!row || typeof row.token !== 'string') {
      throw new AppError('UNKNOWN', 'The server did not return the invitation link.');
    }
    return { invitation: mapInvitationRow(row), token: row.token };
  }

  async listInvitations(groupId: string): Promise<Invitation[]> {
    const result = await this.client
      .from('invitations')
      .select(
        'id, group_id, created_by, expires_at, max_uses, use_count, revoked_at, created_at',
      )
      .eq('group_id', groupId)
      .order('created_at', { ascending: false })
      .overrideTypes<InvitationRow[], { merge: false }>();
    assertOk(result.error, 'Could not load invitations.');
    return (result.data ?? []).map(mapInvitationRow);
  }

  async revokeInvitation(invitationId: string): Promise<void> {
    const result = await this.client.rpc('revoke_invitation', {
      p_invitation_id: invitationId,
    });
    assertOk(result.error, 'Could not revoke the invitation.');
  }

  async joinGroupByInvite(token: string): Promise<string> {
    const result = await this.client.rpc('join_group_by_invite', {
      p_token: token.trim(),
    });
    if (result.error) {
      const mapped = mapPostgrestError(result.error);
      if (mapped.code === 'NETWORK') throw mapped;
      throw new AppError('INVITE_INVALID', INVITE_INVALID_MESSAGE, {
        cause: result.error,
      });
    }
    if (typeof result.data !== 'string') {
      throw new AppError('UNKNOWN', 'The server did not return the joined group.');
    }
    return result.data;
  }

  // ---------------------------------------------------------------------------
  // Expenses
  // ---------------------------------------------------------------------------

  async createExpense(input: CreateExpenseInput): Promise<string> {
    const result = await this.client.rpc('create_expense', {
      p_group_id: input.groupId,
      p_description: input.description.trim(),
      p_amount_minor: input.amountMinor,
      p_expense_date: input.expenseDate,
      p_payer_id: input.payerId,
      p_split_method: input.split.method,
      p_participants: serializeParticipants(input.split),
      p_client_request_id: input.clientRequestId ?? null,
    });
    assertOk(result.error, 'Could not save the expense.');
    if (typeof result.data !== 'string') {
      throw new AppError('UNKNOWN', 'The server did not return the new expense.');
    }
    return result.data;
  }

  async updateExpense(
    expenseId: string,
    expectedVersion: number,
    draft: ExpenseDraft,
  ): Promise<number> {
    const result = await this.client.rpc('update_expense', {
      p_expense_id: expenseId,
      p_expected_version: expectedVersion,
      p_description: draft.description.trim(),
      p_amount_minor: draft.amountMinor,
      p_expense_date: draft.expenseDate,
      p_payer_id: draft.payerId,
      p_split_method: draft.split.method,
      p_participants: serializeParticipants(draft.split),
    });
    assertOk(result.error, 'Could not update the expense.');
    if (typeof result.data !== 'number') {
      throw new AppError('UNKNOWN', 'The server did not return the updated version.');
    }
    return result.data;
  }

  async deleteExpense(expenseId: string, expectedVersion: number): Promise<number> {
    const result = await this.client.rpc('delete_expense', {
      p_expense_id: expenseId,
      p_expected_version: expectedVersion,
    });
    assertOk(result.error, 'Could not delete the expense.');
    if (typeof result.data !== 'number') {
      throw new AppError('UNKNOWN', 'The server did not return the updated version.');
    }
    return result.data;
  }

  // ---------------------------------------------------------------------------
  // Settlements
  // ---------------------------------------------------------------------------

  async recordSettlement(input: CreateSettlementInput): Promise<string> {
    const result = await this.client.rpc('create_settlement', {
      p_group_id: input.groupId,
      p_from_user_id: input.fromUserId,
      p_to_user_id: input.toUserId,
      p_amount_minor: input.amountMinor,
      p_client_request_id: input.clientRequestId ?? null,
    });
    assertOk(result.error, 'Could not record the settlement.');
    if (typeof result.data !== 'string') {
      throw new AppError('UNKNOWN', 'The server did not return the new settlement.');
    }
    return result.data;
  }

  async resolveSettlement(
    settlementId: string,
    action: SettlementAction,
  ): Promise<SettlementStatus> {
    const result = await this.client.rpc('resolve_settlement', {
      p_settlement_id: settlementId,
      p_action: action,
    });
    assertOk(result.error, 'Could not update the settlement.');
    if (typeof result.data !== 'string') {
      throw new AppError('UNKNOWN', 'The server did not return the settlement status.');
    }
    return parseSettlementStatus(result.data);
  }

  // ---------------------------------------------------------------------------
  // Realtime invalidation signals
  // ---------------------------------------------------------------------------

  subscribeToGroupInvalidations(
    groupIds: string[],
    handler: (groupId: string) => void,
  ): () => void {
    if (typeof window === 'undefined') return () => undefined;
    const unique = [...new Set(groupIds)];
    const channels = unique.map((groupId) => {
      const channel = this.client.channel(`group:${groupId}`, {
        config: { private: true, broadcast: { self: false } },
      });
      channel.on('broadcast', { event: 'invalidation' }, () => {
        // The payload is intentionally ignored; it is only a hint to refetch.
        handler(groupId);
      });
      channel.subscribe();
      return channel;
    });

    return () => {
      for (const channel of channels) {
        void this.client.removeChannel(channel);
      }
    };
  }
}
