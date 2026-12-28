-- What follows a player to every computer. One row for each account, and nobody reaches the row of somebody else.
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) <= 16),
  color text not null check (color ~ '^#[0-9a-f]{6}$'),
  settings jsonb not null check (jsonb_typeof(settings) = 'object' and octet_length(settings::text) <= 20000),
  changed bigint not null -- when the player changed it, in milliseconds: the later change wins, see src/account.js
);
alter table public.profiles enable row level security;

-- Supabase gives everybody every right on a new table. Here nobody has any, and each one is given by itself
revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;
create policy "own row" on public.profiles for select to authenticated using (id = (select auth.uid()));

-- Saves name, colour and settings, unless a later change is there already. Gives back what counts now.
create function public.save_profile(p_name text, p_color text, p_settings jsonb, p_changed bigint) returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  -- a clock that is ahead would win for ever
  at bigint := least(p_changed, (extract(epoch from now()) * 1000)::bigint);
  out public.profiles;
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  insert into public.profiles as p (id, name, color, settings, changed)
  values (me, p_name, p_color, p_settings, at)
  on conflict (id) do update
    set name = excluded.name, color = excluded.color, settings = excluded.settings, changed = excluded.changed
    where p.changed <= excluded.changed;
  select * into out from public.profiles where id = me;
  return out;
end $$;

-- Everything that belongs to the account hangs on its line in auth.users and goes with it.
create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.save_profile, public.delete_account from public, anon, authenticated;
grant execute on function public.save_profile, public.delete_account to authenticated;
