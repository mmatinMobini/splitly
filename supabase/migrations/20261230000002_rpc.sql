-- ============================================================================
-- Splitly — canonical split engine, transactional RPCs and table privileges
-- ============================================================================
-- Every client write goes through one of the SECURITY DEFINER functions below,
-- so multi-row invariants (expense + shares, invite use + membership, ...) are
-- atomic and the database stays the source of truth for financial data.
--
-- Error contract (mapped in src/data/supabase/errors.ts):
--   PT422 -> VALIDATION   PT409 -> CONFLICT
--   PT404 -> NOT_FOUND    PT403 -> FORBIDDEN
--
-- The TypeScript financial engine (src/domain/finance) and this SQL engine
-- implement the same deterministic rules:
--   * equal: floor(amount / n), earliest join_seq receive the remainder.
--   * exact: ordered minor units that must sum to the total.
--   * percentage: basis points summing to 10,000, largest-remainder method,
--     ties broken by join_seq then user id.
-- Every resulting share must be a positive integer; shares always sum to total.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Session helper
-- ---------------------------------------------------------------------------

create or replace function private.require_uid()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception using errcode = 'PT403', message = 'Please sign in to continue.';
  end if;
  return v_uid;
end;
$$;

-- ---------------------------------------------------------------------------
-- Canonical split engine
-- ---------------------------------------------------------------------------
-- p_participants is a JSON array produced by serializeParticipants() in
-- src/data/supabase/SupabaseRepository.ts:
--   equal:      [{"user_id": "<uuid>"}, ...]
--   exact:      [{"user_id": "<uuid>", "amount_minor": 1234}, ...]
--   percentage: [{"user_id": "<uuid>", "percentage_bps": 3333}, ...]

create or replace function private.canonical_shares(
  p_group_id uuid,
  p_amount_minor bigint,
  p_split_method text,
  p_participants jsonb
)
returns table (user_id uuid, share_minor bigint, percentage_bps integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_base bigint;
  v_remainder bigint;
  v_bps_total bigint;
  v_uid uuid;
  v_share bigint;
  v_bps integer;
  v_rows integer := 0;
begin
  if p_amount_minor is null or p_amount_minor <= 0 or p_amount_minor > 10000000000 then
    raise exception using errcode = 'PT422', message = 'Enter a valid expense amount.';
  end if;

  if p_split_method is null or p_split_method not in ('equal', 'exact', 'percentage') then
    raise exception using errcode = 'PT422', message = 'Choose a valid split method.';
  end if;

  if p_participants is null or jsonb_typeof(p_participants) <> 'array' then
    raise exception using errcode = 'PT422', message = 'Select at least one participant.';
  end if;

  v_count := jsonb_array_length(p_participants);
  if v_count = 0 then
    raise exception using errcode = 'PT422', message = 'Select at least one participant.';
  end if;

  -- Every entry must be an object carrying a well-formed user id.
  if exists (
    select 1
    from jsonb_array_elements(p_participants) as p
    where jsonb_typeof(p) <> 'object'
       or (p ->> 'user_id') is null
       or (p ->> 'user_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ) then
    raise exception using errcode = 'PT422', message = 'All participants must be members of this group.';
  end if;

  if (
    select count(distinct (p ->> 'user_id')::uuid)
    from jsonb_array_elements(p_participants) as p
  ) <> v_count then
    raise exception using errcode = 'PT422', message = 'A participant can only appear once.';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_participants) as p
    where not exists (
      select 1
      from public.group_members as gm
      where gm.group_id = p_group_id
        and gm.user_id = (p ->> 'user_id')::uuid
    )
  ) then
    raise exception using errcode = 'PT422', message = 'All participants must be members of this group.';
  end if;

  -- -------------------------------------------------------------------------
  -- Equal split
  -- -------------------------------------------------------------------------
  if p_split_method = 'equal' then
    v_base := p_amount_minor / v_count;
    v_remainder := p_amount_minor % v_count;

    if v_base = 0 then
      raise exception using errcode = 'PT422',
        message = format('This amount is too small to split equally among %s people.', v_count);
    end if;

    return query
      with ordered as (
        select
          (p ->> 'user_id')::uuid as participant_id,
          gm.join_seq
        from jsonb_array_elements(p_participants) as p
        join public.group_members as gm
          on gm.group_id = p_group_id
         and gm.user_id = (p ->> 'user_id')::uuid
      ),
      ranked as (
        select
          o.participant_id,
          row_number() over (order by o.join_seq asc, o.participant_id::text asc) as rn
        from ordered as o
      )
      select
        r.participant_id,
        v_base + case when r.rn <= v_remainder then 1 else 0 end,
        null::integer
      from ranked as r
      order by r.rn;
    return;
  end if;

  -- -------------------------------------------------------------------------
  -- Exact split
  -- -------------------------------------------------------------------------
  if p_split_method = 'exact' then
    if exists (
      select 1
      from jsonb_array_elements(p_participants) as p
      where jsonb_typeof(p -> 'amount_minor') <> 'number'
         or (p ->> 'amount_minor') !~ '^[0-9]+$'
         or (case when (p ->> 'amount_minor') ~ '^[0-9]+$'
                  then (p ->> 'amount_minor')::numeric else 0 end) <= 0
         or (case when (p ->> 'amount_minor') ~ '^[0-9]+$'
                  then (p ->> 'amount_minor')::numeric else 0 end) > 10000000000
    ) then
      raise exception using errcode = 'PT422', message = 'Every participant needs a positive exact share.';
    end if;

    if (
      select coalesce(sum((p ->> 'amount_minor')::bigint), 0)
      from jsonb_array_elements(p_participants) as p
    ) <> p_amount_minor then
      raise exception using errcode = 'PT422', message = 'Exact shares must add up to the total amount.';
    end if;

    return query
      select
        (p ->> 'user_id')::uuid,
        (p ->> 'amount_minor')::bigint,
        null::integer
      from jsonb_array_elements(p_participants) as p
      join public.group_members as gm
        on gm.group_id = p_group_id
       and gm.user_id = (p ->> 'user_id')::uuid
      order by gm.join_seq asc, gm.user_id::text asc;
    return;
  end if;

  -- -------------------------------------------------------------------------
  -- Percentage split (basis points, largest remainder, join_seq tie-break)
  -- -------------------------------------------------------------------------
  if exists (
    select 1
    from jsonb_array_elements(p_participants) as p
    where jsonb_typeof(p -> 'percentage_bps') <> 'number'
       or (p ->> 'percentage_bps') !~ '^[0-9]+$'
       or (case when (p ->> 'percentage_bps') ~ '^[0-9]+$'
                then (p ->> 'percentage_bps')::numeric else 0 end) <= 0
       or (case when (p ->> 'percentage_bps') ~ '^[0-9]+$'
                then (p ->> 'percentage_bps')::numeric else 0 end) > 10000
  ) then
    raise exception using errcode = 'PT422', message = 'Each percentage must be greater than 0% and at most 100%.';
  end if;

  select coalesce(sum((p ->> 'percentage_bps')::integer), 0)
  into v_bps_total
  from jsonb_array_elements(p_participants) as p;

  if v_bps_total <> 10000 then
    raise exception using errcode = 'PT422', message = 'Percentages must add up to exactly 100%.';
  end if;

  for v_uid, v_share, v_bps in
    with entries as (
      select
        gm.user_id as participant_id,
        gm.join_seq,
        (p ->> 'percentage_bps')::integer as bps,
        (p_amount_minor * (p ->> 'percentage_bps')::integer) / 10000 as floor_share,
        (p_amount_minor * (p ->> 'percentage_bps')::integer) % 10000 as remainder
      from jsonb_array_elements(p_participants) as p
      join public.group_members as gm
        on gm.group_id = p_group_id
       and gm.user_id = (p ->> 'user_id')::uuid
    ),
    totals as (
      select coalesce(sum(floor_share), 0) as floor_total from entries
    ),
    ranked as (
      select
        e.participant_id,
        e.join_seq,
        e.bps,
        e.floor_share,
        row_number() over (
          order by e.remainder desc, e.join_seq asc, e.participant_id::text asc
        ) as rn,
        (p_amount_minor - t.floor_total) as leftover
      from entries as e
      cross join totals as t
    )
    select
      r.participant_id,
      r.floor_share + case when r.rn <= r.leftover then 1 else 0 end,
      r.bps
    from ranked as r
    order by r.join_seq asc
  loop
    if v_share <= 0 then
      raise exception using errcode = 'PT422',
        message = 'This split leaves a participant with a zero share. Increase the amount or adjust the percentages.';
    end if;
    user_id := v_uid;
    share_minor := v_share;
    percentage_bps := v_bps;
    return next;
    v_rows := v_rows + 1;
  end loop;

  if v_rows = 0 then
    raise exception using errcode = 'PT422', message = 'Select at least one participant.';
  end if;
  return;
end;
$$;

-- Shared validation for create_expense / update_expense. Returns the cleaned
-- description and fully evaluates the split (including the zero-share rule)
-- before any row is written.
create or replace function private.validate_expense_draft(
  p_group_id uuid,
  p_description text,
  p_amount_minor bigint,
  p_expense_date date,
  p_payer_id uuid,
  p_split_method text,
  p_participants jsonb
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_description text := btrim(coalesce(p_description, ''));
begin
  if char_length(v_description) < 1 or char_length(v_description) > 120 then
    raise exception using errcode = 'PT422', message = 'Description must be 1–120 characters.';
  end if;
  if p_amount_minor is null or p_amount_minor <= 0 or p_amount_minor > 10000000000 then
    raise exception using errcode = 'PT422', message = 'Enter a valid expense amount.';
  end if;
  if p_expense_date is null then
    raise exception using errcode = 'PT422', message = 'Enter a valid expense date.';
  end if;
  if p_payer_id is null or not exists (
    select 1
    from public.group_members as gm
    where gm.group_id = p_group_id
      and gm.user_id = p_payer_id
  ) then
    raise exception using errcode = 'PT422', message = 'The payer must be a member of this group.';
  end if;

  perform 1
  from private.canonical_shares(
    p_group_id, p_amount_minor, p_split_method, p_participants
  );

  return v_description;
end;
$$;

-- ---------------------------------------------------------------------------
-- Groups
-- ---------------------------------------------------------------------------

create or replace function public.create_group(p_name text, p_currency text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_profile_name text;
  v_group_id uuid;
begin
  if char_length(v_name) < 1 or char_length(v_name) > 60 then
    raise exception using errcode = 'PT422', message = 'Group name must be 1–60 characters.';
  end if;
  if p_currency is null or p_currency not in ('TOMAN', 'USD', 'EUR') then
    raise exception using errcode = 'PT422', message = 'Choose a supported currency.';
  end if;

  -- The auth trigger normally creates the profile; self-heal if the user was
  -- created before this migration ran.
  select coalesce(
           nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''),
           nullif(btrim(split_part(coalesce(u.email, ''), '@', 1)), ''),
           'Member'
         )
  into v_profile_name
  from auth.users as u
  where u.id = v_uid;

  insert into public.profiles (id, display_name)
  values (v_uid, left(coalesce(v_profile_name, 'Member'), 50))
  on conflict (id) do nothing;

  insert into public.groups (name, currency, owner_id)
  values (v_name, p_currency, v_uid)
  returning id into v_group_id;

  insert into public.group_members (group_id, user_id, role, join_seq)
  values (v_group_id, v_uid, 'owner', 1);

  return v_group_id;
end;
$$;

create or replace function public.rename_group(p_group_id uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_role text;
begin
  if char_length(v_name) < 1 or char_length(v_name) > 60 then
    raise exception using errcode = 'PT422', message = 'Group name must be 1–60 characters.';
  end if;

  select gm.role into v_role
  from public.group_members as gm
  where gm.group_id = p_group_id
    and gm.user_id = v_uid;

  if v_role is null then
    raise exception using errcode = 'PT404', message = 'Group not found.';
  end if;
  if v_role <> 'owner' then
    raise exception using errcode = 'PT403', message = 'Only the group owner can rename this group.';
  end if;

  update public.groups
  set name = v_name
  where id = p_group_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Invitations
-- ---------------------------------------------------------------------------

create or replace function public.create_invitation(
  p_group_id uuid,
  p_expires_in_days integer
)
returns table (
  id uuid,
  group_id uuid,
  created_by uuid,
  expires_at timestamptz,
  max_uses integer,
  use_count integer,
  revoked_at timestamptz,
  created_at timestamptz,
  token text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_role text;
  v_token text;
  v_row public.invitations%rowtype;
begin
  select gm.role into v_role
  from public.group_members as gm
  where gm.group_id = p_group_id
    and gm.user_id = v_uid;

  if v_role is null then
    raise exception using errcode = 'PT403', message = 'Only group members can create invitations.';
  end if;

  if p_expires_in_days is null or p_expires_in_days not in (1, 7, 30) then
    raise exception using errcode = 'PT422', message = 'Invitation expiry must be 1, 7, or 30 days.';
  end if;

  -- 244 bits of randomness from two UUIDv4 values, hex encoded. Only the
  -- SHA-256 hash is persisted; the raw token is returned exactly once.
  v_token := replace(gen_random_uuid()::text, '-', '')
          || replace(gen_random_uuid()::text, '-', '');

  insert into public.invitations (
    group_id, created_by, token_hash, expires_at, max_uses, use_count
  )
  values (
    p_group_id,
    v_uid,
    sha256(convert_to(v_token, 'UTF8')),
    now() + make_interval(days => p_expires_in_days),
    1,
    0
  )
  returning * into v_row;

  return query
  select
    v_row.id,
    v_row.group_id,
    v_row.created_by,
    v_row.expires_at,
    v_row.max_uses,
    v_row.use_count,
    v_row.revoked_at,
    v_row.created_at,
    v_token;
end;
$$;

create or replace function public.revoke_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_invitation public.invitations%rowtype;
  v_role text;
begin
  select * into v_invitation
  from public.invitations as i
  where i.id = p_invitation_id
  for update;

  if not found then
    raise exception using errcode = 'PT404', message = 'Invitation not found.';
  end if;

  select gm.role into v_role
  from public.group_members as gm
  where gm.group_id = v_invitation.group_id
    and gm.user_id = v_uid;

  if v_role is null then
    raise exception using errcode = 'PT404', message = 'Invitation not found.';
  end if;

  if v_invitation.created_by <> v_uid and v_role <> 'owner' then
    raise exception using errcode = 'PT403',
      message = 'Only the invitation creator or group owner can revoke it.';
  end if;

  if v_invitation.revoked_at is null then
    update public.invitations
    set revoked_at = now()
    where id = p_invitation_id;
  end if;
end;
$$;

create or replace function public.join_group_by_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_cleaned text := btrim(coalesce(p_token, ''));
  v_invitation public.invitations%rowtype;
  v_group_id uuid;
  v_next_seq integer;
  v_existing uuid;
  c_invalid constant text :=
    'This invitation is invalid or is no longer available. Ask a group member for a new link.';
begin
  if v_cleaned = '' then
    raise exception using errcode = 'PT422', message = c_invalid;
  end if;

  select * into v_invitation
  from public.invitations as i
  where i.token_hash = sha256(convert_to(v_cleaned, 'UTF8'))
  for update;

  if not found then
    raise exception using errcode = 'PT422', message = c_invalid;
  end if;

  if v_invitation.revoked_at is not null
     or v_invitation.expires_at <= now()
     or v_invitation.use_count >= v_invitation.max_uses then
    raise exception using errcode = 'PT422', message = c_invalid;
  end if;

  -- Serialize joins per group so join_seq stays gap-free and unique even when
  -- several different invitation links are redeemed at the same moment.
  select g.id into v_group_id
  from public.groups as g
  where g.id = v_invitation.group_id
  for update;

  if v_group_id is null then
    raise exception using errcode = 'PT422', message = c_invalid;
  end if;

  -- Existing members opening a valid link are returned to the group without
  -- consuming the single use.
  select gm.user_id into v_existing
  from public.group_members as gm
  where gm.group_id = v_group_id
    and gm.user_id = v_uid;

  if v_existing is not null then
    return v_group_id;
  end if;

  select coalesce(max(gm.join_seq), 0) + 1
  into v_next_seq
  from public.group_members as gm
  where gm.group_id = v_group_id;

  insert into public.group_members (group_id, user_id, role, join_seq)
  values (v_group_id, v_uid, 'member', v_next_seq);

  update public.invitations
  set use_count = use_count + 1
  where id = v_invitation.id;

  return v_group_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Expenses
-- ---------------------------------------------------------------------------

create or replace function public.create_expense(
  p_group_id uuid,
  p_description text,
  p_amount_minor bigint,
  p_expense_date date,
  p_payer_id uuid,
  p_split_method text,
  p_participants jsonb,
  p_client_request_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_role text;
  v_existing public.expenses%rowtype;
  v_description text;
  v_id uuid;
begin
  select gm.role into v_role
  from public.group_members as gm
  where gm.group_id = p_group_id
    and gm.user_id = v_uid;

  if v_role is null then
    raise exception using errcode = 'PT403', message = 'Only group members can add expenses.';
  end if;

  if p_client_request_id is not null then
    select * into v_existing
    from public.expenses as e
    where e.created_by = v_uid
      and e.client_request_id = p_client_request_id;
    if found then
      return v_existing.id;
    end if;
  end if;

  v_description := private.validate_expense_draft(
    p_group_id, p_description, p_amount_minor, p_expense_date,
    p_payer_id, p_split_method, p_participants
  );

  insert into public.expenses (
    group_id, description, amount_minor, expense_date, payer_id,
    split_method, created_by, client_request_id
  )
  values (
    p_group_id, v_description, p_amount_minor, p_expense_date, p_payer_id,
    p_split_method, v_uid, p_client_request_id
  )
  on conflict (created_by, client_request_id) do nothing
  returning id into v_id;

  -- Lost an idempotency race with an identical request: return the winner.
  if v_id is null then
    select * into v_existing
    from public.expenses as e
    where e.created_by = v_uid
      and e.client_request_id = p_client_request_id;
    if found then
      return v_existing.id;
    end if;
    raise exception using errcode = 'PT409',
      message = 'This request conflicted with another request. Reload and try again.';
  end if;

  insert into public.expense_shares (expense_id, user_id, share_minor, percentage_bps)
  select v_id, s.user_id, s.share_minor, s.percentage_bps
  from private.canonical_shares(
    p_group_id, p_amount_minor, p_split_method, p_participants
  ) as s;

  return v_id;
end;
$$;

create or replace function public.update_expense(
  p_expense_id uuid,
  p_expected_version integer,
  p_description text,
  p_amount_minor bigint,
  p_expense_date date,
  p_payer_id uuid,
  p_split_method text,
  p_participants jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_expense public.expenses%rowtype;
  v_role text;
  v_description text;
  v_new_version integer;
begin
  select * into v_expense
  from public.expenses as e
  where e.id = p_expense_id
  for update;

  if not found or v_expense.deleted_at is not null then
    raise exception using errcode = 'PT404', message = 'Expense not found. It may have been deleted.';
  end if;

  select gm.role into v_role
  from public.group_members as gm
  where gm.group_id = v_expense.group_id
    and gm.user_id = v_uid;

  if v_role is null then
    raise exception using errcode = 'PT404', message = 'Expense not found.';
  end if;

  if v_expense.created_by <> v_uid and v_role <> 'owner' then
    raise exception using errcode = 'PT403',
      message = 'Only the expense creator or group owner can change this expense.';
  end if;

  if v_expense.version <> p_expected_version then
    raise exception using errcode = 'PT409',
      message = 'This expense changed since you opened it. Reload the latest version and try again.';
  end if;

  v_description := private.validate_expense_draft(
    v_expense.group_id, p_description, p_amount_minor, p_expense_date,
    p_payer_id, p_split_method, p_participants
  );

  update public.expenses
  set description = v_description,
      amount_minor = p_amount_minor,
      expense_date = p_expense_date,
      payer_id = p_payer_id,
      split_method = p_split_method,
      version = version + 1
  where id = p_expense_id
  returning version into v_new_version;

  delete from public.expense_shares
  where expense_id = p_expense_id;

  insert into public.expense_shares (expense_id, user_id, share_minor, percentage_bps)
  select p_expense_id, s.user_id, s.share_minor, s.percentage_bps
  from private.canonical_shares(
    v_expense.group_id, p_amount_minor, p_split_method, p_participants
  ) as s;

  return v_new_version;
end;
$$;

create or replace function public.delete_expense(
  p_expense_id uuid,
  p_expected_version integer
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_expense public.expenses%rowtype;
  v_role text;
  v_new_version integer;
begin
  select * into v_expense
  from public.expenses as e
  where e.id = p_expense_id
  for update;

  if not found or v_expense.deleted_at is not null then
    raise exception using errcode = 'PT404', message = 'Expense not found. It may have been deleted.';
  end if;

  select gm.role into v_role
  from public.group_members as gm
  where gm.group_id = v_expense.group_id
    and gm.user_id = v_uid;

  if v_role is null then
    raise exception using errcode = 'PT404', message = 'Expense not found.';
  end if;

  if v_expense.created_by <> v_uid and v_role <> 'owner' then
    raise exception using errcode = 'PT403',
      message = 'Only the expense creator or group owner can change this expense.';
  end if;

  if v_expense.version <> p_expected_version then
    raise exception using errcode = 'PT409',
      message = 'This expense changed since you opened it. Reload the latest version and try again.';
  end if;

  -- Soft delete keeps the audit trail and share rows intact for history; the
  -- read model ignores rows with deleted_at set.
  update public.expenses
  set deleted_at = now(),
      deleted_by = v_uid,
      version = version + 1
  where id = p_expense_id
  returning version into v_new_version;

  return v_new_version;
end;
$$;

-- ---------------------------------------------------------------------------
-- Settlements (counterparty-confirmed)
-- ---------------------------------------------------------------------------

create or replace function public.create_settlement(
  p_group_id uuid,
  p_from_user_id uuid,
  p_to_user_id uuid,
  p_amount_minor bigint,
  p_client_request_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_role text;
  v_existing public.settlements%rowtype;
  v_id uuid;
begin
  select gm.role into v_role
  from public.group_members as gm
  where gm.group_id = p_group_id
    and gm.user_id = v_uid;

  if v_role is null then
    raise exception using errcode = 'PT403', message = 'Only group members can record settlements.';
  end if;

  select g.id into v_id from public.groups as g where g.id = p_group_id;
  if v_id is null then
    raise exception using errcode = 'PT404', message = 'Group not found.';
  end if;

  if p_from_user_id is null or p_to_user_id is null or p_from_user_id = p_to_user_id then
    raise exception using errcode = 'PT422', message = 'Choose two different members.';
  end if;

  if not exists (
    select 1 from public.group_members as gm
    where gm.group_id = p_group_id and gm.user_id = p_from_user_id
  ) or not exists (
    select 1 from public.group_members as gm
    where gm.group_id = p_group_id and gm.user_id = p_to_user_id
  ) then
    raise exception using errcode = 'PT422', message = 'Both parties must be members of this group.';
  end if;

  if v_uid <> p_from_user_id and v_uid <> p_to_user_id then
    raise exception using errcode = 'PT403',
      message = 'You can only record a settlement that involves you.';
  end if;

  if p_amount_minor is null or p_amount_minor <= 0 or p_amount_minor > 10000000000 then
    raise exception using errcode = 'PT422', message = 'Enter a valid settlement amount.';
  end if;

  if p_client_request_id is not null then
    select * into v_existing
    from public.settlements as s
    where s.created_by = v_uid
      and s.client_request_id = p_client_request_id;
    if found then
      if v_existing.group_id <> p_group_id
         or v_existing.from_user_id <> p_from_user_id
         or v_existing.to_user_id <> p_to_user_id
         or v_existing.amount_minor <> p_amount_minor then
        raise exception using errcode = 'PT409',
          message = 'This request was already used for a different settlement.';
      end if;
      return v_existing.id;
    end if;
  end if;

  insert into public.settlements (
    group_id, from_user_id, to_user_id, amount_minor, status, created_by, client_request_id
  )
  values (
    p_group_id, p_from_user_id, p_to_user_id, p_amount_minor, 'pending', v_uid, p_client_request_id
  )
  on conflict (created_by, client_request_id) do nothing
  returning id into v_id;

  if v_id is null then
    select * into v_existing
    from public.settlements as s
    where s.created_by = v_uid
      and s.client_request_id = p_client_request_id;
    if found then
      if v_existing.group_id <> p_group_id
         or v_existing.from_user_id <> p_from_user_id
         or v_existing.to_user_id <> p_to_user_id
         or v_existing.amount_minor <> p_amount_minor then
        raise exception using errcode = 'PT409',
          message = 'This request was already used for a different settlement.';
      end if;
      return v_existing.id;
    end if;
    raise exception using errcode = 'PT409',
      message = 'This request conflicted with another request. Reload and try again.';
  end if;

  return v_id;
end;
$$;

create or replace function public.resolve_settlement(
  p_settlement_id uuid,
  p_action text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_settlement public.settlements%rowtype;
  v_role text;
  v_target text;
  v_is_party boolean;
begin
  if p_action is null or p_action not in ('confirm', 'reject', 'cancel') then
    raise exception using errcode = 'PT422', message = 'Unknown settlement action.';
  end if;

  v_target := case p_action
    when 'confirm' then 'confirmed'
    when 'reject' then 'rejected'
    else 'cancelled'
  end;

  select * into v_settlement
  from public.settlements as s
  where s.id = p_settlement_id
  for update;

  if not found then
    raise exception using errcode = 'PT404', message = 'Settlement not found.';
  end if;

  select gm.role into v_role
  from public.group_members as gm
  where gm.group_id = v_settlement.group_id
    and gm.user_id = v_uid;

  if v_role is null then
    raise exception using errcode = 'PT404', message = 'Settlement not found.';
  end if;

  -- Retrying the exact same resolution is idempotent; anything else against a
  -- finalized settlement is a conflict so the client reloads instead of
  -- silently overwriting someone else's decision.
  if v_settlement.status <> 'pending' then
    if v_settlement.status = v_target and v_settlement.resolved_by = v_uid then
      return v_settlement.status;
    end if;
    raise exception using errcode = 'PT409',
      message = 'This settlement has already been finalized. Refresh to see its current status.';
  end if;

  v_is_party := v_uid = v_settlement.from_user_id or v_uid = v_settlement.to_user_id;

  if p_action = 'cancel' then
    if v_settlement.created_by <> v_uid then
      raise exception using errcode = 'PT403', message = 'Only the creator can cancel this settlement.';
    end if;
  else
    if not v_is_party or v_uid = v_settlement.created_by then
      raise exception using errcode = 'PT403',
        message = 'Only the other party can confirm or reject this settlement.';
    end if;
  end if;

  update public.settlements
  set status = v_target,
      resolved_by = v_uid,
      resolved_at = now()
  where id = p_settlement_id;

  return v_target;
end;
$$;

-- ---------------------------------------------------------------------------
-- Table privileges
-- ---------------------------------------------------------------------------
-- Clients only read via PostgREST; every mutation goes through the RPCs above.
-- Invitations expose a column-limited SELECT so token_hash can never be read.

revoke all on table
  public.profiles,
  public.groups,
  public.group_members,
  public.invitations,
  public.expenses,
  public.expense_shares,
  public.settlements
from public, anon, authenticated;

grant select on table
  public.profiles,
  public.groups,
  public.group_members,
  public.expenses,
  public.expense_shares,
  public.settlements
to authenticated;

grant select (
  id, group_id, created_by, expires_at, max_uses, use_count, revoked_at, created_at
) on table public.invitations to authenticated;

-- Display name is the one field a member edits directly; RLS restricts it to
-- their own profile row.
grant update (display_name, updated_at) on table public.profiles to authenticated;

grant usage on schema private to authenticated;
revoke all on all functions in schema private from public;

-- RLS helper predicates invoked by policies as the authenticated role.
grant execute on function private.is_group_member(uuid) to authenticated;
grant execute on function private.shares_group_with(uuid) to authenticated;
grant execute on function private.can_read_expense(uuid) to authenticated;

-- Public RPC surface.
revoke all on function public.create_group(text, text) from public;
revoke all on function public.rename_group(uuid, text) from public;
revoke all on function public.create_invitation(uuid, integer) from public;
revoke all on function public.revoke_invitation(uuid) from public;
revoke all on function public.join_group_by_invite(text) from public;
revoke all on function public.create_expense(uuid, text, bigint, date, uuid, text, jsonb, uuid) from public;
revoke all on function public.update_expense(uuid, integer, text, bigint, date, uuid, text, jsonb) from public;
revoke all on function public.delete_expense(uuid, integer) from public;
revoke all on function public.create_settlement(uuid, uuid, uuid, bigint, uuid) from public;
revoke all on function public.resolve_settlement(uuid, text) from public;

grant execute on function public.create_group(text, text) to authenticated;
grant execute on function public.rename_group(uuid, text) to authenticated;
grant execute on function public.create_invitation(uuid, integer) to authenticated;
grant execute on function public.revoke_invitation(uuid) to authenticated;
grant execute on function public.join_group_by_invite(text) to authenticated;
grant execute on function public.create_expense(uuid, text, bigint, date, uuid, text, jsonb, uuid) to authenticated;
grant execute on function public.update_expense(uuid, integer, text, bigint, date, uuid, text, jsonb) to authenticated;
grant execute on function public.delete_expense(uuid, integer) to authenticated;
grant execute on function public.create_settlement(uuid, uuid, uuid, bigint, uuid) to authenticated;
grant execute on function public.resolve_settlement(uuid, text) to authenticated;
