-- Additive migration: friendship, friend-visible activity, groups, Steam rate limit.
-- Existing tables, identities, public galleries and private backups are untouched.
begin;
create table public.gaming_friendships (
 requester_id uuid not null references public.gaming_profiles(user_id) on delete cascade,
 recipient_id uuid not null references public.gaming_profiles(user_id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','accepted')),
 created_at timestamptz not null default now(),
 primary key (requester_id,recipient_id),
 check(requester_id<>recipient_id)
);
create unique index gaming_friend_pair on public.gaming_friendships(least(requester_id,recipient_id),greatest(requester_id,recipient_id));
create index gaming_friend_recipient on public.gaming_friendships(recipient_id);
alter table public.gaming_friendships enable row level security;
revoke all on public.gaming_friendships from public,anon,authenticated;
grant select,delete on public.gaming_friendships to authenticated;
grant insert(requester_id,recipient_id) on public.gaming_friendships to authenticated;
grant update(status) on public.gaming_friendships to authenticated;
create policy friend_select on public.gaming_friendships for select to authenticated using ((select auth.uid()) in (requester_id,recipient_id));
create policy friend_request on public.gaming_friendships for insert to authenticated with check ((select auth.uid())=requester_id and status='pending');
create policy friend_accept on public.gaming_friendships for update to authenticated using ((select auth.uid())=recipient_id and status='pending') with check ((select auth.uid())=recipient_id and status='accepted');
create policy friend_delete on public.gaming_friendships for delete to authenticated using ((select auth.uid()) in (requester_id,recipient_id));

create table public.gaming_activity (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.gaming_profiles(user_id) on delete cascade,
 game text not null default '' check(char_length(game)<=160),
 body text not null check(char_length(btrim(body)) between 1 and 280),
 created_at timestamptz not null default now()
);
create index gaming_activity_user_date on public.gaming_activity(user_id,created_at desc);
alter table public.gaming_activity enable row level security;
revoke all on public.gaming_activity from public,anon,authenticated;
grant select,delete on public.gaming_activity to authenticated;
grant insert(user_id,game,body) on public.gaming_activity to authenticated;
create policy activity_read on public.gaming_activity for select to authenticated using (
 (select auth.uid())=user_id or exists(select 1 from public.gaming_friendships f where f.status='accepted' and
 ((f.requester_id=(select auth.uid()) and f.recipient_id=gaming_activity.user_id) or (f.recipient_id=(select auth.uid()) and f.requester_id=gaming_activity.user_id)))
);
create policy activity_post on public.gaming_activity for insert to authenticated with check ((select auth.uid())=user_id);
create policy activity_delete on public.gaming_activity for delete to authenticated using ((select auth.uid())=user_id);

create table public.gaming_groups (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.gaming_profiles(user_id) on delete cascade,
 name text not null check(char_length(btrim(name)) between 2 and 60),
 game text not null default '' check(char_length(game)<=160),
 description text not null default '' check(char_length(description)<=300),
 created_at timestamptz not null default now()
);
create index gaming_groups_owner on public.gaming_groups(owner_id);
alter table public.gaming_groups enable row level security;
revoke all on public.gaming_groups from public,anon,authenticated;
grant select,delete on public.gaming_groups to authenticated;
grant insert(owner_id,name,game,description) on public.gaming_groups to authenticated;
create policy group_read on public.gaming_groups for select to authenticated using (true);
create policy group_insert on public.gaming_groups for insert to authenticated with check ((select auth.uid())=owner_id);
create policy group_delete on public.gaming_groups for delete to authenticated using ((select auth.uid())=owner_id);

create table public.gaming_group_members (
 group_id uuid not null references public.gaming_groups(id) on delete cascade,
 user_id uuid not null references public.gaming_profiles(user_id) on delete cascade,
 joined_at timestamptz not null default now(),
 primary key(group_id,user_id)
);
create index gaming_group_members_user on public.gaming_group_members(user_id);
alter table public.gaming_group_members enable row level security;
revoke all on public.gaming_group_members from public,anon,authenticated;
grant select,delete on public.gaming_group_members to authenticated;
grant insert(group_id,user_id) on public.gaming_group_members to authenticated;
-- Membership is visible to signed-in Hub users; UI explicitly explains this before joining.
create policy group_members_read on public.gaming_group_members for select to authenticated using (true);
create policy group_members_join on public.gaming_group_members for insert to authenticated with check ((select auth.uid())=user_id);
create policy group_members_leave on public.gaming_group_members for delete to authenticated using ((select auth.uid())=user_id or exists(select 1 from public.gaming_groups g where g.id=group_id and g.owner_id=(select auth.uid())));

-- Server-side rate limiting, not exposed to regular users.
create table public.gaming_steam_limits (
 user_id uuid primary key references auth.users(id) on delete cascade,
 requested_at timestamptz not null default now()
);
alter table public.gaming_steam_limits enable row level security;
revoke all on public.gaming_steam_limits from public,anon,authenticated;
grant select,insert,update on public.gaming_steam_limits to service_role;
create function public.gaming_steam_allow(p_user uuid) returns boolean language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
 insert into public.gaming_steam_limits as l(user_id,requested_at) values(p_user,now())
 on conflict(user_id) do update set requested_at=excluded.requested_at where l.requested_at < now()-interval '60 seconds'
 returning user_id into v_id;
 return v_id is not null;
end;
$$;
revoke all on function public.gaming_steam_allow(uuid) from public,anon,authenticated;
grant execute on function public.gaming_steam_allow(uuid) to service_role;
commit;
