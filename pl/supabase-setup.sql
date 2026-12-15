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
