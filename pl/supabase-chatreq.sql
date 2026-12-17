-- Chat requests (Ali, Dec 17): your first message to a rider is a chat request.
-- You can't send a second one until they accept. Riders who are friends, or who have
-- both already written to each other, chat freely. Replying also counts as accepting.
create table if not exists public.dm_requests(
  sender uuid not null references auth.users(id) on delete cascade,
  recipient uuid not null references auth.users(id) on delete cascade default auth.uid(),
  status text not null check (status in ('accepted','declined')),
  at timestamptz not null default now(),
  primary key (sender, recipient),
  check (sender <> recipient)
);
alter table public.dm_requests enable row level security;
create policy "see own chat requests" on public.dm_requests for select to authenticated
  using ((select auth.uid()) in (sender, recipient));
create policy "answer chat request" on public.dm_requests for insert to authenticated
  with check (recipient = (select auth.uid()));
create policy "change answer" on public.dm_requests for update to authenticated
  using (recipient = (select auth.uid())) with check (recipient = (select auth.uid()));
grant select, insert, update on public.dm_requests to authenticated;
alter table public.dm_requests replica identity full;
alter publication supabase_realtime add table public.dm_requests;

create or replace function public.dm_can_send(s uuid, r uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from dm_requests q where q.status = 'accepted' and ((q.sender = s and q.recipient = r) or (q.sender = r and q.recipient = s)))
      or exists (select 1 from friend_requests f where f.status = 'accepted' and ((f.from_id = s and f.to_id = r) or (f.from_id = r and f.to_id = s)))
      or exists (select 1 from dm_messages m where m.sender = r and m.recipient = s)
      or not exists (select 1 from dm_messages m where m.sender = s and m.recipient = r)
$$;
revoke execute on function public.dm_can_send(uuid, uuid) from public, anon, authenticated;

create or replace function public.dm_request_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.dm_can_send(new.sender, new.recipient) then
    raise exception 'Chat request pending' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger dm_request_guard before insert on public.dm_messages
  for each row execute function public.dm_request_guard();
