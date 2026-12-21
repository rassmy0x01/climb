-- Climb: phone notifications.
-- Safe to run more than once.
-- The app plans upcoming reminders into push_queue (it owns the game rules);
-- the notify function sends what is due, every 15 minutes.

create table if not exists public.push_subs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.push_queue (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  kind       text not null,
  title      text not null,
  body       text not null default '',
  send_at    timestamptz not null,
  sent_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists push_queue_due_idx on public.push_queue (send_at) where sent_at is null;

-- Signing keys for web push. No policies and no grants: only the notify function reads it.
create table if not exists public.push_keys (
  id   int primary key default 1 check (id = 1),
  keys jsonb not null
);

alter table public.push_subs  enable row level security;
alter table public.push_queue enable row level security;
alter table public.push_keys  enable row level security;

drop policy if exists "own subs" on public.push_subs;
create policy "own subs" on public.push_subs  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "own queue" on public.push_queue;
create policy "own queue" on public.push_queue for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.push_subs, public.push_queue to authenticated;

-- Run the sender every 15 minutes.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule(
  'climb-notify',
  '*/15 * * * *',
  $$ select net.http_post(
       url := 'https://qhycbolhdnxbebaiefqg.supabase.co/functions/v1/notify',
       headers := '{"Content-Type":"application/json"}'::jsonb,
       body := '{}'::jsonb
     ); $$
);
