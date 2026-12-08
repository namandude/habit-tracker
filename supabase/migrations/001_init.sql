create table public.user_trackers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  habits jsonb not null default '[]'::jsonb,
  threshold integer not null default 5,
  logs jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_trackers enable row level security;

create policy "Users can view own tracker"
  on public.user_trackers for select using (auth.uid() = user_id);
create policy "Users can insert own tracker"
  on public.user_trackers for insert with check (auth.uid() = user_id);
create policy "Users can update own tracker"
  on public.user_trackers for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can delete own tracker"
  on public.user_trackers for delete using (auth.uid() = user_id);
