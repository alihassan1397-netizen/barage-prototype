-- ===== Red light camera reports (Dec 16, migration reports_red_light) =====
-- New report kind 'red' (Red light cam). Works like a speed camera: waits for admin approval,
-- never expires, no "still there" votes, only the admin deletes it.
alter table public.reports drop constraint if exists reports_kind_check;
alter table public.reports add constraint reports_kind_check check (kind in ('cam', 'red', 'tap', 'crash'));

create or replace function public.reports_before_insert() returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.by_user := auth.uid();
  if new.by_user is null then raise exception 'sign in first'; end if;
  if (select count(*) from public.reports where by_user = new.by_user and created_at > now() - interval '1 hour') >= 15 then
    raise exception 'too many reports, try again later';
  end if;
  new.yes := 0; new.no := 0; new.created_at := now(); new.reviewed_by := null; new.reviewed_at := null;
  if new.kind in ('cam', 'red') then
    new.status := case when public.is_admin() then 'live' else 'pending' end;
    new.expires_at := null;
  else
    new.status := 'live';
    new.expires_at := now() + interval '1 hour';
  end if;
  return new;
end $$;

create or replace function public.remove_report(rid uuid) returns void language plpgsql security definer set search_path = ''
as $$
begin
  -- cameras (speed + red light): only the admin can delete them. Head-taps and crashes: the admin or whoever reported it.
  if not (public.is_admin() or exists (select 1 from public.reports where id = rid and by_user = auth.uid() and kind not in ('cam', 'red'))) then raise exception 'not allowed'; end if;
  update public.reports set status = 'gone' where id = rid;
end $$;

create or replace function public.vote_report(rid uuid, still boolean) returns text language plpgsql security definer set search_path = ''
as $$
declare r public.reports; uid uuid := auth.uid();
begin
  if uid is null then raise exception 'sign in first'; end if;
  perform public.settle_reports();
  select * into r from public.reports where id = rid for update;
  if r.id is null or r.kind in ('cam', 'red') or r.status <> 'live' or r.expires_at <= now() then return 'skip'; end if;
  insert into public.report_votes (report_id, user_id, still) values (rid, uid, still)
    on conflict (report_id, user_id) do update set still = excluded.still, at = now();
  update public.reports r2 set
    yes = (select count(*) from public.report_votes v where v.report_id = rid and v.still),
    no = (select count(*) from public.report_votes v where v.report_id = rid and not v.still),
    expires_at = now() + interval '1 hour'
  where r2.id = rid;
  return 'live';
end $$;

create or replace function public.settle_reports() returns void language plpgsql security definer set search_path = ''
as $$
begin
  -- majority "still there" after a quiet hour: one more hour, votes start over
  with keep as (
    update public.reports set expires_at = now() + interval '1 hour', yes = 0, no = 0
    where kind not in ('cam', 'red') and status = 'live' and expires_at <= now() and yes > no
    returning id)
  delete from public.report_votes v using keep where v.report_id = keep.id;
  -- otherwise (no votes, a tie, or more "not there"): gone
  update public.reports set status = 'gone'
  where kind not in ('cam', 'red') and status = 'live' and expires_at <= now();
end $$;

-- push to the admin: k stays 'cam' (camera to review), what = 'cam' or 'red'
create or replace function public.push_on_report() returns trigger
language plpgsql security definer set search_path = '' as $$
declare adm uuid;
begin
  if new.status = 'pending' then
    select id into adm from public.profiles where username = 'alighoxt';
    if adm is not null and adm is distinct from new.by_user then
      perform public.push_send(adm, jsonb_build_object('k','cam','what',new.kind,'from',new.by_user));
    end if;
  end if;
  return null;
end $$;
