-- Additive, hosted migration. Existing social data and local collections are untouched.
create table public.gaming_library_backups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  games jsonb not null check (jsonb_typeof(games) = 'array' and jsonb_array_length(games) <= 1500 and octet_length(games::text) <= 8388608),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);
alter table public.gaming_library_backups enable row level security;
revoke all on public.gaming_library_backups from anon, authenticated;
grant select, insert, update, delete on public.gaming_library_backups to authenticated;
create policy backup_read_own on public.gaming_library_backups for select to authenticated using ((select auth.uid()) = user_id);
create policy backup_insert_own on public.gaming_library_backups for insert to authenticated with check ((select auth.uid()) = user_id);
create policy backup_update_own on public.gaming_library_backups for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy backup_delete_own on public.gaming_library_backups for delete to authenticated using ((select auth.uid()) = user_id);

-- Public only after explicit publish; no private backup data is read by this table.
create table public.gaming_public_galleries (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 2 and 40),
  games jsonb not null check (jsonb_typeof(games) = 'array' and jsonb_array_length(games) <= 1500 and octet_length(games::text) <= 1048576),
  include_playtime boolean not null default false,
  include_wishlist boolean not null default false,
  owned_count integer not null check (owned_count between 0 and 1500),
  wanted_count integer not null check (wanted_count between 0 and 1500),
  updated_at timestamptz not null default now()
);
alter table public.gaming_public_galleries enable row level security;
revoke all on public.gaming_public_galleries from anon, authenticated;
grant select on public.gaming_public_galleries to anon, authenticated;
grant insert, update, delete on public.gaming_public_galleries to authenticated;
create policy gallery_read_published on public.gaming_public_galleries for select to anon, authenticated using (true);
create policy gallery_insert_own on public.gaming_public_galleries for insert to authenticated with check ((select auth.uid()) = user_id);
create policy gallery_update_own on public.gaming_public_galleries for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy gallery_delete_own on public.gaming_public_galleries for delete to authenticated using ((select auth.uid()) = user_id);
create index gaming_public_galleries_recent on public.gaming_public_galleries(updated_at desc);
