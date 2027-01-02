# Guide to the game

How everything in TRIGGER//IMPACT is built and why. Written for Claude: read chapter 1 once, then only the chapter of the part you are about to change, and correct it in the same commit. It describes only how things are now: what was before is in the git history.

What stands elsewhere is not repeated here: paths, commands and every test are in [README.md](../README.md), working rules and the style of models and sounds in [CLAUDE.md](../CLAUDE.md), the look of a map in [map-overhaul.md](map-overhaul.md). Balance numbers live in the code and are named here only by their constant, because they change.

## Contents

| Before you change                                     | read                                                                                    |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------- |
| anything at all                                       | [1 The whole in one page](#1-the-whole-in-one-page)                                     |
| start-up, the frame, pausing, loading                 | [2 Start-up and the frame](#2-start-up-and-the-frame)                                   |
| rules, damage, score, modes, spawns, streaks          | [3 The match](#3-the-match)                                                             |
| messages, rooms, what happens when the host leaves    | [4 Network](#4-network)                                                                 |
| walking, jumping, collisions                          | [5 Movement and collision](#5-movement-and-collision)                                   |
| shooting, sights, recoil, input, calling a streak     | [6 Soldiers and the player at this machine](#6-soldiers-and-the-player-at-this-machine) |
| numbers of a weapon, a grenade, a streak              | [7 Weapons as data](#7-weapons-as-data)                                                 |
| a model                                               | [8 Models](#8-models)                                                                   |
| a clip, a hand, the weapon on the screen, a soldier   | [9 Animation](#9-animation)                                                             |
| bots                                                  | [10 Bots](#10-bots)                                                                     |
| geometry, colours or light of a map                   | [11 Maps](#11-maps)                                                                     |
| shaders, shadows, post-processing, anything about fps | [12 Drawing](#12-drawing)                                                               |
| particles, holes, fire, smoke                         | [13 Effects](#13-effects)                                                               |
| a sound, music                                        | [14 Sound](#14-sound)                                                                   |
| killcam, Play of the Game, podium                     | [15 Replays and the end of a match](#15-replays-and-the-end-of-a-match)                 |
| HUD, menus, keys, settings                            | [16 Interface](#16-interface)                                                           |
| the account, what is saved in the database            | [19 Account](#19-account)                                                               |
| levels, prestige, the player card, statistics         | [20 Levels, prestige and the player card](#20-levels-prestige-and-the-player-card)      |
| the build, a test                                     | [17 Build and tests](#17-build-and-tests)                                               |
| nothing yet, you want to add something                | [18 Recipes](#18-recipes)                                                               |

## 1 The whole in one page

One HTML file runs everything. There is no server: one of the players is the **host**, and a match against bots is the same thing with nobody else in the room. So there is one code path for alone and together, and every rule has to be written as if somebody else were asking for it.

```
input ─► Local (this player) ─► Mover, ViewModel, Combat.shoot
                │ req({k, …})                      "I hit you", "I threw this"
                ▼
        host: handle() ─► REQUESTS[k]              checks it, applies the rules
                │ emit({k, …})
                ▼
        everybody: EVENTS[k]                       changes state, shows it, films it
                ▼
        World · FX · Sound · Avatar · Hud · Replay
```

Five ideas explain most of the code:

1. **Whoever acts decides what they hit, the host decides what it does.** Shooting feels exact whatever the ping is, and still nobody can hand out damage the rules do not allow.
2. **Tables instead of cases.** A weapon, grenade, streak, material, mode, role, medal, sound or key is a line in a table, and all code reads the line. If you are about to write `if (id === 'm79')`, add a field instead. Bots, HUD, loadout page, killcam and tests then know the new thing by themselves.
3. **One thing, one source.** The same clip moves the hands in the first person, the soldier seen from outside, the killcam and the time a bot needs. Players and bots have the same body, `Soldier`, and it only takes keys. The same model is in the hand, in the air, on the ground and on the loadout page. When two of them disagree, somebody has copied something.
4. **Everything is made by code.** Geometry, textures and part of the sounds come out of functions. Only baked light, recordings, grips and pictures of maps are files, and each of them is made by a script in the root folder; never edit a `*.bake.js` or `src/weapons/grips.js` by hand.
5. **Nothing may stall.** Whatever takes longer than a few milliseconds is a generator with `yield`, or is done at the start behind the loading screen.

Words the code uses everywhere:

| Word        | Meaning                                                                                                               |
| ----------- | --------------------------------------------------------------------------------------------------------------------- |
| `G`, `game` | the match, an instance of `Game`                                                                                      |
| `p`         | a player (or a bot): name, health, score, role                                                                        |
| `p.s`       | the state of a body: place `p`, speed `v`, `yaw`, `pitch`, `crouch`, `weapon`, `act`. This is what goes over the wire |
| `mv`        | a `Mover`, the physics of a body. Only the own player and the bots of the host have one                               |
| `body`      | the `Soldier` of a bot (`p.brain.body`); the own player is one too, `G.local`. `G.bodyOf(p)` finds either             |
| `hands`     | the `HandClock` of a soldier: which clip its hands are busy with, and how far it is                                   |
| `vm`        | the `ViewModel`, hands and weapon in the first person                                                                 |
| `it`        | an item in a slot: weapon id, `mag`, `res`                                                                            |
| `ctx`       | the shared objects (`game`, `world`, `fx`, `sound`, `vm`, …), copied into whoever needs them                          |
| `ms`        | the state of the mode                                                                                                 |
| act         | the clip somebody is playing, as a number everybody knows                                                             |
| slot        | on a map, one of the 18 names in `MATS` a colour and texture is given to; at a player, one of `SLOTS`                 |
| anchor      | a place on a weapon that a hand holds                                                                                 |

Conventions that are easy to break:

- Metres, seconds, radians, y up. Yaw 0 looks along -z. In the tables of clips and models angles are degrees.
- `V(x, y, z)` makes a new vector. Hot code reuses vectors, so `clone()` whatever you keep.
- `damp(a, b, rate, dt)` instead of a fixed share per frame, or it behaves differently at 60 and at 240 Hz.
- What only looks random may use `Math.random()`. Whatever has to be the same every time (geometry, sounds) uses `rng(seed)` or `noise()`.
- No German, no names of players in logs, comments that say why.

## 2 Start-up and the frame

**Files:** `src/main.js`, `src/stock.js`, `src/pace.js`, `src/effort.js`, `src/room.js`, `src/capture.js`, `src/ui/loading.js`, `src/game/arrival.js`, `src/ui/veil.js`, `src/entry.js`, `src/crew.js`, `src/worker.js`, `src/parcel.js`, `src/survey.js`, `src/store.js`.

`boot()` creates everything once and connects it: settings, `Account`, `Renderer`, `Sound`, `World`, which stays empty until the first map is there, `FX`, `ViewModel`, `Net`, `Input`, then `Game`, `Local`, `Hud`, `Stage`, `Menu`, `Lobby`, `Finish`, `Room`, `Capture`. Then a random map for the view behind the menu comes from the other thread. The soldier, up close and from afar, comes from a third thread (`makeBodies()`). The menu waits only for what it shows itself (`Stock.first()`): one soldier, the map, the pictures of the own weapons. `Stock` (`src/stock.js`) then builds every model there is and compiles every shader in small steps behind the menu (`work()`), and draws all of it once behind the cover of the first match (`draw()`), because whatever is made in the middle of a fight costs a visible hitch. That goes for what lies in the scene empty until it is needed as well, like smoke, fire and burn marks: a driver finishes a shader only when something is drawn with it. Props, weapons and `MAT` get in there by themselves; **a new material anywhere else has to be handed to it** (`samples()`, `ORNAMENTS()`, `sampleZone()`), and `test/stalls.mjs` says what is missing. It keeps one piece of each material for good and pins the shaders: three.js throws a shader away with the last thing that wears it.

The match never touches the page. It calls functions of an object `ui` (`onStart`, `onEnd`, `feed`, `replay`, `points`, `chat` …) that `main.js` fills in.

One frame, in this order:

1. `pace.tick()` decides whether this refresh of the monitor gets a picture at all.
2. `world.update()`: the clock of water, wind and drift.
3. `step()`: a piece of map loading (`game.work()`), `input.poll()`, `game.update()`, `local.update()`.
4. `hud.draw()`, the camera of the menu and `stage`, `fx.update()`, panels, then `R.render()`. Behind the cover of the way into a match none of this happens.

- **The loading screen says what is loading:** the download (in the single file in megabytes, `IMPACT_PART` in `build.mjs`), then `STEPS` in `src/ui/loading.js`. Only what really takes place at that moment, and nothing waits for the text. Something further to load is a line in `STEPS` and a `loading()` in front of it in `boot()`.
- **A hidden tab goes on.** Browsers stop drawing there, so a worker sends a message every 33 ms and the match runs on by `step(dt, false)`. The host may look at another tab without freezing everybody.
- **Pausing:** a menu stops a match only when nobody else is connected (`net.alone`), and not behind the quick loadout key (`paused()`).
- **Too slow a machine:** everybody should see 60 pictures a second (`STEADY` in `src/pace.js`). At the very first start a few pictures behind the loading screen say where to begin (`begin()`). Then `Effort` (`src/effort.js`) looks at the pace of a match. The resolution goes down in small steps, to `LEAST`, then the quality; with less than `FAR` of the pace the quality goes down at once. After `FINE` seconds with room to spare it tries one step up, first the resolution, then the quality, and not again on this visit if that was too much. If less work did not bring more pictures (`HELPED`), something else is slow: everything comes back and it rests for `REST` seconds. What it found is kept in `localStorage` (`impact-room`), so the next visit does not begin with stutter. It never touches the setting the player has saved. The settings say what is lowered, and choosing a quality, also the same one again, starts from the top.
- **How it really ran:** `Tally` (`src/pace.js`) counts how long the pictures of the last match stayed and how much of that the processor needed. It goes into the bug report under `Pace`: slow pictures with little work on the processor mean the graphics card. It also says how fast it ran with smoke or fire about, in smoke and during the films, each beside the rest of the match, and when the longest picture came; another thing to watch is one more line of `goingOn` in `src/main.js`.
- **Limit of the frame rate:** `Pace` leaves out whole refreshes. Any other number would show some pictures longer than others.
- **Room:** six-character codes, `#code` in the address as an invitation. The seat is kept in `sessionStorage`, so a reload leads back to the same score. Whoever was the host of an empty room gets it back at once (`reloaded()`), everybody else looks for the room first. Looking never locks a button: whoever starts something else meanwhile gives up the search (`giveUp()`). What stands behind `?` in the address is not the game's: `inviteLink()` does not pass it on and `clearAddress()` removes it; only the dev build keeps it, for `?broker=`. A match against bots opens a room too (`room.announce()`), so friends can come in at any time; nothing waits for it, without internet the match simply goes on alone. The shooting range stays private.
- **Mouse and full screen:** always the mouse first; full screen uses up the click the browser demands for both (`src/capture.js`).

### Other threads

Working out a map and making the sounds takes seconds of pure arithmetic, so workers do it while the page builds its models or goes on drawing.

- **One bundle for both:** `src/entry.js` wakes up `main.js` in a page and `worker.js` in a worker. What runs in a worker must not need a page when it is imported.
- **A map is `survey(def)`** (`src/survey.js`): geometry, light, collisions, space, plants, ways of the bots, places for soldiers, plans of the radar. Only data and the classes listed in `KINDS` (`src/parcel.js`) may be in what it gives, no function, mesh, material or texture: those are made by `World.enter()`. Something new about a map that takes time belongs in there, not into the match.
- **`parcel.js` hands it over:** large tables change owner instead of being copied, objects get their class back, and what is one thing stays one. `test/parcel.mjs` compares it with a map worked out on the spot.
- **`Surveyor`** (`src/crew.js`) has one job at a time, the latest map asked for. `Game.travel()` waits for it, or runs `survey()` itself bit by bit where there is no worker: in tests with their own clock, and if the worker fails. So it stays a generator with a `yield` at least every 20 ms.
- **Sounds** come one after the other from `sounds()` (`src/audio/bank.js`), those of the menu first. The menu does not wait for them, `readying()` does.
- **Data on the website are files of their own** (`src/store.js`), fetched when they are needed and kept by the browser for good: a first start loads the code, one light and the recordings, the lights of the other maps follow on the side (`fetchAhead()`).

### The way into a match

Nobody stands on a map while somebody else still builds it, and nothing is left to be done once the countdown runs.

1. The host calls `goOn()`: `decide()` settles mode, map and teams, and `load` tells everybody.
2. `expect()` closes the cover (`cut`, with `Veil` on it: name and picture of the map, blurred because it is made for a small card, and a bar). Behind it `readying()` gets the map, waits for the sounds if they are not ready yet, builds the soldiers with their weapons, then draws the whole map once and goes on drawing until the pictures come evenly, for `SETTLE` at most.
3. Each player answers with `ready`. The host starts once nobody is left in `awaited`, or after `PATIENCE`. `start` then only puts people on the map.

- **Coming in at the podium:** `init` brings what `Podium.gather()` has settled (`fin`), so whoever comes sees the best three, the awards and the vote, with the headline MATCH OVER because they have neither won nor lost. If `load` arrives while the map of that podium is still worked out, `queue()` leaves it out and goes straight to the next match. `ready` names the map it is meant for, or the host would take the one for the podium as the one for the next match.
- **Coming into a running match** goes the same way: `queue()` keeps `init` or `start` for a map that is not there yet, and everything after it, in order until it is. The host puts nobody on the map who is still in `awaited`; `init` and `start` are answered with `ready` too.
- **The next map is worked out during the podium** (`ahead()`), as soon as it is known; with a vote, once everybody has voted and there is a winner. `setMap(id, true, true)` keeps it until it is asked for.
- **The host leaves meanwhile:** `hurry()` does the rest in one go, because the heir has to carry on.
- **If it fails**, `ui.onStuck()` leads back to the menu with a message. If the graphics driver gives up, `veil.broken()` offers to reload.
- **In menus** a map that is worked out behind the open page shows as a thin line at the top edge.
- **Tests with their own clock** have `game.patient = false` (`test/_page.mjs`): then `goOn()` starts at once.

`window.NG` holds all these objects, only in the dev build. The tests live on it.

## 3 The match

**Files:** `src/game.js` (state), `src/game/*.js` (one part each, copied onto `Game.prototype`), `src/game/rules/*.js` (one file per mode with own rules). In every method of these parts `this` is the match. No two parts may use the same name for something; the start-up stops if they do.

### State and flow

`phase` goes `menu` → `lobby` → `play` → `end`. Beside it `wait` is the countdown (the match stands still, one can look around) and `hold` the pause while the room changes hands. `cfg` is what the lobby sets: mode, map, bots, `rules` (see [Custom rules](#custom-rules)), and with `anyMode` and `rot` whether chance or a vote picks the next one (`src/game/vote.js`).

- **Requests** are what a player asks for: `req(m)` on any machine → `handle()` on the host → `REQUESTS` in `src/game/host.js`. Everything in `m` comes from a stranger: check numbers with `num`, vectors with `vec`, keys with `hasOwn`, the name of a player with `cleanName()`, a loadout with `cleanLoadout()`, and clamp them.
- **Events** are what has happened: `emit(e)` on the host → `EVENTS` in `src/game/events.js` on every machine, the host included. State changes in the handler of the event, never beside it, otherwise guests drift away from the host.
- Parts bring their own handlers and are merged in: `IMPACT_EVENTS`, `GADGET_EVENTS`, `AREA_EVENTS`, `PING_EVENTS`, `RULE_EVENTS`, `ROLE_EVENTS`, `RULE_REQUESTS`.
- `init` gives a latecomer the whole match at once. A new piece of state that outlives an event has to be in there, and in `keep` (chapter 4) if the next host needs it.

### Damage, kills, healing

`damage()` in `src/game/host.js` is the only place where health goes down. It knows spawn protection, own side (`harms()`), resistance during Overdrive, perks and roles that are hard to bring down; the arithmetic is `worn()` in `src/game/perks.js`, which the shooter's own machine uses to foretell the hit too. A player has health (`TRAITS.health`) and plates in front of it (`PLATES`), together `LIFE`, all in `src/weapons/data.js`; the plates hold twice as much as the health; `p.sh` is what the plates still hold together. `kill()` ends a life, `credit()` works out score, streak, assists and medals and writes them into the `kill` event, so that everybody shows the same.

- **Plates never come back by themselves.** They come from kills, assists and goals (`credit()`, `helped()`), or by hand: hold the key `plate`, one after the other goes in, each counts when it clicks. A shot or anything else for the hands breaks it off. Reason: whoever wins can take the next fight at once, whoever hides has to do something for it and is heard.
- Health heals after a while without a hit (`REGEN`), after a kill at once.
- A hit that breaks a plate has `br` in its `dmg` event: 1, or 2 for the last one.
- Kills by streaks do not count towards the next streak (`BY_STREAK`), else one good life would never end.
- `lastHitter()` gives a fall over the edge to whoever pushed.
- **Match score.** `POINTS` (`src/game/points.js`) and `MEDALS` (`src/game/medals.js`, with tier and reason) determine ranking, medals and the score component of XP. `skill()` picks the medals that say how a kill was done; the title of a replay comes from them. A mode with few kills pays in other ways, so that an hour of it brings about as much XP: a won round (`POINTS.round`), or `assist` in its line of `MODES` for those who wear down the Juggernaut. `test/season.mjs` prints the points a player gets in a match.

### Impact

**Files:** `src/game/impact.js` (rules and events), `src/soldier/ability.js`, `src/game/edges.js` (where a hook holds), `shove()` and the like in `src/physics.js`.

- **A hit does more than damage, but never pushes.** What a weapon does besides is `hit` in its line of `WEAPONS`, explained above the table: slower, no sprint, a shaken aim, more damage to plates. `moved()` applies it from the `dmg` event, on the machine the body belongs to, so a hit needs no message of its own. No weapon moves its target or its owner; Simon found that in the way.
- **Blasts throw** by `push` in `BLAST`, the thrower as well (`blasted()`). The own damage is smaller (`OWN` in `src/game/projectiles.js`), so a jump on the own rocket costs plates and not a life.
- **Blasts throw heavy things less:** `heft` in `TRAITS`, for a perk and for the Juggernaut. `force` is the other side of it, and also how long hits slow (`forceOf()`).
- **The mine** (`mine` in `THROWS`, `BLAST` and `GADGETS`) is laid out of the low hand (`from` in `THROWS`), flies level (`tumble()`), and where it lands `sets` puts one of the gadgets (`src/game/gadgets.js`). The host lets it wait (`lurk()`): an enemy close by and in plain view wakes it with a click, and after `fuse` it goes off as `trap` in `BLAST`, so whoever keeps running gets less of it. It never kills somebody with all plates. It blinks and ticks (`blink()`), one bullet or two destroy it, and bots notice it from `seen` metres. The HUD names only the own ones, those of the enemy have to be noticed or seen with Spotter.
- **The Stun Grenade** (`stun` in `BLAST`) slows, blocks abilities and cuts ropes. It is the answer to a grapple, so a tactical grenade stays worth it. Who stunned somebody gets the assist.
- **A roof is a part of the map.** Whatever one gets onto between the `bounds` of a map is a place like any other, and bots come up, too: `eaves()` and `climbs()` in `src/botarm.js`. Only more than `STRAY.by` metres beyond the bounds, or on top of a map that is the inside of one building (`y` of its `bounds`: Library, Gallery, Foundry), somebody has `STRAY.back` seconds to come back, counted down large on the screen (`away()` in `src/ui/hud.js`), before they die: never without a warning. A hook finds no hold out there. A mode with `low` in `MODES` has no roofs, neither for hooks nor to stand on: in Infection the hunters only have knives. What somebody drops on a roof lies on the ground beside it (`dropSpot()`), so that tags and weapons can be reached by everybody. `nav.near()` looks `WIDE` metres around for somebody on a roof.
- **Out of the map is dead** (`fallen()`), for players and bots: below `killY` at once, outside when the countdown has ended. It is the kill of whoever has hit them just before.
- **Whoever is stuck comes back**, because a mistake in a map must not cost anybody a life: inside of something (`walled()`), hanging in the air without moving (`HUNG` in `src/soldier.js`), or for too long on a roof in a `low` mode, the host puts them on a place near the last one they stood on, out of sight of their enemies (`tread()`, `rescue()`, event `back`, `put()` of the body).
- **The heavy weapon** comes to the middle of the map (`power()` in `src/game/pickups.js`, `POWER`), announced by the event `soon`, so that a fight for it has time to begin; bots go there too. With rounds it comes in two out of four, the same number for both sides.
- Walls never break: the cover of a map is what everybody has learned.

### Perks, colours, wildcards

**Files:** `src/game/perks.js` (rules on every machine), `src/soldier/ability.js` (the rope, and the dash of the Infected), `src/soldier/freehand.js` (plates by hand), `src/local/aim.js` (what the own player senses), tables `TRAITS`, `PERKS`, `BONUS`, `ABILITIES`, `WILDS` in `src/weapons/data.js`.

- **Everything is a number in `TRAITS`.** `traitsOf()` lays the three perks, the bonus of their colour if all three share one, the wildcard, the custom rules of the match and the role of a player over it and gives `p.traits`, set by `outfit()` at the start of a life. All other code asks `p.traits` and never for the id of a perk, so bots, killcam and HUD know a new one by themselves.
- **Three slots, three colours.** A loadout has one perk for each `slot`, and every colour has something for all three. Three of one colour make a class with something that always counts (`BONUS`): the **Striker** (red) attacks, the **Watcher** (blue) knows more, the **Ranger** (green) holds out. Never an ability: that made the colours too strong. All three have to be equally good, each in its own way, and none has a pause, because nobody understands why it works once and not the next time.
- **Everybody has the grapple.** Nobody chooses an ability and no perk changes it, neither its strength nor how soon it is back. Only a role of a mode has another one, or none (`ab` in `ROLES`, asked with `abilityOf()`). Its id is `kit.ab`, set by `outfit()`, its charge `bag.ab`, its numbers are in `ABILITIES`, and a name in there is the method of `src/soldier/ability.js` that does it. It works in the middle of a reload.
- **The rope is seen and heard by everybody** (`src/game/rope.js`, drawn by `showRopes()`): it flies out in waves behind its hook, snaps tight and trembles when that bites, and comes back into the vest within `BACK` seconds. It never gets thinner on the screen than `THICK.far` allows, has a thread in the colour of its owner and starts in the picture of whoever shoots it (`WINCH` in `src/soldier/ability.js`). What is heard is one list for everybody, `ropeHeard()`, with the winch in `reel()`. Replays draw it from the filmed `hook` events (`haul()` in `src/replay.js`); the host does not tell players what they do themselves, so `src/local/feel.js` notes their own.
- **It is for edges, not for swinging.** A hook only holds where one can pull up and stand: `edgeAt()` in `src/game/edges.js` looks for the top of the wall near the line of sight (`EDGES.aid`), its height above the ground in front (`EDGES.tall`, lower ones are for the legs) and room for the body along the whole climb. `grip()` in `src/game/impact.js` adds the rules of the match: inside of the map and not higher than `high` above ground one can walk on. The hook, the point in the picture (`sightEdge()` in `src/local.js`), the bots and `test/edges.mjs` all ask the same function, so the point never lies. The point is looked for in every frame (0.05 ms): an edge once found is followed along its line (`along()`, `KEEP`) until one looks away from it or clearly at another, and only then the point glides over (`hold()` in `src/ui/overlay.js`). A search every few frames or always from scratch makes it jump and flicker while one turns.
- **The climb is the price.** At the end of the rope the body hangs on the edge and goes over it in `CLIMB.time`, always on the same course (`rise()` in `src/physics.js`, `climbAt()` in `src/climb.js`). No shot from the throw until one stands; a jump, the key or ducking lets go, a stun or a hard push does it by force. The others get it as `p.rope.climb` with the event `hook`. Jumps onto low things stay quick (`EDGE`).
- **After changing a map** `node test/edges.mjs <map>` throws the hook at every edge from everywhere: does the climb end well, does one get down again, can anybody there be seen from the ground, and do not too many places for a new life lie in front of it.
- Everybody has to know the loadout of a life, because it changes damage and sight on every machine: `lifeOf()` travels in `sp` and `init`.
- Who shows through walls for whom is `tagged()`, whom radar and machines miss is `unseen()`, whether somebody aims at somebody is `aimsAt()`. Soldiers show through walls as themselves, in red: `Avatar.through()` draws a twin of every piece only where something is in front of it. Grenades and machines are icons (`behind()` in `src/ui/overlay.js`), whoever aims at us is an orange wedge like the red one of a hit (`direction()`), with the eye of Sixth Sense above the crosshair (`eye()`).
- **A wildcard can open a slot** (`opens` in `WILDS`): that part of `PARTS` (`src/game/loadout.js`) then also takes its `more`, a second primary weapon or a second lethal grenade. It may, it does not have to. `alike` keeps the same thing out of two slots, and with another wildcard `cleanLoadout()` puts something allowed back.
- **A perk can bar something** (`bars` in `PERKS`): with Butcher there is no throwing knife in the loadout, only a knife kill brings one. `idsOf()` leaves it out for the menu, bots and everything from the network, perks and wildcard are settled before the rest, and its card stays, dark, with the name of the perk (`barOf()`).
- What a kill brings into the hand (`bag.spare`, the knife of Butcher) is thrown before the grenade and pulses above it in the HUD, while the grenade is greyed out.
- Roles and Gun Game have no perks: whoever plays there has what the mode gives.
- **Balance:** `test/season.mjs` lets bots play whole matches and prints kills per death for everything in a loadout (`all`). `any` deals loadouts by chance, so that only the part itself makes a difference; without it bots carry what suits them, which is how it is played. `set=` tries other numbers without touching the code. Look at several maps, they favour different things.

### Custom rules

**File:** `src/game/custom.js`, the page is `src/ui/custom.js`.

- **One table** `CUSTOM`: a line per setting with its key, its choices, the one of Standard and the words of the summary. The page, the summary, the presets (`PRESETS`), storage and checks come from it. `BANNABLE` lists what can be banned one by one.
- **`cfg.rules` holds only what differs from Standard,** so Standard is `{}`. It travels with `cfg`, so latecomers and the next host have it. Whatever comes from the network or from storage goes through `cleanRules()`.
- **`custom(key)` is what counts:** the value of Standard if nothing is set or the mode has rules of its own for it (`not`, `teams`; `unused()` says why on the page). Do not read `cfg.rules` in a match.
- **Numbers of a life are `TRAITS`:** the fourth entry of a choice goes into `altered`, a layer of `traitsOf()` below the role, which has the last word. Health is therefore `p.traits.health` everywhere, never 100. Limit, time and respawn are laid over the line of the mode in `Game.mode`; `plain` keeps the numbers without custom rules for the page.
- **What a life carries:** `issue()` takes out of the loadout what `allows()` refuses and puts something allowed in its place, or nothing. The loadout a player has chosen stays as it is. The knife is always there; with only one weapon that one is the first. `ladder()` gives the streaks and their kills.
- **Levels:** `free(id)` says for what nobody is asked a level: on the range, in Gun Game, with `open` ("Everything unlocked"), and for weapons where `guns` chooses them.
- **Friendly fire:** `enemy()` still says who is on which side, for bots, pings and names; only `harms()` says who can be hurt. A kill among friends has `tk` in its event: it costs a point and gives nothing, no medal, no tag, no replay. Machines never fire at their own side, and bots hold their fire when a friend stands in the way (`inWay()`, `beside()`).
- **Headshots only** is decided in `worn()`: any other hit takes nothing, also grenades, streaks and the knife. A fall still kills.
- **Speed and gravity** are `tempo` and `pull` of the `Mover`, for players and bots alike. A launch pad keeps the whole gravity, because it is aimed with it. With low gravity roofs are in reach that were not meant for it; who leaves the map from there dies like anywhere else (`test/climb.mjs` takes both numbers).
- They count for every match of the room and only change in the lobby. A match against bots from the front page is Standard with a difficulty.

### Modes

A mode is a line in `MODES` (`src/game/player.js`): numbers and texts. A text that names a number reads it from the same line, so it cannot go stale. What a win takes depends on the head count, bots included, so that a match lasts about five minutes with two as well as with twelve: `limits` (and `times`, where the clock decides) are tables by number of players, `forHeads()` reads what lies between two entries, and `Game.mode` hands out the line with the numbers that count. The head count is `cfg.heads`, taken at the start of a match: whoever comes or leaves in the middle of it changes nothing. Domination has one limit for all, because its points come from zones and not from kills. Only a kill with the current weapon advances the player in Gun Game. A piercing bullet advances once even if it kills twice. A short ladder in Gun Game leaves out weapons all along the way (`gunAt()`). To set these numbers, let bots play each mode without a limit and see when the leader gets there; hard bots are up to a third faster than normal ones. What numbers cannot say is a set of hooks, called by `ask('hook', …)`; `src/game/rules.js` lists them. The ids are not the names players read:

| Id           | Name                          | Where its rules are            |
| ------------ | ----------------------------- | ------------------------------ |
| `ffa`, `tdm` | Free for All, Team Deathmatch | `MODES` alone                  |
| `gun`        | Gun Game                      | `src/game/gungame.js`          |
| `zones`      | Domination                    | `src/game/zones.js`            |
| `hot`        | Hardpoint                     | `src/game/rules/hotzone.js`    |
| `tags`       | Kill Confirmed                | `src/game/rules/tags.js`       |
| `bomb`       | Search and Destroy            | `src/game/rules/bomb.js`       |
| `fight`      | Gunfight                      | `src/game/rules/fight.js`      |
| `infection`  | Infection                     | `src/game/rules/infection.js`  |
| `juggernaut` | Juggernaut                    | `src/game/rules/juggernaut.js` |

The own side is always blue and the other red, on every screen (`SIDES`). So nobody has to remember which team they are in, and text must never say "blue team". Without teams players have their own colours. In Search and Destroy the side also decides what to do, and it changes with every round. So each round opens with a headline for as long as the countdown runs (`ui.begins()`, a bomb for Attack, a shield for Defend; in the first round it takes the place of the map's name), and `under()` keeps the same sign below the letters A and B until the round is over.

Special players are lines in `ROLES` (`src/game/roles.js`): speed, size, gear, toughness, and `traits` for what is different about their plates.

### Spawns

The ground of a zone is not simply a circle: `src/game/ground.js` walks from its middle over everything within `CIRCLE.r` and stops at walls, at drops and at launch pads. Low cover and a few steps belong to it, the room next door and the floor below do not. `survey()` works it out once with the map (`map.grounds`, in the order of `zones`), `within()` in `src/game/zones.js` asks it who counts, `drawingOf()` makes what is seen of it on the ground and `spotIn()` sends bots to it. So what shines is exactly what counts, and a mode with a zone gets all of it by `spots`. `node test/ground.mjs <map> show` draws it.

`src/game/spawns.js` scores every spawn of the map: away from enemies, out of their sight, not beside the last death, in Domination and Hardpoint not beside a point. A duel needs shorter distances than a full room (`WAY`). If an enemy sees or is close to the best of them, random places of the walkable grid are tried as well, up to `SPARE`: in a full room on a small map often only one in a hundred is safe. If not even one of them is, a place near an enemy but behind a wall (`NEXT`) is better than one in front of a gun. That can take thousands of rays, so `landing()` does a few places in every step, and the life begins as soon as one is found. `Nav.outlook()` turns the player to where most of the ground is.

### Everything that flies, lies or stands

| Part                                  | What                                                      | Rules to know                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `projectiles.js`                      | grenades, rockets, bolts, airstrike shells                | the machine of the thrower flies it and reports `boom`; the others fly the same path to look at. Flags are in `BLAST`: `bounce`, `fuse`, `stick`, `leaves`, `dazzle` …                                                                                                                                                                                                                                                                                 |
| `areas.js`                            | fire and smoke that stay                                  | numbers in `AREAS`. Two fires do not add up, smoke puts fire out. For one more than `most` the oldest goes out on every machine: `Haze` and `Blaze` have room for just as many, and a fire that burns or a cloud that hides without being seen would be unfair. **Whether A sees B is only answered by `inSight()`**: walls and smoke. Radar, bots, spotting and spawns all use it                                                                     |
| `gadgets.js`                          | sentry, drone, mine                                       | ids from 200 on; they look like a player to all code (`s`, `core()`, `owner`), so weapons hit them without a special case. The host picks their targets                                                                                                                                                                                                                                                                                                |
| `pickups.js`                          | ammunition, heavy weapon, crate, tag, knife               | everybody sees them, the host gives them out. A tag has no marker that shows through walls, one sees it lying there and as a dot on the radar. Ammunition lies at the places of the map (`ammo`) and beside most of those who were killed. A place gets no further box while whoever took the last one waits beside it (`restock()`) What is taken flies to whoever took it (`awayPick()`), which is only a picture: it is gone for everybody at once. |
| `streaks.js`, `calls.js`, `planes.js` | what a streak does, its mark in the world, UAV in the sky | `TIERS` says after how many kills; after some lives without one the first comes earlier (`MERCY`). Every second shell of an airstrike looks for somebody in the open (`openTarget()`). One UAV and one Counter-UAV per side (`airspace`)                                                                                                                                                                                                               |
| `pings.js`                            | marks for the own side                                    | limited in number and time, bots answer to them                                                                                                                                                                                                                                                                                                                                                                                                        |
| `range.js`                            | the shooting range                                        | a mode that never comes up by chance, its targets are players with a very simple brain                                                                                                                                                                                                                                                                                                                                                                 |

### End

`checkEnd(byKill)` → `end` event → films (chapter 15) → podium and, if set, a vote → `planNext()` decides what comes next. `AWARDS` (`src/game/awards.js`) picks titles for up to `PLACES` players: each needs a minimum, the ones that stand out most from the second best and are rare come first, and every person gets one.

## 4 Network

**Files:** `src/net.js` (transport), `src/room.js` (joining, coming back), `src/game/replication.js` (positions), `src/game/handover.js` (a new host).

- **Finding each other:** both sides connect to several public brokers at once (`BROKERS`: MQTT and the PeerJS cloud) under a topic made from a hash of the room code. The handshake is encrypted with a key from the same code. After that all traffic is a direct WebRTC connection between host and guest; guests are not connected to each other. No broker of the list has to work, one is enough. The dev build uses none of them, only what `?broker=` in the address names, so tests never reach the public ones.
- **Version:** `BUILD` is a fingerprint of all source files. Different versions refuse each other, so messages need no compatibility and formats may change freely.
- **Two channels per link:** `r` is reliable and ordered, for JSON messages with a field `k`; `u` may lose packets, for positions. A lost position is out of date anyway.
- **How many:** `SEATS` (`src/game/player.js`) is the only place that says how many players fit; lobby, bots, map screen, replays and network read it. `COLORS` has to have at least as many entries, and the seats in the lobby stand in two rows of six (`#roster`). Twelve is a compromise: with sixteen, bots in Free for All started more than half of their lives in sight of an enemy on Terminal and Citadel (Highvale was fine), and the host has more to work out and to send. With twelve the simulation of a bot match took about 30 % longer than with eight, without drawing. The host sent 1.5 Mbit/s to a full room at 31 states a second (`test/mpfull.mjs`), so expect about 2 at the full 40. Which maps have room for how many is `players` in each map; `test/spawns.mjs` checks every map with that number.
- **Positions:** 26 bytes per player, about 60 times a second, fewer times with many links. Guests send themselves, the host sends everybody. Arrivals are drawn a little late, with a delay that follows the jitter of the line, and interpolated between two known states. If nothing arrives for a moment, somebody goes on as they were, and what was guessed wrong fades away instead of jumping (`GAP`); `test/smooth.mjs` plays runs, dashes, knockback and ropes over good and bad lines. `act` packs which clip somebody plays with a small counter, so that the same clip twice in a row is seen as two (`src/game/acts.js`, 5 bits: only append, 32 places).
- **Waiting for the host would feel bad**, so the shooter shows hit marks and numbers at once (`predict`) and corrects itself when the event arrives (`confirm`). What nobody aims by hand (`UNMANNED`: fire, sentry, drone, crate) is only shown then. Both end in `showHit()`, so every own hit has the same marker and tone.
- **The host leaves:** once a second it sends `keep` to everybody: who is next (best ping first), clocks, and the fields in `CARRY` (`src/game/player.js`) that only a host knows. If it says goodbye, the next one takes over at once; if it vanishes, `follow()` in `src/room.js` tries the old host briefly and then each heir in turn. Meanwhile the match is on `hold`. **A new field only the host knows belongs in `CARRY`.** A mode gets `resume()` for the same reason.
- When taking over, `Room.follow()` checks the current attempt and room code again after `net.host()` resolves. Leaving cancels the attempt, including any pending seat write.
- **Two hosts at once** can happen when a line was gone only for a moment. Each says with a generation number that it runs the room (`claim()`), and the older one gives up.
- Numbers 1 to 99 are people, above that bots, from 200 on gadgets. An id has to fit into one byte.

Test everything here with `test/mp.mjs`, `test/handover.mjs` and the other `mp*` tests; they need the local servers named in the README.

## 5 Movement and collision

**Files:** `src/physics.js`, `src/tree.js`.

- `Collider` is a tree over all solid triangles of the map, with the material of each. three-mesh-bvh builds it, `Tree` (`src/tree.js`) searches it: hundreds of times in every picture, in plain numbers and without a single object, where the library makes some for every triangle on the way. `test/tree.mjs` holds the results of both against each other. `ray()` is the only way to ask what is where, `los()` whether two points see each other through walls, `depth()` how deep a place is under water. The bars of a skylight or a window are a second shape that stops only bodies: light, shots and grenades go through.
- `Mover` is a capsule, the same one for the local player and the bots: `Soldier.walk()` is the only caller of `advance()`.
- It works in fixed steps of `STEP`, whatever the frame rate is, and the picture shows the place between two steps. Otherwise jumps would be higher on a fast monitor.
- All speeds are in `MOVE`, what the feet do in `FEET` (starting, stopping, turning), `SLIDE`, `WADE`, `EDGE` (a jump that just misses a ledge is pulled up) and `KERB` (small steps are climbed without jumping). `eyeHeight()` is the height of the eyes for a crouch from 0 to 1, for everybody.
- **The second jump depends on the wall:** within `KICK.time` of touching one and with the keys away from it or along it, it kicks off (`offwall`) with more speed and no more height. In the open air it is the usual one. It needs no key of its own.
- **Whatever moves a body from outside** goes through the `Mover`: `shove()` (a push, the feet slip for a moment: `REEL`), `slow()`, `halt` (no sprint), `dash()`, `tow` (a rope pulls to an edge: `TOW`) and `climb` (over it: `CLIMB`). Nothing else writes into the speed, so all of it works for players and bots, in fixed steps.
- Events of the body (landing, sliding, second jump, off a wall) are collected in `mv.ev` and turned into sound and camera by whoever owns the body.
- Weapons and roles change speed by a factor, never the constants. `tempo` and `pull` are the speed and the gravity of the [custom rules](#custom-rules).

## 6 Soldiers and the player at this machine

**Files:** `src/soldier.js`, `src/soldier/` (body and hands of everybody: `gunplay.js` weapons, `freehand.js` grenades and plates, `ability.js` the abilities, `calling.js` streaks), `src/weapons/handclock.js` (how long hands take), `src/local.js` (what one sees of the own body: camera, picture of the hands), `src/local/feel.js` (what one hears and feels of it), `src/local/hits.js` (own hits and kills), `src/local/aim.js` (mouse and stick, aim assist, senses), `src/local/streaks.js` (Overdrive and the drone on the screen), `src/input.js`, `src/keys.js`.

- **Everybody who is simulated at a machine is a `Soldier`,** the own player (`Local`) and the bots of the host (`Body` in `src/bots.js`). Whatever a body can do is in there once: walking, sights, shooting, recoil, reloading, changing weapons, knife, grenades, plates, streaks, ammunition, what a pickup or a kill brings.
- **`act(dt, I)` is the only way in.** `I` are keys and the angle by which the view turns; the comment above the class lists them. So a rule holds for bots without another line, and what a player cannot do no bot can do. A rule of the body never goes into `Local`, `Bot` or the host alone.
- **What only one's own eyes and ears need** goes through `feel(what, ...)`, which does nothing by itself: `Local` answers with the table `Felt`, a bot with `NOTICED`. Nothing in there may change what the body does.
- **`HandClock` is the clock of the hands.** It runs the clips without a picture; `ViewModel` is the same class with a picture on top. Clip events (`ammo`, `release`, `plate`, `cut`) go to `happened()`.
- `test/same.mjs` types the same random keys into both bodies and compares them picture by picture.

Order in `act()`: look → walk → throws and streaks → plates → change of weapon → reload → sights → shooting → recoil → hands (`show()`) → state for the network. Order matters: what is busy (`tied`, `hands.busy`) locks what comes after it. `Local` puts pain, replay and podium before it, camera and scope into `show()`.

- **Input** folds keyboard, mouse and controller into one object per frame. `…Edge` is true only in the frame of the press. `input.idle()` is a player who presses nothing, used in the countdown and while kneeling at the bomb.
- **Modes of fire:** `auto`, `semi`, `burst`, `charge` (Fusion Rifle), `beam`, `launch`, `blade`. They are one field in the data of the weapon.
- **After a sprint** the weapon has to come up before it fires (`readyIn()` in `src/weapons/data.js`, a share of `ads`). What one sees is the clock: `vm.sprint` goes evenly to 0, and at 0 the shot goes out. A tap on the trigger waits for it. The sight may start before that, so the two times overlap instead of adding up.
- **Changing weapons takes time on purpose,** about a second, so that a second weapon is a decision and no way around a reload or the bolt. `swapIn()` in `src/weapons/data.js` says when the next one fires, a share of `equip`. The sight moves by `sightStep()`: it comes up together with the weapon that is being taken up, never ahead of it.
- **A reload is over when its clip is over**, and the magazine is in at the event `ammo` inside the clip. Breaking off after that keeps the ammunition. So there is no separate reload time anywhere.
- **Hits:** `Combat.scan()` follows the ray, `Combat.shoot()` spreads it, bends it a little towards a target close to the line (`magnet`) and lets it go through bodies up to `THROUGH`. From the hip `hipSpread()` opens with movement and jumping.
- **Recoil** rises fast and comes back by itself; its pattern is the same every time so that it can be learned.
- **Feel of a kill:** `killFeel()`. A kill by a hit in the head makes the next reloads faster for a few seconds (`QUICK`).
- **The Pulse** is the streak for oneself: for `mark` seconds everybody within `r` metres shows through walls, where a UAV shows dots on the radar of the whole team for longer. No Counter-UAV stops it, only a perk with `blank`.
- **Calling a streak:** `CAST` for those that act at once, `PLACE` for those that need a spot, `NOWHERE` for what the player reads when there is none, `OUT` for what happens at the moment it goes out. The Airstrike has two steps: first the laser pointer comes out, then the trigger picks the spot: the dot stays on it, the ground lights up once, and the call goes out. A streak is only spent when it goes out, so a call can be broken off; the two in `CAST` go out at once. The Pulse is the longest call: one has to take cover for it, and the scope on its back is read before and after the wave.
- **Plates:** `plating()` in `src/soldier/freehand.js` starts the clip `plate`, and `plate2` for every further one without lifting the weapon in between. Both are one function in `src/weapons/clips.js`: all keys are shares of `PLATES.time`, and the way of the plate is counted in metres it still has to go into the vest (`over()`). The host hears of each and allows one per `plateTime()`.
- **After a death:** the killcam can be skipped. Once the delay has elapsed and the film has ended, a fresh jump press (Space by default) sends `go`. The host waits for confirmation even after a fall or a disconnect. Bots return automatically. Round modes keep team spectating.

## 7 Weapons as data

**File:** `src/weapons/data.js`. Balance follows measurements: `test/season.mjs` before and after.

| Table                               | Content                                                                                                                     |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `WEAPONS`                           | one line per weapon: slot (primary, special, heavy, knife), damage, rate, falloff, spread, sight, zoom, speed, mode of fire |
| `THROWS`                            | what a hand throws, with key slot, speed, time until the next one                                                           |
| `BLAST`                             | how something goes off: radius, damage, fuse, bouncing, sticking, what it leaves behind                                     |
| `AREAS`                             | what stays on the ground: radius, duration, damage, thickness                                                               |
| `ABILITIES`                         | what is on the ability key: the grapple, and the dash of a role                                                             |
| `PLATES`, `REGEN`                   | health and plates                                                                                                           |
| `TRAITS`, `PERKS`, `BONUS`, `WILDS` | what perks, three of a colour and wildcards change, see chapter 3                                                           |
| `STREAKS`                           | the ten streaks by tier; `GADGETS` the numbers of sentry, drone and mine                                                    |
| `CAUSE`                             | every cause of death that is no weapon, with its name; keys are the ids of icons                                            |

- **Ammunition is there to end camping:** the reserve of a primary weapon (`reserve`) is enough for a normal life and for several kills more, but not for staying in one place. A box brings `brick` rounds for both weapons, up to `reserveMax`, so whoever moves carries more than whoever stays; a kill alone brings none. For a new weapon: magazine and reserve together do about ten to thirteen times `LIFE` if every round hits, a box about four times. `loaded()` in `src/soldier.js` decides who has no end of it: Gun Game, the shooting range and a role that cannot pick anything up (`endless` in `ROLES`). `test/ammo.mjs` measures whether it lasts and whether there are enough boxes.
- **Every weapon does one thing of its own to a body,** besides its damage: `hit` in its line, or `agile`. See [Impact](#impact). A weapon without one is only numbers.
- Damage is meant against `LIFE`, health and plates together. `test/arsenal.mjs` prints seconds and shots to a kill for every weapon.
- **What one hit must do decides a number, not a percentage:** two body shots of the AWM, two stabs, a stab in the back, a throwing knife, a headshot of the 870 up close and a stuck Sticky Bomb kill somebody with all plates. The Fusion Rifle and the M79 do not, they need somebody who is already hurt, on purpose. Whoever changes `PLATES` or `TRAITS.health` checks these, and `tough` in `ROLES`, which is meant against the same damage.
- `ads` is also the measure for how long a weapon takes after a sprint (`readyIn()`), so a light one is quick at both and there is no second number per weapon.
- `equip` is how long a change to this weapon takes (`swapIn()`): short for the knife and submachine guns, long for the M249 and the RPG. A scope (`scoped`) also takes longer to come up than an open sight on a weapon of the same weight.
- Reload times are not in the table; they are the length of the clips. Whoever makes a reload longer changes the balance.
- The figures on the loadout page are read from these tables (`src/game/figures.js`), nothing is typed twice.
- `DEFAULT_LOADOUT`, `src/game/loadout.js`: `PARTS` are the slots of a loadout; menu, storage, network and bots go through that list. A loadout from the network or from an old save goes through `cleanLoadout()`, one slot is changed with `withPart()`, which lets two slots change places instead of holding the same thing twice.
- How a weapon **feels** is a table of its own, `FEEL` in `src/weapons/feel.js`: push, flip, camera, flash, smoke, case, tail. Nothing in there changes a rule, so it may be tuned freely. The same file has `FALLS` (how a soldier falls apart), `BURSTS` (what flies out of him: dust, splinters, chips of armour, hot gas; never in the colour of the player, Simon found that too much), `CAUSES` (both for what is no weapon), `BOOMS` (look and sound of blasts) and `IMPACTS` (what a bullet does to each ground).

## 8 Models

**Files:** `src/weapons/builder.js` (`Build`), `materials.js` (`MAT`), `models.js` (weapons), one file each for newer weapons, `throwables.js`, `devices.js`, `gadgets.js`, `streaks.js`, `objects.js`, `projectiles.js`, and `props.js`, which knows all that are no weapons. `stash.js` keeps finished models that nothing uses, like the Impact Core, for later: nobody imports it, so it is not in the built game. The style rules are in CLAUDE.md under "Models".

- **`Build`** adds shapes with bevels to a model: `box`, `prof` (outline with thickness), `cyl`, `tube`, `tor`, `rail`, `trigger`, `label`, `slab` (bent around a body, like plate and vest) … Every vertex knows how close it is to an edge, and the material shows bare metal there. So wear follows the shape and is never painted by hand.
- **Space of a weapon:** the top of the grip is the origin, the barrel points to -z, and `f` in the arguments counts metres forward. Sizes are real.
- **Parts that move** (magazine, bolt, pump, drum, hammer) are groups with names. Clips move them by name relative to `userData.rest`.
- **A weapon also brings its data for the hands:** `muzzle`, `sight`, `eject`, `ads`, its weight `kg`, how it is carried (`held`, nothing for a stock at the shoulder) and anchors: `R` the trigger hand, `L` the front hand, `Lm` at the magazine, `Lb` and `Rb` at the bolt. Where it is at the hip, while sprinting and at the shoulder of a soldier is worked out from that, see [How a weapon is held](#how-a-weapon-is-held).
- `weaponModel(id)` and `prop(name)` build a model once and give out copies that share geometry and material. `bare()` hides labels and loose parts, for a weapon that nobody holds. Never build a second version of something for the menu or the ground.
- Materials are `MeshStandardMaterial` with procedural grain. `MAT` is the whole list. `glowMat` is for lamps.
- **Shapes from above:** `plan` draws an outline seen from above upwards, `prof` one from the side, `frame` one from the front.
- **Shared parts** are in `src/weapons/fittings.js`: `corners`, `latch`, `hole`, `can` (ammo box), `warhead` (PG-7), `screws`, sights. Look there before building one more.
- **Even effort:** a thing for the hand has 2000 to 8000 triangles, one that stands in the world up to 16000, like the M4A1. Hold a new model next to the others before it goes in.
- **Hollow things** need something inside where a finger presses: `grips.mjs` measures the distance to the nearest surface and puts the thumb into an empty housing.
- **Corners are shared at the end.** `weld()` (`src/weld.js`) makes one of all corners that agree to the last bit, for weapons, things and soldiers. The picture stays the same, and a soldier costs the graphics card about a quarter of the corners. Until then the pieces have no index, so this is always the last step.
- **Only the front of a face is drawn.** `Build` closes what it makes: lids on `tube` and on a `tor` with `arc`, walls in holes whichever way round they are written down. A bevel wider than the corners of an outline have room for turns faces inside out; give it less or round the corner.
- Checks: `test/geometry.mjs` (broken normals), `test/solid.mjs` (backs one can see), `test/floating.mjs` (loose pieces; both also check everything in `PROPS`), `test/zfight.mjs`, and pictures by `test/guns.mjs`.

## 9 Animation

**Files:** `src/weapons/clips.js`, `moves.js` (clips), `viewmodel.js` (first person), `src/motion.js` (weight and transitions), `hands.js`, `handshape.js`, `grips.js`, `carry.js` (hands), `src/rig.js` (arms), `src/avatar.js`, `src/avatar/` (soldier).

What makes a movement look good, the rules for clips and their usual lengths: [animation.md](animation.md).

### Clips

A clip is plain data: how long it takes (`dur`) and for each thing that moves a list of keys `[time 0..1, values…, ease]`.

| Track          | Moves                                                                                    |
| -------------- | ---------------------------------------------------------------------------------------- |
| `gun`          | the weapon as a whole: offset and turn                                                   |
| `parts`        | a named part of the model, `vis` whether it is there                                     |
| `lh`, `rh`     | which anchor or part a hand holds from when on                                           |
| `cam`          | what the free hand brings before the eyes: it moves the object, the hand follows         |
| `ward`         | counter-swing of the free hand below the knife                                           |
| `vest`         | the edge of the own vest, which only comes into view while a plate goes in (`dress()`)   |
| `view`         | the roll of the picture                                                                  |
| `tap`, `press` | a thumb on buttons, `screen` and `on` what the display shows                             |
| `ev`           | things that happen: a sound, `ammo` (the magazine is in), `release` (it leaves the hand) |

- Eases: `s` smooth at both ends, `i` and `i3` speeding up, `o` slowing down, `l` steady, `b` overshoots and settles. **A key without an ease is passed through smoothly**, which is what makes a movement of several keys one movement instead of stops and starts.
- Every weapon has `reload` and `reloadE` (empty) or the shell-by-shell set `rin`, `rshell`, `rout`, `routp`, and `inspect`, `fire`, `draw`. `COMMON` has what every hand can do: throwing, plates, and one clip per streak. `magReload()` in `moves.js` writes the reload of a weapon with a magazine from a few numbers.
- **Clips are the clock of the game.** `reloadTime()`, `callTime()`, `THROW` and `clipTime()` are read by gunplay, bots, host and tests. There is no second number anywhere.
- An event belongs to the moment one sees it. For a sound that is the moment of contact, not the start of the recording: `cues()` in `src/weapons/cues.js` starts it as much earlier as its loudest point lies inside. For magazines, bolts, pumps, lids and thumbs it finds the exact moment itself, at the key where the part arrives, if the written time is within 5 % of the clip. So change `dur` or move keys freely and never shift a sound by hand; `node test/timing.mjs` says what has lost its movement. A new kind of movement is a line in `MOMENT`.

### How a weapon is held

There are no poses for single weapons. `wayOf()` in `src/weapons/hold.js` measures the model (from the grip to both ends, width), takes its `kg` and `held`, and works out the rest, the same for the first person and for soldiers:

- **Four ways:** `stock`, `pistol`, `tube` and `blade`. `WAYS` in `hold.js` has their place in front of the eyes, `WAYS` in `src/avatar/holds.js` the one on the body of a soldier. The place is so close to the eyes that a stock stays out of the picture and the front hand is seen well: further ahead the stock and a stretched arm fill the corner. A wide weapon is held further out, and the stock ends where the model ends.
- **Weight:** `move` is how often a second a hand that holds it can swing it. The springs of clips and of aiming are tuned by it (`ViewModel.set()`, `Avatar.setGun()`, `Action.play()`). Running and turning show the weight only a little: see [First person](#first-person). Recoil has nothing to do with it, that is `FEEL`.
- **The supporting hand** lies under a handguard by the anchor basis `U`, palm up and fingers on the far side, around a post or a magazine by `M`.

So a new weapon needs its anchors, `kg`, `held` if it has no stock, and `node grips.mjs <weapon>`. If it looks wrong in the hand, change the rule for its way, never add a number for one weapon.

### First person

`ViewModel` puts four layers on top of each other: the pose (hip, sights, sprint), the clip with its weight (`weigh()`), springs (`src/weapons/feel.js` pushes them, walking and turning swing them), and then the hands, which are solved last. So a hand stays on the weapon whatever the layers above do.

Whenever a hand goes by something else (another clip, the weapon again, the next weapon), `cut()` is called and a `Blend` carries it over with the speed it had. What the free hand holds is fetched from below the picture (`reached()`), and `putBy()` puts it away when something breaks in. `apart` says how far the free hand has left the weapon, for elbow and fingers. Up to the eye the weapon goes in three parts that overlap (`rise` in `placeGun()`): where it is, how it is turned, how near. The sight runs on a few millimetres and settles just after `ads` is 1. **Running** is one round movement: once to each side, down with every foot, and everything that turns goes along with it (`placeGun()`). No second wave, no muzzle that comes later, no push when the speed changes, and the springs for turning and moving are damped so much that nothing swings on: anything more looks as if the weapon had a life of its own. It is small, a heavy weapon moves a little less, and it is still soon after stopping and behind the sight. The weapon is drawn by a camera of its own with a smaller field of view, in a second pass over the finished scene; `muzzleWorld()` and `thingWorld()` translate a place from there into the world. Never use a position of the view model in the world directly.

### Hands and arms

- A grip has two halves. **Where:** an anchor of the weapon, or for a thing in the free hand a line in `CARRY`. **How the fingers close:** 24 numbers in `src/weapons/grips.js`, worked out by `node grips.mjs`, which closes each finger until it touches the model.
- `src/rig.js` knows how far wrist, forearm, elbow and shoulder go (`JOINTS`), and looks for the elbow with the least strain. It is the same for the first person and for soldiers. Limits alone are not enough: an arm can keep to all of them and still look twisted, so an elbow that leaves its own side of the body costs more long before the limit (`across`), and the test has tighter limits for poses that are held (`EASY` in `test/_avatar-page.js`). If something looks broken, the test names the joint; do not bend the joints to fit a clip, change the clip or the grip.
- **A grip lies the way the forearm comes.** A wrist only looks right when it is nearly straight, so the handle of the knife lies aslant across the palm (`SLANT` in `src/weapons/knife.js`) and the forward grip of the RPG leans like the forearm behind it. For a new grip turn the anchor until the wrists in `node test/hands.mjs` and `node test/avatar.mjs` are at ease, then run `grips.mjs`. `node test/hands.mjs out.jpg round-hr knife` shows the right hand from six sides (`round-hl` the left), because from one's own eyes a bent wrist is easy to miss.
- **The knife follows the hand** (`follow()` in `viewmodel.js`): nothing else holds it, so the clip says where it should be, the right arm is solved like a free one (`freeArm()`), and the knife goes where that hand can go.
- **The stance with the knife.** In first person the free hand rests low beside the hip (`guard` in `src/weapons/knife.js`). The small counter-swing in `ward` and the sprint arc in `ViewModel.placeHands()` stay below the frame. The hand remains attached and can reach up for equipment. Other players see the full guard.
- **On a rope** the free hand throws the hook and holds on (`holdRope()` in `ViewModel` and `Avatar`, clip `hook`), for oneself, for others and in films. It is only a picture: the ability has its own clock. The rope begins in that fist (`ropeFrom()` in `src/game/impact.js`), and in the vest (`WINCH`) while a clip keeps the hand. A soldier's arm lies on the line to the hook (`hookAt`), the body leans into it and the legs trail (`TOW` in `src/avatar.js`).
- **Over the edge** at the end of a rope everything goes by one number, the share `u` of the way, in `src/climb.js`: where the body is (`climbAt()`), the hands (`handOn()`), feet and trunk (`footAt()`, `leanAt()`), the weapon on its sling (`awayAt()`) and the view (`gaze()`). So it is the same at every height and with every weapon, in both views and in films. Places are in the world, measured from the edge, so hands and feet rest on the real one. Callers hand over the edge: `{ at, n, u }` as `climb` in the state of `ViewModel.update()`, `{ at, n }` as `climb` of an `Avatar`, which finds out how far it is by where its body is (`shareOf()`), so a bad line or slow motion pulls nothing apart. `gaze()` only turns the picture, never the aim.
- **What is thrown moves like what it is:** `OWN` in `src/weapons/clips.js` gives a thing its own pair of clips, `primeOf()` finds it for the player, bots and soldiers. The knife has `prime3` and `throw3`, the mine `prime4` and `throw4` (flat on the palm, then low over the ground), everything else the pair of its pocket.
- **The supporting hand of a soldier.** Arms are shorter than those on the screen: on a long weapon the hand lies further back (`REACH` in `src/avatar/holds.js`). Gloves are larger (`HAND`), so `grips.mjs` works out a grip of its own (`S` in `grips.js`) at that place, with the thumb bent around the barrel: seen from the front a straight one looks like a claw. Behind the sight the palm looks up under the barrel. With a weapon that hangs or points down the arm would have to twist for that, so there the hand lies around it by `lay` and `steep`. A hand around a post stays as it is. `at: 'hdL'` in a cell of `test/avatar.mjs` shows the fingers close up.
- **The thumb on a device:** `press` in `CARRY` says where the buttons are, `grips.mjs` finds the angles, all with the same turn of the thumb around itself, because a thumb cannot do that. `taps()` in `moves.js` writes the track of a clip, `tapping()` in `carry.js` moves all five fingers: the thumb goes from button to button in a bow, its tip after its root, and the others press against it.

**What one sees of oneself** is dressed like a soldier from outside: dark glove and sleeve, a moulded plate on the back of the hand (`plate` in `MAT`).

### The soldier

`Avatar` has a skeleton with one skinned body. Each frame: legs (`poseLegs`, from speed and direction), trunk and head (from the aim), weapon (`holdOf()`: where it sits at the shoulder), then the arms by the same solver as above. **Taking aim** is a movement of the whole body (`AIM`, `takeAim()`): knees and weight first, then the stock into the shoulder, the muzzle, and last the head; back it goes the other way round. It takes as long as the weapon is slow to aim with (`ads` in `src/weapons/data.js`), and its weight comes from `wayOf()`. Never let such a value simply run after its target (`ease()`): that starts at full speed, stops dead and looks stiff. Behind the sight the head only leans over a little and the weapon comes up to the eye, at most by `meet` of its hold (`poseHead()`): the neck is 85 mm long, and bent down to the sight it looks broken. So a hold is placed where the eye is anyway (`x`, `EYE`), and `NECK` in `test/_avatar-page.js` limits the bend. Where the wrist at the grip cannot go, the weapon gives way (`yieldTo()`). `src/avatar/action.js` plays the clip of the first person on the soldier; `ARM` is only for what moves the whole body, like a throw; `blade` in it turns the thumb, and with it the thing in the hand, apart from the arm. `BLOW` does the same for the knife: how far the chest turns and bends into a blow, and how much further the fist reaches than in the first person. Weight and transitions are the same as in the first person: `Follow` for weapon, arm and trunk, `Blend` for the free hand; `tip` lets the trunk swing when the feet start or stop, `lag` lets the weapon come later. A kill either shatters or tumbles the soldier (`FALLS`, `CAUSES`).

Never write fields of your own onto an `Avatar` from outside: names like `next` (the weapon that comes up next) are taken, and one written over leaves the soldier in a weapon change that never ends. Keep them beside it, as `src/ui/stage.js` does. `test/menu.mjs` checks both hands of the soldier in the menu with every weapon.

**Clothing.** The inner shoulder follows the chest while the outer sleeve follows the arm. Each trouser leg opens into half the waistband. Both halves share the same centre line, normals and pelvis weights there. Check the seam from both sides in a stride and a crouch when changing the cut.

**Shoulder and guard.** `fitStock()` fits the stock beside the cheek once per shared third-person geometry. The first-person mesh stays unchanged. `relief` moves the weapon along the bore for steep upward aim. The free knife hand follows the forearm and shares its finger pose with the first-person guard. `test/avatar.mjs` checks visible weapon vertices against approximate volumes for the mask, helmet and goggles while standing and crouching, with and without aim.

**Ground contact.** `cycleLength()` gives the distance between two landings of the same foot. It drives both the footstep clock and the time each boot spends on the ground. At sprint speed a minimum contact time limits how fast the leg swings back. Crouching lowers the swing and softens the bounce of the trunk. Whoever sets off does so with the foot that is behind (`start()`), and no foot changes its speed faster than a leg can, whatever it has to do next (`steps` in `poseLegs()`). In the air the feet go from one pose of `AIR` to the next by the speed of the body: pushed off, drawn in, reaching for the ground. In a standing turn the leading boot steps first and keeps its heading while the other catches up. `test/avatar.mjs` measures drift at the ankles after the leg solver runs.

**What a soldier wears.** Everybody wears the same, whatever the perks: dark cloth and gear (`STUFF` in `src/avatar/body.js`) and the colour of the player as the only strong one, on goggles, helmet, arm, chest and back. Simon wants one model for all classes, so a class shows in the HUD and on the card, never on the body. A little light of their own (`rimMat()`) keeps soldiers from being black holes in the shade.

**The soldier's files** (`src/avatar/`): `skeleton.js` bones and fitting pose, `shape.js` sleeves and plates, `body.js` everything fitted onto the bones, `occlude.js` soft shadows where pieces touch, `holds.js` how weapons are carried, `action.js` the clips seen from outside.

**Outside a match** (menu, lobby, podium) nobody walks into place: `settle()` lets a new soldier stand there as if they always had, `plant()` puts one down somewhere else, feet and all, for example when teams change. Without it the feet stay where they were and take a step after the body. `test/lobby.mjs` watches the feet.

**Changing weapons:** `change()` lowers the old weapon first (`stow`), swaps the model down at the hip and lets the next one come up from there, while the free hand lets go and waits in front of the belly (`LOOSE`). `setGun()` swaps at once and is only for a new life or when something must not wait, like a shot.

Tests: `test/live.mjs` (running matches, where walking, hits, clips and weapon changes come together), `test/motion.mjs` (nothing jumps, freezes or pops up, also when clips are broken off), `test/hands.mjs` (every clip, no impossible joint), `test/carry.mjs` (things in the free hand), `test/avatar.mjs` (soldiers), `test/reload.mjs` (clip and gun agree), `test/pose.mjs` and `test/guns.mjs` for pictures.

## 10 Bots

**Files:** `src/bots.js` (the head: where to, whom, when), `src/botminds.js` (how good it is and what it is like), `src/botarm.js` (what it does with the free hand, its ability and streaks), `src/botkeys.js` (its fingers), `src/nav.js` (the walkable grid). Bots only exist on the host; everybody else sees them as players.

- **A bot is a head on the body everybody has.** `brain.body` is a `Soldier` (chapter 6), and `Bot.update()` ends in `body.update(dt, keys)`. The head reads the match and wants keys; it never calls anything that acts in the match and never writes into its body. `test/same.mjs` reads the code for both. So a new weapon, grenade or rule works for bots by itself, and a time or a limit is never written for them.
- **`Keypad`** turns what the head wants into presses: a key has to be up for `UP` before it goes down again, and a tap lasts one frame. `keys.up(k)` says whether a click is possible.
- **Thinking is rare, moving is not:** six to eight times a second it looks around (`perceive`), considers cover, its free hand and its weapon. In every frame it follows its path, aims and shoots.
- **It turns, it does not point:** every aim, also that of a throw, is an angle that `steer()` turns towards as fast as its skill allows, against the recoil its weapon really has. `lead()` finds the angle for everything that flies.
- **It only knows what a player would:** `inSight()`, the direction it looks in, shots that show somebody on the radar, and pings. What it does not see it remembers as a place with an error (`VAGUE`).
- **When it shoots:** `attack()` waits until the sight it wants is up and holds the trigger of an automatic weapon for about `PULL.shots`, then rests.
- **Changing weapons** is `choose()`. Because it takes time (`swapIn()`), the distance has to be wrong by `STAY` metres before a bot gives away what it has in hand, and an enemy it has just lost from view still counts for that distance.
- **Ammunition:** the emptier its reserve (`need`), the more a box is worth to a bot, and with the last rounds of its first weapon the nearest box comes before what the mode is about (`supplies()`). Without a round left it takes its other weapon or the knife.
- **How good** a bot is stands on the scale of `LEVELS` (`src/botminds.js`), from easy over normal and hard to brutal, and it can stand anywhere in between. So every number that depends on it is a list with one value for each level and is asked with `graded()`; `SKILL` has the hands and eyes. The error of the aim shrinks while it keeps looking at the same enemy.
- **The adaptive difficulty** (`auto`, the default) is one level for every bot that stands against people: `measure()` in `src/game/custom.js` moves it with every kill between a person and a bot by `RIVAL`, so it comes to rest at about two kills for each death. It stays in the browser of the host from match to match. Bots on the side of people never get better than `RIVAL.mate`.
- **What it is like** is a line of `NATURES`: rusher, flanker, soldier, marksman, anchor, bomber. It says how close it goes, how soon it hides, how often it throws, whether it takes the way around the side (`route()`) or waits in a good place (`watch()`), and what it likes to carry (`kitFor()`). No rule asks who it is, only for the number. After some of its lives (`ANEW` in `src/game/host.js`) a bot takes another loadout.
- **What takes longer than a moment is a plan:** `nade` (a throw), `back` (a grenade sent back), `errand` (a streak). Each presses its keys, watches in `body.hands` whether it happens, and gives up if it does not. One at a time.
- **Plates and perks:** a bot thinks of its plates a moment after nobody is in view any more (`PLATING`), holds the key while it walks on, and shoots when somebody comes, which breaks it off; without a plate it looks for cover earlier (`COVER`). What a perk tells a player it knows too: somebody it has hit, or that it is aimed at.
- **Abilities** (`ability()` in `src/botarm.js`): a rope when its way goes up by more than `SLING.rise` and an edge there is in reach (`anchor()`), or onto the roof on which it last saw somebody (`eaves()`), never in a fight, because the climb is slow; as one of the Infected a dash towards somebody just out of reach or out of a fight.
- **Grenades and launchers:** `KEEN` says how often a bot thinks of anything that flies at all, `MISS` how far off it is. Without that limit bots were nothing but explosions.
- **`Nav`** samples the map in a grid of one metre: walkable cells, links to neighbours, drops, jumps and launch pads (link kinds 0 to 3), and keeps only the largest connected part. `good` are the places away from edges. It also gives the floors of the minimap, the map on the phone of the UAV, random places and the place for the podium. A map with a pit needs `low`.
- Modes tell a bot where to go with the hook `aim(p, brain)`.

Strength is tuned with `SKILL`, `RIVAL`, `PULL`, `PLATING`, `KEEN`, `MISS` and `ALERT`, never with the balance of weapons.

Tests: `test/same.mjs`, `test/botaim.mjs`, `test/season.mjs`, `test/nav.mjs`, `test/still.mjs`.

## 11 Maps

**Files:** `src/maps/<id>.js` (one map), `src/maps/index.js` (the list, smallest first), `src/maps/parts.js` (building blocks), `src/mapkit.js` (`makeKit`), `src/theme.js` (materials and light), `bake.mjs` → `src/maps/<id>.bake.js`. How a map gets its look step by step: [map-overhaul.md](map-overhaul.md).

A map is an object: `id`, `name`, `desc`, `players: [from, to]`, `view` (camera of its picture), `beta: true` for one that is not finished, `theme`, and `build(kit)`, which places pieces and returns spawns, zones, `ammo`, `heavy`, `pads`, `bounds` (`x` and `z` from the middle to where one is out of the map, `y` for the top of an indoor map), `killY`, `center`.

`beta` puts the word on the card of the map and on the map screen, and keeps the map out of `DRAWN` (`src/maps/index.js`): Random, the vote and the front page take only from there, so it is played if somebody chooses it and never by chance. Nothing else knows the word, so a map gets it or loses it with that one line.

- **Everything is built twice:** each piece is repeated turned by 180 degrees, so both sides are fair by construction. `sym: false` for the middle, `only` for one half, `twin` for other colours there.
- **Everything is solid and nothing hangs in the air.** What one sees stops people and bullets, high up as well, because the rope takes people everywhere. Only these are `solid: false`: leaves, water, ropes, bunting, trim that stands out less than 35 cm from something solid, and things too thin or small to run into. What is thrown or hung from something reaches it: a lamp has its rod, a sign its bracket, a tree its trunk down to the ground. `test/touch.mjs` finds the rest, `meant: 'why'` at a piece excuses it (lily pads, what stands behind a closed window), `meant: 'flies'` lets it fly.
- **Drawn and solid may differ in shape:** stairs are drawn as steps but walked on as a slope, open underneath, a wheel with paddles is one drum. `box` has bevels, its collision has not. A solid thing is also a step: a lamp or a trunk 3 m above a roof opens a way out of the map, so `test/climb.mjs` belongs to it.
- `makeKit` only notes what is asked for and shapes it later piece by piece in `assemble()`, so that no menu stands still.
- **Slots, not materials:** geometry names a slot (`stone`, `copper`, `paint` …), the `theme` of the map says which colours (`pal`), texture (`tex`, a name of `MATERIALS`) and metalness it has. The names of the slots are historic: `copper` is whatever metal the map wants.
- `MATERIALS` decides everything that follows from a texture: look, sound of steps and hits, whether grass grows on it, whether one sees through it. Every entry has a `sound`, so a map only chooses the material that fits the thing, never a sound. What looks alike and sounds different has several entries with one `kind`: `enamel`, `lacquer` and `pane` are smooth, `gypsum`, `board`, `sheet` and `felt` dull. `soundOf()` is the only place that answers what something sounds like.
- **What one sees is what one hears.** A path or a carpet is only drawn and lies on solid ground of another material. `Collider.dress()` therefore keeps the upper sides of everything drawn (`skin`), and `mat` of a hit on the ground is looked up there, for feet, bullets, blasts and rubble alike. The same `skin` tells `src/flora.js` where no grass grows.
- **Water:** `water()` makes a sheet people wade through, `fall()` one that is only looked at and, if it is high, heard. The slot throws an error anywhere else.
- **Light says something.** No map has a ring of light on the ground except around a launch pad: a whole ring is an area to capture, so a landing circle is paint in four pieces. The top of a table is matt with one line of light let into it. Banners (`banners`: top centre, width, height, direction) carry the two strokes of the logo and end above the heads where people walk below them.
- **Light is baked per vertex:** `bake.mjs` sends rays from every vertex to the sky, the sun and the lamps (`glow`, `lamp`). The rays themselves are `daylight()` in `src/daylight.js`, which the game also uses for the podium. The light is stored in the order of `MATS` and then of the vertices. After any change of the geometry the number of vertices is wrong, the console says so and the map is lit flat until it is baked again. `albedo` above 1 is on purpose: it lifts dark rooms so that nobody can hide in black corners. The grid of vertices (`seg`, `detail`) is the resolution of the light.
- **Backs are not drawn.** Open shapes (lathes, parts of balls, cloth) go through `shell(g, t, back)` from `parts.js`: a second side, and with `t` a thickness and a rim. A `wedge` or `ramp` that is seen from below takes `under`.
- **Textures lie on by the side a surface faces** (`boxUv` in `src/unwrap.js`), one side for each triangle. Corners between two sides are doubled there, after the light has been handed out, so the bake does not know about them.
- **Patterns lie along the piece, not along the world.** The kit notes for every piece which way it runs (`layOf()` in `src/mapkit.js`): the longest side, unless `run: 'x' | 'y' | 'z'` says otherwise. Materials with a `grain` (planks, bark) follow it. With `fit` the pattern begins at the edge of the piece and is stretched a little until whole boards or slabs fill it; pieces up to 3.2 m, treads, panels and floors by `deck()` do it by themselves. `block` in `MATERIALS` is the size of one slab in metres and `bond` says that the rows are shifted. All of it is worked out while loading and needs no new light.
- **Crates and vehicles come from `parts.js`:** `crate`, `car`, `container`, and `hull` and `wheel` for buses and vans. What is solid is one plain box (`show: false`), all the rest is only drawn, so the look can change without touching the cover. A drawn face may lie up to 8 cm inside the solid box, `bake.mjs` looks for the way out that far; deeper ones take the light of their neighbours.
- **Nothing stands at random, nothing meets by chance.** Rooms and squares follow the rules under [Furnishing](#furnishing), and where two things touch, those under [Joints](#joints).
- **What happens on loading** (`survey()` in `src/survey.js`, usually on another thread, see [Other threads](#other-threads)): geometry → tree for collisions → `Space` (distance to the next wall and height of the roofs) → texture coordinates and light → grass and leaves → squares → ways of the bots, places, podium → plans of the radar. Then the textures are drawn, and `World.enter()` makes the meshes and swaps it all in at once.

Tests after changing a map: `test/touch.mjs`, `test/joints.mjs`, `test/solid.mjs`, `test/nav.mjs`, `test/spawns.mjs`, `test/climb.mjs`, `test/edges.mjs`, `test/fit.mjs`, `test/hanging.mjs`, `test/overlap.mjs`, `test/flights.mjs`, `test/zfight.mjs`, `test/spot.mjs`, each with the id of the map where it takes one, then pictures with `test/closeup.mjs` (the joints at eye height) and `test/world.mjs`.

## 12 Drawing

**Files:** `src/render.js`, `src/world.js`, `src/cells.js`, `src/surfaces.js`, `src/paint.js`, `src/space.js`, `src/shade.js`, `src/backdrop.js`, `src/flora.js`, `src/drift.js`.

Passes of `Renderer`: the scene and over it the hands with a cleared depth (`ScenePass`) → bloom, not on low → `FinalPass`: tone mapping, colours of the map (`grade`), being hurt, the serum of the Overdrive, flash, scope, grey for a replay → smoothing of edges and grain. The whole chain works in linear light and half floats.

**Overdrive in the picture:** gold with fine veins seeps in from the edges (`serum`), the middle stays clear for aiming. `dose()` in `src/local/streaks.js` says how strong it is: a surge as the needle of the clip `boost` goes in, then steady, ebbing away over the last seconds (`EBB`). `pain()` in `src/local.js` has the one heart of the player: low health and serum share its beat in sound (`heart`) and picture (`beat`). The gold lies under the red and gives way to it, so low health stays readable.

What one pixel of a wall is made of (`Surfaces.material()`, a patched `MeshStandardMaterial`):

1. Texture of the slot: height, tone, roughness and second colour, drawn once per map by `TEXFRAG` into 1024 px; every texture repeats after 4 m. Noise that does not repeat as often draws a line through every map there: `fbm2` and `vn2` take a number of cells for each direction, `test/materials.mjs` finds the seam. Joints are as wide as real ones, about a centimetre (`gap()`): wider ones look drawn. A step of 0.1 in height is already a steep edge.
2. A slow noise over the whole map (`macro`, out of `grit`), so that the repetition is not seen, and dirt where little light arrives. Colours stay as the palette has them.
3. Brush strokes (`src/paint.js`), a broken light line along every edge, and on everything but low (`rich`) puddles and what polished floors mirror.
4. Baked light `gi` (stored as its root, hence `gi*gi`), times `FILL`, with less colour (`SHADE`). This is less than nature gives, so that sun and shade stay apart. `relief` lets grooves and bumps be seen in the shade too.
5. Shade in corners and under feet: `shut()` from the volume of distances in `Space`. There is no screen-space ambient occlusion.
6. The sun with a shadow map, haze and shafts of light (`AIR`).

Rules that keep it fast, each found by measuring:

- **The shadow of the map is drawn once** and kept (`Shade`); each frame only repairs the places where something moves. Whatever stands still goes into `World.group`, whatever moves into the scene.
- **The picture of the shadows is only depth**, and the graphics card compares by itself (`sampler2DShadow`). The soft edge takes 4 looks for every pixel instead of the 16 of three.js and has the same weights; `src/shade.js` puts it into the shader of three.js. A fragment shader that asks for the sun uses `textureLod(directionalShadowMap[0], place, 0.)`, which answers how much light arrives.
- **Everything is painted by hand, and calm** (`src/paint.js`). Simon wants a comic, colourful look without losing details, and textures that are simple: for the eye and for the graphics card. So the pictures in `TEXFRAG` are large even areas with few soft joints and one tone per stone, board or panel; no grain, cracks, stains, scratches or runs of water, not even faint ones. A new `kind` follows that.
- **Strokes lie on the surfaces,** in metres of the world (`brush()`, out of one picture of dabs, `DABS`), and never over the finished picture: a filter took joints, signs and far enemies with it. They change tone and warmth (`stroke()`), light ends at a line on round things (`PAINTED` in `src/render.js`), the sky has none: a stroke that shifts where the shader looks tears the clouds into shards. Weapons, hands and soldiers get finer strokes (`dab` of `wearMat()`).
- **The sky** (`SKYFRAG` in `src/backdrop.js`) has soft, large clouds (`puffs`) with a bright side towards the sun and a shade below: seven slices through each heap, from its flat foot to its crown. They stand elsewhere on every map, because the sun does. Look at it straight up as well, not only along the horizon.
- **A map holds together by what it leaves out.** Overgrowth and Foundry are the standard: two or three related colours on all large surfaces, stone no brighter than 0.6, strong colour only on small things, haze that separates near from far (`fog.haze` about 0.003 to 0.005), and a `shade` close to neutral. Pale walls in a strong sun lose their shape, and a shade that is clearly blue or violet lies over everything like a filter. `deep` in the theme makes joints, corners and the ground under feet darker, so that things stand firmly.
- **Shade is never grey:** it takes the colour `shade` of the theme, deeper in corners; only strongly coloured lamps keep their own. The darkest places get a little light, so that nobody disappears in them. Every map has a time of day of its own, and sun, sky, fog and `shade` tell it together: Highvale a golden morning, Depot and Skyline an evening with violet shade, Moonwell a night. `pal` holds few, strong colours, and a warm low sun stands against them.
- **Puddles** (`POOLS`, `MIRROR` in `src/surfaces.js`): `wet` in the theme lays them in the hollows of level ground that has no roof, with a damp edge; grass soaks the water up (`soaks`). What they mirror is found by feeling along the look through the distances of `Space`: a wall in the way is a dark shape, otherwise the sky of the environment map. Polished floors do the same less sharply, by `shine` of their material (marble, the deck of Orbit). Only level pixels under water or with a `shine` do that, and low quality has neither. Water, grain and puddles replace lines of the same shader: whoever changes one of those lines looks for its copy in `WATER`.
- **The land on the horizon** (`LANDS` in `src/backdrop.js`) is one mesh with one material, `landMat()`, and has to hold up beside the map: a building says with `face` (`FACES`) what its walls are like, and `LANDFRAG` draws the windows, which turn into their share of the wall before they get smaller than a pixel. Everything else gets layers of stone. `dusk` in the theme puts lights on. Mountains are `ridges()`, never sums of waves: those look like dough. Every roof gets something on it, and no two neighbours the same colour (`tint`).
- **Soldiers throw the shadow of their simple version**, however close they are (`userData.shadow`, set in `Avatar.dress()`, used by `Shade`): a quarter of the corners, and the picture of the shadows is too coarse to show it.
- **Whoever is out of view together with their whole shadow is left out of the shadows** (`Shade.seen()`), which on most maps is more than half of all soldiers. The length of a shadow ends at the lowest ground of the map (`low`). `test/shade.mjs` compares the picture with one where nothing is left out. A second camera in the same picture switches it off (`shade.all`).
- **What is hidden is not worked out:** `Renderer.render()` places everything itself (`place()`) and passes over hidden parts, because every weapon somebody has held stays with them. So whoever needs `matrixWorld` outside of drawing calls `updateWorldMatrix(true, false)` first, as `muzzle()` does.
- **A soldier nobody can see holds still:** `Avatar.inView()` asks the shadows whether it or its shadow can be in the picture. If not, state, springs, sounds and place go on, but the pose is worked out only in every `REST`-th picture. Films and menus always work out all of it.
- **One material, one kind of use:** three.js sets a material up anew whenever it changes between things with and without bones, or between the world and the hands. So the hands wear copies (`forHands()` in `src/weapons/materials.js`), and soldiers have a depth material of their own for the shadows.
- **No rubbish in what runs often:** `elbowOf()` and `clear()` count in plain numbers instead of vectors. The browser clears rubbish away in the middle of a match, and that is a hitch.
- **Of the map only the squares in view are drawn:** its meshes reach over the whole map, so `Cells` (`src/cells.js`) sorts their triangles by square, and `pick()` hands those in view to the graphics card in one call. That is a third of the map on average, and the map is drawn twice. Corners stay in the order of the baked light. What one can see through is not sorted, because there the order is seen. `test/cells.mjs` compares the picture with one where nothing is left out.
- **The world is drawn first in depth only** (`outline` in `src/survey.js`), so each pixel is shaded once.
- **A vertex shader never compares depths** (`sampler2DShadow`): Direct3D, which every browser on Windows draws with, cannot compile it, and the graphics driver stops while the game loads. The tests draw in software and do not notice. A comparison by the graphics card belongs in the fragment shader, as in `src/drift.js`. `test/stalls.mjs` finds one in the wrong place.
- One mesh per slot, one draw call for all particles, for all flames, for all clouds, for all blades of a kind. Do not add a mesh per thing where there can be many.
- Point lights are few and always there, dark when nobody needs them; another number of lights would compile every shader again.
- Everything ends in `opaque_fragment`, patched to stop broken or huge pixels: the bloom would smear one of them into a large block. What is lit (`STANDARD`) gets brighter more slowly there once it is brighter than a wall in the shade: a white wall, marble and snow in the sun keep their seams, a player in front of them keeps an outline, and only what shines by itself reaches the threshold of `Bloom`. So a glare is never cured by making a material grey.
- Materials and shaders have `customProgramCacheKey`. If you change what `onBeforeCompile` does by a condition, the condition belongs in the key.
- **Plants never pop:** `SHOWN` in `src/flora.js` says per quality from where grass and leaves get fewer with the distance. `show()` leaves out plants of a square on the processor, the shader in `src/surfaces.js` has shrunk exactly those to nothing before, by the same numbers (`sown`, `BAND`). Change both or neither; `test/plants.mjs` compares the picture with one where nothing is left out.
- Quality levels differ in resolution, smoothing, bloom and the number of plants and drifting particles. Smoke, fire, light and shadows are the same on all of them, so nobody sees more of an enemy with a lower one.

Before and after any effect look at the frame rate: `node test/perf.mjs` says what a picture costs the processor and what the graphics card gets to do, and compares it with `USUAL`. Whoever makes it cheaper or dearer on purpose changes the numbers there. The software renderer says nothing about the speed of a real graphics card, so say so and ask Simon to look.

## 13 Effects

**Files:** `src/fx.js` (particles, tracers, lights, everything that is called by name), `src/decals.js`, `src/litter.js`, `src/blaze.js`, `src/haze.js`.

- `FX.spawn()` writes into a ring of `MAX` particles, the oldest one goes. `k` picks the look: dot, streak, smoke, ring, own muzzle smoke, fire. All further functions (`sparks`, `gunsmoke`, `impact`, `splash`, `blood`, `explosion`, `death` …) are built from it.
- **A muzzle flash is burning gas,** not a star: `flashOf()` in `src/weapons/viewmodel.js` works out the pictures for every shape in `FLASH`, two of each so that a burst flickers, white where the gas is dense and torn at the edges. `src/stock.js` has them made before a match. Others show theirs in particles (`FX.flash()`), of the same shape.
- **What something looks like is asked from the ground:** `impact()` and blasts take `surfaceOf()` and look into `IMPACTS` and `RUBBLE`.
- `near()` shrinks effects right in front of the eye, measured through the zoom. Otherwise a hit on the own cover fills the scope.
- `mute` stops effects and sounds of the live match while a replay runs in the same world.
- `Decals`: holes are small squares, burn marks patches that follow the ground. `Litter`: cases and rubble that bounce and ring, one sound at a time.
- `Blaze` draws all fire: burning ground, burning soldiers, small flames in a hand (`flameMesh`). `Haze` draws smoke; whoever stands in it gets the fog of the map closed in, which costs nothing and hides walls and soldiers alike.
- There is no blood: a hit throws off cloth and dust, plates splinter in blue (`plateBreak()`), the last one the most.

## 14 Sound

**Files:** `src/audio.js` (`Sound`), `src/audio/*.js` (what there is), `src/steps.js` (footsteps), `recordings.mjs`. Rules for choosing a sound are in CLAUDE.md under "Sounds".

| File                       | Content                                                                                    | Kind                                                |
| -------------------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| `guns.js`                  | several takes of the shot of every weapon, echoes, the bolt; the blasts of rocket and frag | recordings, `fusion`, `boom` and `frag` synthesised |
| `handling.js`              | every movement of a weapon: `m4.magin`, or `all.magin` if it has none                      | recordings, cut                                     |
| `movement.js`              | steps and hits by ground                                                                   | recordings                                          |
| `designed.js`              | airstrike, streaks, body, menu                                                             | made with ChatGPT                                   |
| `found.js`                 | knife, slide, cases, bomb, Molotov, plates and everything else that is free                | free recordings                                     |
| `effects.js`, `synth.js`   | hit signals, chords, wind                                                                  | synthesised at start-up                             |
| `tracks.js`, `sound/*.mp3` | background of each map (recordings) and music (ChatGPT)                                    | loaded from the website                             |

- All tables are merged into `BANK` (`src/audio/bank.js`) and one name exists once. **A later table wins**, that is how a recording replaces a synthesised sound.
- `play(name, {pos, vol, rate, delay, wet, front})`: with `pos` it is in the world (HRTF, quieter and duller with distance, `dull` through walls), without it belongs to the own head. `handle(weapon, name)` takes the own sound of a weapon or the common one, `step(ground)` the ground, `hold(who, name)` one that goes on as long as it is asked for again and again (beam, drone, fire).
- **Shots** are put together while they are fired (`layers()` in `src/audio.js`), because one recording again and again is what tires. Every weapon has a line in `SHOTS` (takes) and one in `LAYERS` (what comes with it):
  - the shot itself: one of 4 to 7 takes by chance, never one of the last few (`pick()`), each time with a slightly different level, pitch and treble;
  - the echo: a real one out of the pool of its class (`echo.small`, `echo.rifle`, `echo.heavy`), another one in each ear for one's own shots. It answers sooner and softer between walls (`stand()`, told by `src/local.js`: roof and mean distance of the walls), gives way to the reverb under a roof (`ringing()`), and makes up more of the sound from afar. The next shot of the same shooter (`who`) pushes it down, so that only the last one of a burst rings out;
  - the bolt, only in the hands that fire.
  - In a long burst the shots get a little softer and lose treble, and recover within half a second. The first shot is always the strongest.
- **When:** a sound of a movement is an event `ev` in the clip, never a timer (see 9). Code that starts a clip does not play a sound of its own for it, or it is heard twice. The same events are heard from other soldiers within `HANDS` metres (`listenTo()` in `src/game.js`), live and in replays, so a new clip is heard by everybody without a line of its own. `TOLD` names what has its own event or is too soft. A sound of the world is played in the handler of the event, so that everybody hears it.
- **Footsteps** follow one rule for everybody, bots too (`src/steps.js`): `loudness()` from speed, crouching and ground, `reach()` turns it into metres. A sprint is heard about four times as far as sneaking. Behind walls it gets dull, from above heavy, from below thin with an echo, and the own team is quieter.
- Chain: voices → `dry` (goes down for a moment under `duck()`) → `muffle` (low health) → compressor. `front` goes past both: hit marks and the interface are always heard. More than 54 voices at once are not started.
- **Interface:** only `ui('move' | 'press' | 'equip' | 'page')`, table `UI` in `src/audio.js`. All of them are about equally loud and one click makes one sound: what it did, or else the plain click. `move` is for a step from one choice to the next: a row of the front page that opens, Q and E, a slider that is let go. Passing over a button or a card with the mouse makes no sound, or it rattles.
- Footsteps: `loudness()` from speed, crouching and ground, `otherStep()` for others with walls and floors in between, `ownStep()` quieter than those of others, because hearing somebody else is the information.
- **Licences:** CC0 wherever possible. A recording under CC BY is named in README.md under Credits and at the top of `src/index.html`, which also stands in the single file.
- Each value in the tables is seconds and peak: levels are set when packing, not at the place that plays it. `test/sounds.mjs` finds dull, clipped and clicking ones.
- **Backgrounds:** 30 s loops from real recordings, mixed by `/mnt/project-files/sounds/backgrounds/mix.py` (table `MAPS`; sources in the README beside it), then `recordings.mjs`. They stay calm: no single event in them, or it is taken for a step. Too much hiss gets a soft fixed high cut and never a noise reduction, because that leaves holes and warbling that are heard as soon as it is quiet.
- **Places that sound:** `hum(name, x, y, z, { vol, rate, ref })` of the building kit puts a loop of `BANK` at a place on the map, `fall()` does it by itself. `hums()` in `src/audio.js` plays the two nearest within 26 m, duller behind a wall. They stay below a step beside them.
- **Title music:** a shaker and a thin tick in its background are shrill and turned down hard by `/mnt/project-files/sounds/aufnahmen-cc0/rattle.py` (`LEFT`, from `tracks-with-hiss/menu.flac`), then `recordings.mjs`. Only those moments: taking down all highs makes it sound as if under water.
- **Music at the end** — Victory and defeat resolve in the first 1.8 seconds. With the announcement of the best play, `setEnding()` starts `replay.mp3` if ready. The separate `hero` effect follows the camera even with music off. During the action and slow motion, `BACKING` in `src/replay.js` lowers the score. The menu theme takes over on the podium and doubles as a fallback if the replay track is missing. The offline build carries all tracks in `IMPACT_TRACKS`. The small release always includes the local effects. The level for each track and the trims for map ambience are in `src/audio/tracks.js`.
- **Medals make no sound.** The hit and the kill have theirs, and Simon wants those to stay alone.
- **Streaks give no signal,** own or enemy: ready, called in, answered, locked on. A line on the screen says it; what is heard is what happens: hands, engines, shots, blasts. Simon found every tone annoying.
- `Tracks.loop()` retries failed network loads after the delays in `RETRY`. A change of scene or a stop cancels the timer and invalidates the previous request. One-shot cues keep their original timing.

## 15 Replays and the end of a match

**Files:** `src/replay.js`, `src/flightcam.js`, `src/podium.js`, `src/plinths.js`, `src/spot.js`, `src/ui/finish.js`, `src/ui/frame.js`.

- Every machine films what it sees itself: positions 40 times a second into a ring, and events (`FILMED` in `src/game.js`). Nothing extra goes over the wire, therefore two people may see slightly different films.
- **Three films from one mechanism:** the killcam after a death, the Final Kill if a kill ended the match and either play lasted at least `FULL_REEL_AFTER` or there is no best play, and the Play of the Game (`rate()` scores kills in quick succession with their medals). Compare kill events by identity. Two packets received in one frame share a time on the guest.
- The camera sits in the eyes of the killer with the real `ViewModel` in front, plays the same clips (`hand()`), slows down towards the last shot (`SLOW`) and corrects the aim a little towards the hit (`drawn()`), because shots bend towards their target. For something that flies, `FlightCam` leaves the head and follows it.
- **The end of a match, beat by beat** (`END`, `CUT`, `STAND` in `src/ui/flow.js`): the last moment goes on at `END.drag` (`Game.drag` slows the world, soldiers and effects, never the clock), the headline stands large in the middle with the score below it (`body.a`, `#finS`), grey after a defeat. Then the Final Kill, if there is one. Then it is black for `CUT.sting`, which says Play of the Game between strokes in the colour of the player (`Hud.sting()`), and the music begins. Then the look at who did it, where the medals land one by one from `END.hit` on, then the film. In it the lines and medals show what the killer saw (`Hud.filmed()`). The podium camera begins close to the winner and moves back (`CLOSE`); after `STAND.alone` the awards, the next match, the XP and the medals of the match (`Finish.medals()`) come in.
- **Play of the Game** begins with the player from outside (`HERO`, `perform()`): walks up to the camera, turns to it and raises the weapon to the eye in one go (`aim` begins before `up` has ended), then time almost stands still in the middle of a step while the camera drifts on. `pose()` looks for the place: room for the camera first, then level ground for the way (`path()`), at several moments of the film; where there is none they stand. `stroll` in the state of an `Avatar` gives the strides of this pace, which nobody has in a match: the usual ones are shorter than the way and the feet would slide. A kill that is both the last and the best is shown once, as the Play of the Game, and begins as early as a Final Kill would (`FINAL`). The look at the player has the sound `hero`, which lasts as long as the look (`HERO.time`) and is cut off with it; the camera sweep, latch and impact align with the first frame, aim and slow motion. Under the last shot of a match a bass sinks as fast as the time does and is gone when the shot falls (`SINK`).
- **Podium:** the best three, in team modes of the winning side, each with the weapon they killed most with. After a moment the awards stand on the left and the next match with the vote on the right; the scoreboard is on Tab. `PODIUM_TIME` and `VOTE_TIME` in `src/game/host.js` set the deadline. After the XP display finishes, Jump sends `readyNext`. A strict majority of the humans can advance early. One player alone with bots can go straight on. Map votes are counted separately.
- **What they stand on belongs to the map** (`plinths()` in `src/plinths.js`): one shape everywhere, built with `makeKit` from two slots of the map (`steps: { body, top }`), so it wears the same materials as the walls around it. The colour of the player is only a painted line (`Surfaces.paint()`). Never give it a material of its own: without the light of the map and the shade in the corners it looks pasted in.
  - Its light comes from `daylight()`, as in the bake, and is worked out with the map (`spot.stand`), because the rays take too long for the moment it appears.
  - `World.stand()` tells the map that something stands there: `Space.put()` writes it into the volume of distances, so the ground around it gets its contact shadow, and `Flora.part()` moves the grass under it to its edge. `stand(null)` puts both back.
  - Loose ground (`heaps` in `MATERIALS`) piles up against it, and where leaves or petals drift through the air some lie around it.
  - The lamps of the podium (`fx.lamp`) stay weak, or they drown the light of the map.
- A new event that changes what a hand does or what is seen in the world has to be handled in `happen()` or `hand()` too, else the film lacks it. Look at a killcam once after such a change: `test/botcam.mjs` compares films with what happened.
- While a film runs the live match goes on, silent and without effects (`mute`).
- `findSpot()` looks for level ground with a free view for the soldiers in the menu and on the podium, there with `room` for the whole step under each of them; `podium` in a map fixes it by hand.
- Every change between match, film and next life is a [cut](#16-interface). The view never jumps.

## 16 Interface

**Files:** `src/ui/*.js`, `src/style.css`, `src/index.html`, `src/keys.js`, `src/settings.js`.

**Transitions.** Quiet and quick: no line, band or shape ever runs across the screen. Beats are in `src/ui/flow.js` in seconds; `styleFlow()` publishes them as CSS variables. A click changes the state at once, also during an animation.

| Owner                                     | What one sees                                                                                                                                                                                                                                                                                                                                                             | Sound                                    |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `Menu.show`                               | Between two pages the next one arrives with a short fade and a slight slide (`arrive()`, below), for Back from the other side. The map behind it stays as it is. `Shards` loosens the old headline and closes up the next one.                                                                                                                                            | One page cue, none for the quick loadout |
| `cut` in `src/ui/cut.js` (the only `Cut`) | The picture goes black (`close`), everything changes behind it, and comes back (`open`). Only CSS opacity, so it goes on while a map is worked out. Whoever closed it last has to open it: `Frame` for films and the podium, `Veil` for the way into a match. `say()` puts words on the black, which leave with it, `clear()` takes it away when a page needs the screen. | of whoever cuts                          |
| `Veil`                                    | Name and picture of the map stand on the black. The page in front stays until it is covered (`Menu.dress`).                                                                                                                                                                                                                                                               | One page cue                             |
| `Frame`                                   | The bars at the top and bottom of a film. `closing` in `Replay` closes the cut in time, `Frame.cut()` shuts it at once after a skip.                                                                                                                                                                                                                                      | `whoosh2` or the hero cue                |
| `Approach` in `src/local/approach.js`     | The first picture of a match: from above the map down into the eyes of the own soldier, in the part of the countdown before the 3. It comes from the direction with the most room, never from under the edge of the map, and stays away under a low roof. HUD and weapon come up when it has landed.                                                                      | none                                     |

**Motion.** Everything else that moves on the screen takes its times and its one curve from `MOVE` in `src/ui/flow.js` (`--move-*`, `--slam` in CSS): `touch` answers a finger, `turn` changes a state or a place, `come` arrives, `go` leaves and is always the fastest of them. No rule has a time of its own unless it tells a story (medals, countdown, podium). `src/ui/motion.js` has the rules, which know no page by name:

- `arrive(parts)`: a page or a part of it comes in piece by piece. It finds the pieces itself (buttons, pictures, texts, whatever has a ground of its own), so a new page needs nothing. `Menu.show` does it for pages, `open()` of the loadout, the settings, the account and the custom rules for what changes within one. Class `n` on a number lets it count up.
- `Marks`: the white plate of what is chosen leaves the old choice and enters the new one. It watches `#menu`, also when a page writes its buttons anew. A group of choices takes part once its CSS has the plate as `::before` with `--plate`: `in` for buttons and cards, `run` for the line below tabs. What is chosen has the class `on` and a `data-` attribute its neighbours have too.
- `shift(list, change)` and `leave(el)`: whoever changes places in a list glides there (seats, kill feed), what leaves goes first, then the others close up. `knock(id)` for a score that has changed.

A click counts while things still move. Only place, size and transparency are moved, never the layout. The darkness behind a page (`#shade`) is one picture with a few numbers (`--dl` to `--dz`); a page only sets them, and it flows from one page to the next.

To look at any of it picture by picture, use `stage()` in `test/_film.mjs`: game, timers and CSS run on one clock that only moves when asked to.

- **Look:** graphite, a warm white and grey, never blueish, slanted cuts, the font Anybody whose width moves. Colour belongs to maps and players; red is for danger and the other side. Values are at the top of `src/style.css`, the same ones for the canvas in `src/ui/dom.js`.
- **Two layers of the HUD:** text and numbers are HTML (`src/ui/hud.js`, `index.html`), what moves every frame is one canvas (`src/ui/overlay.js` with `reticle.js`, `vitals.js`, `objective.js`, `radar.js`). `Hud.txt()`, `sty()` and `cls()` write to the page only when a value has changed: use them, a write in every frame costs layout.
- **What is said where:** the middle of the screen, from a third of its height down to three quarters, belongs to the crosshair, and no message ever stands there (headlines of a round or a mode, `#big`, are the exception). Everything has one place, by what it is about, and nothing is said in two:
  - _News of the match_, the same for everybody: one line at the top below the score (`Hud.toast()`, `ui.news()`). Match point, a zone that changed hands, the bomb.
  - _Medals_, what was special about a kill: a row of badges below it, only with their names (`Kills.medals()` in `src/ui/kills.js`, `#medals`). They land one after the other, the best first. A better one of the same kind takes the place of the last (Double Kill, Triple Kill), the same one once more counts up. How one earns it stands on the medal page of the account (`how` in `MEDALS`), never in a fight.
  - _What you do_: short lines at the bottom (`#points`, at most three, the newest on top). A kill is the skull, the name of the victim and the points of the whole kill. Captures and assists use the same line and count up on it. Answers without points are `Hud.tell()`: what an ability did, what was picked up, a streak that is ready, the loadout of the next life.
  - _What others do_: kills in the feed at the top right, streaks called in by others (`ui.note()`) at the top left.

  During a film the lines stand higher, its own bar and name are at the bottom. `Kills.update()` draws every badge ahead of its time. None of it makes a sound, the kill has one. XP is told after the match only.

- **Size:** `--u` is the unit of the HUD, `--m` the pixel of the menus: `calc(14 * var(--m))`, never `14px`. It is one pixel up to a window of 1600 x 900 and grows from there like `--u`, so the pages keep their proportions on a large monitor. `--t` is the text size of the rows on the front page. Bare pixels are only for lines of up to three. `test/layout.mjs` looks at every page in nine sizes.
- **Edges:** what stands at the left or right edge of a menu page keeps `--edge`, buttons and panels at the bottom keep `--foot`. In the HUD everything on the right ends at 44 units, everything on the left begins at 40. Panels (name, figures, scoreboard) have their top left corner cut off.
- **Text in the middle:** the font puts its letters too high in a line; `ascent-override` and `descent-override` in `build.mjs` correct that. So the space above and below a text is the same (`padding: 11.5 26`), never one more on one side to make up for it. `test/layout.mjs` measures it.
- **Icons in the middle:** the icon of a slot in the HUD (`.ab`, `.st`) stands in the middle of its slanted plate, the number above it, the key below; it never moves aside for them. Icon and key stand on one upright line, because each in the middle of the slant at its own height looks crooked. The slot of the plates (`#ap`) has its foot on the line of the health number beside it. A new icon has its drawing in the middle of its 24 x 24 box. Grenades and the grappler have the same slot: a grenade is counted, the grappler shows the seconds until it is back. Where the hook would hold (`local.grip`), `Overlay.hold()` draws a small ring, in the world and not at the crosshair. The classes of the HUD share one style sheet with the menus, so a state of a slot needs a name no page uses. `test/layout.mjs` measures the place.
- **Pages:** `Menu.show(name)` switches between the sections in `index.html`; `from` remembers where a page was opened, `null` is the running match. A page has a class of its own (`Loadout`, `Lobby`, `Maps`, `Settings`). What several pages show stands beside the sections and `show()` decides where: `#invite` (code and link, in the lobby and the pause menu) and `#ver` (version and the small bug that reports one).
- **Together in few clicks:** a new room puts its link on the clipboard at once (`Lobby.share()`). A link leads straight into the room or its running match, and in the field for the code a pasted link gives its code, and a whole code goes in without a button. A match against bots is a room as well, so friends can drop in there. A host who is alone starts with bots for the same reason.
- **Profile strip and colour:** the strip at the top right (`stripHtml()` in `src/ui/ranks.js`) is the way to the page of the account and shows name, card and level, or `Sign in` for a guest. The colours stand at the bottom right (`Menu.colors()`). The name is only typed on the page of the account (`#name`), also by a guest; whoever is invited without one is led there by `askName()` and goes on into the room with Enter.
- **Front page:** a row that opens shows what is set at the moment beside its button (`Menu.refresh()`): what a room begins with, a few maps with the chosen one first, four settings (`settingOf()` in `src/ui/options.js`), the loadout. No row is an empty field.
- **Tabs:** a page with several pages in it has a `.tabs` row with a line under the open one, and Q and E go through them, as they go through the parts of the loadout. A key has a strip like a setting, only lower. `Settings` (`src/ui/options.js`) makes a tab of each entry in `GROUPS` and puts the keys (`Controls` in `src/ui/controls.js`) between them. The buttons below keep their place on every tab.
- **Loadout page** (`src/ui/loadout.js`): at the left the way, beside it what one came for. On the overview the way is the five loadouts (`#kits`, each with its weapons and the emblem of its class), then what one holds, throws and earns, the first weapon as a turning model (`Stage.inFrame()`, with a light on the wall behind it, or dark metal is lost on the dark card), and at the right who one is: the three perks and right below them the class they make (`made()`), or how far each of the three is.
- **Pages of the loadout:** each part leads to a page with cards, the way at the left is then the list of all parts (`#tabs`). All perks share one page (`grid()`, `PERKPAGE`): a column for each slot, a line for each colour, and at the end of a line the class it makes, lit up once it is complete. A click on a card equips it, one more on the same card leads back, its button Inspect shows it up close. `up()` is the way out, one step at a time. What has no model (perks, wildcards) says its sentence on the card instead. A card worn in another slot (`too`) is brighter than the rest, the one of this slot (`on`) the brightest. `#shade` darkens the map behind these pages, but never the overview: its model is on the canvas below it. A locked part stays in its place with its level, can be looked at up close, and says which one stands in for it. In `EXTRAS` nothing can be chosen, there the whole card leads up close.
- **Colours of the perks:** each has a plate of its own shape (`badge()` in `src/ui/badges.js`), so nobody needs to see the colour, and its class an animal on that plate (`crest()`). `picture()` in `src/ui/loadout.js` gives either, or the icon or weapon of anything else, for every page.
- **Score** (`score()` in `src/ui/hud.js`): beside each number a bar in the colour of its side, full at `Game.mode.limit`, which is a win. Without teams it is you against the best other player; in Infection each bar shows its share of the current total, including late arrivals. The bar while loading is `.loadbar`, so that its rules do not reach these.
- **Ammunition:** the reserve stands beside the magazine and turns red below half of what the weapon came with; from the same point on, for either weapon, the radar shows the boxes in green.
- **Corners:** the middle belongs to the shot. Bottom left is what one is (radar, health, plates), bottom right `#arms` with what one has, in the order in which it is used: the rounds in the magazine largest, left of them the grenades on their keys, above them the weapons, on top the streaks. A tile that can be used has a white line below it, an empty one is dark. Each streak has one rung per kill it costs, one shared line (`#stT`) names the one that is ready or next.
- **Health** (`src/ui/vitals.js`): one bar beside the radar with the number above it, above the bar a stroke for each plate. In a film of somebody else it stands in the middle of the lower edge (`foot`), because there is no radar. Next to the number a tile with a plate and the key (`#ap`) pulses like the knife of Butcher, once `bare()` in `src/soldier/freehand.js` says that a plate a hand could put in has been missing for `REMIND` seconds. The bars over other players are the same thing small (`plates()` in `src/ui/overlay.js`).
- **One look:** whatever offers a choice is `seg()` from `src/ui/dom.js`, in the lobby as in the settings, `ON_OFF` for a switch; no native lists and checkboxes. White means chosen or the main action, grey the rest. Text in front of the running map needs a dark ground (`--panel` or a strip like `.set`), because some maps are almost white. Everything is cut at the same slant.
- **The same for everybody:** nothing asks for a preference of the system or the browser (reduced motion, high contrast, dark mode); only the settings of the game change how it looks. `:root` turns off colours forced from outside.
- **Buttons:** `.btn` is one gradient from `--over` to `--base`, moved by `--wipe`. Another colour means setting these two, never `background`: a second layer above the first leaves a thin outline at the cut edges. `test/looks.mjs` checks both.
- **Lobby:** the headline is the mode that comes next, below it the rules, at the bottom the seats, at the top right the code and the link. The code is covered until its eye is clicked, and `Lobby.cover()` covers it again at every pause, because somebody may be streaming. The page is drawn again for every small thing (the code, each broker that answers, a vote), so it is written with `fill()` (`src/ui/dom.js`), which leaves alone what has not changed, and only somebody new slides into a seat. It stands still from its first picture on, without the bounce of the other pages. Chance draws the mode first and then a map that suits it and the head count, and team modes only when the teams come out even (`src/game/vote.js`). Bots are a fixed number, none, or as many as even teams need (`EVEN`). Only the host has buttons, guests see what is chosen. The row Rules says beside `Custom` what differs from Standard (`summary()`); the same words stand on the loading screen and the scoreboard.
- **Page of the custom rules** (`CustomPage` in `src/ui/custom.js`): every setting is a row, all of them on one screen in two columns. A name in bold with the turning arrows is not Standard, a click on it puts it back. A row the mode does not use is grey and says why. The presets light up as long as the rows are exactly theirs. `Banned` leads to a card for everything in `BANNABLE`, `up()` leads back. Every click counts at once and is kept in `S.custom`, which is what `Custom` in the lobby brings back. The loadout page asks `banned()` and shows such a part grey.
- **Sounds:** `sound.ui()` with `move`, `press`, `equip` or `page`. `Menu` plays `move` and `press` for every button by itself, a page only adds what is special.
- **Behind the menu** is the game itself: `Stage` puts soldiers and the weapon on display into the real map.
- **Pictures are made, not drawn twice:** icons are paths in `src/ui/icons.js`, medals in `emblems.js`, weapons are drawn by `silhouettes()`, the own ones before the menu opens and the rest behind it, maps by the build (`pictures.mjs`).
- **Everything that comes from a player goes through `esc()`** before it becomes HTML.
- **Keys** go by their place on the keyboard (`KeyboardEvent.code`) and are shown as printed on it. Texts ask `Keys` for the name, never write a letter into a text.
- **Settings:** `DEFAULTS` in `src/settings.js`. `settingsFrom(raw)` makes settings out of anything, wherever it comes from: a value of another type falls back to the default. What has to hear of a change at once is in `TELL` (`src/ui/options.js`), everything else looks the value up. Few on purpose.
- **Storage:** only `src/storage.js` touches `localStorage` (`kept`) and `sessionStorage` (`tab`). Both may be refused, the game runs without them.
- `src/ui/report.js` opens an issue on GitHub filled in with version, graphics, pace of the last match and errors, without names, room codes or paths.
- No tutorials or hints for beginners. A short word on the screen (`toast`, `tell`, `news`) only says what has happened.

## 17 Build and tests

**Files:** `build.mjs`, `pictures.mjs`, `bake.mjs`, `grips.mjs`, `recordings.mjs`, `.github/workflows/pages.yml`, `test/`.

- `node build.mjs --dev` → `dist/dev.html`, readable, `DEV` is true and `window.NG` exists. `node build.mjs` → `dist/impact.html`: baked light (as differences, which halves it), recordings, pictures and code in one deflated block that the page unpacks. `node build.mjs --site` → `dist/site/`, the website: page, code and every piece of data as a file of its own, named after what is in it, so that an update only loads what has changed. `--live` keeps the files of the last two days there as well (`files.json`), because whoever has the page open still asks for them.
- **The soft shadows of the soldiers** (`occlude()` in `src/avatar/occlude.js`) are worked out by the build for everything in `VARIANTS` (`src/avatar/body.js`) and put into `src/avatar/shadows.js`; if they do not fit the model, the game works them out itself.
- **Pictures of the maps** are taken by a workflow of its own (`pictures.yml`), because that takes minutes. The website goes live with the last ones there are.
- **The release reads data in another way than the dev build** (bytes instead of base64). After changing anything that is packed, build it and run `test/release.mjs`.
- `BUILD`, `RELEASE`, `SITE`, `REPO` and `DEV` are filled in by the build. Nothing in the code knows the name of the repository.
- Every push to `main` is put on the website by GitHub Actions, if the tests in `GATE` (`test/run.mjs`) and `test/release.mjs` pass. A running one is finished, only the newest one waits. What fails keeps the website as it is, for everybody: run `npm test` before a push.
- **A new test** has to stand in a list of `test/run.mjs`. In `GATE` only what is short, needs no browser and never depends on how fast the machine is.
- `npx eslint .` finds names that do not exist and values nobody uses, `eslint.config.js`. It is part of the quick tests.
- **How a test works:** `open()` in `test/_page.mjs` starts Chromium with the dev build and takes the clock away from it. `solo()` starts a match, `run(p, seconds, js)` plays so many steps of 1/60 s with `js` before each one, `ok(good, text)` checks. So a test is exact and faster than real time. Tests reach into the game with `NG`.
- Test files that start with `_` are helpers. The first line of each test says what it does and which arguments it takes. Write a new one only if none can be extended.
- Pictures are for looking at once after a large package, not after every step.

## 18 Recipes

### A new mode

- **Numbers:** an entry in `MODES` (`src/game/player.js`). `point: true` means every kill or pickup is a point (for "Match point"), `sides` sides instead of teams with `names` of their own, `rounds` rounds without respawn, `back` the seconds until somebody who was killed can be back. For human players this unlocks the respawn prompt. Skipping a film never queues a respawn.
- **Rules:** a file in `src/game/rules/`, registered in `src/game/rules.js`, where the hooks are listed at the top. No other code asks for the name of a mode.
- **State:** `this.ms`, changed only with `say({ … })` on the host. It reaches everybody by itself, also latecomers and the next host. What only the host knows is set up anew by `resume()` after a change of host.
- **Rounds with one life:** start from `ROUNDS` (`src/game/rules/rounds.js`), which Search and Destroy and Gunfight share: both ends of the map, the break, who is back and when, the points for a won round. A mode adds `fresh(n)` and `home(p)` and ends a round with `finish()`.
- **The same for everybody:** the hook `gear(p)` gives a life instead of the own loadout, which stays untouched.
- **Special players:** a line in `ROLES` (`src/game/roles.js`) with speed, size, gear and toughness.
- **Chance:** `from` is the smallest number of heads, `room` the size a map must have (`src/game/vote.js`).
- **End of the match:** `checkEnd(byKill)` in `src/game/host.js`. Set `byKill` only if a kill really ends the match, then there is a Final Kill.

### A new grenade

- One line in `THROWS`, one in `BLAST` and, if something stays, one in `AREAS` (`src/weapons/data.js`); the model in `src/weapons/throwables.js`, an icon in `src/ui/icons.js`, look and sound in `BOOMS` (`src/weapons/feel.js`). Bots then throw it by themselves (`src/botarm.js`). How often they think of anything that flies is `KEEN` there, how far they miss is `MISS`. Both hold for every new weapon with `shot` too.
- **Lit in the hand:** `ready` names the sound of the moment it is made ready. Flames in a group called `flames` in its model burn from then on, and its `lamp` is on (`litAt()` and `kindle()` in `src/weapons/clips.js`), for the player and on the soldier others see. A part called `pin` is gone from the same moment, and what flies never has it.
- **A movement of its own:** a pair of clips in `COMMON` and `ARM` and a line in `OWN` (`src/weapons/clips.js`), if it is not thrown like a grenade, and `from` in `THROWS` if it does not leave the hand beside the eyes (`THROWN`). Bots aim from there too.
- **Bouncing:** what has `bounce` also bounces off players and only goes off after `fuse`.
- **Seeing:** whether one player sees another is only answered by `inSight(a, b)` (`src/game/areas.js`), smoke included. Do not use `col.los` unless it is really only about walls.
- **Awards:** a new title is a line in `AWARDS` (`src/game/awards.js`), counting is in `COUNT` below it.

### Something new in the hand

- **Describe it once:** a line in `CARRY` (`src/weapons/carry.js`): where the fist takes hold, where the thumb points, on which side the palm lies, the button for the thumb if there is one. Then `node grips.mjs <name>` lays palm and fingers on the model. `node test/carry.mjs` checks it, `node test/carry.mjs picture.jpg <name>` shows it from all sides. After a change of the model, running `grips.mjs` is enough.
- **Clips only say what the thing does:** `cam` in `COMMON` moves the object, not the hand. All zeros means upright and facing the eyes. Hand, wrist and elbow follow by themselves.
- **Tapping:** `press` in `CARRY` is a list of places, `tap` in the clip says when the thumb is on which: `[time, pressed, place]`. The screen (`src/weapons/screens.js`) draws its keys exactly there and gets with `touch` how often it was tapped. The last touch is the call, `on` and `release` belong at the same time.
- **Joints:** `JOINTS` in `src/rig.js` says how far wrist, forearm, elbow, shoulder, neck and back go. That holds for the first person and for the soldier from outside, also for bots and in the killcam. A weapon at the hip gives way when the wrist can go no further, not while aiming.
- **Soldier from outside:** it takes the same clip as the first person. A line in `ARM` (`src/avatar/action.js`) is only needed for what moves the whole body, like throwing and striking.
- **Rules for the keys** and the usual lengths: [animation.md](animation.md).
- **Tests:** `test/motion.mjs` reports what jumps, freezes or pops up, `test/hands.mjs` clips no arm can do, `test/avatar.mjs` every joint of the soldier that goes too far.

### A new custom rule

- **A line** in `CUSTOM` (`src/game/custom.js`): the words of the summary for every choice but the one of Standard. If a number in `TRAITS` says it, put it there as the fourth entry and nothing else is needed. Otherwise read `custom(key)` in the one place that decides it, on every machine that has to know.
- Bots play by it too: what they weigh against health or speed goes by the share, not by a fixed number.
- A check in `test/custom.mjs`. It fails if nothing reads a setting.
- A new weapon, grenade, perk, wildcard or streak can be banned by itself. A new kind of weapon for everybody is an entry in `KINDS`.

### A new perk or wildcard

- **A line** in `PERKS` or `WILDS` (`src/weapons/data.js`) with name, one short sentence and `does`, the numbers of `TRAITS` it changes. An icon with the same id in `src/ui/icons.js`. Menu, bots' loadouts, network and storage follow.
- **Something `TRAITS` cannot say yet:** a further number there with the value that changes nothing, read from `p.traits` in the one place that decides it. Damage belongs in `worn()`, speed in `haste()`, both in `src/game/perks.js`.
- **The slot** (`slot`): every colour needs something to choose in all three, `test/perks.mjs` looks.
- **Bots:** what a player reads from the screen a bot has to be told in `perceive()` (`src/bots.js`).
- Then `test/perks.mjs` and `test/season.mjs`.

### A new streak

- A clip in `COMMON` (`src/weapons/clips.js`) with the name of the streak and the same name in `ACTS` (`src/game/acts.js`; only append, 32 places). At `release` it goes out. What it does on the spot is in `PLACE` and `OUT` (`src/soldier/calling.js`), when a bot calls it in `wants()` (`src/bots.js`), devices in `src/weapons/devices.js`. How the hand holds the device is a line in `CARRY`, see above.
- **Minimap:** `planOf` in `src/weapons/screens.js` draws every map from above, from the ways of the bots. The phone of the UAV uses it.
- **Picture in the picture:** `R.inset` (`src/render.js`) renders the view of another camera, so far for the drone. It draws about half as much as the normal picture, so only 15 times a second and only briefly.

### A new map

- **Template:** quickest is to start from a similar one: outdoors Mill or Highvale, in town Funfair, indoors Foundry or Library. Building blocks and look: [map-overhaul.md](map-overhaul.md).
- **Two halves:** everything is built once and repeated turned by 180 degrees. `twin: { paint: 'paint2' }` gives the second half other colours, `only: 0` or `only: 1` puts a part on one side only.
- **Size:** 130000 points at most, checked by `test/nav.mjs`. `detail` above 1 saves points, and so do fewer `rings` and `teeth` of a `spruce()` far away; thin parts need no bevel (see `box` at the start of `build` in Mill).
- **Seen from outside:** a rope takes people onto roofs and off the map. What is out there is not designed, but nothing may be see-through, open or end in the air: `root()` gives the ground of a map walls that go down into the clouds, `rock()` an island, `bluff()` falls away behind its top and returns a function that says where the top is, for the trees on it (Highvale, Mill). `stem()` is a plain round support and `crag()` a rock with a flat top, both down into the clouds, for what stands beside the map. `test/solid.mjs` looks from every roof and from beside the map as well.
- **Roofs:** a double jump reaches 3 m, so from a railing on the first floor almost every roof. The edge of the map has to be higher, `test/climb.mjs` must say "falls 0".
- **Below the ground:** a pit needs `low` in the map, else bots do not find into it (Foundry).
- **Sound:** `sounds: 'suburb'` borrows the background of another map. Its own is a line in `mix.py` (see 14) and lies in `sound/<map>.mp3`, then that line is not needed.
- **Menu and podium:** `src/spot.js` finds the place for the soldiers, `podium` fixes the one for the podium (Highvale). `steps: { body, top }` names the slots its steps are built of: what the walls or low blocks of the map are made of, and what lies on top of them there. `test/spot.mjs` checks that nothing hangs in front of the camera and no step over an edge, `test/podium.mjs` takes a picture.
- **Grass:** nothing grows under what visibly lies on the meadow (`lids` in `src/flora.js`), also if it is not solid, like a path. Checked by `test/grass.mjs`.
- **Paths:** one `deck()` out of all their rectangles, with a kerb as `border` (`paved` in Mill). Each arm is as wide as the ramp, stairs or gate it leads to and `open` there. Where it meets a deck at the same height the kerb lies on the seam, or grass grows out of it.
- **Stairs along a wall:** the cheek of `ramp` is 22 cm wide outside of `w`. It stands in front of the wall; half inside it the two flicker, which `test/zfight.mjs` reports.
- **Bark and straw:** `bark` runs lengthwise on every trunk by itself, for bales and sacks there is `straw`.
- **Loading:** `survey()` works a map out in small pieces (generators with `yield`), see [Other threads](#other-threads), only `enter()` swaps them in. New work at loading time therefore needs a `yield` too, at least every 20 ms.
- **Spawns in Domination and Hardpoint:** nobody starts beside a point, the rule is `ZONE` in `src/game/spawns.js`. A mode with a moving zone gets this by itself if its points are in `zones`.
- **Bake the light last:** `node bake.mjs <map> 160`, just under two minutes.

### Furnishing

Simon's test for every room: is there a system in it, or does it look procedural? These rules make the system. They hold for new maps and for every piece that is added to an old one.

1. **A purpose first.** Every room is something: reading room, print shop, café, ticket hall. Only what belongs to it stands in it, and that is also the cover. A lone block that is only cover is the last resort.
2. **One axis.** It comes from what is fixed: a door, the middle of a window front, a flight of stairs, a bridge. One thing stands in the middle of the axis (desk, well, tree, sculpture), and what belongs together shares one centre: carpet, table, chairs and the lamp above them.
3. **Rows** have one length, one distance and ends in line: shelves, cars, containers, crates, pillars. To break a long view every second row moves by half a distance, like bricks. Never by a different amount for every piece.
4. **Pairs** stand left and right of doors, windows, stairs and gates: lanterns, planters, plinths, stalls.
5. **The rest stands at a wall,** its back to it and square to it: crates beside the door they go through, benches below the window. Nothing loose in the middle of a way.
6. **Things look at something.** A stall faces the lane of its customers, a bench its picture or the sea, a bar the door. What moves shows its order as well: bumper cars drive in one circle, boats lie between their two posts.
7. **Right angles.** Turned pieces only around a centre (corners of a square, carousel), in nature (rocks, ice, roots) or where something has fallen.
8. **Ways stay free:** 1.2 m at doors, 1.4 m between rows, nothing in front of the foot of a flight of stairs or where a jump pad lands (1 m around it).
9. **As much cover as before,** when an old map is changed. The first line of `test/sight.mjs` says how much of the map is in view and how far, it should stay within about two points and 3 m.

A piece is repeated turned by 180 degrees. A room in the middle of the map therefore gets a mirror image only if a piece is placed at `(x, z)` and at `(x, -z)`.

`node test/plan.mjs <map> 2.3 6` draws a floor plan cut at each height. A room without an order is seen there at a glance, sooner than in the game. Then `sight`, `nav`, `spawns`, `spot`, `climb`, `overlap`, `hanging`, `flights` and `solid` from `test/`, one match with `test/bots.mjs zones 1 1 <map>`, and bake last.

### Joints

Every map looks as if one person had built it by hand: where two things meet, somebody has thought about it. The same joint looks the same everywhere on a map, so it is a function in `src/maps/parts.js` and never a handful of numbers.

1. **One floor is one piece,** however many corners it has: `deck(rects, top, options)`. Never two `flat` or `mass` side by side, their bevels leave a groove. `holes` for openings, `open` for the stretches where something joins it (stairs, a wall, another floor), so that it has no bevel and no edge there.
2. **Two floors meet in one of three ways:** at the same height with a border on the seam, with a step of at least 8 cm, or below a wall. Never with a difference of millimetres. The border is the `border` of a `deck()` (`inner` for one around open edges as well), or `sill()`, a board or stone over the seam.
3. **Every edge one can fall from is finished all the way round:** `edging(deck, …)` with `gaps` where stairs come up. With `up` below zero it is a band under the edge (Northwatch, Citadel, Moonwell). `rails(deck, …)` runs along the same outline with one post in each corner; `make` takes a fence of the map's own (Mill). `rail(points, y)` for a railing that follows no deck.
4. **Wood runs lengthwise:** posts upright, beams and rails along themselves, treads from side to side. Floors of rooms run along the longer wall. Where that comes out wrong, `run` says it.
5. **Patterns begin at the thing:** a tread is one slab, a low wall has whole blocks. `fit` does it, see [Maps](#11-maps).
6. **Another material needs a border:** kerb between path and grass, threshold in a door (`sill` of `facade()`), foot along a wall. The foot is an option of `parts()` for the whole map and of `panel()`, `wall()` and `facade()` for one wall (`foot`, `null` for none), open at doors and closed around the ends (`ends: false` where they stand over the outside of a storey below). One kind of each per map, from materials the map has.
7. **Everything rests on something:** a deck on posts or beams, a beam on a post, a roof on a wall. `cyl` and `box` take the y of their underside before they are turned: what lies on its side is half its length too high if that is forgotten.
8. **Stairs** begin and end with a post on each side; `ramp()` makes them, `newel: false` leaves them out where a wall takes their place.
9. **Flat things stay flat.** Borders and thresholds are at most 2 cm high, so nobody stumbles and no bot goes another way.
10. **Faces never share a plane.** A wall ends 2 cm below the deck it carries, the side of an opening lies 2 cm inside the wall, a foot stands in front of the wall and not in it. `test/zfight.mjs` reports the rest.

`node test/joints.mjs <map>` finds grooves, steps of millimetres, missing borders, strips that end in the open, double posts and boards across. What is on purpose gets `meant: 'why'` at the piece. `node test/closeup.mjs <map> out.jpg views.json` takes sixteen pictures of the joints at eye height; a second run with the same `views.json` takes them from the same places, for a before and after. A script does not see whether something is beautiful.

A deck in one piece saves the points of the sides nobody sees, `board()` leaves out its back. That pays for borders and feet on a map that is close to the limit.

### New sounds

- **How loud** (loudest 50 ms as the ear weighs it, what `test/sounds.mjs` measures is close to it): shots -14 to -8 dB by the weight of the weapon, the FAL, the AK-47 and the shotgun at the top; hits -15; what the hands do on the weapon -20 to -14, by movement in `LOUD`; steps and cloth below -23; brass cases, which fall with every shot, about -47; interface about -25 with its volume. A new sound goes where its neighbours are.
- **Listening to all of them:** `node build.mjs <repository>` in the project folder under `sounds/review` makes the page [All sounds](https://claude.ai/artifact/1wQfQeHLhayLAfkVbm9T3S) (`page/`) and a WAV file of every take at the speed of the game (`wav/`). `list.mjs` beside it says for every sound where it is heard and names the synthesised ones; it reports a sound without a line. A mark is a document in `marks` in the database of the page: sound, title, note. Simon has heard them all: what carries no mark stays, also when it is synthesised. Whatever is replaced goes into `AGAIN` in `list.mjs` until he has heard it, and its mark is deleted.
- **AK-47:** `akShot()` in `src/audio/guns.js` shapes the six takes at load time. Keep the low attack, soften the bite around 3 kHz and fade the body before the next shot at 540 rpm. Compare single shots and sustained fire with the bolt and echo enabled.
- **Takes of the shots:** `shots.py` in the project folder under `sounds/schuesse/takes` makes all takes and echoes from the recordings, then `node recordings.mjs <…/aufnahmen-cc0> shots`. The approved shot of each weapon lies in `approved/` beside it and is the measure: every take is another pair of real shots drawn towards its tone, its fall and its loudness, with its bass and, mixed in underneath, the bang of its first moments (`bang()`): without it the shots vary but lose their punch. `LOUDER` lifts the bang of a weapon above its old one, `OLD` says how much of it is in a take, and `roar()` builds on the whole approved shot (Model 1894, AWM and the shotguns). Two real shots of one gun differ too little to be noticed, so each take also has a mixture and a colour of its own. None has more between 2 and 5 kHz than the approved one, that is what hurts in the long run. The numbers it prints go into `SHOTS`.
- **Shotguns:** fewer mids and a sharper top is what makes a shot heavy, not more volume. Their approved shots come from `sounds/schuesse/shotgun/mix.py`: a short crack, the body and bass of a second 12 gauge, and a tail.
- `build.mjs` packs every `*.bake.js` in `src/audio` by itself and stops if one is missing. After new sounds always run `npm run build` and `test/release.mjs` too: a missing pack still sounds right in the test version.
- Free recordings (`src/audio/found.js`): the recordings, their origin and `mix.py`, which makes the finished sounds, are in the project folder under `sounds/aufnahmen-cc0/found`. Then `node recordings.mjs <…/aufnahmen-cc0> found`. Claude loads nothing from OpenGameArt and BigSoundBank, both do not want that. Free sounds come from npm and Ubuntu packages with a licence per file.

### Fire, shadows, keys

- **Fire (`src/blaze.js`):** all flames share the same colours (`GLOW`) and the same noise picture. What burns in a hand or on a model gets `flameMesh(height, colour)`, a fireball is `fx.fire()`, splashed petrol and shards are `drops` and `shards` in `BOOMS`. What lies in `AREAS` is drawn only by `showAreas()`, also in the killcam. How many places burn follows from `r` in `AREAS` (`FLAMES` in `src/game/areas.js`), so a wider fire has more flames and no gaps.
- **Shadows (`src/shade.js`):** the shadow of the map is drawn once and kept, afterwards only where something moves. So everything that stands still belongs in `World.group`, and everything that moves and casts a shadow directly in the scene.
- **Keys (`src/keys.js`):** the defaults follow Call of Duty on the PC, key X is for the plates. The middle mouse button is for the grappler (`ability`), and B for the ping. Whoever changes a default key raises `KEYSET` and puts the old key in `BEFORE`, then saved keys move by themselves.

## 19 Account

**Files:** `src/account.js`, `src/ui/account.js`, `src/settings.js`, `supabase/migrations/`, `src/privacy.html`.

- **The page** (`AccountPage`) is the one place for everything about oneself, with the tabs in `TABS`. A guest has the overview, the rest says what an account is for. What stands on it besides signing in is in [chapter 20](#20-levels-prestige-and-the-player-card).
- **Never needed.** Nothing waits for the account, and nothing is sent while a match runs (`quiet()` in `src/main.js`). Everything works the same with the database out of reach; the page then says so and `sync()` tries again by itself.
- **`Account` is the only module that talks to Supabase.** Signing in and refreshing is `@supabase/auth-js`, the rest is `fetch` in `ask()`. The library has no clock of its own here (`autoRefreshToken: false`), because that would go on during a match; asking for the session refreshes it.
- **Only on the website** (`SERVER`). The file on a disk has no address Google could come back to. The dev build asks nobody but the server `?account=` names, so tests never reach the real one.
- **Signing in leaves the page**, so the button is only on the front page, outside a room. `returned()` reads the answer out of the address before `Room` looks at it, and puts back the invitation that stood there.
- **What follows the player** is everything in `DEFAULTS` except `HERE` (`src/settings.js`): screen, graphics card, loudspeakers and keyboard belong to the computer. A new setting follows by itself.
- **The later change wins**, and the database decides which one that is (`save_profile()`). At the first sign-in on a computer the account wins, or a browser with nothing but defaults would overwrite it. `takeOver()` checks what arrives like everything from the storage, `retell()` (`src/ui/options.js`) tells the running game. Nothing changes under the hands of somebody who is on another page than the front page or the account (`free()`).
- **Rights:** row level security, everybody reads only their own rows, and writing goes only through functions that check it. Supabase gives away every right on a new table by itself, so each migration takes them back first.
- **A migration on `main` is applied to the real database.** One that has been pushed is never edited, a correction is a further one. `test/account.mjs sql` and `test/progress.mjs` run all of them on a local database first.
- **The project in Supabase** is on the free plan: 500 MB, 5 GB of traffic a month, no backups of its own ([Backup](#backup)), and a pause after about a week with little use, which Simon ends in the dashboard. Google is the only sign-in. The repository is public, so the client secret of Google, the database password and the `service_role` key never get into it; what a workflow needs is a secret of the repository.
- **`src/privacy.html`** says what is stored. Whoever stores something further writes it there in the same commit.

## 20 Levels, prestige and the player card

**Files:** `src/game/levels.js`, `src/game/cards.js`, `src/game/ledger.js`, `src/progress.js`, `src/ui/ranks.js`, `src/ui/banners.js`, `src/ui/road.js`, `src/ui/rise.js`, `src/ui/account.js`, `supabase/migrations/`.

- **Counted on every machine for its own player.** `Ledger` sees each event after the match has dealt with it, so a change of host changes nothing. Points, kills, deaths and assists are read from the scoreboard and not added up: whoever came late does not know who owes whom. Weapons and medals come from the kills. `game.match` is made by the host and travels in `keep` and in the `init` for somebody who returns, so a reload goes on with the same report.
- **`Progress` keeps one entry in the storage for each match** until the account has it, so nothing is lost without a sign-in or an answer. An entry belongs to its account, those of a guest go to whoever signs in first. A match that was left waits `HOLD` before it is sent, because the way may lead back into it. `totals` is what the account had last and what still waits, added up by `count()` with the rules of `report_match()`.
- **The browser reports what happened, never XP.** The database works them out, refuses what is impossible (`private.refuse()`) and counts each id once. `XP`, `FIRST` and `MORE` in `levels.js` stand a second time in `private.xp_of()` and `private.start_of()`; `test/progress.mjs` compares them. Somebody can still invent plausible matches. That is accepted: only choice and looks can be won with it.
- `Progress` reads valid statistics independently and skips malformed queued reports. Across tabs, match count and prestige can only increase. XP can drop on prestige. Web Locks serialize player card uploads where available. Each acknowledgement applies only to its own edit.
- **What an answer means:** 400 and 422 (`PT422`) are refused for good and the entry goes, everything else is tried again: 503 (`PT503`) is a clock that runs ahead, 401 (`42501`) is nobody signed in.
- **The loadout by level:** `OPENS` in `levels.js` has the level of each part; what is not in it is open from the start. `played()` in `src/game/loadout.js` puts the starting part in the place of a locked one, the settings keep the choice, so after a prestige every loadout comes back piece by piece. `Loadout.kit` is what the player has chosen, `now` what is played of it: whatever shows or sends a loadout takes `now` or `mine()`. `refresh()` follows another level or rule and tells the host only when the loadout is a different one. The host never checks a level: it is a rule among friends and not a protection.
- **The card** is what a player wears (`looks`: place and id) with level and prestige. `LOOKS` in `cards.js` has a table for each place, and `by` in a line says how it is earned; the check, the lock on the page, the road and the announcement read it from there. On the wire it is `{ b, e, t, l, p }`, `cleanCard()` makes one out of anything, and level 0 is a bot. It shows in the killcam and before the Play of the Game (`cardHtml()`), and small as level and emblem in the lobby, on the scoreboard and on the podium (`levelBadge()`).
- **Emblems and banners are drawn once and kept** (`ranks.js`, `banners.js`). The first drawing takes a moment, so `drawCards()` in `src/main.js` draws those of everybody before a match, and the page of the account a few in every frame (`paint()`).
- **The road** (`Road`) is a block for each level, made from `OPENS` and `LOOKS`. A level that opens nothing needs a banner or a title, or its block is empty: `test/account.mjs menu` looks.
- **After a match** `Gain` counts the bar up beside the podium by where the XP came from. It runs on `game.time`, `Rise` on the `dt` of the menu, so a test can step through both. `Strike` draws every badge as it comes down: 1 a level, 2 level 50, 3 a prestige. A level-up nobody has seen, because the next match began, comes as a small card on the front page; `impact-seen` in the storage remembers what was shown.
- **Prestige** is never offered by itself, and only the database does it. It sets the XP to 0; statistics, medals and card stay, and what a level gave to the card stays earned (`REACHED`).
- **For the balance** the host sends a summary of each match without names and ids (`Book` in `ledger.js`, `report_balance()`), also without an account. People and bots are counted apart. To read it, in the SQL editor of Supabase: `select * from private.balance_use where mode = '*' and version = '*' and side = 'people' and not custom;` and `select * from private.balance_matches;`. The column `matches` says how many a line rests on.
- **`private` is a schema the interface of Supabase does not show.** What nobody may ask for belongs there.

### The order of the levels

- **Early what plays differently,** so that everybody soon finds their own way. Weapon, grenade, streak and perk take turns.
- **The best comes late:** the last ten levels are for what one looks forward to, and 50 always belongs to the biggest streak in the game.
- **One class of each colour is open from the start,** or whoever is new would play without its bonus against those who have one. Later perks are a choice more for the same slots.
- **A tactical grenade is open from the start,** because without Grenadier the slot needs one.
- **A part that is live only ever moves to a lower level,** or somebody would lose what they have earned.

### Backup

The free plan of Supabase keeps no copies, so `.github/workflows/backup.yml` makes one every week. Anybody can load the files of a public repository's workflows, therefore it is encrypted with a key that can only close.

1. On a computer of one's own: `gpg --quick-generate-key "TRIGGER//IMPACT backup" default default never`, then `gpg --armor --export "TRIGGER//IMPACT backup"`. What it prints is the secret `BACKUP_PUBLIC_KEY` of the repository. The private key stays there and in a safe second place (`gpg --armor --export-secret-keys`): without it no copy can be opened.
2. The secret `BACKUP_DATABASE` is the address under Connect, "Session pooler", with the password in it.
3. Start the workflow `Backup` once by hand and load its file.
4. **To restore** into a new, empty project: apply `supabase/migrations/` there, then `gpg --decrypt backup.sql.gpg > backup.sql` and `psql "<address>" --single-transaction --command "set session_replication_role = replica" --file backup.sql`. Delete `backup.sql` afterwards, it is readable.
