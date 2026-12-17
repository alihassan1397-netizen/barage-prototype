-- Message status ticks (Ali Dec 17): delivered_at + dm_mark_delivered(); applied as migration dm_delivered_at
alter table public.dm_messages add column if not exists delivered_at timestamptz;
update public.dm_messages set delivered_at = coalesce(read_at, created_at) where delivered_at is null and read_at is not null;
-- dm_before_insert also sets new.delivered_at := null
create or replace function public.dm_mark_delivered() returns void language sql set search_path to '' as $$
  update public.dm_messages set delivered_at = now() where recipient = (select auth.uid()) and delivered_at is null; $$;
create or replace function public.dm_mark_read(other uuid) returns void language sql set search_path to '' as $$
  update public.dm_messages set read_at = now(), delivered_at = coalesce(delivered_at, now())
  where recipient = (select auth.uid()) and sender = other and read_at is null; $$;
grant execute on function public.dm_mark_delivered() to authenticated;
grant update (delivered_at) on public.dm_messages to authenticated; -- authenticated only has column-level UPDATE (read_at), so this is needed
