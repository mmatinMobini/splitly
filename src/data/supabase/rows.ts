/**
 * Hand-written row shapes for the Supabase adapter.
 * `npm run db:types` regenerates official types from a linked project, but these
 * narrow interfaces keep the adapter strictly typed without committing generated
 * files for a database this repository cannot reach from CI.
 */

export interface ProfileRow {
  id: string;
  display_name: string;
}

export interface GroupRow {
  id: string;
  name: string;
  currency: string;
  owner_id: string;
  created_at: string;
  updated_at: string;
}

export interface GroupMemberRow {
  group_id: string;
  user_id: string;
  role: string;
  join_seq: number;
  joined_at: string;
}

export interface ExpenseRow {
  id: string;
  group_id: string;
  description: string;
  amount_minor: number | string;
  expense_date: string;
  payer_id: string;
  split_method: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  deleted_by: string | null;
  version: number;
}

export interface ExpenseShareRow {
  expense_id: string;
  user_id: string;
  share_minor: number | string;
  percentage_bps: number | null;
}

export interface SettlementRow {
  id: string;
  group_id: string;
  from_user_id: string;
  to_user_id: string;
  amount_minor: number | string;
  status: string;
  created_by: string;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface InvitationRow {
  id: string;
  group_id: string;
  created_by: string;
  expires_at: string;
  max_uses: number;
  use_count: number;
  revoked_at: string | null;
  created_at: string;
}

export interface CreatedInvitationRow extends InvitationRow {
  token: string;
}
