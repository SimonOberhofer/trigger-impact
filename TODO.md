# TODO and ideas

Open work, ideas and the handover between packages. How the game is built and how to add something to it is in [docs/guide.md](docs/guide.md).

- **New idea:** one line under "Inbox", a keyword is enough. Simon may write German, Claude files it in English.
- **Packages:** what Simon has decided, in the order in which it is built.
- **Outside the packages:** Simon asked for it, but it has no place in the order yet.
- **Loose ideas:** collected, nothing decided.
- **Proposals:** ideas by Claude that Simon has not confirmed. A yes moves them up, a no deletes them.
- **Done:** the entry goes out. What was done and when is in the git history, how it works in the guide.

An entry in this list is not an order. It is built when Simon says so; the table says for which packages he has.

## Inbox

Empty.

## The packages

| Package                                      | What it brings                                                                    | State                         |
| -------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------- |
| [1](#package-1-feel-edge-cases-and-balance)  | open edge cases, balance and speed secured by scripts                             | **ordered**                   |
| [2](#package-2-animations-and-sounds)        | how weapons and the knife are held and thrown, every sound heard and sorted       | **ordered**                   |
| [3](#package-3-handcrafted-maps)             | tools for joints, edges and patterns, then every map in six rounds                | **ordered**                   |
| [4](#package-4-custom-match-rules)           | the host sets the rules of a match, in three steps                                | **ordered**                   |
| [5](#package-5-accounts-levels-and-prestige) | account, 50 levels, prestige, player card with banner, friends, weapon levels     | planned, **ask Simon first**  |
| [6](#package-6-more-content)                 | more streaks, weapons, maps and modes, each with its place on the way to level 50 | only after 5, **not ordered** |

A package that is done goes out of this file, row and section.

### Rules for all of them

**Updates** may go live at any time, also while Simon plays with friends.

**Testing:** single features are checked with automatic tests only, scripts and test code. By hand and with pictures once after a large package. No test twice, that saves tokens.

**New sounds:** first look for free real recordings (best CC0). If there is nothing good, the sound stays open and gets a line with a finished prompt under [Sounds for ChatGPT](#sounds-for-chatgpt); Simon makes it. Better left out than bad.

**Not planned:** more work on controllers, tutorials or hints for beginners. The game is played with keyboard and mouse.

### Handover to the next package

What there is: 9 modes, 6 grenades, 9 streaks, 17 weapons, 9 perks with a bonus for each of 3 colours, 3 wildcards, 20 maps. Simon has approved all of it as it is. Not built, because Simon did not want them yet: gadgets, the relay server.

What one has to know to work on a part, and how to add a mode, grenade, streak, map or something for the hand, is in [docs/guide.md](docs/guide.md). Only what is open belongs here.

### Package 1: Feel, edge cases and balance

Asked for by Simon: short fixes that a script can check.

- [ ] **Balance secured by scripts and bot matches:** Infection, plates, the strongest perks, Molotov and Remington 870, Sticky Bomb, throwing back, the times of Search and Destroy. The values are approved; the scripts say when one of them drifts away.
- [ ] **Speed:** limits for leaves and smoke, and a report that says how a match ran.

### Package 2: Animations and sounds

Asked for by Simon.

#### Animations: above all how weapons are held

Read [docs/animation.md](docs/animation.md) and chapter 9 of the [guide](docs/guide.md#9-animation) first.

- [ ] **Holding weapons:** go through every weapon in the first person and on the soldier, standing, walking, sprinting, aiming and in the menu. Grip, wrist, elbow, shoulder, and where it sits in the picture. Sheets: `node test/hands.mjs out.jpg walk` and `node test/avatar.mjs out.jpg hold`.
- [ ] **Holding the knife:** in the first person the fist sits at the lower edge of the picture and of the left hand one sees only the fingertips. A real stance with both hands, at rest, walking and sprinting (`HIP` and `guard` in `src/weapons/knife.js`, `RUN` in `src/weapons/viewmodel.js`, `knife` in `HOLDS`).
- [ ] **Throwing a knife:** it has no movement of its own. `prime3` and `throw3` in `src/weapons/clips.js` are the clips of the grenade with a knife in the hand, and in `ARM` (`src/avatar/action.js`) the soldier throws both alike. It needs its own: drawn from the sheath, taken for the throw, over the shoulder, a snap of the wrist, for the first person and the soldier. As `dagger` in the loadout it runs through `prime` and `throw`, so both ways need it.
- [ ] **Everything else with the knife:** draw, slashes, stab, inspect, picking a thrown knife up again, and how it flies and sticks.
- [ ] **Then all other clips:** reloads, changing weapons, grenades, plates, streaks. Write down what looks stiff or wrong first, worst first, then repair.
- [ ] Simon gets sheets with before and after.

#### Sounds: find the bad ones and make them again

`test/sounds.mjs` finds only technical faults (dull, clipped, clicking) and is green. Whether a sound is good has to be heard: Simon marks the bad ones on the page [All sounds](https://claude.ai/artifact/1wQfQeHLhayLAfkVbm9T3S), Claude reads the marks from its database (`marks`). How the page is built: [New sounds](docs/guide.md#new-sounds).

- [ ] **Simon marks the bad ones.** Everything synthesised carries a label there, in three groups:
  - _Replace, prompt ready:_ `fusion`, `boom`, `charge`, `superup`, `heavy`, `beep`, `heal`. Electronic, or no good free recording. The prompts are under [Sounds for ChatGPT](#sounds-for-chatgpt).
  - _Replace by a free recording:_ `slide`, `hurtshield`, `thunk`, `whoosh`. All of them are real movements and materials.
  - _Leave unless marked:_ the signals of hits and kills (`hit`, `crit`, `kill`, `critkill`, `confirm`); `tinnitus`, a pure tone in real life too; `start`, `win`, `lose` and `wind`, which are heard only when the music or the background of the map is missing; `whoosh2`, which goes as soon as the Play of the Game has its own sound.
- [ ] **Make them again** by the rules under "Sounds" in [CLAUDE.md](CLAUDE.md). Loudness as in [New sounds](docs/guide.md#new-sounds).

### Package 3: Handcrafted maps

Asked for by Simon, the plan is by Claude. Names of functions, options and tests that do not exist yet are proposals.

**What it is for:** every map looks as if one person had built it by hand. Where two things meet, somebody has thought about it: an edge ends at a post, boards run the way a carpenter would lay them, stone meets grass at a kerb. [Furnishing](docs/guide.md#furnishing) says where things stand; this is about how they are joined.

#### What is wrong, and why it keeps coming back

The spot in Simon's picture is on Funfair, where the roof of the bumper cars meets the boardwalk. It shows three of the causes at once. They are in the way maps are built, so repairing single spots does not help.

| Cause                             | What one sees                                                                                                                                                                      | Where                                                                                                                                                             |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Floors out of single blocks**   | Every `flat`, `mass` and `box` has a bevel of its own. Two side by side leave a groove of 10 to 20 cm: the slot in the picture, a ditch through the snow                           | about 80 grooves on 15 maps; the longest on Northwatch, Citadel, Quarry, Ferry                                                                                    |
| **Overlaps moved by millimetres** | `U - 0.004` keeps `test/zfight.mjs` quiet and leaves a line across the floor where the boards break off                                                                            | Funfair, Foundry, Mill, Orbit                                                                                                                                     |
| **Trim with numbers of its own**  | A strip, rail or stair side does not know the edge it belongs to. It runs past it, stops short, or two posts stand side by side in a corner                                        | the red strip on Funfair, the frame of the shaft on Moonwell, the corners of the railings on Gallery, the stairs out of the track on Terminal                     |
| **Boards always run along x**     | `boxUv()` (`src/world.js`) only asks which side a face looks to. Posts look like a stack of short boards, beams along z are sawn across, and treads have boards from front to back | about 600 upright pieces, most on Library, Canals, Highvale and Mill, some of them shutters where it is right; about 150 beams; 10 of 16 wooden flights of stairs |
| **Patterns ignore the thing**     | The pattern is fixed to the world and not to the piece: joints run through the middle of treads, slabs end as slivers at an edge, the ornament on the floor is cut by the shaft    | stairs of stone, worst on Terminal and Overgrowth; the shaft on Moonwell, pillars on Quarry                                                                       |
| **Materials without a border**    | Paving stops in the grass, planks in asphalt, and walls stand on the ground without a foot                                                                                         | paths on Highvale, Mill, Suburb, Blossom; Skyline, Bazaar, Gallery                                                                                                |

Counted by a script and looked at in about 80 pictures. The numbers are candidates and not all of them are mistakes. Script, full list with coordinates and pictures are in the project folder under `map-joints`; the scripts run from `test/`.

#### The rules, to go into the guide as "Joints" beside "Furnishing"

1. **One floor is one piece,** however many corners it has. Bevels are only on its outer edge.
2. **Two floors meet in one of three ways:** at the same height with a border between them, with a step of at least 8 cm, or below a wall. Never with a difference of millimetres.
3. **Every edge one can fall from has the same finish all the way round,** and it ends at a post, at a wall or at the next edge. Corners are closed, a corner has one post.
4. **Wood runs lengthwise:** posts upright, beams and rails along themselves, treads from side to side. Decks lie across the direction one walks, floors of rooms along the longer wall. Where the direction changes lies a board as a border.
5. **Patterns begin at the thing:** a tread is one slab, a pillar has whole blocks, a floor is laid from its middle or from its main edge. What is left over is hidden below the border and never narrower than half a slab.
6. **Another material needs a reason and a border:** kerb between path and grass, threshold in a door, foot along a wall. One kind of each per map.
7. **Everything rests on something:** a deck on posts or beams below its edge, a beam on a post, a roof on a wall.
8. **The same joint looks the same everywhere on a map.** So it is a function and not a handful of numbers.

#### Step 1: the tools, with Funfair as the trial

- [ ] **`deck()`** in `src/maps/parts.js`: one floor out of several rectangles, with holes, in one piece like `panel()`. It takes the place of every group of `flat` that touch.
- [ ] **`edging()`** follows the outline of a deck: fascia, kerb or border board, corners closed, open where stairs, a bridge or a wall join. It takes its numbers from the deck and has none of its own. `railing()` runs along the same outline with one post in each corner, and the sides of `ramp()` end at a post or a wall.
- [ ] **Direction of boards:** an option `run` on a piece (`x`, `y`, `z`), and without it a sensible one: lengthwise for posts and beams, from side to side for treads. The way is there, `grain` in `MATERIALS` does it for lying bark. It is worked out while loading, so the baked light stays valid.
- [ ] **Beginning of a pattern:** an option that lays it from an edge or the middle of the piece, and `ramp()` gives every step one slab.
- [ ] **Foot of a wall** as an option of `panel()`, `wall()` and `facade()`, open at doors.
- [ ] **`test/joints.mjs`** finds on every map: grooves, differences of millimetres, strips that end in the open, two posts in one corner, borders that are missing, boards across a post or beam. It says where, and what is on purpose is marked at the piece with a reason. From then on it belongs to the tests for every changed map, so the mistakes cannot come back.
- [ ] **`test/closeup.mjs`** takes a sheet of pictures of one map at eye height: every joint the test lists, both ends of all stairs, all corners of decks. A script does not see whether something is beautiful.
- [ ] **Funfair completely,** by the steps below. Simon looks at it before the next map begins.

**The limit:** `test/nav.mjs` allows 130,000 points per map because of the baked light, and Highvale, Funfair, Library and Mill are less than 1,100 below it. Borders have to be paid for there: a deck in one piece saves the sides nobody sees, thin trim goes without a bevel (`b: 0`), and only then a coarser grid (`seg`) on large calm walls. The limit is not raised.

#### Step 2: map by map

For every map, in this order:

1. Take the "before" sheet with `test/closeup.mjs` and write down what is wrong, also what only the eye finds.
2. Decide once per map what its border, its kerb, its foot of a wall and its edge of a deck are, from materials it already has.
3. Floors and decks first, then edges and railings, then stairs, then walls and their feet, then furniture and small things.
4. Go through it once more by eye: could one say of every piece why it is there and what holds it?
5. `test/joints.mjs` and the checks from the [guide](docs/guide.md#11-maps), bake with 160, "after" sheet beside the "before".

**What stays:** layout, cover, ways and lines of sight. Borders are flat or at most 2 cm high, so nobody stumbles and no bot goes another way. No new cover, no new decoration for its own sake.

| Round | Maps                                              | Why together, and what weighs most                                                                         |
| ----- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 1     | Funfair                                           | trial of all tools: decks, edges, stairs, boards                                                           |
| 2     | Mill, Highvale, Library                           | most of the wood, paths in the grass, and all of them at the limit of points                               |
| 3     | Northwatch, Citadel, Quarry, Moonwell             | large grounds out of several blocks, grooves through snow and marble, the frame and floor around the shaft |
| 4     | Canals, Bazaar, Blossom, Suburb                   | posts and stalls, feet of walls, kerbs                                                                     |
| 5     | Foundry, Terminal, Skyline, Ferry                 | metal walkways, stairs of stone, the change from one floor to the next, the ground of the car deck         |
| 6     | Gallery, Orbit, Overgrowth, Depot, shooting range | the least to do: corners of railings, stairs, single edges                                                 |

Every map goes live by itself. After each round Simon gets the sheets and says what still looks wrong; what he finds becomes a rule and, if a script can see it, a line in `test/joints.mjs`, also for the maps that are done.

#### Done when

- [ ] `test/joints.mjs` finds nothing on any map that is not marked with a reason
- [ ] Simon has seen every map in a before and after
- [ ] "Joints" is in the guide, `docs/map-overhaul.md` asks for it for every map to come, and this section is gone

### Package 4: Custom match rules

Asked for by Simon, the design is by Claude. Names of files, tables and keys that do not exist yet are proposals, all values are starting values.

**What it is for:** the host decides in the lobby how a match is played, for everybody in the room: Standard, or Custom with many settings. Whoever does not care never opens it, and a new room begins with Standard.

#### In the lobby

- One row **Rules** with `Standard` and `Custom` takes the place of the rows Streaks and Difficulty, so the lobby gets shorter. Mode, map and number of bots stay where they are and are not on the custom page (Simon).
- `Custom` brings back the custom rules of last time and opens their page, the way `Choose` opens the maps. `Standard` is one click back and forgets nothing.
- Below the row stands what differs from Standard, in a few words: "Snipers only · No streaks · Hard bots", after four of them "+3 more". Guests read the same line and can open the page, but not change anything (`seg()` with `may` false).
- The same line stands on the loading screen (`src/ui/veil.js`) and the scoreboard, so whoever joins late knows what is played.
- With nothing changed Custom is Standard, and the row says so.

#### The page

- **Everything on one screen,** no tabs and no sliders: four blocks in two columns, each setting one row with `seg()`. Only in a small window it scrolls.
- **Presets** on top, one click fills in the rows: Guns only (no grenades, perks, streaks), Tactical (less health, no minimap, no streaks), Snipers, Revolvers, Low gravity, Headshots. One is lit as long as the rows are exactly its own. These are the "crazy rounds" Simon wanted.
- What differs from Standard is marked at its name, and a click on the mark puts this one row back. **Reset** puts back all of them, **Done** leads to the lobby. Every click counts at once, there is nothing to save.
- What the mode does not use is grey and says why, for example the loadout in Gun Game. With a random mode everything can be set, and what does not fit is left out in that match.
- The rules stay for all matches of the room until the host changes them in the lobby, never in the middle of a match.

| Block   | Setting            | Choices, Standard in bold                                                               |
| ------- | ------------------ | --------------------------------------------------------------------------------------- |
| Loadout | Weapons            | **Own loadout**, Random every life, Snipers, Shotguns, Revolvers, Knives                |
|         | Grenades           | **All**, Lethal only, Tactical only, Off                                                |
|         | Grenades come back | Slow, **Normal**, Fast, Once a life                                                     |
|         | Perks              | **On**, Off                                                                             |
|         | Wildcards          | **On**, Off                                                                             |
|         | Streaks            | **On**, Off                                                                             |
|         | Kills for streaks  | 2 4 6, **3 6 9**, 5 10 15                                                               |
|         | RPG on the map     | **On**, Off                                                                             |
| Players | Health             | 1, 50, **100**, 150, 200                                                                |
|         | Health comes back  | Off, Slow, **Normal**, Fast                                                             |
|         | Plates             | Off, 2, **4**, 6                                                                        |
|         | Plates come back   | **By hand and kills**, Kills only, Off                                                  |
|         | Headshots only     | On, **Off**                                                                             |
|         | Speed              | Slow, **Normal**, Fast, Double                                                          |
|         | Gravity            | Low, **Normal**                                                                         |
| Match   | Score to win       | half, **normal**, one and a half, double; the buttons show the real numbers of the mode |
|         | Time               | half, **normal**, double; shown in minutes                                              |
|         | Respawn            | Fast, **Normal**, Slow                                                                  |
|         | Friendly fire      | On, **Off**; only in modes with teams                                                   |
|         | Enemies on minimap | **When they are loud**, Only with a UAV, Never                                          |
|         | Killcam            | **On**, Off; off for everybody, on still leaves it to the setting of each player        |
| Bots    | Difficulty         | Easy, **Normal**, Hard, Mixed (each bot its own)                                        |
|         | Bots use           | **Everything**, No streaks, Guns only                                                   |

#### How it is built

- **One table** `CUSTOM` (`src/game/custom.js`): key, block, name, choices, the standard value, the words for the summary, and in which modes it counts. Page, summary, presets, storage and checks all come from it; another setting is one more line and the place that reads it.
- **`cfg.rules` holds only what differs,** so Standard is `{}`. It travels with `cfg` in `cfg`, `start` and `init`, so latecomers and the next host have it. `cleanRules()` lets only known keys and values through, from storage and from the network. `cfg.streaks` and `cfg.skill` go into it, `streaks` in `DEFAULTS` (`src/settings.js`) becomes the saved custom rules.
- **No question for a setting in the middle of the code,** the numbers that are read anyway change:
  - Plates, health and what brings them back are one more layer in `traitsOf()` (`src/game/perks.js`), below the role, which keeps the last word. The most health becomes a number in `TRAITS`: 100 is written out in `mend()`, `recover()`, `src/game/events.js`, `player.js`, `roles.js`, `pickups.js`, `streaks.js`, `src/ui/vitals.js` and `overlay.js`.
  - Score, time and `back` in `Game.mode`, which already lays the limit over the line in `MODES`.
  - Weapons, grenades, perks and wildcards in `gear()` on the host, after `cleanLoadout()`, which would fill the gaps again. The loadout a player has chosen stays as it is. Without wildcards the slot that Gunrunner or Grenadier opened gets something that belongs there.
  - Kills for streaks in `streakGear()`, friendly fire in `enemy()` or `damage()`: bots, pings and name tags must still know who is a friend.
  - Speed beside `haste()`, gravity in `MOVE` as a number of the `Mover`, for players and bots alike.
- **To check while building:** with low gravity and more speed nobody may get out of a map or onto a roof that was not meant for it, and the paths of `Nav` still have to work; Headshots only needs a word for grenades, streaks and the knife (proposal: they do nothing, so the preset turns them off).
- A match against bots from the front page is always Standard and keeps its Difficulty there. The row of the front page for a room shows Rules in place of Difficulty.

#### In this order, each step goes live by itself

- [ ] **1. Row, page, summary and table,** with what is only a switch or a number today: streaks, difficulty, grenades, perks, wildcards, RPG, score, time, respawn, plates, and the presets that need no more than that.
- [ ] **2. What needs changes in the match:** health, headshots only, weapons for everybody, speed, gravity, friendly fire, minimap, killcam, the rest of the bots.
- [ ] **3. Banned things:** single weapons, grenades, perks and streaks that nobody may use, chosen on cards like those of the loadout ("no AWM"). In the loadout they are grey with the word Banned, and whoever has one gets the standard part in its place.
- [ ] **Tests:** one script goes through every line of `CUSTOM` and checks that it does what it says, for a player, a bot and a guest who joins late, and that Standard is the same as without any rules. `test/lobby.mjs` and `test/layout.mjs` learn the row and the page.

### Package 5: Accounts, levels and prestige

Wanted by Simon, in this order. **Nothing of it is built before Claude has asked Simon and he has said yes, for each part again.** Each part goes live by itself; 5a and 5b belong together. All numbers are starting values, to be set with real matches. Names of files, tables and functions that do not exist yet are proposals.

**What it is for:** a reason to come back, for those who want one. Whoever just wants a quick match notices nothing: no sign-in before playing, no message during a match, no extra click between two matches.

| Part                                       | What it brings                                                       |
| ------------------------------------------ | -------------------------------------------------------------------- |
| [5a](#5a-account-and-saving)               | sign in with Google, settings and progress that follow the player    |
| [5b](#5b-xp-levels-unlocking-and-prestige) | 50 levels that open up the loadout, prestige, statistics             |
| [5c](#5c-ready-for-weapon-skins)           | **no skins**, only what makes them easy to add later                 |
| [5d](#5d-soldier-and-player-card)          | profile banner, emblem and title, parts of the soldier               |
| [5e](#5e-friends)                          | friend codes, and who is in a room one can join                      |
| [5f](#5f-weapon-levels)                    | a level for every single weapon, to show off; attachments much later |

**Settled by Simon**

- **Levels open up the loadout, all the way to level 50.** The best and hardest streak comes last, at 50. The order changes with every streak and weapon that is added, so that the way stays worth it.
- **A strong start:** one good weapon of each kind, grenades, a streak for each step. One can win with that from the first match.
- **Prestige:** after level 50 one can start again at level 1. Then everything has to be unlocked again, but the prestige level is one higher, and there are rewards that only prestige gives.
- **Weapon levels** for every single weapon, at first only to show off. Attachments come later and are unlocked by them.
- **Profile banners,** seen in the killcam and in the Play of the Game.
- **No weapon skins for now,** they would go beyond the scope. The system is prepared for them.
- Matches against bots give half the XP, the shooting range gives none.
- The host can switch on "Everything unlocked" in the lobby.
- Level-up, unlocks and prestige get animations with great effort: they are the reward.
- The account page is the one place for level, statistics, medals, player card and friends.
- Each prestige has an emblem of its own, more elaborate every time. It stands beside the name on the account page, in the lobby and on the scoreboard.
- There is a friends list, but no leaderboard.
- **Not wanted:** challenges, leaderboards, real money. Shop, loot boxes and currency are only [loose ideas](#loose-ideas), nothing here prepares for them.

**Guest and account,** settled by Simon

| Guest                                                                                                                              | Needs an account                                   |
| ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| every mode, map and room, XP and levels, unlocking the loadout, all of it saved in the browser and moved over at the first sign-in | friends, the player card, all statistics, prestige |

What is locked is seen in its place with a small lock and one line, and the button to sign in. No window asks for it by itself. Kills with each weapon are counted for a guest too, so the first sign-in gives the weapon levels at once.

**How it becomes one piece with the game**

- It uses what is there: XP are the `POINTS` (`src/game/points.js`) and `MEDALS` (`src/game/medals.js`) of the match, no second system of points. Tables decide (levels, card parts), as everywhere else.
- No menu of its own beside the others: the level of a weapon stands on its page in the loadout, the soldier and the card are chosen where name and colour are, XP appear beside the podium. The only new page is the account. All of them with `seg()`, `sound.ui()` and the look from the [guide](docs/guide.md#16-interface).
- Whatever is worn follows "Models" in [CLAUDE.md](CLAUDE.md#models). Own side blue, other side red, and the shape of a soldier stay as easy to read as without it.
- A match never waits for the database, and nothing is sent to it during one.
- **A rule changes with 5b:** [CLAUDE.md](CLAUDE.md#what-the-game-is) says that nothing is ever taken away again. Prestige is the one exception, because everybody chooses it by themselves. Write it there in the same commit. "Never stronger" stays: the last streak is the hardest to earn or to use, and everybody has a streak of the same step from the start.

#### Set up by Simon (Supabase, free plan)

- Project `https://ovfshohdtigctkalrxnd.supabase.co`, region Ireland. Publishable key, public by design: `sb_publishable_Wf8hsxIzrmhQZN1GzEU-RQ_oj0Nlh03`.
- Google is the only sign-in, e-mail is switched off.
- **Never in the repository, which is public:** the client secret of Google, the database password, the `service_role` key. Simon has them; what a workflow needs is a secret of the repository.
- **To check first in 5a:** a full sign-in from start to end, the Site URL and the list of allowed addresses (`https://simonoberhofer.github.io/trigger-impact/`), whether the Google app is published and not only open to test users, and whether the GitHub integration is active.
- **A folder `supabase/` on `main` is live:** with the integration active, every push applies new files in `supabase/migrations/` to the real database. So the folder comes with 5a and not before. A migration that has been pushed is never edited, a correction is a further one, and each is tried on a local database first.
- **Limits of the free plan:** 500 MB of data, 5 GB of traffic a month, no backups, and a pause after about a week with little use. Simon gets an e-mail before that and wakes it up in the dashboard, the data stays.

#### 5a: Account and saving

- [ ] **Account button** on the front page: name, level and emblem, or "Sign in" for a guest. It leads to the account page, which has sign-in, sign-out and saving in this part and gets the rest with the next ones.
- [ ] **Sign in with Google** in the menu, never needed for playing.
  - Redirect with PKCE: it comes back with `?code=` in the address and leaves the part behind `#` to the room code (`src/room.js`). Two traps: the redirect reloads the page, so it is offered only outside a room, and an invitation in the address is noted before leaving (`tab` in `src/storage.js`) and used after coming back. `?code=` is read before anything calls `clearAddress()`, which removes it.
  - Only on the website. The file on a disk, the dev build and the tests have no button and never call the database; tests get an answer made up by the test.
  - One module for everything that talks to Supabase (`src/account.js`). Signing in and refreshing by the official `@supabase/auth-js`, the rest by `fetch`. Compare the size of `dist/impact.html` before and after.
- [ ] **What follows the player:** name, colour, the five loadouts, keys, sensitivity and habits. What belongs to the computer stays there: quality, frame rate, full screen, volume, size of the minimap. One list beside `DEFAULTS` in `src/settings.js` says which is which. `localStorage` stays the copy the game reads, the later change wins, and what comes from the database goes through `settingsFrom()` like what comes from storage.
- [ ] **Tables**, each with row level security, so that everybody reads only their own rows:

  | Table      | Holds                                                                        |
  | ---------- | ---------------------------------------------------------------------------- |
  | `profiles` | name, colour, settings, XP, prestige, `looks` (what is worn, see 5c)         |
  | `weapons`  | per weapon: kills, headshots                                                 |
  | `modes`    | per mode: matches, wins, kills, deaths, time                                 |
  | `matches`  | the last 50 of each player: mode, map, result, own numbers. No other players |

  Rights are given one by one, by default nobody has any. Players may write name, colour, settings and what they wear, all of it by functions that check it. XP and counts are only written by `report_match()`, prestige only by `prestige()`.

- [ ] **`report_match()`**: the browser sends what happened (points, kills, medals, result, seconds), never XP. The database works out the XP, with a limit per minute of play and no more play than time has passed. Each match has an id made by the browser, so one that is sent twice counts once.
  - Somebody can still invent plausible matches, because the match runs on the computers of the players. That is accepted: only choice and looks can be won with it, nothing stronger, and nobody is compared with anybody.
- [ ] **One queue for guests, bad lines and a paused database:** a finished match goes into a list in `localStorage` and is sent when there is an account and an answer. So a guest's progress moves over at the first sign-in by sending the list, and nothing is lost when Supabase does not answer.
- [ ] **Delete account** (with everything in the tables, after a second click) and **sign out** on the account page, and a short privacy page on the website: what is stored, where, what for, how to delete it. Only the id of the Google account is used; address and name from Google stay in the sign-in table of Supabase, the game neither shows nor copies them, and the page says so.
- [ ] **Backup** once a week by a workflow, encrypted before it is stored, because anybody can load the files of a public repository's workflows. The key to open it is only with Simon. Try once whether it can be restored.
- [ ] **Tests:** one player cannot read or write the rows of another, `report_match()` refuses what is impossible and counts nothing twice, and the game starts and plays with the database out of reach.

#### 5b: XP, levels, unlocking and prestige

- [ ] **XP** = the points of the match, plus something for playing to the end and for winning. Half without another human in the match, none on the shooting range (`practice`). Whoever leaves early keeps the points without the bonus.
- [ ] **50 levels**, quick at first, level 50 after roughly 150 matches. Measure first what a match gives in every mode, then draw the curve, so that no mode is the best one for collecting. Because prestige starts over, the way must also be fun the second time. Curve and bonus stand in one table in the code; the database has the same numbers, and a test compares the two.
- [ ] **Unlocking the loadout:** a `level` for each entry that `PARTS` (`src/game/loadout.js`) offers. Menu, checks and the announcement after a match follow from it, and a new weapon or streak only needs its number. The order is [the way to level 50](#the-way-to-level-50).
  - The five loadouts from `KITS` use weapons and perks that are locked at first. They get others, and a loadout with a locked part plays the starting one in its place until it is open. What the player had chosen is not deleted, so after a prestige every loadout comes back piece by piece.
  - In the loadout page a locked part stays visible, with its level. It can be looked at up close and tried on the shooting range.
  - **"Everything unlocked"** is a switch in the lobby and part of `cfg`, so guests of the room see it. With the [custom match rules](#package-4-custom-match-rules) it is a line of their table, and weapons those rules give to everybody ask for no level. Gun Game, the shooting range, what lies on the map and the bots do not care about levels either.
  - The host cannot check a level. It is a rule among friends and not a protection.
  - Everybody who plays already starts at level 1 as well. Until this part is live everything stays open for everybody.
- [ ] **Prestige:** a button on the account page at level 50, never by itself, and it says before the second click what is locked again and what stays.
  - **Starts over:** the level and with it every part of the loadout. `prestige()` in the database checks for level 50, sets the XP to 0 and counts one up.
  - **Stays:** statistics, medals, weapon levels, card, soldier, friends, and all rewards of prestige.
- [ ] **Rewards of prestige,** ten steps to begin with, each worth starting over for:
  - An emblem for each, richer than the last, so that one sees from afar how far somebody has come. Drawn in code like the medals (`src/ui/emblems.js`), of the same metal, but a family of its own that nobody takes for a medal. Beside the name on the account button, the account page, in the lobby and on the scoreboard; it has to be clear at 16 px and beautiful at 300. Simon sees all of them in one picture before they go in.
  - A banner for each, which nothing else gives, and at some steps a part of the soldier or a pose for the podium. They need 5d; whoever has the prestige by then gets them at once.
  - Proposal by Claude: one part of the loadout of one's own choice stays open for good with each prestige. So the second way is not the first one again, and it is a choice more and not stronger.
- [ ] **Counting:** every machine sees the events, so each counts for its own player: kills and headshots by weapon, medals, with one more listener beside `COUNT` in `src/game/awards.js`, which only runs on the host. Shots and hits for the accuracy are in `Player.shots` and `hits`, only on the machine of the player (`src/local/gunplay.js`). It has to survive a change of host and a reload. Weapons are counted from here on, so 5f loses nothing.
- [ ] **After a match:** beside the podium (`src/ui/finish.js`) a bar fills up. It comes with the awards and never delays the next match. Nothing about XP during the match.
- [ ] **Animations of level-up, unlock and prestige**, a piece of work of its own and not a line at the end:
  - Three steps that grow: the bar fills and counts up by where the XP came from, a level-up strikes, prestige is the biggest moment outside a match and has the screen for itself. Level 50 with its streak stands between the last two.
  - From the language that is there: the badge comes down like a medal with a shine over the metal (`src/ui/medals.js`, `src/ui/emblems.js`), headlines break and form out of splinters (`src/ui/shards.js`), slanted cuts, the width of the font. Movement by the rules of [docs/animation.md](docs/animation.md): getting ready, the thing itself, following through, nothing stops dead.
  - What was unlocked is shown as it is: the real weapon turns on the stage of the menu (`src/ui/stage.js`), with one button to put it into the loadout.
  - Several level-ups in one match become one movement, any key skips it, and what was missed because the next match began waits on the account page.
  - Every step has a sound that lands with the picture. First free recordings, else a line under [Sounds for ChatGPT](#sounds-for-chatgpt).
  - Pictures of every step for Simon before the part is called done.
- [ ] **Account page:** everything about oneself in one place, with tabs like the loadout: overview (name, emblem, level, what comes next), statistics (K/D, wins, accuracy, favourite weapon, best match, by weapon and mode), medals. The card comes with 5d, friends with 5e. A guest sees the overview, the rest is locked.
- [ ] **Level in the lobby and on the scoreboard**, small beside the name, with the emblem of the prestige; bots have none.

##### The way to level 50

A draft by Claude, Simon decides. Everybody starts with the parts of `DEFAULT_LOADOUT` (`src/weapons/data.js`): M4A1, Remington 870, frag, Sticky Bomb, UAV, Airstrike, Attack Drone, Snap Aim, Sixth Sense, On the Move, Grenadier. The other 31 parts:

| Levels   | What opens, one per level named                                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 2 to 10  | 2 Flashbang, 3 MP5, 4 Counter-UAV, 5 AWM, 6 Quickdraw, 7 AK-47, 8 Butcher (completes Bloodrush), 9 Supply Drop, 10 Spotter            |
| 11 to 20 | 11 M16A4, 12 Molotov, 13 Blast Suit, 14 AA-12, 15 Gunrunner, 16 Smoke Grenade, 17 Colt Python, 18 Resupply, 19 Throwing Knife, 20 M79 |
| 21 to 35 | 22 Supplier (completes Overwatch), 24 FN FAL, 27 Shockwave, 30 Unshaken (completes Bulwark), 32 KRISS Vector, 35 Sentry Gun           |
| 36 to 50 | 38 M249, 41 Model 1894, 43 Phantom, 46 Beam Rifle, 48 Fusion Rifle, **50 Overdrive**, until a bigger streak takes its place           |

What the order keeps to, also when something is added:

- **Early what plays differently,** so that everybody soon finds their own way: a submachine gun at 3, the sniper rifle at 5. Weapon, grenade, streak and perk take turns.
- **The best comes late:** the last ten levels are for what one looks forward to, and 50 always belongs to the biggest streak in the game.
- **The three colours are spaced out,** because the last perk of a colour also opens its bonus. One is complete early: among bots a mix without a bonus is about a tenth behind (`test/balance.mjs`), and nobody who is new should be behind for long.
- **Something for the tactical slot opens before the second wildcard,** because without Grenadier the slot needs a flash or smoke.
- **The empty levels are for [package 6](#package-6-more-content).** Until then they give a banner or an emblem once 5d is there.
- **A part that is live only ever moves to a lower level.** Otherwise somebody would lose what they have already earned.

#### 5c: Ready for weapon skins

**No skins are made, and nothing in the menu speaks of them** (Simon). This part only sees to it that adding them later is a table and a page, not a rebuild. It gives the banners and soldiers of 5d their way at the same time.

- [ ] **One field for everything that is worn:** `looks`, a list of place and id (`banner`, `emblem`, `helmet`, later `skin.m4`). It lies in `profiles`, travels in `hello` and `pub()`, and whoever receives it checks each id against the table of its place. An unknown one is the plain thing, so an older or a changed game breaks nothing. A new place is one more line.
- [ ] **One rule for how something is earned,** in the same tables: by level, prestige, medal, or level of a weapon. The check, the lock in the menu and the announcement after a match read it from there.
- [ ] **Every weapon says which of its materials is the main colour** (polymer or wood), and `weaponModel()` (`src/weapons/models.js`) can give out a copy with another material there. `dark`, `steel`, brass, markings and glass never change. A test puts a plain test colour on all weapons and compares; players never see it.
- [ ] **Kills and headshots by weapon** are counted from 5b on, so camos for them could be given at once.

**When Simon wants skins,** this is the design so far:

- Earned with the levels of the weapon from 5f, a special one for headshots, then Gold; Gold on all weapons unlocks one moving top skin for every weapon.
- A skin is a line in `SKINS` (`src/weapons/skins.js`): colours, pattern, roughness, wear. The pattern is one more kind of `wearMat()` (`src/weapons/materials.js`) with its numbers as uniforms, so all skins share one shader, which `Stock` (`src/stock.js`) makes ready at the start.
- No whole face glows (rule 4 under "Models"): a neon skin has thin lines, the top skin moves its pattern and its shine.
- Chosen on the page of the weapon in the loadout, seen by everybody everywhere. Bots carry plain weapons, so a skin always means that a person has earned it.
- To check then: every skin on every weapon in one picture, `test/solid.mjs`, frame time with twelve different skins.

#### 5d: Soldier and player card

- [ ] **Player card:** a profile banner as the background, on it emblem, name, title, level and prestige. A title is for example "Headhunter" for 100 headshots.
  - **Banners** are drawn in code like the emblems (`src/ui/emblems.js`), in the look of the game: black, white and grey, slanted cuts, metal. The colour in it is the one of the player, in modes with teams the one of the side (`SIDES`). Unlocked by level, medals and level of a weapon, the best ones by prestige.
  - Name and level have to be readable on every banner. A test draws all of them with the longest name (`NAME_LENGTH`).
- [ ] **Where the card shows:** in the killcam, so that one sees who it was, and big in the intro of the Play of the Game (both in `src/ui/hud.js`, inside the bars of `src/ui/frame.js`), also in the lobby and on the podium. Not during the fight. Bots have a plain card without a level.
- [ ] **Soldier:** helmets, visors, patterns of the armour, poses for the podium, unlocked the same way. Parts are built with `Build` and fitted in `src/avatar/body.js`; the size of head and body for hits stays the same whatever is worn, and no part makes a soldier harder to see or to recognise. None in the blue or red of the sides.
- [ ] **Check:** every part and banner in one picture for Simon, both sides told apart at a distance with everything on, hits the same with and without.

#### 5e: Friends

- [ ] **Friends list** as a tab of the account page: name, card, level, and whether somebody is in a room one can join. One click joins, instead of sending a link. The link stays for everybody else.
- [ ] **Adding:** by a short friend code on the account page, or from the lobby and the scoreboard for people one has just played with. The other side has to accept. Removing somebody works at once and for both.
- [ ] **No comparison:** no ranks, no order by level or K/D. Those who are there come first, then by name.
- [ ] **What friends see** comes from one function in the database and is only name, colour, card, level and an open room, nothing else from `profiles`. The code of a room is a way in, so only accepted friends get it, and a switch in the settings turns it off.
- [ ] **Being there** is written when a room opens, fills up or closes, and runs out by itself if a browser just disappears. Not during a fight.

#### 5f: Weapon levels

- [ ] **Every weapon has a level of its own,** all 17, RPG-7 and knife included. It comes from the kills with it, a headshot counts more, kills of bots count half like the XP. It is worked out from the table `weapons`, so nothing further is stored, and one curve in the code holds for all of them, with a factor for weapons that kill rarely.
- [ ] **For now only to show off** (Simon). It makes no weapon stronger or different and locks nothing. It ends at 30, quick at first; the highest level has a mark that others notice.
- [ ] **Where it shows:** on the card and the page of the weapon in the loadout with a bar to the next level, beside the podium after a match for the weapons one has used, in the statistics, and on the card in the killcam beside the weapon that did it.
- [ ] **It stays after a prestige.** What is unlocked starts over, what one can do with a weapon does not.

**Later, attachments** (not before Simon asks): the levels of a weapon unlock them. So the curve leaves room for something every few levels. To settle then:

- An attachment makes a weapon different and not stronger: every gain has its price ([CLAUDE.md](CLAUDE.md#what-the-game-is)).
- It changes numbers of the line in `WEAPONS`, the way `traitsOf()` lays perks over `TRAITS`, so that bots, killcam and HUD know it by themselves.
- It is a real part on the model, and hands, sights and reloads have to fit it. That is most of the work.

#### Open questions, to be asked when the part begins

- 5a: volume and size of the minimap stay on the computer. Right for Simon?
- 5b: is "Everything unlocked" on or off when a room opens? Proposal: off, and the room remembers it.
- 5b: do matches with [custom rules](#package-4-custom-match-rules) give XP? Proposal: yes, like any other, the limit per minute holds there too.
- 5b: is the order in [the way to level 50](#the-way-to-level-50) right, with Overdrive as the last one for now?
- 5b: may one part of one's own choice stay open for good with each prestige? Proposal: yes.
- 5b: what comes after the tenth prestige? Proposal: the number goes on, the emblem stays the richest one.
- 5f: do weapon levels stay after a prestige? Proposal: yes.

### Package 6: More content

Wanted by Simon **after package 5, not ordered yet.** More streaks, weapons and what else is below, and each of them gets a good place on the way to level 50.

**What belongs to every new part of the loadout,** in the same commit:

- [ ] Its recipe in the [guide](docs/guide.md#18-recipes), so that model, hand, sound, bots and killcam are complete.
- [ ] A `level` in [the way to level 50](#the-way-to-level-50): into an empty level where it fits by worth and by turns. A streak bigger than all others takes level 50, and the one that was there moves down.
- [ ] A weapon has weapon levels and names its main colour (5c, 5f). Both come from its line, nothing is written by hand.
- [ ] It can be banned in the [custom match rules](#package-4-custom-match-rules).
- [ ] Bot matches with `test/balance.mjs`: a choice more, not stronger than what everybody starts with at the same step.

Entries with 🗺️ need larger maps. The small maps stay for duels and quick rounds (added by Claude).

#### Streaks

- [ ] 🗺️ **More streaks** (9 so far)
  - One of them has to be the reward for level 50: the best streak and the hardest one, to earn or to use. The cruise missile fits best (Claude).
  - The steps at 3, 6 and 9 kills stay, humans reach the big ones too.
  - Ideas by Simon, **only written down, not to be built before this package:**
    - **Heavy plates:** more plates than four until death. Nearly there: a streak that raises `plates` in `p.traits` for this life. Rules, health bar and bots go by that number; `pop` in `src/ui/vitals.js` has room for eight. A model on the vest should show it, so that others know why somebody stands so long. Fits 6 kills, two plates more that are on at once.
    - **Hand cannon:** a special weapon out of a streak that kills with one hit anywhere, with a single magazine of about five and no more. The weapon is a line in `WEAPONS` with a slot like the RPG-7, `STREAKS` puts it into the hand. It lives from its feeling: a line of its own in `FEEL` (slow, a hard kick, a long tail, smoke), a heavy recording for the shot, and a sound for others that says from afar what is coming. The Python must not look like its little brother. Fits 9 kills.
    - **Cruise missile:** steered by hand, the camera follows it into the map. **Realistic, about as much work as the drone:** the machine of the caller flies it like every projectile, position and direction go to the others about 20 times a second like those of a gadget, `FlightCam` already follows things in the air and `strikeSpot()` knows where the sky is open. To solve: the maps are only built to be seen from the ground, so it starts high and steep and is short (4 to 6 s); the own soldier stands there defenceless meanwhile, which is its price; maps with a roof need a way in or do not get it (`airspace()`); it can be shot down or at least be heard. It would be a fourth choice at 9 kills.

#### Weapons, perks and wildcards

- [ ] **More weapons** (17 so far, with RPG-7 and knife)
- [ ] **More perks and wildcards:** the nine there are were picked by Simon, more only when he asks for them.

#### Maps

- [ ] **More maps** (20 so far), small to medium, rather medium: more nested, more cover, good level design. By the rules for joints from [package 3](#package-3-handcrafted-maps) from the start.
- [ ] **More large maps like Highvale**
- [ ] **More life on the maps:** for example a moving train on Terminal, breaking glass or explosive barrels
- [ ] **Map events:** something happens once per match, for example the power fails on Terminal or the sea gets rough on Ferry
  - For this and "More life on the maps": only what is simple to build, like the moving train. Do not overdo it.

#### Modes

- [ ] **1 against 1 tournament:** everybody in the lobby plays short duels, the others watch, until one is left

## Outside the packages

### During the match

- [ ] **Better bots**, for example with character: one camps, one rushes, one keeps throwing grenades
- [ ] **Dynamic music:** when it gets close at the end, the music picks up
- [ ] **Overdrive that feels like an experimental serum:** better effects around the edges of the screen and a heartbeat, when it is injected and for as long as it runs. Something yellow that fits a serum and somebody who is more than human.
  - Proposal by Claude, not confirmed: a golden glow at the edges that pulses with the heartbeat. A strong surge at the injection, steady while it runs, fading as the serum wears off. The middle stays clear for aiming.
  - Where it goes: `drive` in `src/local/streaks.js` starts it, `driveT` in `src/local.js` says how long it runs. The edges are drawn in the final pass of `src/render.js` (`hurt`, `low`, `kill`), so it costs no extra pass. The heartbeat for low health (`pain` in `src/local.js`, sound `heart`) is already there: with both at once there must be one beat, and low health has to stay readable in red.

### Balancing

- [ ] **Balancing**, important. Simon says when; change nothing before that. All in all it is already quite good.
  - [ ] Bots on Normal sometimes kill with one shot. Still to find out with what, for example AWM, grenades, M79 or RPG. Bots throw and fire explosives only in some fights (`KEEN` in `src/botarm.js`).
    - Only read from `src/weapons/data.js`, not checked in the game: with 100 health and four plates one hit is enough from the AWM in the head (300), RPG (290), Fusion Rifle with all seven bolts (252), stab in the back (250), direct hit of the M79 (80 + 130) or a close frag grenade (205).

### Code and engine

- [ ] **Keep an eye on performance**, above all with new effects, without lowering the quality. First look for what can be faster without a visible difference.

### Later

- [ ] **Relay server for multiplayer:** joining can fail in strict networks, a relay would solve it. Can wait, says Simon.

## Sounds for ChatGPT

Sounds without a good free recording. Each gets a line with purpose, length and finished prompt. Simon makes them, Claude builds them in.

| Purpose                                                                                                                  | Length | Prompt                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------ | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Intro of the Play of the Game, the player stands in the picture. Name it `hero` in `src/audio/designed.js` and it plays. | 3.4 s  | An epic sports broadcast sting of exactly 3.4 seconds, one heavy low drum hit with a tight brass and synth stab, a second lighter hit after 1.6 seconds, then a rising airy swell that ends in a clean cut, powerful and confident, modern shooter game, no voice, no melody, no long tail                                                                                                                                                 |
| `fusion`: shot of the Fusion Rifle, seven bolts at once                                                                  | 1.3 s  | A single shot of a heavy prototype energy rifle, a hard dry electric crack like a high voltage discharge in the first 10 milliseconds, right behind it a deep physical punch in the chest like a large rifle, then a short crackle of cooling metal and a brief outdoor echo, heavy and real, powerful military hardware, not a toy laser, no pew, no falling whistle, no voice, no music, dry, mono, starts at once, no silence before it |
| `charge`: the Fusion Rifle charges while the trigger is held. The game changes its speed to fit                          | 0.72 s | A prototype energy rifle charging up for exactly 0.7 seconds, large capacitors filling with a low electric hum and a faint coil whine, the pitch stays nearly the same while loudness and crackle grow steadily, ends abruptly at its loudest point, tense and mechanical, real electrical equipment, no melody, no rising siren, no voice, no music, dry, mono, starts at once, no silence before it                                      |
| `boom`: rocket of the RPG-7 and grenade of the M79 go off                                                                | 2.1 s  | A single close explosion of a 40 mm high explosive grenade outdoors, an extremely hard sharp crack first, then a deep short bass blow, then dirt and small stones raining down and a rolling echo that fades to silence within 2 seconds, recorded like a real field recording, punchy and dry, not a cinematic boom, no long rumble, no voice, no music, dry, mono, starts at once, no silence before it                                  |
| `superup`: a streak is called in, by yourself or by others                                                               | 0.8 s  | A soldier confirms a support call on a rugged military radio, one firm mechanical key press, a short burst of radio static and a low confident two-tone electronic confirmation, solid and serious, modern shooter game, no speech, no rising synth sweep, no voice, no music, dry, mono, starts at once, no silence before it                                                                                                             |
| `heavy` at speed 1.5: a streak is ready                                                                                  | 0.9 s  | A short reward signal for a shooter game, a heavy steel latch locks into place, on top of it one clear warm low metallic note that rings for half a second, proud but restrained, stands out over gunfire, no melody, no arpeggio, no bells, no casino feeling, no voice, no music, dry, mono, starts at once, no silence before it                                                                                                        |
| `heavy`: match point, the last one alive, a rocket launcher has appeared                                                 | 1.3 s  | A tense announcement hit for a shooter game, one deep muffled drum strike together with a low dark brass-like tone that swells briefly and fades within 1.3 seconds, serious warning, the end is near, no melody, no arpeggio, no voice, no music, dry, mono, starts at once, no silence before it                                                                                                                                         |
| `beep`: the countdown 3, 2, 1                                                                                            | 0.15 s | One short countdown tick for a shooter game, a tight wooden and metallic click with a small clear tone around 600 hertz inside it, like a precise mechanical timer in a hangar, clean, dry, exactly 0.15 seconds, not a plain computer beep, no voice, no music, dry, mono, starts at once, no silence before it                                                                                                                           |
| `beep` at speed 0.75: an enemy calls in a streak                                                                         | 0.6 s  | A short military warning signal, two quick low buzzing alarm tones like in the cockpit of a helicopter, slightly distorted by a small speaker, urgent but not shrill, exactly 0.6 seconds, no voice, no music, dry, mono, starts at once, no silence before it                                                                                                                                                                             |
| `beep` at speed 1.9: a sentry gun or attack drone has seen somebody                                                      | 0.3 s  | A sentry gun locks on to a target, a fast small servo motor twitch followed at once by two very quick high electronic chirps, threatening, precise machine, exactly 0.3 seconds, no voice, no music, dry, mono, starts at once, no silence before it                                                                                                                                                                                       |
| `heal`: health comes back, many times in a row with rising speed                                                         | 0.2 s  | One very short soft healing tick for a shooter game, a gentle warm breath of air with a tiny muted glassy note in it, calm and pleasant when repeated ten times in a row at rising pitch, exactly 0.2 seconds, not a coin, not a bell, no voice, no music, dry, mono, starts at once, no silence before it                                                                                                                                 |

## Loose ideas

Collected, nothing decided.

- **Far at the back, only vague ideas by Simon** for some time after [package 5](#package-5-accounts-levels-and-prestige), never with real money:
  - A currency that one earns by playing
  - A shop where it buys banners and other looks
  - Loot boxes, opened with a big animation
- 🗺️ **Special gadgets on a key of their own**, like in Call of Duty: one place in the loadout for a gadget that recharges after a while, the way the grenade does.
  - By Simon:
    - Mine: on doors or on the ground, beeps shortly before it goes off
  - By Claude:
    - C4: throw it and set it off yourself, also on walls
    - Mobile cover: a small shield wall that lasts a few seconds
    - Trophy system: stops grenades and rockets that fly in
    - Grappling hook: pulls you quickly to edges and roofs (a lot of fun, but the hardest to make fair)
    - Heartbeat sensor: shows enemies close to you for a moment
    - Decoy: makes the noise of shots and shows up on the radar
    - Portable jump pad: put it down and the whole team can jump

## Proposals by Claude

### Graphics, next steps

- **Measured on Simon's machine (RTX 3090, 2560 × 1440, High):** a frame of the empty map takes 1.0 to 1.4 ms, thin ornaments cost nothing measurable, all plants together 13 % at most (Mill). Simon wants to keep every detail. If it stutters for friends: half the plants on Medium and Low, that gains roughly a tenth.
- **Still open:** local reflections on metal and water, so far they only reflect the sky.
- **Left out on purpose:** ray tracing, motion blur, strong depth of field, and TAA because it blurs enemies that move. SSAO neither, the contact shadows from `src/space.js` look similar and cost less.

### From the critique of the game

- **Phone:** the menu overlaps and there are no touch controls.

### Around the game

- **Settings for everybody:** colours for the colour-blind, a crosshair of one's own. Less camera shake is already in the settings.
