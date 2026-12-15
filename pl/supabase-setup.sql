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

-- ===== Public rider stats (shown on Riders and the leaderboard) =====
alter table public.profiles add column if not exists pub jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

-- ===== Map reports: Speed-cam (admin approval), Head-tap and Crash (live at once, expire) =====
-- Admin = the account with username 'alighoxt'. That username is reserved for the owner's emails:
-- replace OWNER_EMAIL_1 / OWNER_EMAIL_2 below before running (kept out of this public file).
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles where id = auth.uid() and username = 'alighoxt') $$;
grant execute on function public.is_admin() to anon, authenticated;

create or replace function public.reserve_admin_name() returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.username = 'alighoxt' and coalesce((select email from auth.users where id = new.id), '') not in ('OWNER_EMAIL_1', 'OWNER_EMAIL_2') then
    raise exception 'username not available';
  end if;
  return new;
end $$;
drop trigger if exists reserve_admin_name on public.profiles;
create trigger reserve_admin_name before insert or update of username on public.profiles for each row execute function public.reserve_admin_name();

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('cam', 'tap', 'crash')),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  by_user uuid not null default auth.uid() references auth.users on delete cascade,
  status text not null default 'live' check (status in ('pending', 'live', 'rejected', 'gone')),
  yes int not null default 0,
  no int not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  reviewed_by uuid,
  reviewed_at timestamptz
);
create index if not exists reports_live_idx on public.reports (status, expires_at);
alter table public.reports enable row level security;

create or replace function public.reports_before_insert() returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.by_user := auth.uid();
  if new.by_user is null then raise exception 'sign in first'; end if;
  if (select count(*) from public.reports where by_user = new.by_user and created_at > now() - interval '1 hour') >= 15 then
    raise exception 'too many reports, try again later';
  end if;
  new.yes := 0; new.no := 0; new.created_at := now(); new.reviewed_by := null; new.reviewed_at := null;
  if new.kind = 'cam' then
    new.status := case when public.is_admin() then 'live' else 'pending' end;
    new.expires_at := null;
  else
    new.status := 'live';
    new.expires_at := now() + case when new.kind = 'tap' then interval '60 minutes' else interval '90 minutes' end;
  end if;
  return new;
end $$;
drop trigger if exists reports_before_insert on public.reports;
create trigger reports_before_insert before insert on public.reports for each row execute function public.reports_before_insert();

drop policy if exists "see live reports" on public.reports;
create policy "see live reports" on public.reports for select using (
  (status = 'live' and (expires_at is null or expires_at > now()))
  or by_user = (select auth.uid())
  or public.is_admin()
);
drop policy if exists "add reports" on public.reports;
create policy "add reports" on public.reports for insert to authenticated with check (by_user = (select auth.uid()));
grant select on public.reports to anon, authenticated;
grant insert on public.reports to authenticated;

create table if not exists public.report_votes (
  report_id uuid references public.reports on delete cascade,
  user_id uuid references auth.users on delete cascade,
  still boolean not null,
  at timestamptz not null default now(),
  primary key (report_id, user_id)
);
alter table public.report_votes enable row level security;

create or replace function public.vote_report(rid uuid, still boolean) returns text language plpgsql security definer set search_path = ''
as $$
declare r public.reports; uid uuid := auth.uid();
begin
  if uid is null then raise exception 'sign in first'; end if;
  select * into r from public.reports where id = rid for update;
  if r.id is null or r.kind = 'cam' or r.status <> 'live' then return 'skip'; end if;
  insert into public.report_votes (report_id, user_id, still) values (rid, uid, still)
    on conflict (report_id, user_id) do update set still = excluded.still, at = now();
  select count(*) filter (where v.still), count(*) filter (where not v.still) into r.yes, r.no from public.report_votes v where v.report_id = rid;
  if still then
    r.expires_at := greatest(r.expires_at, now() + case when r.kind = 'tap' then interval '45 minutes' else interval '60 minutes' end);
  else
    r.expires_at := least(r.expires_at, now() + interval '20 minutes');
    if r.no >= 2 and r.no > r.yes then r.status := 'gone'; end if;
  end if;
  update public.reports set yes = r.yes, no = r.no, expires_at = r.expires_at, status = r.status where id = rid;
  return r.status;
end $$;
revoke all on function public.vote_report(uuid, boolean) from public, anon;
grant execute on function public.vote_report(uuid, boolean) to authenticated;

create or replace function public.review_report(rid uuid, approve boolean) returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.reports set status = case when approve then 'live' else 'rejected' end, reviewed_by = auth.uid(), reviewed_at = now() where id = rid;
end $$;
create or replace function public.remove_report(rid uuid) returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not (public.is_admin() or exists (select 1 from public.reports where id = rid and by_user = auth.uid())) then raise exception 'not allowed'; end if;
  update public.reports set status = 'gone' where id = rid;
end $$;
revoke all on function public.review_report(uuid, boolean) from public, anon;
revoke all on function public.remove_report(uuid) from public, anon;
grant execute on function public.review_report(uuid, boolean) to authenticated;
grant execute on function public.remove_report(uuid) to authenticated;

create or replace function public.admin_reports() returns table (id uuid, kind text, lat double precision, lng double precision, status text, yes int, no int, created_at timestamptz, expires_at timestamptz, username text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return query select r.id, r.kind, r.lat, r.lng, r.status, r.yes, r.no, r.created_at, r.expires_at, p.username
    from public.reports r left join public.profiles p on p.id = r.by_user
    where r.status in ('pending', 'live') and (r.expires_at is null or r.expires_at > now())
    order by (r.status = 'pending') desc, r.created_at desc limit 300;
end $$;
revoke all on function public.admin_reports() from public, anon;
grant execute on function public.admin_reports() to authenticated;

-- ===== Report timing v2 (Dec 15, migration report_rounds_1h) =====
-- Head-tap and Crash: 1 hour on the map. Any vote restarts the hour. After an hour with no votes,
-- more "still there" = one more hour (votes start over), otherwise it goes. Speed cameras never expire.
create or replace function public.reports_before_insert() returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.by_user := auth.uid();
  if new.by_user is null then raise exception 'sign in first'; end if;
  if (select count(*) from public.reports where by_user = new.by_user and created_at > now() - interval '1 hour') >= 15 then
    raise exception 'too many reports, try again later';
  end if;
  new.yes := 0; new.no := 0; new.created_at := now(); new.reviewed_by := null; new.reviewed_at := null;
  if new.kind = 'cam' then
    new.status := case when public.is_admin() then 'live' else 'pending' end;
    new.expires_at := null;
  else
    new.status := 'live';
    new.expires_at := now() + interval '1 hour';
  end if;
  return new;
end $$;

create or replace function public.settle_reports() returns void language plpgsql security definer set search_path = ''
as $$
begin
  with keep as (
    update public.reports set expires_at = now() + interval '1 hour', yes = 0, no = 0
    where kind <> 'cam' and status = 'live' and expires_at <= now() and yes > no
    returning id)
  delete from public.report_votes v using keep where v.report_id = keep.id;
  update public.reports set status = 'gone'
  where kind <> 'cam' and status = 'live' and expires_at <= now();
end $$;
revoke all on function public.settle_reports() from public;
grant execute on function public.settle_reports() to anon, authenticated;

create or replace function public.vote_report(rid uuid, still boolean) returns text language plpgsql security definer set search_path = ''
as $$
declare r public.reports; uid uuid := auth.uid();
begin
  if uid is null then raise exception 'sign in first'; end if;
  perform public.settle_reports();
  select * into r from public.reports where id = rid for update;
  if r.id is null or r.kind = 'cam' or r.status <> 'live' or r.expires_at <= now() then return 'skip'; end if;
  insert into public.report_votes (report_id, user_id, still) values (rid, uid, still)
    on conflict (report_id, user_id) do update set still = excluded.still, at = now();
  update public.reports r2 set
    yes = (select count(*) from public.report_votes v where v.report_id = rid and v.still),
    no = (select count(*) from public.report_votes v where v.report_id = rid and not v.still),
    expires_at = now() + interval '1 hour'
  where r2.id = rid;
  return 'live';
end $$;
revoke all on function public.vote_report(uuid, boolean) from public, anon;
grant execute on function public.vote_report(uuid, boolean) to authenticated;
