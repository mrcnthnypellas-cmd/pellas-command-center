-- MARPEL LIFEOS foundation: accounts, private records, admin tools.
--
-- Rules this file enforces, whatever the app in the browser does:
--   1. A person reads and writes only their own records. Admins are not an exception.
--   2. Nobody changes a role, status or module list except through an admin function.
--   3. Suspended and inactive accounts read and write nothing, even with a sign-in that has not expired.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- Tables --------------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  email text not null,
  role text not null default 'subscriber' check (role in ('admin', 'subscriber')),
  status text not null default 'active' check (status in ('active', 'inactive', 'suspended')),
  modules text[] not null default '{}',
  phone text not null default '' check (char_length(phone) <= 40),
  location text not null default '' check (char_length(location) <= 120),
  headline text not null default '' check (char_length(headline) <= 160),
  bio text not null default '' check (char_length(bio) <= 2000),
  share_usage boolean not null default false,
  created_at timestamptz not null default now(),
  last_active_at timestamptz
);

create table public.platform (
  id boolean primary key default true check (id),
  allow_registration boolean not null default true,
  require_approval boolean not null default false,
  announcement text not null default '' check (char_length(announcement) <= 1000),
  default_modules text[] not null default array['dashboard','planner','goals','habits','health','reviews','vision','business','projects','finance','vault','coach']
);
insert into public.platform default values;

-- Lets a person register while registration is closed, and skips approval. Always a subscriber.
create table public.invites (
  email text primary key check (email = lower(email)),
  name text not null check (char_length(name) between 1 and 120),
  modules text[] not null,
  created_at timestamptz not null default now()
);

create table public.activity (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid references auth.users (id) on delete set null,
  actor_name text not null,
  target_id uuid references auth.users (id) on delete set null,
  target_name text,
  kind text not null check (kind in ('auth', 'account', 'permission', 'settings')),
  message text not null
);
create index activity_at on public.activity (at desc);
create index activity_actor on public.activity (actor_id);
create index activity_target on public.activity (target_id);

-- One row per goal, task, note and so on. `rev` grows with every change an owner makes, so a
-- device asks only for what is newer than the last rev it saw.
create table public.workspaces (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  rev bigint not null default 0
);
create table public.records (
  owner_id uuid not null references auth.users (id) on delete cascade,
  collection text not null,
  id text not null check (char_length(id) between 1 and 100),
  data jsonb,
  pos double precision not null default 0,
  rev bigint not null,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (owner_id, collection, id),
  check (deleted = (data is null))
);
create unique index records_rev on public.records (owner_id, rev);

-- Who is asking -------------------------------------------------------------------------------

create function private.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and status = 'active')
$$;
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and status = 'active' and role = 'admin')
$$;
create function private.require_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Only a Super Admin can do this.' using errcode = '42501';
  end if;
end $$;
create function private.clean_modules(m text[]) returns text[]
language sql immutable set search_path = '' as $$
  select array(select x from unnest(array['dashboard','planner','goals','habits','health','reviews','vision','business','projects','finance','vault','coach']) x
               where x = 'dashboard' or x = any (coalesce(m, '{}')))
$$;
create function private.log(p_kind text, p_message text, p_target uuid default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.activity (actor_id, actor_name, target_id, target_name, kind, message)
  select p.id, p.name, p_target, (select t.name from public.profiles t where t.id = p_target), p_kind, p_message
  from public.profiles p where p.id = (select auth.uid())
$$;

-- Read access. There is no write policy on any table: every change goes through a function below.
alter table public.profiles enable row level security;
alter table public.platform enable row level security;
alter table public.invites enable row level security;
alter table public.activity enable row level security;
alter table public.workspaces enable row level security;
alter table public.records enable row level security;

revoke all on public.profiles, public.platform, public.invites, public.activity, public.workspaces, public.records from public, anon, authenticated;
grant select on public.profiles, public.platform, public.invites, public.activity, public.records to authenticated;

create policy "own profile, or admin" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));
create policy "signed-in people" on public.platform for select to authenticated
  using ((select private.is_active()));
create policy "admin" on public.invites for select to authenticated
  using ((select private.is_admin()));
create policy "admin" on public.activity for select to authenticated
  using ((select private.is_admin()));
create policy "owner only" on public.records for select to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_active()));

-- Registration --------------------------------------------------------------------------------

create function private.before_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not (select allow_registration from public.platform)
     and not exists (select 1 from public.invites where email = lower(new.email)) then
    raise exception 'registration_closed';
  end if;
  return new;
end $$;
create trigger lifeos_before_signup before insert on auth.users
  for each row execute function private.before_signup();

-- The profile exists only once the email is proven, so nobody can hold an address they do not own.
-- `raw_user_meta_data` is written by the person, so only the display name is taken from it.
create function private.after_confirm() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_invite public.invites;
  v_platform public.platform;
begin
  if new.email_confirmed_at is null then return new; end if;
  if exists (select 1 from public.profiles where id = new.id) then
    update public.profiles set email = lower(new.email) where id = new.id and email <> lower(new.email);
    return new;
  end if;
  delete from public.invites where email = lower(new.email) returning * into v_invite;
  select * into v_platform from public.platform;
  insert into public.profiles (id, name, email, status, modules)
  values (
    new.id,
    coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'name'), 120), ''), v_invite.name, left(split_part(new.email, '@', 1), 120)),
    lower(new.email),
    case when v_platform.require_approval and v_invite.email is null then 'inactive' else 'active' end,
    private.clean_modules(coalesce(v_invite.modules, v_platform.default_modules))
  );
  insert into public.workspaces (owner_id) values (new.id);
  insert into public.activity (actor_id, actor_name, kind, message)
  select id, name, 'account', case when status = 'inactive' then 'Registered, waiting for approval' else 'Registered a new account' end
  from public.profiles where id = new.id;
  return new;
end $$;
create trigger lifeos_after_confirm after insert or update of email, email_confirmed_at on auth.users
  for each row execute function private.after_confirm();

create function public.signup_settings() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('allowRegistration', allow_registration, 'requireApproval', require_approval) from public.platform
$$;

-- What a person can do with their own account -------------------------------------------------

create function public.update_my_profile(p_name text, p_phone text, p_location text, p_headline text, p_bio text, p_share boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and status <> 'suspended') then
    raise exception 'Your account is not active.' using errcode = '42501';
  end if;
  update public.profiles set name = btrim(p_name), phone = p_phone, location = p_location, headline = p_headline, bio = p_bio, share_usage = p_share
  where id = auth.uid();
  perform private.log('account', 'Updated own profile');
end $$;

create function public.log_session(p_event text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_active() then return; end if;
  if p_event = 'in' then update public.profiles set last_active_at = now() where id = auth.uid(); end if;
  if p_event in ('in', 'out', 'password') then
    perform private.log('auth', case p_event when 'in' then 'Signed in' when 'out' then 'Signed out' else 'Changed password' end);
  end if;
end $$;

-- Removes the sign-in, which removes the profile and every record. The log keeps the event without the name.
create function private.erase_user(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.activity set actor_name = 'Deleted account' where actor_id = p_id;
  update public.activity set target_name = 'Deleted account' where target_id = p_id;
  delete from auth.users where id = p_id;
end $$;

create function private.guard_last_admin(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.platform for update; -- one admin change at a time
  if exists (select 1 from public.profiles where id = p_id and role = 'admin' and status = 'active')
     and not exists (select 1 from public.profiles where id <> p_id and role = 'admin' and status = 'active') then
    raise exception 'At least one active Super Admin is required.' using errcode = 'P0001';
  end if;
end $$;

create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  perform private.guard_last_admin(auth.uid());
  perform private.log('account', 'Deleted own account and its records');
  perform private.erase_user(auth.uid());
end $$;

-- Saves a batch of changes. Each item is {c: collection, i: id, d: data or null, p: position, b: rev the device last saw}.
-- An item changed elsewhere since `b` is not overwritten: the newer copy comes back for the device to merge.
create function public.save_records(p_owner uuid, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_item jsonb; v_row public.records; v_data jsonb; v_rev bigint; v_start bigint; v_count bigint;
  v_c text; v_i text; v_out jsonb := '[]';
begin
  -- The device names the owner it is saving for, so a tab left open under another sign-in cannot mix accounts.
  if p_owner is distinct from auth.uid() or not private.is_active() then
    raise exception 'These records belong to another account.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 500 then
    raise exception 'Too many changes at once.' using errcode = '22023';
  end if;
  select rev into v_rev from public.workspaces where owner_id = p_owner for update;
  v_start := v_rev;
  select count(*) into v_count from public.records where owner_id = p_owner;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_c := v_item ->> 'c'; v_i := v_item ->> 'i'; v_data := nullif(v_item -> 'd', 'null'::jsonb);
    if v_i is null or char_length(v_i) not between 1 and 100 or v_c is null or v_c <> all (array[
        'settings','goals','tasks','habits','businesses','projects','transactions','obligations','savingsGoals','assets','budgets',
        'notes','exercises','sleep','dayActivities','routines','reviews','visionItems','coach']) then
      v_out := v_out || jsonb_build_object('c', v_c, 'i', v_i, 'error', 'unknown'); continue;
    end if;
    if octet_length(v_data::text) > 262144 then
      v_out := v_out || jsonb_build_object('c', v_c, 'i', v_i, 'error', 'too_large'); continue;
    end if;
    select * into v_row from public.records where owner_id = p_owner and collection = v_c and id = v_i;
    if found and v_row.rev <> coalesce((v_item ->> 'b')::bigint, 0) then
      v_out := v_out || jsonb_build_object('c', v_c, 'i', v_i, 'conflict', true, 'd', v_row.data, 'p', v_row.pos, 'r', v_row.rev);
      continue;
    end if;
    if not found then
      if v_data is null then v_out := v_out || jsonb_build_object('c', v_c, 'i', v_i, 'r', 0); continue; end if;
      if v_count >= 50000 then v_out := v_out || jsonb_build_object('c', v_c, 'i', v_i, 'error', 'full'); continue; end if;
      v_count := v_count + 1;
    end if;
    v_rev := v_rev + 1;
    insert into public.records as r (owner_id, collection, id, data, pos, rev, deleted)
    values (p_owner, v_c, v_i, v_data, coalesce((v_item ->> 'p')::double precision, 0), v_rev, v_data is null)
    on conflict (owner_id, collection, id) do update
      set data = excluded.data, pos = excluded.pos, rev = excluded.rev, deleted = excluded.deleted, updated_at = now();
    v_out := v_out || jsonb_build_object('c', v_c, 'i', v_i, 'r', v_rev);
  end loop;
  if v_rev <> v_start then update public.workspaces set rev = v_rev where owner_id = p_owner; end if;
  return v_out;
end $$;

-- What an admin can do ------------------------------------------------------------------------

create function public.admin_update_user(p_id uuid, p jsonb, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if not exists (select 1 from public.profiles where id = p_id) then raise exception 'This account no longer exists.'; end if;
  if coalesce(p ->> 'role', 'admin') <> 'admin' or coalesce(p ->> 'status', 'active') <> 'active' then
    perform private.guard_last_admin(p_id);
  end if;
  update public.profiles set
    name = coalesce(btrim(p ->> 'name'), name), role = coalesce(p ->> 'role', role), status = coalesce(p ->> 'status', status),
    phone = coalesce(p ->> 'phone', phone), location = coalesce(p ->> 'location', location),
    modules = case when p ? 'modules' then private.clean_modules(array(select jsonb_array_elements_text(p -> 'modules'))) else modules end
  where id = p_id;
  perform private.log(case when p ? 'modules' and not p ? 'name' then 'permission' else 'account' end, coalesce(left(p_note, 200), 'Updated account details'), p_id);
end $$;

create function public.admin_delete_user(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_id = auth.uid() then raise exception 'You cannot delete the account you are signed in with.'; end if;
  perform private.log('account', 'Deleted account and its records', p_id);
  perform private.erase_user(p_id);
end $$;

create function public.admin_set_platform(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.platform set
    allow_registration = coalesce((p ->> 'allowRegistration')::boolean, allow_registration),
    require_approval = coalesce((p ->> 'requireApproval')::boolean, require_approval),
    announcement = coalesce(p ->> 'announcement', announcement),
    default_modules = case when p ? 'defaultModules' then private.clean_modules(array(select jsonb_array_elements_text(p -> 'defaultModules'))) else default_modules end
  where id;
  perform private.log('settings', 'Changed platform settings');
end $$;

create function public.admin_invite(p_email text, p_name text, p_modules text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if exists (select 1 from public.profiles where email = lower(btrim(p_email))) then raise exception 'An account with this email already exists.'; end if;
  insert into public.invites (email, name, modules) values (lower(btrim(p_email)), btrim(p_name), private.clean_modules(p_modules))
  on conflict (email) do update set name = excluded.name, modules = excluded.modules, created_at = now();
  perform private.log('account', 'Invited ' || btrim(p_name));
end $$;

create function public.admin_cancel_invite(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  delete from public.invites where email = lower(p_email);
  perform private.log('account', 'Cancelled an invitation');
end $$;

-- Counts only, and only for someone who switched sharing on. There is no function that returns contents.
create function public.admin_usage_counts(p_id uuid) returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if not exists (select 1 from public.profiles where id = p_id and share_usage) then return null; end if;
  return (select json_build_object(
    'Goals', count(*) filter (where collection = 'goals'), 'Tasks', count(*) filter (where collection = 'tasks'),
    'Habits', count(*) filter (where collection = 'habits'), 'Projects', count(*) filter (where collection = 'projects'),
    'Notes', count(*) filter (where collection = 'notes'), 'Transactions', count(*) filter (where collection = 'transactions'))
    from public.records where owner_id = p_id and not deleted);
end $$;

-- Run by the project owner in the SQL editor, once, to appoint the first Super Admin.
create function private.make_admin(p_email text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set role = 'admin', status = 'active' where email = lower(p_email);
  return case when found then 'Done' else 'No confirmed account uses that email' end;
end $$;

-- Postgres lets everyone run a new function by default, so close all of them and open each on purpose.
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_active(), private.is_admin() to authenticated;
grant execute on function public.signup_settings() to anon, authenticated;
grant execute on function
  public.update_my_profile(text, text, text, text, text, boolean), public.log_session(text), public.delete_my_account(),
  public.save_records(uuid, jsonb), public.admin_update_user(uuid, jsonb, text), public.admin_delete_user(uuid),
  public.admin_set_platform(jsonb), public.admin_invite(text, text, text[]), public.admin_cancel_invite(text), public.admin_usage_counts(uuid)
to authenticated;
