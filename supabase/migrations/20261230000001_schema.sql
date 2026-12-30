-- ============================================================================
-- Splitly — schema, integrity triggers, row-level security and realtime signals
-- ============================================================================
-- Apply with `supabase db push` or paste into the Supabase SQL editor.
-- Design notes:
--   * All tables live in `public`; internal helpers live in `private`, which is
--     not exposed through PostgREST.
--   * Every write goes through a SECURITY DEFINER function in the companion
--     migration (public.create_group, public.create_expense, ...). Clients only
--     receive SELECT privileges (column-limited for invitations) plus UPDATE of
--     their own display name.
--   * Financial totals are integer minor units (bigint). MAX = 10,000,000,000
--     mirrors MAX_MINOR_AMOUNT in src/domain/finance/money.ts.
--   * Realtime invalidation is a private Broadcast on topic `group:<uuid>`.
-- ============================================================================

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
    constraint profiles_display_name_valid
    check (char_length(btrim(display_name)) between 1 and 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'Public display name per auth user. Created automatically by trigger on auth.users.';

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null
    constraint groups_name_valid
    check (char_length(btrim(name)) between 1 and 60),
  currency text not null
    constraint groups_currency_valid
    check (currency in ('TOMAN', 'USD', 'EUR')),
  owner_id uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on column public.groups.currency is
  'Fixed for the life of the group. Never converted.';

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete restrict,
  user_id uuid not null references public.profiles (id) on delete restrict,
  role text not null default 'member'
    constraint group_members_role_valid
    check (role in ('owner', 'member')),
  join_seq integer not null
    constraint group_members_join_seq_valid
    check (join_seq >= 1),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id),
  constraint group_members_join_seq_key unique (group_id, join_seq)
);

comment on column public.group_members.join_seq is
  'Immutable join order. Used for deterministic remainder allocation and tie-breaking.';

create unique index group_members_single_owner_idx
  on public.group_members (group_id)
  where role = 'owner';

create index group_members_user_idx on public.group_members (user_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  created_by uuid not null,
  token_hash bytea not null
    constraint invitations_token_hash_valid
    check (octet_length(token_hash) = 32),
  expires_at timestamptz not null,
  max_uses integer not null default 1
    constraint invitations_max_uses_valid
    check (max_uses >= 1),
  use_count integer not null default 0
    constraint invitations_use_count_valid
    check (use_count >= 0 and use_count <= max_uses),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint invitations_token_hash_key unique (token_hash),
  constraint invitations_creator_member_fk
    foreign key (group_id, created_by)
    references public.group_members (group_id, user_id) on delete restrict,
  constraint invitations_expiry_after_creation check (expires_at > created_at)
);

comment on column public.invitations.token_hash is
  'SHA-256 of the raw invite token. The raw token is returned once by create_invitation and never stored.';

create index invitations_group_created_idx
  on public.invitations (group_id, created_at desc);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  description text not null
    constraint expenses_description_valid
    check (char_length(btrim(description)) between 1 and 120),
  amount_minor bigint not null
    constraint expenses_amount_valid
    check (amount_minor > 0 and amount_minor <= 10000000000),
  expense_date date not null,
  payer_id uuid not null,
  split_method text not null
    constraint expenses_split_method_valid
    check (split_method in ('equal', 'exact', 'percentage')),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid,
  version integer not null default 1
    constraint expenses_version_valid
    check (version >= 1),
  client_request_id uuid,
  constraint expenses_group_payer_fk
    foreign key (group_id, payer_id)
    references public.group_members (group_id, user_id) on delete restrict,
  constraint expenses_group_creator_fk
    foreign key (group_id, created_by)
    references public.group_members (group_id, user_id) on delete restrict,
  constraint expenses_group_deleter_fk
    foreign key (group_id, deleted_by)
    references public.group_members (group_id, user_id) on delete restrict,
  constraint expenses_delete_consistent
    check ((deleted_at is null) = (deleted_by is null)),
  constraint expenses_creator_request_key unique (created_by, client_request_id)
);

create index expenses_group_active_idx
  on public.expenses (group_id, expense_date desc, created_at desc)
  where deleted_at is null;

create index expenses_group_idx on public.expenses (group_id);

create table public.expense_shares (
  expense_id uuid not null references public.expenses (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete restrict,
  share_minor bigint not null
    constraint expense_shares_amount_valid
    check (share_minor > 0 and share_minor <= 10000000000),
  percentage_bps integer
    constraint expense_shares_bps_valid
    check (percentage_bps is null or percentage_bps between 1 and 10000),
  primary key (expense_id, user_id)
);

create index expense_shares_user_idx on public.expense_shares (user_id);

create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  from_user_id uuid not null,
  to_user_id uuid not null,
  amount_minor bigint not null
    constraint settlements_amount_valid
    check (amount_minor > 0 and amount_minor <= 10000000000),
  status text not null default 'pending'
    constraint settlements_status_valid
    check (status in ('pending', 'confirmed', 'rejected', 'cancelled')),
  created_by uuid not null,
  resolved_by uuid,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_request_id uuid,
  constraint settlements_parties_differ check (from_user_id <> to_user_id),
  constraint settlements_group_from_fk
    foreign key (group_id, from_user_id)
    references public.group_members (group_id, user_id) on delete restrict,
  constraint settlements_group_to_fk
    foreign key (group_id, to_user_id)
    references public.group_members (group_id, user_id) on delete restrict,
  constraint settlements_group_creator_fk
    foreign key (group_id, created_by)
    references public.group_members (group_id, user_id) on delete restrict,
  constraint settlements_group_resolver_fk
    foreign key (group_id, resolved_by)
    references public.group_members (group_id, user_id) on delete restrict,
  constraint settlements_resolution_consistent
    check ((status = 'pending') = (resolved_at is null and resolved_by is null)),
  constraint settlements_creator_request_key unique (created_by, client_request_id)
);

create index settlements_group_created_idx
  on public.settlements (group_id, created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at + profile bootstrap triggers
-- ---------------------------------------------------------------------------

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function private.touch_updated_at();

create trigger groups_touch_updated_at
  before update on public.groups
  for each row execute function private.touch_updated_at();

create trigger expenses_touch_updated_at
  before update on public.expenses
  for each row execute function private.touch_updated_at();

create trigger settlements_touch_updated_at
  before update on public.settlements
  for each row execute function private.touch_updated_at();

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  v_name := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), '');
  if v_name is null then
    v_name := nullif(btrim(split_part(coalesce(new.email, ''), '@', 1)), '');
  end if;
  v_name := left(coalesce(v_name, 'Member'), 50);

  insert into public.profiles (id, display_name)
  values (new.id, v_name)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

comment on function private.handle_new_user() is
  'Creates a profile row for every new auth user using display_name metadata, then the email local part.';

-- ---------------------------------------------------------------------------
-- Integrity guards (defence in depth on top of RPCs and constraints)
-- ---------------------------------------------------------------------------

create or replace function private.guard_group_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id <> old.id or new.currency <> old.currency or new.owner_id <> old.owner_id then
    raise exception using errcode = 'PT403',
      message = 'Currency and ownership cannot be changed.';
  end if;
  return new;
end;
$$;

create trigger groups_guard_update
  before update on public.groups
  for each row execute function private.guard_group_update();

create or replace function private.guard_group_member_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception using errcode = 'PT403',
    message = 'Group membership is append-only in this version.';
end;
$$;

create trigger group_members_guard_write
  before update or delete on public.group_members
  for each row execute function private.guard_group_member_write();

create or replace function private.guard_invitation_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id <> old.id
     or new.group_id <> old.group_id
     or new.created_by <> old.created_by
     or new.token_hash <> old.token_hash
     or new.expires_at <> old.expires_at
     or new.max_uses <> old.max_uses
     or new.created_at <> old.created_at then
    raise exception using errcode = 'PT403',
      message = 'Invitation details cannot be changed.';
  end if;
  if old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at then
    raise exception using errcode = 'PT403',
      message = 'Invitation revocation cannot be undone.';
  end if;
  if new.use_count < old.use_count or new.use_count > old.use_count + 1 then
    raise exception using errcode = 'PT422',
      message = 'Invitation use count can only increase by one.';
  end if;
  return new;
end;
$$;

create trigger invitations_guard_update
  before update on public.invitations
  for each row execute function private.guard_invitation_update();

create or replace function private.guard_expense_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id <> old.id
     or new.group_id <> old.group_id
     or new.created_by <> old.created_by
     or new.created_at <> old.created_at
     or new.client_request_id is distinct from old.client_request_id then
    raise exception using errcode = 'PT403',
      message = 'Expense identity fields cannot be changed.';
  end if;
  if old.deleted_at is not null then
    raise exception using errcode = 'PT409',
      message = 'Expense not found. It may have been deleted.';
  end if;
  if new.version <> old.version + 1 then
    raise exception using errcode = 'PT422',
      message = 'Expense version must increase by one.';
  end if;
  return new;
end;
$$;

create trigger expenses_guard_update
  before update on public.expenses
  for each row execute function private.guard_expense_update();

create or replace function private.guard_settlement_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id <> old.id
     or new.group_id <> old.group_id
     or new.from_user_id <> old.from_user_id
     or new.to_user_id <> old.to_user_id
     or new.amount_minor <> old.amount_minor
     or new.created_by <> old.created_by
     or new.created_at <> old.created_at
     or new.client_request_id is distinct from old.client_request_id then
    raise exception using errcode = 'PT403',
      message = 'Settlement details cannot be changed. Create a new settlement instead.';
  end if;
  if old.status <> 'pending' then
    raise exception using errcode = 'PT409',
      message = 'This settlement has already been finalized. Refresh to see its current status.';
  end if;
  if new.status = 'pending' then
    raise exception using errcode = 'PT422',
      message = 'A pending settlement must be confirmed, rejected, or cancelled.';
  end if;
  return new;
end;
$$;

create trigger settlements_guard_update
  before update on public.settlements
  for each row execute function private.guard_settlement_update();

-- ---------------------------------------------------------------------------
-- Membership predicates for RLS (SECURITY DEFINER avoids recursive policies)
-- ---------------------------------------------------------------------------

create or replace function private.is_group_member(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.group_members gm
    where gm.group_id = p_group_id
      and gm.user_id = auth.uid()
  );
$$;

create or replace function private.shares_group_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.group_members mine
    join public.group_members theirs on theirs.group_id = mine.group_id
    where mine.user_id = auth.uid()
      and theirs.user_id = p_user_id
  );
$$;

create or replace function private.can_read_expense(p_expense_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.expenses e
    join public.group_members gm on gm.group_id = e.group_id
    where e.id = p_expense_id
      and gm.user_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.invitations enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_shares enable row level security;
alter table public.settlements enable row level security;

create policy profiles_select_self
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy profiles_select_group_peers
  on public.profiles for select to authenticated
  using (private.shares_group_with(id));

create policy profiles_update_self
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy groups_select_members
  on public.groups for select to authenticated
  using (private.is_group_member(id));

create policy group_members_select_members
  on public.group_members for select to authenticated
  using (private.is_group_member(group_id));

create policy invitations_select_members
  on public.invitations for select to authenticated
  using (private.is_group_member(group_id));

create policy expenses_select_members
  on public.expenses for select to authenticated
  using (private.is_group_member(group_id));

create policy expense_shares_select_members
  on public.expense_shares for select to authenticated
  using (private.can_read_expense(expense_id));

create policy settlements_select_members
  on public.settlements for select to authenticated
  using (private.is_group_member(group_id));

-- No INSERT/UPDATE/DELETE policies exist on purpose: all mutations go through
-- SECURITY DEFINER RPCs. Clients also lose the corresponding table privileges
-- in the companion migration.

-- ---------------------------------------------------------------------------
-- Realtime: private broadcast on `group:<uuid>` carrying only a hint
-- ---------------------------------------------------------------------------

create or replace function private.notify_group_invalidation(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform realtime.send(
      jsonb_build_object('groupId', p_group_id),
      'invalidation',
      'group:' || p_group_id::text,
      true
    );
  exception
    when others then
      -- A realtime hiccup must never abort a financial write. Clients also
      -- refetch on reconnect and on window focus.
      raise warning 'Splitly realtime notify failed for group %: %', p_group_id, sqlerrm;
  end;
end;
$$;

create or replace function private.on_group_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify_group_invalidation(new.id);
  return null;
end;
$$;

create trigger groups_broadcast_invalidation
  after update on public.groups
  for each row execute function private.on_group_changed();

create or replace function private.on_group_member_added()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify_group_invalidation(new.group_id);
  return null;
end;
$$;

create trigger group_members_broadcast_invalidation
  after insert on public.group_members
  for each row execute function private.on_group_member_added();

create or replace function private.on_invitation_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify_group_invalidation(new.group_id);
  return null;
end;
$$;

create trigger invitations_broadcast_invalidation
  after insert or update on public.invitations
  for each row execute function private.on_invitation_changed();

create or replace function private.on_expense_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group_id uuid;
begin
  if tg_op = 'DELETE' then
    v_group_id := old.group_id;
  else
    v_group_id := new.group_id;
  end if;
  perform private.notify_group_invalidation(v_group_id);
  return null;
end;
$$;

create trigger expenses_broadcast_invalidation
  after insert or update or delete on public.expenses
  for each row execute function private.on_expense_changed();

create or replace function private.on_settlement_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.notify_group_invalidation(new.group_id);
  return null;
end;
$$;

create trigger settlements_broadcast_invalidation
  after insert or update on public.settlements
  for each row execute function private.on_settlement_changed();

-- Realtime Authorization: authenticated members may receive broadcasts on
-- their groups' topics. Only the SELECT policy is needed because broadcasts are
-- sent by the database trigger above, never directly from clients.
create policy splitly_group_broadcasts_read
  on realtime.messages
  for select
  to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and exists (
      select 1
      from public.group_members gm
      where gm.user_id = (select auth.uid())
        and (select realtime.topic()) = 'group:' || gm.group_id::text
    )
  );
