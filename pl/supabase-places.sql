-- ===== Suggested places (Ali 16 Dec 2026): garages, hangout spots, food spots, cafes =====
-- Anyone signed in suggests a place (optionally with a photo); it shows on everyone's map only after
-- the admin (username 'alighoxt', see is_admin() in supabase-setup.sql) approves it.
-- Photos for a place also wait for approval. Photo files live in the public "media" bucket (<uid>/place-*.jpg).

create table if not exists public.places (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('garage', 'hangout', 'food', 'cafe')),
  name text not null check (char_length(name) between 1 and 60),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  by_user uuid not null default auth.uid() references auth.users on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'live', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists places_status_idx on public.places (status);
alter table public.places enable row level security;

create table if not exists public.place_photos (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references public.places on delete cascade,
  url text not null check (char_length(url) < 600),
  by_user uuid not null default auth.uid() references auth.users on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'live', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists place_photos_place_idx on public.place_photos (place_id, status);
alter table public.place_photos enable row level security;

create or replace function public.places_before_insert() returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.by_user := auth.uid();
  if new.by_user is null then raise exception 'sign in first'; end if;
  if (select count(*) from public.places where by_user = new.by_user and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many suggestions, try again tomorrow';
  end if;
  new.name := btrim(new.name); new.created_at := now(); new.reviewed_at := null;
  new.status := case when public.is_admin() then 'live' else 'pending' end;
  return new;
end $$;
drop trigger if exists places_before_insert on public.places;
create trigger places_before_insert before insert on public.places for each row execute function public.places_before_insert();

create or replace function public.place_photos_before_insert() returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.by_user := auth.uid();
  if new.by_user is null then raise exception 'sign in first'; end if;
  if (select count(*) from public.place_photos where by_user = new.by_user and created_at > now() - interval '1 day') >= 40 then
    raise exception 'too many photos, try again tomorrow';
  end if;
  -- only photos stored in the sender's own folder of the media bucket
  if new.url not like '%/storage/v1/object/public/media/' || new.by_user::text || '/%' then raise exception 'bad photo link'; end if;
  if not exists (select 1 from public.places p where p.id = new.place_id and (p.status = 'live' or p.by_user = new.by_user)) then
    raise exception 'place not found';
  end if;
  new.created_at := now(); new.reviewed_at := null;
  new.status := case when public.is_admin() then 'live' else 'pending' end;
  return new;
end $$;
drop trigger if exists place_photos_before_insert on public.place_photos;
create trigger place_photos_before_insert before insert on public.place_photos for each row execute function public.place_photos_before_insert();

drop policy if exists "see places" on public.places;
create policy "see places" on public.places for select using (status = 'live' or by_user = (select auth.uid()) or public.is_admin());
drop policy if exists "suggest places" on public.places;
create policy "suggest places" on public.places for insert to authenticated with check (by_user = (select auth.uid()));
drop policy if exists "see place photos" on public.place_photos;
create policy "see place photos" on public.place_photos for select using (status = 'live' or by_user = (select auth.uid()) or public.is_admin());
drop policy if exists "add place photos" on public.place_photos;
create policy "add place photos" on public.place_photos for insert to authenticated with check (by_user = (select auth.uid()));
grant select on public.places, public.place_photos to anon, authenticated;
grant insert on public.places, public.place_photos to authenticated;

-- admin: approve or dismiss a place (its own creator's photos follow the place)
create or replace function public.review_place(pid uuid, approve boolean) returns void language plpgsql security definer set search_path = ''
as $$
declare st text := case when approve then 'live' else 'rejected' end;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.places set status = st, reviewed_at = now() where id = pid;
  update public.place_photos ph set status = st, reviewed_at = now()
    from public.places p where p.id = pid and ph.place_id = pid and ph.status = 'pending' and ph.by_user = p.by_user;
end $$;
create or replace function public.review_place_photo(phid uuid, approve boolean) returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.place_photos set status = case when approve then 'live' else 'rejected' end, reviewed_at = now() where id = phid;
end $$;
-- admin: take an approved place off the map again
create or replace function public.remove_place(pid uuid) returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.places set status = 'rejected', reviewed_at = now() where id = pid;
end $$;
revoke all on function public.review_place(uuid, boolean) from public, anon;
revoke all on function public.review_place_photo(uuid, boolean) from public, anon;
revoke all on function public.remove_place(uuid) from public, anon;
grant execute on function public.review_place(uuid, boolean) to authenticated;
grant execute on function public.review_place_photo(uuid, boolean) to authenticated;
grant execute on function public.remove_place(uuid) to authenticated;

-- admin list: everything waiting, with who sent it
create or replace function public.admin_places() returns table (kind text, id uuid, place_id uuid, name text, pkind text, lat double precision, lng double precision, url text, status text, created_at timestamptz, username text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return query
    select 'place'::text, p.id, p.id, p.name, p.kind, p.lat, p.lng,
      (select ph.url from public.place_photos ph where ph.place_id = p.id and ph.by_user = p.by_user order by ph.created_at limit 1),
      p.status, p.created_at, pr.username
      from public.places p left join public.profiles pr on pr.id = p.by_user where p.status = 'pending'
    union all
    select 'photo'::text, ph.id, p.id, p.name, p.kind, p.lat, p.lng, ph.url, ph.status, ph.created_at, pr.username
      from public.place_photos ph join public.places p on p.id = ph.place_id left join public.profiles pr on pr.id = ph.by_user
      where ph.status = 'pending' and p.status = 'live'
    order by 10 desc limit 300;
end $$;
revoke all on function public.admin_places() from public, anon;
grant execute on function public.admin_places() to authenticated;

-- ===== Place types v2 (Ali 16 Dec 09:43Z): Garage, Hangout / food, Photo op =====
-- Food and Cafe spots join Hangout / food; new type 'photo' = a scenic spot for photos and videos.
update public.places set kind = 'hangout' where kind in ('food', 'cafe');
alter table public.places drop constraint if exists places_kind_check;
alter table public.places add constraint places_kind_check check (kind in ('garage', 'hangout', 'photo'));
