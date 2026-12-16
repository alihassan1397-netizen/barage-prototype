-- Admin-editable app pictures (Ali 06:47Z Dec 16): yellow "Change photo" buttons for the admin.
-- Everyone reads; only public.is_admin() can write. Images live in storage bucket "media" under the admin's own folder.
create table if not exists public.site_media (
  key text primary key check (key ~ '^[a-z0-9-]{1,40}$'),
  url text not null check (url like 'https://qqylrwhldagfibiongkf.supabase.co/storage/v1/object/public/media/%'),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
alter table public.site_media enable row level security;
drop policy if exists "site_media read" on public.site_media;
create policy "site_media read" on public.site_media for select to anon, authenticated using (true);
drop policy if exists "site_media admin write" on public.site_media;
create policy "site_media admin write" on public.site_media for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.site_media to anon, authenticated;
grant insert, update, delete on public.site_media to authenticated;
