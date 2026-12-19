-- Press-and-hold menu on chat messages (applied live 2026-12-17 as migration dm_hold_menu). Client: pl/chatmenu.js
alter table public.dm_messages add column if not exists focus_at timestamptz, add column if not exists focus_by uuid, add column if not exists gone_at timestamptz;
create table if not exists public.dm_marks (
  uid uuid not null default auth.uid() references auth.users(id) on delete cascade,
  mid bigint not null references public.dm_messages(id) on delete cascade,
  star boolean not null default false, hide boolean not null default false, primary key (uid, mid));
alter table public.dm_marks enable row level security;
create policy "own marks read" on public.dm_marks for select to authenticated using (uid = (select auth.uid()));
create policy "own marks add" on public.dm_marks for insert to authenticated with check (uid = (select auth.uid()) and exists (select 1 from public.dm_messages m where m.id = mid and (m.sender = (select auth.uid()) or m.recipient = (select auth.uid()))));
create policy "own marks change" on public.dm_marks for update to authenticated using (uid = (select auth.uid())) with check (uid = (select auth.uid()));
create policy "own marks remove" on public.dm_marks for delete to authenticated using (uid = (select auth.uid()));
grant select, insert, update, delete on public.dm_marks to authenticated;
-- dm_are_friends(a,b): accepted friend_requests either way. dm_focus(msg, turn_on): participants + friends only, pings the other
-- rider (push kind 'focus'). dm_unsend(msg): sender only, body -> 'Message deleted', att null, gone_at now(). See the migration for bodies.

-- Dec 19 voice messages (migration dm_voice_messages): att.k may be 'aud' (v = 28-digit wave string, d = seconds);
-- bucket "dm" also allows audio/mp4, audio/x-m4a, audio/aac, audio/webm, audio/ogg, audio/mpeg.
