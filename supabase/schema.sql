-- Gaming Hub: only opt-in social data is shared; personal library stays in localStorage.
create table public.gaming_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 2 and 40),
  platform text not null check (platform in ('PC','Switch','Switch 2','PS5','PS4','Xbox Series','Xbox One','Mobile','Andere')),
  languages text not null default 'Deutsch' check (char_length(languages)<=80),
  playtimes text not null default '' check (char_length(playtimes)<=100),
  bio text not null default '' check (char_length(bio)<=300),
  contact text not null default '' check (char_length(contact)<=80),
  created_at timestamptz not null default now()
);
create table public.gaming_lfg (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.gaming_profiles(user_id) on delete cascade,
  game text not null check (char_length(btrim(game)) between 1 and 120),
  platform text not null check (platform in ('PC','Switch','Switch 2','PS5','PS4','Xbox Series','Xbox One','Mobile','Andere','Crossplay')),
  mode text not null check (mode in ('Koop','Multiplayer','Raid','Casual','Competitive','Andere')),
  details text not null default '' check (char_length(details)<=600),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(user_id,game,platform)
);
create index gaming_lfg_user_idx on public.gaming_lfg(user_id);
create index gaming_lfg_created_idx on public.gaming_lfg(created_at desc) where active;
create table public.gaming_lfg_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  post_id uuid not null references public.gaming_lfg(id) on delete cascade,
  reason text not null check(reason in ('Spam','Belästigung','Unangemessener Inhalt','Sonstiges')),
  created_at timestamptz not null default now(),
  unique(reporter_id,post_id)
);
create index gaming_lfg_reports_post_idx on public.gaming_lfg_reports(post_id);
alter table public.gaming_profiles enable row level security;
alter table public.gaming_lfg enable row level security;
alter table public.gaming_lfg_reports enable row level security;
revoke all on public.gaming_profiles,public.gaming_lfg,public.gaming_lfg_reports from public,anon,authenticated;
grant select,insert,update,delete on public.gaming_profiles,public.gaming_lfg to authenticated;
grant select,insert on public.gaming_lfg_reports to authenticated;
create policy profiles_read on public.gaming_profiles for select to authenticated using (true);
create policy profiles_insert on public.gaming_profiles for insert to authenticated with check ((select auth.uid())=user_id);
create policy profiles_update on public.gaming_profiles for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy profiles_delete on public.gaming_profiles for delete to authenticated using ((select auth.uid())=user_id);
create policy lfg_read on public.gaming_lfg for select to authenticated using ((active and created_at > now()-interval '30 days') or (select auth.uid())=user_id);
create policy lfg_insert on public.gaming_lfg for insert to authenticated with check ((select auth.uid())=user_id and created_at between now()-interval '1 minute' and now()+interval '1 minute');
create policy lfg_update on public.gaming_lfg for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy lfg_delete on public.gaming_lfg for delete to authenticated using ((select auth.uid())=user_id);
create policy reports_read on public.gaming_lfg_reports for select to authenticated using ((select auth.uid())=reporter_id);
create policy reports_insert on public.gaming_lfg_reports for insert to authenticated with check ((select auth.uid())=reporter_id);
