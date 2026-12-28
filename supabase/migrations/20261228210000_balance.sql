-- One small summary of every match, so that the balance of the game rests on real ones. It belongs to nobody: no name, no account, no room.
-- Anybody can send one, so what stands here can be invented; it is a help for deciding and nothing in the game follows from it.
create table private.balance (
  id uuid primary key, -- made for this summary alone
  at timestamptz not null default now(),
  version text not null,
  mode text not null,
  map text not null,
  people int not null,
  bots int not null,
  secs int not null,
  alone boolean not null, -- never more than one human in it
  result jsonb, -- final score: the two teams, or everybody, best first
  rules jsonb not null, -- custom rules, {} is Standard
  parts jsonb not null -- { people: { id: [taken, kills, deaths, wins] }, bots: the same }
);
create index on private.balance (at);
alter table private.balance enable row level security;
revoke all on private.balance from public, anon, authenticated;

create function public.report_balance(p_match jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare
  m jsonb := private.object(p_match, 10000, 'match');
  m_id uuid := private.uuid(m->>'id');
  m_rules jsonb := private.object(m->'rules', 4000, 'rules');
  m_parts jsonb := private.object(m->'parts', 10000, 'parts');
  side text;
  e record;
  n int;
begin
  -- 500 MB are all there is, and the accounts need them too; 15000 matches of the largest size are 150. Whoever floods this costs us balance
  -- data and nothing else, and it says nothing, because nobody should send again
  if (select count(*) from private.balance where at > now() - interval '1 hour') >= 200 or (select count(*) from private.balance) >= 15000 then
    return;
  end if;
  if m->>'version' is null or m->>'version' !~ '^[A-Za-z0-9 .,_-]{1,40}$' then
    perform private.refuse('impossible: version');
  end if;
  for e in select key, value from jsonb_each(m_rules) loop
    perform private.name(e.key, 'rules');
    if jsonb_typeof(e.value) = 'array' then -- what is banned
      if exists (select from jsonb_array_elements(e.value) v where jsonb_typeof(v) <> 'string') then
        perform private.refuse('impossible: rules');
      end if;
      perform private.name(v, 'rules') from jsonb_array_elements_text(e.value) v;
    elsif jsonb_typeof(e.value) = 'string' then
      perform private.name(e.value #>> '{}', 'rules');
    elsif jsonb_typeof(e.value) not in ('number', 'boolean') then
      perform private.refuse('impossible: rules');
    end if;
  end loop;
  foreach side in array array['people', 'bots'] loop
    for e in select key, value from jsonb_each(private.object(m_parts->side, 10000, 'parts')) loop
      perform private.name(e.key, 'parts');
      if jsonb_typeof(e.value) <> 'array' or jsonb_array_length(e.value) <> 4 then
        perform private.refuse('impossible: parts');
      end if;
      n := private.whole(e.value->0, 0, 1000, 'taken');
      perform private.whole(e.value->1, 0, 20000, 'kills'), private.whole(e.value->2, 0, 20000, 'deaths'), private.whole(e.value->3, 0, n, 'wins');
    end loop;
  end loop;
  if m->'result' <> 'null' then
    if jsonb_typeof(m->'result') <> 'array' or jsonb_array_length(m->'result') > 100 then
      perform private.refuse('impossible: result');
    end if;
    perform private.whole(v, 0, 1000000, 'result') from jsonb_array_elements(m->'result') v;
  end if;
  insert into private.balance (id, version, mode, map, people, bots, secs, alone, result, rules, parts)
  values (m_id, m->>'version', private.name(m->>'mode', 'mode'), private.name(m->>'map', 'map'), private.whole(m->'people', 1, 100, 'people'),
    private.whole(m->'bots', 0, 100, 'bots'), private.whole(m->'secs', 10, 4 * 3600, 'secs'), private.yes(m->'alone', 'alone'),
    nullif(m->'result', 'null'), m_rules, jsonb_build_object('people', m_parts->'people', 'bots', m_parts->'bots'))
  on conflict do nothing;
end $$;
revoke all on function public.report_balance from public, anon, authenticated;
grant execute on function public.report_balance to anon, authenticated;

-- ---------- to read it, in the SQL editor of Supabase:
--   select * from private.balance_use where mode = '*' and version = '*' and side = 'people' and not custom;
-- `*` is all of them together. Few matches say little, `matches` says how many a line rests on.
-- custom: with rules that are not Standard; that everything is unlocked (`open`) makes nobody stronger and does not count as one.
-- use: share of the players who had it, wins: share of those who won, kd: kills for each death
create view private.balance_use with (security_invoker = true) as
with side as (
  select b.version, b.mode, b.rules - 'open' <> '{}' as custom, s.side, s.players, b.parts->s.side as parts
  from private.balance b cross join lateral (values ('people', b.people), ('bots', b.bots)) s (side, players)
),
crowd as (
  select coalesce(version, '*') as version, coalesce(mode, '*') as mode, custom, side, sum(players) as players
  from side
  group by custom, side, grouping sets ((), (version), (mode), (version, mode))
),
part as (
  select coalesce(version, '*') as version, coalesce(mode, '*') as mode, custom, side, p.key as part, count(*) as matches,
    sum((p.value->>0)::int) as taken, sum((p.value->>1)::int) as kills, sum((p.value->>2)::int) as deaths, sum((p.value->>3)::int) as won
  from side cross join lateral jsonb_each(parts) p
  group by custom, side, p.key, grouping sets ((), (version), (mode), (version, mode))
)
select side, custom, version, mode, part, matches, taken, kills, deaths, round(taken::numeric / nullif(players, 0), 3) as use,
  round(won::numeric / nullif(taken, 0), 3) as wins, round(kills::numeric / nullif(deaths, 0), 2) as kd
from part join crowd using (version, mode, custom, side)
order by side desc, custom, version, mode, taken desc;

-- what is played, and how long it takes
create view private.balance_matches with (security_invoker = true) as
select version, mode, map, rules - 'open' <> '{}' as custom, count(*) as matches, count(*) filter (where alone) as alone, round(avg(people), 1) as people,
  round(avg(bots), 1) as bots, round(avg(secs) / 60, 1) as minutes
from private.balance
group by 1, 2, 3, 4
order by matches desc;

revoke all on private.balance_use, private.balance_matches from public, anon, authenticated;
