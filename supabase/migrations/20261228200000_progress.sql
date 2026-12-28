-- What a player has earned: XP, prestige, statistics, the card. All of it is counted here and nowhere else, out of what the browser says
-- has happened. The numbers of XP and levels are those of src/game/levels.js, test/progress.mjs compares the two.

-- Tables and helpers nobody outside ever needs. The API does not show this schema, and nobody has a right in it
create schema private;
revoke all on schema private from public, anon, authenticated;

-- A match can be reported before the settings were saved for the first time. The row for it has `changed` 0 and is not shown, so the game
-- still finds an empty account there and save_profile() puts the settings of the player into it, whatever is counted already.
alter table public.profiles
  alter name set default '',
  alter color set default '#ffffff',
  alter settings set default '{}',
  alter changed set default 0,
  add xp bigint not null default 0 check (xp >= 0), -- since the last prestige
  add prestige int not null default 0 check (prestige >= 0),
  add best bigint not null default 0, -- most points in one match
  add looks jsonb not null default '{}'; -- place -> id of what is worn there
alter policy "own row" on public.profiles using (id = (select auth.uid()) and changed > 0);

create table public.weapons (
  player uuid references public.profiles on delete cascade,
  id text,
  k bigint not null,
  heads bigint not null,
  primary key (player, id)
);
create table public.modes (
  player uuid references public.profiles on delete cascade,
  id text,
  matches bigint not null,
  wins bigint not null,
  k bigint not null,
  d bigint not null,
  a bigint not null,
  secs bigint not null,
  pts bigint not null,
  shots bigint not null,
  hits bigint not null,
  primary key (player, id)
);
create table public.medals (
  player uuid references public.profiles on delete cascade,
  id text,
  n bigint not null,
  primary key (player, id)
);
-- the last 50 of each player
create table public.matches (
  player uuid references public.profiles on delete cascade,
  id uuid,
  at bigint not null, -- when it ended, in milliseconds
  report jsonb not null,
  primary key (player, id)
);
create index on public.matches (player, at desc);
-- Every match that was ever counted, a few bytes each: so none counts twice, however late it is sent again, and nobody plays two at once
create table private.counted (
  player uuid references public.profiles on delete cascade,
  id uuid,
  began bigint not null,
  ended bigint not null,
  primary key (player, id)
);
create index on private.counted (player, ended);

alter table public.weapons enable row level security;
alter table public.modes enable row level security;
alter table public.medals enable row level security;
alter table public.matches enable row level security;
alter table private.counted enable row level security;
-- No policy and no right: progress() is the way to read them, and it only knows whoever asks
revoke all on public.weapons, public.modes, public.medals, public.matches, private.counted from public, anon, authenticated;

-- ---------- helpers
-- The answer for what will never be accepted, however often it is sent. PostgREST makes the status 422 out of it. Everything else that goes
-- wrong is worth another try
create function private.refuse(why text) returns void language plpgsql set search_path = '' as $$
begin
  raise exception '%', why using errcode = 'PT422';
end $$;

create function private.me() returns uuid language plpgsql stable set search_path = '' as $$
begin
  -- a session outlives its account for up to an hour
  if not exists (select from auth.users where id = auth.uid()) then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

-- a whole number from `low` to `high`
create function private.whole(v jsonb, low numeric, high numeric, what text) returns bigint language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(v) is distinct from 'number' or v::numeric <> trunc(v::numeric) or v::numeric not between low and high then
    perform private.refuse('impossible: ' || what);
  end if;
  return v::numeric::bigint;
end $$;

create function private.yes(v jsonb, what text) returns boolean language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(v) is distinct from 'boolean' then
    perform private.refuse('impossible: ' || what);
  end if;
  return v::boolean;
end $$;

-- The name of a weapon, mode, map or medal. Which ones there are is not asked: the game gets further ones without a migration, and a list
-- that lags behind would throw away honest matches
create function private.name(v text, what text) returns text language plpgsql immutable set search_path = '' as $$
begin
  if v is null or v !~ '^[A-Za-z0-9_-]{1,24}$' then
    perform private.refuse('impossible: ' || what);
  end if;
  return v;
end $$;

create function private.uuid(v text) returns uuid language plpgsql immutable set search_path = '' as $$
begin
  if v is null or v !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    perform private.refuse('impossible: id');
  end if;
  return v::uuid;
end $$;

-- an object that is not too large
create function private.object(v jsonb, bytes int, what text) returns jsonb language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(v) is distinct from 'object' or octet_length(v::text) > bytes then
    perform private.refuse('impossible: ' || what);
  end if;
  return v;
end $$;

-- xpOf() and startOf() of src/game/levels.js
create function private.xp_of(pts bigint, done boolean, won boolean, humans boolean) returns bigint language sql immutable set search_path = '' as $$
  select case when humans then x else (x + 1) / 2 end -- half, and rounded up as Math.round() does
  from (select pts + case when done then 500 + case when won then 250 else 0 end else 0 end as x) t
$$;
create function private.start_of(level bigint) returns bigint language sql immutable set search_path = '' as $$
  select (level - 1) * 1000 + 240 * (level - 1) * (level - 2) / 2
$$;

-- everything about one player, in the shape of src/progress.js; somebody without a row has the same with nothing in it
create function private.totals(me uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'xp', coalesce(p.xp, 0),
    'prestige', coalesce(p.prestige, 0),
    'best', coalesce(p.best, 0),
    'looks', coalesce(p.looks, '{}'),
    'weapons', (select coalesce(jsonb_object_agg(id, jsonb_build_array(k, heads)), '{}') from public.weapons where player = me),
    'modes', (select coalesce(jsonb_object_agg(id, to_jsonb(m) - 'player' - 'id'), '{}') from public.modes m where player = me),
    'medals', (select coalesce(jsonb_object_agg(id, n), '{}') from public.medals where player = me),
    'matches', (select coalesce(jsonb_agg(report order by at desc, id), '[]') from public.matches where player = me)
  )
  from (select 1) one left join public.profiles p on p.id = me
$$;

-- ---------- what the game calls
create function public.progress() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  return private.totals(private.me());
end $$;

-- Counts one match, once. Refuses what cannot have happened; what is merely unlikely counts, because the match runs on the computer of the
-- player, and nothing stronger can be won with an invented one.
create function public.report_match(p_report jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  r jsonb := private.object(p_report, 8000, 'report');
  m_id uuid := private.uuid(r->>'id');
  m_mode text;
  m_map text;
  m_won boolean;
  m_done boolean;
  m_humans boolean;
  m_secs bigint;
  m_began bigint;
  m_ended bigint;
  m_pts bigint;
  m_k bigint;
  m_d bigint;
  m_a bigint;
  m_shots bigint;
  m_hits bigint;
  clock bigint := extract(epoch from clock_timestamp()) * 1000;
  fast bigint; -- more kills than this do not fit into the time
  armed bigint := 0;
  e record;
begin
  -- One report of a player after the other: whoever comes second waits here and then sees what the first has counted
  insert into public.profiles (id) values (me) on conflict do nothing;
  perform from public.profiles where id = me for update;
  if exists (select from private.counted where player = me and id = m_id) then
    return private.totals(me);
  end if;

  m_mode := private.name(r->>'mode', 'mode');
  m_map := private.name(r->>'map', 'map');
  m_done := private.yes(r->'done', 'done');
  m_humans := private.yes(r->'humans', 'humans');
  if r->'won' is distinct from 'null' then -- that is a draw
    m_won := private.yes(r->'won', 'won');
  end if;
  -- A match with double time takes 18 minutes, one with many rounds longer
  m_secs := private.whole(r->'secs', 10, 4 * 3600, 'secs');
  -- Twelve players and the fastest respawn of the custom rules give a few kills a second if every enemy dies the moment they are back. One
  -- a second is already far beyond what anybody reaches, very good players make one in five. A kill is worth 100 points, 200 to 400 with
  -- the medals of somebody who kills in a row, so 200 points a second are ten times theirs: this only stops what is invented
  fast := 10 + m_secs;
  m_k := private.whole(r->'k', 0, fast, 'k');
  m_d := private.whole(r->'d', 0, fast, 'd');
  m_a := private.whole(r->'a', 0, fast, 'a');
  m_pts := private.whole(r->'pts', 0, 2000 + 200 * m_secs, 'pts');
  -- the fastest weapon fires 18 times a second. Hits are not always below that: a grenade is a hit without a shot
  m_shots := private.whole(r->'shots', 0, 100 + 40 * m_secs, 'shots');
  m_hits := private.whole(r->'hits', 0, 100 + 40 * m_secs, 'hits');
  for e in select key, value from jsonb_each(private.object(r->'weapons', 8000, 'weapons')) loop
    perform private.name(e.key, 'weapons');
    if jsonb_typeof(e.value) <> 'array' or jsonb_array_length(e.value) <> 2 then
      perform private.refuse('impossible: weapons');
    end if;
    armed := armed + private.whole(e.value->0, 0, fast, 'weapons');
    perform private.whole(e.value->1, 0, (e.value->0)::numeric, 'headshots');
  end loop;
  if armed > m_k then
    perform private.refuse('impossible: more kills with weapons than kills');
  end if;
  for e in select key, value from jsonb_each(private.object(r->'medals', 8000, 'medals')) loop
    perform private.name(e.key, 'medals');
    perform private.whole(e.value, 0, fast, 'medals');
  end loop;

  -- No match is older than these tables. Apart from that any time in the past is right, a guest sends everything when they sign in
  m_ended := private.whole(r->'at', extract(epoch from timestamptz '2026-12-01 00:00Z') * 1000, clock + 86400000, 'at');
  m_began := m_ended - m_secs * 1000;
  if m_ended > clock + 120000 then
    raise exception 'the clock is ahead, try again later' using errcode = 'PT503'; -- by then it has happened
  end if;
  -- No more play than time has passed. Clocks are set and two computers never agree, so matches may overlap a little, but only by a part
  -- of the shorter one, or any number of short ones would fit into the same moment
  if exists (
    select from private.counted
    where player = me and ended > m_began and began < m_ended
      and least(ended, m_ended) - greatest(began, m_began) > least(30000, least(ended - began, m_ended - m_began) / 4)
  ) then
    perform private.refuse('impossible: two matches at once');
  end if;
  -- 288 matches of five minutes fill a whole day. Every one is remembered for ever, so nobody may send thousands of short ones
  if (select count(*) from private.counted where player = me and ended between m_ended - 43200000 and m_ended + 43200000) >= 400 then
    perform private.refuse('impossible: so many matches in a day');
  end if;

  insert into private.counted (player, id, began, ended) values (me, m_id, m_began, m_ended);
  update public.profiles
    set xp = xp + private.xp_of(m_pts, m_done, coalesce(m_won, false), m_humans), best = greatest(best, m_pts)
    where id = me;
  insert into public.weapons as t (player, id, k, heads)
    select me, key, (value->>0)::numeric, (value->>1)::numeric from jsonb_each(r->'weapons')
    on conflict (player, id) do update set k = t.k + excluded.k, heads = t.heads + excluded.heads;
  insert into public.medals as t (player, id, n)
    select me, key, value::numeric from jsonb_each(r->'medals')
    on conflict (player, id) do update set n = t.n + excluded.n;
  -- whoever leaves has not won
  insert into public.modes as t (player, id, matches, wins, k, d, a, secs, pts, shots, hits)
    values (me, m_mode, 1, case when m_done and m_won then 1 else 0 end, m_k, m_d, m_a, m_secs, m_pts, m_shots, m_hits)
    on conflict (player, id) do update set matches = t.matches + 1, wins = t.wins + excluded.wins, k = t.k + excluded.k, d = t.d + excluded.d,
      a = t.a + excluded.a, secs = t.secs + excluded.secs, pts = t.pts + excluded.pts, shots = t.shots + excluded.shots, hits = t.hits + excluded.hits;
  -- There are far fewer of each in the game. Without an end, invented names would fill the database
  if greatest((select count(*) from public.weapons where player = me), (select count(*) from public.medals where player = me),
      (select count(*) from public.modes where player = me)) > 200 then
    perform private.refuse('impossible: too many names');
  end if;
  insert into public.matches (player, id, at, report)
    values (me, m_id, m_ended, jsonb_build_object('id', m_id, 'at', m_ended, 'mode', m_mode, 'map', m_map, 'secs', m_secs, 'won', m_won,
      'done', m_done, 'humans', m_humans, 'pts', m_pts, 'k', m_k, 'd', m_d, 'a', m_a, 'shots', m_shots, 'hits', m_hits));
  delete from public.matches where player = me and id in (select id from public.matches where player = me order by at desc, id offset 50);
  return private.totals(me);
end $$;

-- Starts over at level 1, for one more prestige. Two calls at once are one: the second one finds no XP any more
create function public.prestige() returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
begin
  update public.profiles set xp = 0, prestige = prestige + 1 where id = me and xp >= private.start_of(50);
  if not found then
    perform private.refuse('level 50 is not reached');
  end if;
  return private.totals(me);
end $$;

-- What is worn: place -> id. Whether an id exists and has been earned is looked up in the tables of the game by everybody who sees it
create function public.save_looks(p_looks jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := private.me();
  e record;
begin
  for e in select key, value from jsonb_each(private.object(p_looks, 2000, 'looks')) loop
    if e.key !~ '^[A-Za-z0-9_.-]{1,32}$' or jsonb_typeof(e.value) <> 'string' then
      perform private.refuse('impossible: looks');
    end if;
    perform private.name(e.value #>> '{}', 'looks');
  end loop;
  insert into public.profiles as p (id, looks) values (me, p_looks) on conflict (id) do update set looks = excluded.looks;
end $$;

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.progress, public.report_match, public.prestige, public.save_looks from public, anon, authenticated;
grant execute on function public.progress, public.report_match, public.prestige, public.save_looks to authenticated;
