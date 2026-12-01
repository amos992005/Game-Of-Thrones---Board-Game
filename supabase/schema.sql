-- Optional, manual, atomic installation. Never adopt or modify an existing relation.
begin;
do $$
begin
  perform pg_advisory_xact_lock(hashtext('public.agot_game_saves'));
  if to_regclass('public.agot_game_saves') is null then
    CREATE TABLE IF NOT EXISTS public.agot_game_saves (
      owner uuid primary key default auth.uid(),
      state jsonb not null
    );
    -- Fail closed if another (non-cooperating) installer won the name race.
    if not exists (select 1 from pg_class where oid = 'public.agot_game_saves'::regclass and xmin = pg_current_xact_id()::text::xid) then
      raise exception 'Namespace collision; installation cancelled';
    end if;
    -- Only reached for a newly created table in this transaction.
    alter table public.agot_game_saves enable row level security;
    create policy agot_owner on public.agot_game_saves for all to authenticated
      using (auth.uid() = owner) with check (auth.uid() = owner);
    revoke all on public.agot_game_saves from public, anon, authenticated;
    grant select, insert, update on public.agot_game_saves to authenticated;
  end if;
end $$;
commit;
