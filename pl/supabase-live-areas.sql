-- Pitlean website: riders on the live map as coarse areas for signed-out visitors (Ali 08:25Z Dec 16).
-- Every visible rider (public.live_pos, updated in the last 3 minutes) is rounded to a 0.05 degree grid
-- (about 5 km), so only area centres and counts are public, never anyone's real position.
create or replace function public.live_areas()
returns table (lat double precision, lng double precision, n integer)
language sql stable security definer set search_path = ''
as $$
  select (round(p.lat::numeric * 20) / 20)::double precision as lat,
         (round(p.lng::numeric * 20) / 20)::double precision as lng,
         count(*)::integer as n
  from public.live_pos p
  where p.updated_at > now() - interval '3 minutes'
  group by 1, 2
$$;
revoke all on function public.live_areas() from public;
grant execute on function public.live_areas() to anon, authenticated;
