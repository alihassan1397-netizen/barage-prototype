-- Pitlean social layer: chats are in migration direct_messages (applied 2026-12-15).
-- This file: live positions, public photos bucket, friend requests.
create table if not exists public.live_pos (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  spd real check (spd is null or spd between 0 and 400),
  riding boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.live_pos enable row level security;
create policy "see visible riders" on public.live_pos for select to authenticated
  using (user_id = (select auth.uid())
    or (updated_at > now() - interval '3 minutes'
        and not exists (select 1 from public.blocks b where (b.blocker = live_pos.user_id and b.blocked = (select auth.uid())) or (b.blocker = (select auth.uid()) and b.blocked = live_pos.user_id))));
create policy "share own position" on public.live_pos for insert to authenticated with check (user_id = (select auth.uid()));
create policy "move own position" on public.live_pos for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "stop sharing" on public.live_pos for delete to authenticated using (user_id = (select auth.uid()));
grant select, insert, update, delete on public.live_pos to authenticated;
create or replace function public.live_pos_stamp() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger live_pos_stamp before insert or update on public.live_pos for each row execute function public.live_pos_stamp();
alter table public.live_pos replica identity full;
alter publication supabase_realtime add table public.live_pos;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 3145728, array['image/jpeg','image/webp','image/png'])
on conflict (id) do nothing;
create policy "media upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = (select auth.uid())::text);

create table if not exists public.friend_requests (
  from_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  to_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','rejected')),
  created_at timestamptz not null default now(),
  primary key (from_id, to_id),
  check (from_id <> to_id)
);
alter table public.friend_requests enable row level security;
create policy "see own requests" on public.friend_requests for select to authenticated
  using ((select auth.uid()) in (from_id, to_id));
create policy "send request" on public.friend_requests for insert to authenticated
  with check (from_id = (select auth.uid()) and status = 'pending'
    and exists (select 1 from public.profiles p where p.id = to_id)
    and not exists (select 1 from public.friend_requests f where f.from_id = friend_requests.to_id and f.to_id = friend_requests.from_id)
    and not exists (select 1 from public.blocks b where (b.blocker = to_id and b.blocked = from_id) or (b.blocker = from_id and b.blocked = to_id)));
create policy "answer request" on public.friend_requests for update to authenticated
  using (to_id = (select auth.uid())) with check (to_id = (select auth.uid()) and status in ('accepted','rejected'));
create policy "remove request or friend" on public.friend_requests for delete to authenticated
  using ((select auth.uid()) in (from_id, to_id));
grant select, insert, delete on public.friend_requests to authenticated;
grant update (status) on public.friend_requests to authenticated;
alter table public.friend_requests replica identity full;
alter publication supabase_realtime add table public.friend_requests;

-- Delete chat (for you only) + friends list on profiles (Dec 15)
create table if not exists public.dm_clears(owner uuid not null references auth.users(id) on delete cascade default auth.uid(), peer uuid not null references auth.users(id) on delete cascade, before timestamptz not null default now(), primary key(owner,peer));
alter table public.dm_clears enable row level security;
create policy dm_clears_own on public.dm_clears for all to authenticated using (owner=auth.uid()) with check (owner=auth.uid());
grant select,insert,update,delete on public.dm_clears to authenticated;
create or replace function public.dm_clear(other uuid) returns timestamptz language sql security invoker set search_path=public as $$
 insert into dm_clears(owner,peer,before) values (auth.uid(),other,now()) on conflict (owner,peer) do update set before=now() returning before $$;
grant execute on function public.dm_clear(uuid) to authenticated;
create or replace function public.friends_of(who uuid) returns table(id uuid, username text, name text, avatar text, city text) language sql stable security definer set search_path=public as $$
 select p.id, p.username, p.pub->>'name', p.pub->>'avatar', p.pub->>'city'
 from friend_requests f join profiles p on p.id = case when f.from_id=who then f.to_id else f.from_id end
 where f.status='accepted' and (f.from_id=who or f.to_id=who)
   and not exists(select 1 from blocks b where (b.blocker=auth.uid() and b.blocked in (who,p.id)) or (b.blocked=auth.uid() and b.blocker in (who,p.id)))
 order by lower(p.username) $$;
revoke all on function public.friends_of(uuid) from public, anon;
grant execute on function public.friends_of(uuid) to authenticated;

-- Ride invites (Dec 15): invited rider answers; meetup pin shared on the row
create table if not exists public.ride_invites(from_id uuid not null default auth.uid() references auth.users(id) on delete cascade, to_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending' check (status in ('pending','accepted','rejected','cancelled')), pin_lat double precision, pin_lng double precision, pin_by uuid,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), primary key(from_id,to_id), check (from_id<>to_id));
-- RLS: select/update/delete by either rider; insert only as sender, pending, not blocked. Trigger ri_guard: only the invited rider accepts/rejects a pending invite; only the sender re-invites.
-- Realtime publication + replica identity full.
