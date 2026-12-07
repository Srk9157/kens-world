-- ken's-world V6.2: private contact inbox with atomic per-IP/email limits.
-- Additive migration. Does not modify existing posts, projects, or site settings.
begin;
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  email text not null check (char_length(email) between 3 and 254),
  subject text not null check (char_length(subject) between 3 and 140),
  message text not null check (char_length(message) between 10 and 5000),
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists contact_messages_created_at_idx on public.contact_messages(created_at desc);
alter table public.contact_messages enable row level security;
revoke all on public.contact_messages from anon, authenticated;
grant select, update, delete on public.contact_messages to authenticated;
grant all on public.contact_messages to service_role;

drop policy if exists "Contact owner can read" on public.contact_messages;
create policy "Contact owner can read" on public.contact_messages
  for select to authenticated using (public.is_blog_owner());
drop policy if exists "Contact owner can update" on public.contact_messages;
create policy "Contact owner can update" on public.contact_messages
  for update to authenticated using (public.is_blog_owner()) with check (public.is_blog_owner());
drop policy if exists "Contact owner can delete" on public.contact_messages;
create policy "Contact owner can delete" on public.contact_messages
  for delete to authenticated using (public.is_blog_owner());

create table if not exists public.contact_rate_limits (
  rate_key text primary key,
  window_started_at timestamptz not null default now(),
  attempts integer not null default 0
);
alter table public.contact_rate_limits enable row level security;
revoke all on public.contact_rate_limits from anon, authenticated;
grant all on public.contact_rate_limits to service_role;

-- Only the Vercel server's service_role may execute this function.
-- The RPC atomically checks limits and inserts a message in the same DB transaction.
create or replace function public.store_contact_message(
  p_name text, p_email text, p_subject text, p_message text,
  p_ip_key text, p_email_key text
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  ip_hits integer;
  email_hits integer;
begin
  if char_length(btrim(p_name)) not between 2 and 80
    or char_length(btrim(p_email)) not between 3 and 254
    or char_length(btrim(p_subject)) not between 3 and 140
    or char_length(btrim(p_message)) not between 10 and 5000
    or p_ip_key !~ '^ip:[a-f0-9]{64}$'
    or p_email_key !~ '^email:[a-f0-9]{64}$' then
    return false;
  end if;

  insert into public.contact_rate_limits(rate_key,window_started_at,attempts)
  values(p_ip_key,now(),1)
  on conflict (rate_key) do update set
    attempts=case when public.contact_rate_limits.window_started_at < now() - interval '1 hour'
      then 1 else public.contact_rate_limits.attempts + 1 end,
    window_started_at=case when public.contact_rate_limits.window_started_at < now() - interval '1 hour'
      then now() else public.contact_rate_limits.window_started_at end
  returning attempts into ip_hits;
  if ip_hits > 5 then return false; end if;

  insert into public.contact_rate_limits(rate_key,window_started_at,attempts)
  values(p_email_key,now(),1)
  on conflict (rate_key) do update set
    attempts=case when public.contact_rate_limits.window_started_at < now() - interval '1 hour'
      then 1 else public.contact_rate_limits.attempts + 1 end,
    window_started_at=case when public.contact_rate_limits.window_started_at < now() - interval '1 hour'
      then now() else public.contact_rate_limits.window_started_at end
  returning attempts into email_hits;
  if email_hits > 3 then return false; end if;

  insert into public.contact_messages(name,email,subject,message)
  values(btrim(p_name),lower(btrim(p_email)),btrim(p_subject),btrim(p_message));
  return true;
end;
$$;
revoke all on function public.store_contact_message(text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.store_contact_message(text,text,text,text,text,text) to service_role;
commit;
