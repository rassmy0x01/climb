-- Climb: initial schema. Every row belongs to one user; nobody else can read or change it.
-- Safe to run more than once.

create table if not exists public.profiles (
  user_id    uuid primary key default auth.uid() references auth.users on delete cascade,
  started_at timestamptz not null default now(),
  seen_week  timestamptz          -- last closed week whose result screen was shown
);

create table if not exists public.ideas (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  title        text not null default '',
  platform     text not null check (platform in ('youtube','instagram')),
  status       text not null default 'bank'
               check (status in ('bank','active','ready','filmed','editing','published','dropped')),
  notes        text not null default '',
  hook         text not null default '',
  points       jsonb not null default '[]',
  script       text not null default '',
  shots        jsonb not null default '[]',
  refs         jsonb not null default '[]',
  pub_type     text check (pub_type in ('yt','reel','cut')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  status_at    timestamptz not null default now(),
  published_at timestamptz
);
create index if not exists ideas_user_idx on public.ideas (user_id);

-- LP log. Rank is never stored: the app replays this log.
create table if not exists public.events (
  id       uuid primary key default gen_random_uuid(),
  user_id  uuid not null default auth.uid() references auth.users on delete cascade,
  type     text not null check (type in ('idea','ready','yt','reel','cut')),
  idea_id  uuid references public.ideas on delete set null,
  parent   boolean not null default false,  -- a cut reel logged from a YouTube video
  at       timestamptz not null default now()
);
create index if not exists events_user_idx on public.events (user_id, at);

alter table public.profiles enable row level security;
alter table public.ideas    enable row level security;
alter table public.events   enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own ideas" on public.ideas;
create policy "own ideas" on public.ideas for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own events" on public.events;
create policy "own events" on public.events for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.profiles, public.ideas, public.events to authenticated;

-- Reference images: private bucket, each user's files under a folder named by their id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('refs', 'refs', false, 10485760, array['image/jpeg','image/png','image/webp','image/gif','image/heic'])
on conflict (id) do nothing;

drop policy if exists "own refs read" on storage.objects;
create policy "own refs read" on storage.objects for select to authenticated
  using (bucket_id = 'refs' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own refs write" on storage.objects;
create policy "own refs write" on storage.objects for insert to authenticated
  with check (bucket_id = 'refs' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "own refs delete" on storage.objects;
create policy "own refs delete" on storage.objects for delete to authenticated
  using (bucket_id = 'refs' and (storage.foldername(name))[1] = auth.uid()::text);
