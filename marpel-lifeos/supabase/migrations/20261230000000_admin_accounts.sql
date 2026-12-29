-- Accounts made by an admin, with a temporary password the person must replace.
--
-- The password itself is set by the edge function "accounts", which asks these functions first whether the caller may.
-- Until the person has chosen their own password, the account reads and writes nothing, so a temporary password that
-- someone else has seen never opens any records.

alter table public.profiles
  add column must_change_password boolean not null default false,
  add column reset_pending boolean not null default false,
  add column password_reset_at timestamptz;
alter table public.invites add column must_change_password boolean not null default false;

create or replace function private.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and status = 'active' and not must_change_password)
$$;
create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and status = 'active' and role = 'admin' and not must_change_password)
$$;

create or replace function private.after_confirm() returns trigger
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
  insert into public.profiles (id, name, email, status, modules, must_change_password)
  values (
    new.id,
    coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'name'), 120), ''), v_invite.name, left(split_part(new.email, '@', 1), 120)),
    lower(new.email),
    case when v_platform.require_approval and v_invite.email is null then 'inactive' else 'active' end,
    private.clean_modules(coalesce(v_invite.modules, v_platform.default_modules)),
    coalesce(v_invite.must_change_password, false)
  );
  insert into public.workspaces (owner_id) values (new.id);
  if not coalesce(v_invite.must_change_password, false) then
    insert into public.activity (actor_id, actor_name, kind, message)
    select id, name, 'account', case when status = 'inactive' then 'Registered, waiting for approval' else 'Registered a new account' end
    from public.profiles where id = new.id;
  end if;
  return new;
end $$;

-- Whoever sets a password decides what it is: an admin's is temporary, the person's own is not.
create function private.after_password() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set
    must_change_password = reset_pending,
    password_reset_at = case when reset_pending then now() else password_reset_at end,
    reset_pending = false
  where id = new.id and (must_change_password or reset_pending);
  return new;
end $$;
create trigger lifeos_after_password after update of encrypted_password on auth.users
  for each row when (old.encrypted_password is distinct from new.encrypted_password)
  execute function private.after_password();

create or replace function public.update_my_profile(p_name text, p_phone text, p_location text, p_headline text, p_bio text, p_share boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and status <> 'suspended' and not must_change_password) then
    raise exception 'Your account is not active.' using errcode = '42501';
  end if;
  update public.profiles set name = btrim(p_name), phone = p_phone, location = p_location, headline = p_headline, bio = p_bio, share_usage = p_share
  where id = auth.uid();
  perform private.log('account', 'Updated own profile');
end $$;

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or exists (select 1 from public.profiles where id = auth.uid() and must_change_password) then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  perform private.guard_last_admin(auth.uid());
  perform private.log('account', 'Deleted own account and its records');
  perform private.erase_user(auth.uid());
end $$;

-- Asked by the edge function, with the admin's own sign-in, before it creates an account.
create function public.admin_prepare_account(p_email text, p_name text, p_modules text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if exists (select 1 from public.profiles where email = lower(btrim(p_email))) then raise exception 'An account with this email already exists.'; end if;
  -- An address someone typed but never confirmed belongs to nobody, and would block the new account.
  delete from auth.users where lower(email) = lower(btrim(p_email)) and email_confirmed_at is null;
  insert into public.invites (email, name, modules, must_change_password) values (lower(btrim(p_email)), btrim(p_name), private.clean_modules(p_modules), true)
  on conflict (email) do update set name = excluded.name, modules = excluded.modules, must_change_password = true, created_at = now();
  perform private.log('account', 'Created an account for ' || btrim(p_name));
end $$;

-- Asked before it sets a temporary password. The person sees the date of the reset in their profile.
create function public.admin_prepare_reset(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_id = auth.uid() then raise exception 'Change your own password in Profile.'; end if;
  update public.profiles set reset_pending = true where id = p_id;
  if not found then raise exception 'This account no longer exists.'; end if;
  perform private.log('auth', 'Reset the password', p_id);
end $$;

-- Undoes the preparation when the password could not be set.
create function public.admin_abandon(p_email text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  delete from public.invites where email = lower(btrim(p_email)) and must_change_password;
  update public.profiles set reset_pending = false where id = p_id;
end $$;

revoke all on function private.after_password(), public.admin_prepare_account(text, text, text[]), public.admin_prepare_reset(uuid), public.admin_abandon(text, uuid) from public, anon, authenticated;
grant execute on function public.admin_prepare_account(text, text, text[]), public.admin_prepare_reset(uuid), public.admin_abandon(text, uuid) to authenticated;
