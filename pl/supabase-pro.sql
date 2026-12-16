-- Pitlean Pro ("Pitlean fam") membership, Dec 16 2026.
-- Run once in Supabase > SQL editor. Safe to run again.
--
-- Pro status lives in its own table, NOT in profiles: riders can update their own profiles row,
-- so a flag there could be switched on by anyone. Riders can only READ their own row here.
-- Rows are written by: start_trial() (one 7-day trial per account), admin_set_pro() (admin @alighoxt,
-- for testing), and later the App Store / RevenueCat webhook (service role).
-- Nothing here ever deletes ride data. Losing Pro only locks detail views and drops you from the leaderboard.

create table if not exists public.pro_members (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  plan       text not null default 'trial' check (plan in ('trial', 'monthly', 'yearly', 'comp')),
  pro_until  timestamptz not null,
  trial_used boolean not null default false,
  source     text not null default 'admin' check (source in ('trial', 'admin', 'appstore', 'revenuecat')),
  updated_at timestamptz not null default now()
);
alter table public.pro_members enable row level security;

drop policy if exists "read own membership" on public.pro_members;
create policy "read own membership" on public.pro_members for select to authenticated
  using ((select auth.uid()) = user_id or (select public.is_admin()));

revoke all on public.pro_members from anon, authenticated;
grant select on public.pro_members to authenticated;

-- is this rider Pro right now?
create or replace function public.is_pro(uid uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.pro_members m where m.user_id = uid and m.pro_until > now())
$$;
revoke all on function public.is_pro(uuid) from public, anon;
grant execute on function public.is_pro(uuid) to authenticated;

-- my membership, for the app
create or replace function public.my_pro()
returns table (active boolean, plan text, pro_until timestamptz, trial_used boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce(m.pro_until > now(), false), m.plan, m.pro_until, coalesce(m.trial_used, false)
  from (select (select auth.uid()) as uid) me
  left join public.pro_members m on m.user_id = me.uid
$$;
revoke all on function public.my_pro() from public, anon;
grant execute on function public.my_pro() to authenticated;

-- one free 7-day trial per account (until App Store billing replaces this with an introductory offer)
create or replace function public.start_trial()
returns timestamptz language plpgsql volatile security definer set search_path = '' as $$
declare u uuid := auth.uid(); t timestamptz;
begin
  if u is null then raise exception 'not signed in'; end if;
  if exists (select 1 from public.pro_members where user_id = u and (trial_used or pro_until > now())) then
    raise exception 'trial_used';
  end if;
  t := now() + interval '7 days';
  insert into public.pro_members (user_id, plan, pro_until, trial_used, source)
  values (u, 'trial', t, true, 'trial')
  on conflict (user_id) do update set plan = 'trial', pro_until = t, trial_used = true, source = 'trial', updated_at = now();
  return t;
end $$;
revoke all on function public.start_trial() from public, anon;
grant execute on function public.start_trial() to authenticated;

-- admin test switch: days > 0 gives Pro for that many days, 0 ends it now. Keeps trial_used as it was.
create or replace function public.admin_set_pro(target text, days integer)
returns timestamptz language plpgsql volatile security definer set search_path = '' as $$
declare u uuid; t timestamptz;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select id into u from public.profiles where username = lower(trim(leading '@' from target));
  if u is null then raise exception 'no rider @%', target; end if;
  t := case when days > 0 then now() + make_interval(days => days) else now() end;
  insert into public.pro_members (user_id, plan, pro_until, source)
  values (u, 'comp', t, 'admin')
  on conflict (user_id) do update set plan = 'comp', pro_until = t, source = 'admin', updated_at = now();
  return t;
end $$;
revoke all on function public.admin_set_pro(text, integer) from public, anon;
grant execute on function public.admin_set_pro(text, integer) to authenticated;

-- leaderboard: everyone can SEE it, only active Pro members are ranked (featured).
-- Your own row always comes back; when you're not Pro its rank is null and the app shows "Join the Pitlean fam".
drop function if exists public.leaderboard(text, integer);
create function public.leaderboard(metric text, lim integer default 100)
returns table (id uuid, username text, pub jsonb, val numeric, rnk bigint, is_me boolean, pro boolean)
language sql stable security definer set search_path = '' as $$
  with base as (
    select p.id, p.username, p.pub,
      coalesce(case when metric in ('km','wk','rides','lean') and jsonb_typeof(p.pub -> metric) = 'number' then (p.pub ->> metric)::numeric end, 0) as val,
      exists (select 1 from public.pro_members m where m.user_id = p.id and m.pro_until > now()) as pro
    from public.profiles p
    where p.username is not null
      and not exists (select 1 from public.blocks b where (b.blocker = p.id and b.blocked = (select auth.uid())) or (b.blocker = (select auth.uid()) and b.blocked = p.id))
  ), ranked as (
    select base.*, rank() over (order by base.val desc) as rnk, row_number() over (order by base.val desc, base.username) as rn
    from base where base.pro
  )
  select r.id, r.username,
    jsonb_build_object('name', r.pub->'name', 'avatar', r.pub->'avatar', 'bikes', r.pub->'bikes', 'city', r.pub->'city'),
    r.val, r.rnk, r.id = (select auth.uid()), true
  from ranked r
  where r.rn <= least(greatest(coalesce(lim, 100), 1), 500) or r.id = (select auth.uid())
  union all
  select b.id, b.username, jsonb_build_object('name', b.pub->'name', 'avatar', b.pub->'avatar', 'bikes', b.pub->'bikes', 'city', b.pub->'city'),
    b.val, null, true, false
  from base b where b.id = (select auth.uid()) and not b.pro
  order by rnk nulls last, username;
$$;
revoke all on function public.leaderboard(text, integer) from public, anon;
grant execute on function public.leaderboard(text, integer) to authenticated;
