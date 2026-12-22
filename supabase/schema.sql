-- My Year in Data — схема облачного хранения.
-- Выполните этот скрипт в Supabase: SQL Editor → New query → Run.

create table if not exists public.years (
  user_id uuid not null references auth.users (id) on delete cascade,
  year integer not null check (year between 2000 and 2100),
  data text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, year)
);

alter table public.years enable row level security;

drop policy if exists "Users can read own years" on public.years;
create policy "Users can read own years"
  on public.years for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own years" on public.years;
create policy "Users can insert own years"
  on public.years for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own years" on public.years;
create policy "Users can update own years"
  on public.years for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own years" on public.years;
create policy "Users can delete own years"
  on public.years for delete
  using (auth.uid() = user_id);
