create table public.game_saves (owner uuid primary key references auth.users on delete cascade, state jsonb not null);
alter table public.game_saves enable row level security;
create policy own_saves on public.game_saves for all to authenticated using (auth.uid() = owner) with check (auth.uid() = owner);
