-- Pitlean: run once in Supabase > SQL Editor > New query > Run.

-- Usernames (public, unique, lowercase)
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_.]{3,20}$'),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "usernames are public" on public.profiles;
create policy "usernames are public" on public.profiles for select using (true);
drop policy if exists "create own profile" on public.profiles;
create policy "create own profile" on public.profiles for insert with check ((select auth.uid()) = id);
drop policy if exists "edit own profile" on public.profiles;
create policy "edit own profile" on public.profiles for update using ((select auth.uid()) = id);

grant usage on schema public to anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant insert, update on public.profiles to authenticated;

-- Each rider's app data (garage, rides, settings). Only the owner can read or write it.
create table if not exists public.app_state (
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.app_state enable row level security;
drop policy if exists "own data only" on public.app_state;
create policy "own data only" on public.app_state for all
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.app_state to authenticated;

-- Sign in with USERNAME + password: returns the account email only when the password is right,
-- so emails are never exposed to someone who just knows a username.
create extension if not exists pgcrypto with schema extensions;
create or replace function public.login_email(u text, pw text)
returns text language sql security definer stable
set search_path = ''
as $$
  select au.email::text
  from auth.users au join public.profiles p on p.id = au.id
  where p.username = lower(trim(u))
    and au.encrypted_password is not null
    and au.encrypted_password = extensions.crypt(pw, au.encrypted_password)
  limit 1;
$$;
revoke all on function public.login_email(text, text) from public;
grant execute on function public.login_email(text, text) to anon, authenticated;

-- Delete my account (Settings > Delete account). Only works within 10 minutes of confirming an email code.
create or replace function public.delete_my_account()
returns void language plpgsql security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  fresh boolean;
begin
  if uid is null then raise exception 'not signed in'; end if;
  select exists (
    select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) a
    where a->>'method' in ('otp', 'magiclink', 'email/signup')
      and (a->>'timestamp')::bigint > extract(epoch from now())::bigint - 600
  ) into fresh;
  if not fresh then raise exception 'confirm with an email code first'; end if;
  delete from public.app_state where user_id = uid;
  delete from public.profiles where id = uid;
  delete from auth.users where id = uid;
end;
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
