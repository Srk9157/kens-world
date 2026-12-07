-- Ken's-world V6.4 — apply to ken's-world-blog only.
-- Additive changes; no existing posts or projects modified.
begin;
create table if not exists public.post_comments (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.posts(id) on delete cascade,
 author_name text not null check (char_length(author_name) between 2 and 60),
 body text not null check (char_length(body) between 5 and 1200),
 ip_fingerprint text not null,
 approved boolean not null default false,
 created_at timestamptz not null default now()
);
create index if not exists post_comments_public_idx on public.post_comments(post_id,created_at desc) where approved;
create index if not exists post_comments_rate_idx on public.post_comments(ip_fingerprint,created_at desc);
alter table public.post_comments enable row level security;
revoke all on public.post_comments from public, anon, authenticated;
grant select, update, delete on public.post_comments to authenticated;
drop policy if exists "Owner manage comments" on public.post_comments;
create policy "Owner manage comments" on public.post_comments for all to authenticated
 using (public.is_blog_owner()) with check (public.is_blog_owner());

create table if not exists public.post_reactions (
 post_id uuid not null references public.posts(id) on delete cascade,
 ip_fingerprint text not null,
 created_at timestamptz not null default now(),
 primary key(post_id,ip_fingerprint)
);
alter table public.post_reactions enable row level security;
revoke all on public.post_reactions from public, anon, authenticated;

create or replace function public.submit_blog_comment(
 p_post_id uuid, p_name text, p_body text, p_ip_fingerprint text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
 if char_length(trim(p_name)) not between 2 and 60
    or char_length(trim(p_body)) not between 5 and 1200
    or char_length(p_ip_fingerprint) <> 64 then return false; end if;
 perform pg_advisory_xact_lock(hashtext(p_ip_fingerprint));
 if (select count(*) from public.post_comments
     where ip_fingerprint=p_ip_fingerprint and created_at > now()-interval '1 hour') >= 3 then
    return false;
 end if;
 insert into public.post_comments(post_id,author_name,body,ip_fingerprint)
 select p.id,trim(p_name),trim(p_body),p_ip_fingerprint
 from public.posts p where p.id=p_post_id and p.published
   and (p.scheduled_at is null or p.scheduled_at<=now());
 return found;
end $$;
revoke execute on function public.submit_blog_comment(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.submit_blog_comment(uuid,text,text,text) to service_role;

create or replace function public.react_to_blog_post(p_post_id uuid,p_ip_fingerprint text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
 if char_length(p_ip_fingerprint) <> 64 then return false; end if;
 insert into public.post_reactions(post_id,ip_fingerprint)
 select p.id,p_ip_fingerprint from public.posts p where p.id=p_post_id
 and p.published and (p.scheduled_at is null or p.scheduled_at <= now())
 on conflict do nothing;
 return found;
end $$;
revoke execute on function public.react_to_blog_post(uuid,text) from public,anon,authenticated;
grant execute on function public.react_to_blog_post(uuid,text) to service_role;
commit;
