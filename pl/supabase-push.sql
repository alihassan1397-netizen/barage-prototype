-- Pitlean push notifications (iPhone app). Applied 2026-12-15.
create extension if not exists pg_net with schema extensions;

create table if not exists public.push_tokens (
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null default 'ios',
  updated_at timestamptz not null default now()
);
alter table public.push_tokens enable row level security;
create policy "see own push tokens" on public.push_tokens for select to authenticated using (user_id = (select auth.uid()));
grant select on public.push_tokens to authenticated;
create index if not exists push_tokens_user on public.push_tokens(user_id);

-- a phone belongs to whoever signed in on it last
create or replace function public.push_register(tok text, plat text default 'ios') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or tok is null or length(tok) < 32 or length(tok) > 300 then return; end if;
  insert into public.push_tokens(token, user_id, platform, updated_at) values (tok, auth.uid(), coalesce(plat,'ios'), now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end $$;
create or replace function public.push_unregister(tok text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = tok and user_id = auth.uid();
$$;
revoke all on function public.push_register(text, text) from public, anon;
revoke all on function public.push_unregister(text) from public, anon;
grant execute on function public.push_register(text, text) to authenticated;
grant execute on function public.push_unregister(text) to authenticated;

select vault.create_secret('<random secret, set in Supabase Vault as push_secret>', 'push_secret', 'Pitlean: DB triggers -> push edge function');

create or replace function public.push_secret_ok(s text) returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'push_secret' and decrypted_secret = s);
$$;
revoke all on function public.push_secret_ok(text) from public, anon, authenticated;
grant execute on function public.push_secret_ok(text) to service_role;

-- hand an event to the push function (only when the rider has an iPhone registered)
create or replace function public.push_send(to_id uuid, ev jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if to_id is null or not exists (select 1 from public.push_tokens where user_id = to_id) then return; end if;
  perform net.http_post(
    url := 'https://qqylrwhldagfibiongkf.supabase.co/functions/v1/push',
    body := ev || jsonb_build_object('to', to_id),
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-push-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'push_secret' limit 1)),
    timeout_milliseconds := 8000);
exception when others then null; -- a push must never block a message or request
end $$;
revoke all on function public.push_send(uuid, jsonb) from public, anon, authenticated;

create or replace function public.push_on_dm() returns trigger
language plpgsql security definer set search_path = '' as $$
begin perform public.push_send(new.recipient, jsonb_build_object('k','dm','from',new.sender,'id',new.id)); return null; end $$;
create trigger push_dm after insert on public.dm_messages for each row execute function public.push_on_dm();

create or replace function public.push_on_fr() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status is distinct from 'pending') then
    perform public.push_send(new.to_id, jsonb_build_object('k','fr','from',new.from_id));
  elsif new.status = 'accepted' and tg_op = 'UPDATE' and old.status is distinct from 'accepted' then
    perform public.push_send(new.from_id, jsonb_build_object('k','fra','from',new.to_id));
  end if;
  return null;
end $$;
create trigger push_fr after insert or update of status on public.friend_requests for each row execute function public.push_on_fr();

create or replace function public.push_on_inv() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status is distinct from 'pending') then
    perform public.push_send(new.to_id, jsonb_build_object('k','inv','from',new.from_id));
  elsif new.status = 'accepted' and tg_op = 'UPDATE' and old.status is distinct from 'accepted' then
    perform public.push_send(new.from_id, jsonb_build_object('k','inva','from',new.to_id));
  end if;
  return null;
end $$;
create trigger push_inv after insert or update of status on public.ride_invites for each row execute function public.push_on_inv();

-- new speed-cam report waiting for approval: tell the admin
create or replace function public.push_on_report() returns trigger
language plpgsql security definer set search_path = '' as $$
declare adm uuid;
begin
  if new.status = 'pending' then
    select id into adm from public.profiles where username = 'alighoxt';
    if adm is not null and adm is distinct from new.by_user then
      perform public.push_send(adm, jsonb_build_object('k','cam','from',new.by_user));
    end if;
  end if;
  return null;
end $$;
create trigger push_report after insert on public.reports for each row execute function public.push_on_report();

-- Dec 17 2026 fix: the push function reads these tables with the service key, but service_role had no SELECT on
-- them, so every message push stopped with {"skipped":"gone"}. Applied live 09:07Z.
grant select on public.dm_messages, public.profiles, public.app_state, public.blocks, public.friend_requests, public.ride_invites, public.push_tokens to service_role;
grant delete on public.push_tokens to service_role;
