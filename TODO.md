# TODO and ideas

Open work, ideas and the handover between packages. How the game is built and how to add something to it is in [docs/guide.md](docs/guide.md).

- **New idea:** one line under "Inbox", a keyword is enough. Simon may write German, Claude files it in English.
- **First of all:** what comes before everything else.
- **Packages:** what Simon has decided, in the order in which it is built.
- **Outside the packages:** Simon asked for it, but it has no place in the order yet.
- **Loose ideas:** collected, nothing decided.
- **Proposals:** ideas by Claude that Simon has not confirmed. A yes moves them up, a no deletes them.
- **Done:** the entry goes out. What was done and when is in the git history, how it works in the guide.

An entry in this list is not an order. It is built when Simon says so; the table says for which packages he has.

## First of all: balancing

Use the [game design goals](CLAUDE.md#what-the-game-is) when tuning. Track time spent playing separately from loading, highlights and the podium. Check the four-to-six-minute target by mode, map and lobby size. Infection is deliberately shorter.

- [ ] Playtest the faster manual plates and the flash on a completed plate with players. Check that the last plate feels distinct without adding a notification sound.
- [ ] Playtest the ammunition reserve with players: does it last for normal play, and does somebody who stays in one place really run out (`reserve`, `reserveMax`, `brick` in `WEAPONS`)? In bot matches about one life in a hundred fires more than it began with (`test/ammo.mjs`).
- [ ] Bots on Normal sometimes kill somebody unhurt with one shot. Measured over two hours of bot matches (`test/drift.mjs all`): 1.6 % of all deaths in Free for All and Team Deathmatch, nearly half of them by an AWM in the head, then the Fusion Rifle with all its bolts and the throwing knife; explosives hardly ever. In Search and Destroy 5 %, most of them by the Fusion Rifle. To decide by Simon: whether bots should hit the head less often with the AWM.
- [ ] Among bots the Remington 870 is the strongest special weapon (about 1.35 kills for each death), Beam Rifle and Fusion Rifle are the weakest (about 0.6). Players may do better with those two than bots do.
- [ ] Infection with four players: the survivors win about 1 of 40 rounds, because three of them are down after about 40 seconds of 90. With eight and more it is about every third round.

The numbers from bot matches above were measured with plates of 25 and the damage that went with them, and with infected who could take less (`tough` in `src/game/roles.js`). Measure again with `test/drift.mjs all` and `test/balance.mjs` before anything is decided by them.

## Inbox

Empty.

## The packages

| Package                                      | What it brings                                                                     | State                         |
| -------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------- |
| [5](#package-5-accounts-levels-and-prestige) | parts of the soldier, friends, weapon levels; the account and the levels are built | planned, **ask Simon first**  |
| [6](#package-6-more-content)                 | more streaks, weapons, maps and modes, each with its place on the way to level 50  | only after 5, **not ordered** |

A package that is done goes out of this file, row and section.

### Rules for all of them

**Updates** may go live at any time, also while Simon plays with friends.

**Testing:** single features are checked with automatic tests only, scripts and test code. By hand and with pictures once after a large package. No test twice, that saves tokens.

**New sounds:** first look for free real recordings (best CC0). If there is nothing good, the sound stays open and gets a line with a finished prompt under [Sounds for ChatGPT](#sounds-for-chatgpt); Simon makes it. Better left out than bad.

**Not planned:** more work on controllers, tutorials or hints for beginners. The game is played with keyboard and mouse.

### Handover to the next package

For tuning, run `node test/arena.mjs` and check the [balance playtests](#first-of-all-balancing) with human players as well as bots.

What there is: 9 modes, 6 grenades, 9 streaks, 17 weapons, 9 perks with a bonus for each of 3 colours, 3 wildcards, 20 maps, all of them built by the rules for [joints](docs/guide.md#joints), and [custom rules](docs/guide.md#custom-rules) for a room: 24 settings, 8 presets and a ban for every single part of a loadout. Simon has approved all of it as it is, except for the [balance](#first-of-all-balancing). The host can also lock a room and kick guests. An account is a choice: it brings settings and 50 levels along, with prestige, statistics and a player card. Not built, because Simon did not want them yet: gadgets, the relay server.

What one has to know to work on a part, and how to add a mode, grenade, streak, map or something for the hand, is in [docs/guide.md](docs/guide.md). Only what is open belongs here.

### Package 5: Accounts, levels and prestige

The account, 50 levels, unlocking, prestige, statistics and the player card are built, see [Account](docs/guide.md#19-account) and [Levels, prestige and the player card](docs/guide.md#20-levels-prestige-and-the-player-card). Open is what stands here. **Nothing of it is built before Claude has asked Simon and he has said yes, for each part again.** All numbers are starting values, to be set with real matches. Names of files, tables and functions that do not exist yet are proposals.

**What it is for:** a reason to come back, for those who want one. Whoever just wants a quick match notices nothing: no sign-in before playing, no message during a match, no extra click between two matches.

| Part                                    | What it brings                                                       |
| --------------------------------------- | -------------------------------------------------------------------- |
| [Going live](#going-live)               | what has to be tried once with the real database                     |
| [Soldier](#soldier)                     | parts of the soldier to earn, also with prestige                     |
| [Friends](#friends)                     | friend codes, and who is in a room one can join                      |
| [Weapon levels](#weapon-levels)         | a level for every single weapon, to show off; attachments much later |
| [Weapon skins](#ready-for-weapon-skins) | **no skins**, only what makes them easy to add later                 |

**Settled by Simon**

- **Weapon levels** for every single weapon, at first only to show off. Attachments come later and are unlocked by them.
- **No weapon skins for now,** they would go beyond the scope. The system is prepared for them.
- There is a friends list, but no leaderboard. It needs an account.
- **Not wanted:** challenges, leaderboards, real money. Shop, loot boxes and currency are only [loose ideas](#loose-ideas), nothing here prepares for them.
- Whatever is worn follows "Models" in [CLAUDE.md](CLAUDE.md#models). Own side blue, other side red, and the shape of a soldier stay as easy to read as without it.

#### Set up by Simon (Supabase, free plan)

- Project `https://ovfshohdtigctkalrxnd.supabase.co`, region Ireland. Publishable key, public by design: `sb_publishable_Wf8hsxIzrmhQZN1GzEU-RQ_oj0Nlh03`.
- Google is the only sign-in, e-mail is switched off.
- **Never in the repository, which is public:** the client secret of Google, the database password, the `service_role` key. Simon has them; what a workflow needs is a secret of the repository.
- **A folder `supabase/` on `main` is live:** with the integration active, every push applies new files in `supabase/migrations/` to the real database. A migration that has been pushed is never edited, a correction is a further one, and each is tried on a local database first (`test/account.mjs sql`, `test/progress.mjs`).
- **Limits of the free plan:** 500 MB of data, 5 GB of traffic a month, no backups, and a pause after about a week with little use. Simon gets an e-mail before that and wakes it up in the dashboard, the data stays.

#### Going live

- [ ] **Sign in once from start to end on the website:** the Site URL and the list of allowed addresses (`https://simonoberhofer.github.io/trigger-impact/`), the Google app published and not only open to test users, the GitHub integration active. The tests use a database of their own and a made-up Google.
- [ ] **Try the backup:** set both secrets, start the workflow `Backup` by hand, open the file and restore it into an empty project ([how](docs/guide.md#backup)).
- [ ] **Look at the animations on a real graphics card** and listen to them: the bar and the level-up at the podium, prestige. The tests draw in software and hear nothing.
- [ ] **Two modes are slow for collecting,** Simon decides: with bots Juggernaut gives about 270 XP a minute and Search and Destroy 400, the others 470 to 650. It takes a factor for each mode in `xpOf()` and `private.xp_of()`, or more points for their goals.
- [ ] **The speed of the levels** was measured with bots (`XP`, `FIRST` and `MORE` in `src/game/levels.js`). Look at it again after real matches; the same numbers stand in `private.xp_of()` and `private.start_of()`.

#### Ready for weapon skins

**No skins are made, and nothing in the menu speaks of them** (Simon). `looks` already takes any place (`skin.m4`), and kills and headshots are counted for each weapon.

- [ ] **Every weapon says which of its materials is the main colour** (polymer or wood), and `weaponModel()` (`src/weapons/models.js`) can give out a copy with another material there. `dark`, `steel`, brass, markings and glass never change. A test puts a plain test colour on all weapons and compares; players never see it.

**When Simon wants skins,** this is the design so far:

- Earned with the [levels of the weapon](#weapon-levels), a special one for headshots, then Gold; Gold on all weapons unlocks one moving top skin for every weapon.
- A skin is a line in `SKINS` (`src/weapons/skins.js`): colours, pattern, roughness, wear. The pattern is one more kind of `wearMat()` (`src/weapons/materials.js`) with its numbers as uniforms, so all skins share one shader, which `Stock` (`src/stock.js`) makes ready at the start.
- No whole face glows (rule 4 under "Models"): a neon skin has thin lines, the top skin moves its pattern and its shine.
- Chosen on the page of the weapon in the loadout, seen by everybody everywhere. Bots carry plain weapons, so a skin always means that a person has earned it.
- To check then: every skin on every weapon in one picture, `test/solid.mjs`, frame time with twelve different skins.

#### Soldier

- [ ] **Soldier:** helmets, visors, patterns of the armour, poses for the podium, unlocked the same way. Parts are built with `Build` and fitted in `src/avatar/body.js`; the size of head and body for hits stays the same whatever is worn, and no part makes a soldier harder to see or to recognise. None in the blue or red of the sides.
- [ ] **Check:** every part and banner in one picture for Simon, both sides told apart at a distance with everything on, hits the same with and without.

#### Friends

- [ ] **Friends list** as a tab of the account page: name, card, level, and whether somebody is in a room one can join. One click joins, instead of sending a link. The link stays for everybody else.
- [ ] **Adding:** by a short friend code on the account page, or from the lobby and the scoreboard for people one has just played with. The other side has to accept. Removing somebody works at once and for both.
- [ ] **No comparison:** no ranks, no order by level or K/D. Those who are there come first, then by name.
- [ ] **What friends see** comes from one function in the database and is only name, colour, card, level and an open room, nothing else from `profiles`. The code of a room is a way in, so only accepted friends get it, and a switch in the settings turns it off.
- [ ] **Being there** is written when a room opens, fills up or closes, and runs out by itself if a browser just disappears. Not during a fight.

#### Weapon levels

- [ ] **Every weapon has a level of its own,** all 17, RPG-7 and knife included. It comes from the kills with it, a headshot counts more, kills of bots count half like the XP. It is worked out from the table `weapons`, so nothing further is stored, and one curve in the code holds for all of them, with a factor for weapons that kill rarely.
- [ ] **For now only to show off** (Simon). It makes no weapon stronger or different and locks nothing. It ends at 30, quick at first; the highest level has a mark that others notice.
- [ ] **Where it shows:** on the card and the page of the weapon in the loadout with a bar to the next level, beside the podium after a match for the weapons one has used, in the statistics, and on the card in the killcam beside the weapon that did it.
- [ ] **It stays after a prestige.** What is unlocked starts over, what one can do with a weapon does not.

**Later, attachments** (not before Simon asks): the levels of a weapon unlock them. So the curve leaves room for something every few levels. To settle then:

- An attachment makes a weapon different and not stronger: every gain has its price ([CLAUDE.md](CLAUDE.md#what-the-game-is)).
- It changes numbers of the line in `WEAPONS`, the way `traitsOf()` lays perks over `TRAITS`, so that bots, killcam and HUD know it by themselves.
- It is a real part on the model, and hands, sights and reloads have to fit it. That is most of the work.

#### Open questions, to be asked when the part begins

- May one part of one's own choice stay open for good with each prestige? Proposal: yes, it is a choice more and not stronger.
- Do weapon levels stay after a prestige? Proposal: yes.

### Package 6: More content

Wanted by Simon **after package 5, not ordered yet.** More streaks, weapons and what else is below, and each of them gets a good place on the way to level 50.

**What belongs to every new part of the loadout,** in the same commit:

- [ ] Its recipe in the [guide](docs/guide.md#18-recipes), so that model, hand, sound, bots and killcam are complete.
- [ ] A line in `OPENS` by [the order of the levels](docs/guide.md#the-order-of-the-levels): into a level that only gives a banner or a title, where it fits by worth and by turns. A streak bigger than all others takes level 50, and the one that was there moves down.
- [ ] Once they are built: a weapon has [weapon levels](#weapon-levels) and names its [main colour](#ready-for-weapon-skins). Both come from its line, nothing is written by hand.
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

- [ ] **More maps** (20 so far), small to medium, rather medium: more nested, more cover, good level design. By the rules for [joints](docs/guide.md#joints) from the start.
- [ ] **More large maps like Highvale**
- [ ] **More life on the maps:** for example a moving train on Terminal, breaking glass or explosive barrels
- [ ] **Map events:** something happens once per match, for example the power fails on Terminal or the sea gets rough on Ferry
  - For this and "More life on the maps": only what is simple to build, like the moving train. Do not overdo it.

#### Modes

- [ ] **1 against 1 tournament:** everybody in the lobby plays short duels, the others watch, until one is left

## Outside the packages

### Menus and transitions: one clean flow

- [ ] **Everything around the fight runs in one flow.** Simon wants the whole menu experience flawless, so that the game as a whole feels great: transitions that are controlled and better animated everywhere, **above all around the Play of the Game**, consistent from the first page to the next match. It is about interface and menus, not about the fight. The steps are a proposal by Claude:
  - **Look first, then change.** Go through a typical evening once and film it: start of the game, front page, loadout, lobby, cover with the map, countdown, death, killcam, next life, last kill, Final Kill, Play of the Game, podium with awards, XP and vote, next match, and back to the menu. Alone against bots, and in a room as host and as guest. Write down every place where something jumps, flickers, stands still, overlaps, comes too early or too late, or moves differently from the rest, the worst first.
  - **One set of rules for all transitions,** written into the [guide](docs/guide.md#16-interface): few kinds (between pages, into and out of a match, cut to a film), each with its duration, curve, direction and sound in one place in the code. What leaves makes room before the next thing comes, and nothing just appears or disappears.
  - **Play of the Game as the centrepiece:** from the last kill over the bars, the title and the look at the player into the film, and from there to the podium, as one movement in which picture, text, sound and music land together (`src/ui/frame.js`, `src/ui/hud.js`, `src/replay.js`, `src/podium.js`, `src/ui/finish.js`).
  - **Then the rest in the order of a match,** with what is there: `Menu.show()`, `Veil`, `Frame`, `src/ui/shards.js`. No second system beside it.
  - **Quick stays quick:** no transition makes anybody wait longer for the next match, a click counts at once also while something still moves, and what can be skipped stays so.
  - **Check:** the same way through the game filmed again and shown to Simon beside the first film, `test/screens.mjs`, `test/layout.mjs`, `test/finish.mjs`, `test/arrival.mjs`, and `test/stalls.mjs`, because a hitch spoils every transition.
  - Together with the [medals](#medals), or after them, so that nothing is animated twice.

### During the match

- [ ] **Better bots**, for example with character: one camps, one rushes, one keeps throwing grenades
- [ ] **Dynamic music:** when it gets close at the end, the music picks up
  - What there is: `final` plays once when 30 seconds are left, however the score stands, and `point` at match point (`src/main.js`). Open: music that follows how close it is.

### Medals

- [ ] **Overhaul and redesign of the medals.** Simon wants it, how they should look is open. The steps are a proposal by Claude:
  - Ask Simon first what he does not like: the badges, how they come in, the names, or that there are too many. There are 34 in seven families and three tiers (`MEDALS` in `src/game/medals.js`, `FAMILY` in `src/ui/emblems.js`).
  - Then two or three directions as pictures, each with the same few medals of every tier, large and in the small size of the row. Simon picks one before all of them are drawn.
  - Then all medals, and how they come in and leave (`src/ui/medals.js`). Rare ones have to look rarer at a glance, and nothing covers the middle of the screen.
  - The pictures in the HTML of the HUD come from the same `emblems.js`, so they change with it. What stays: medals make no sound, and their points only change if Simon wants it.
  - Check: `test/medals.mjs`, `test/perf.mjs`, a sheet with before and after.
  - The emblems of prestige and the banners (`src/ui/ranks.js`, `src/ui/banners.js`) are drawn in the same style and have to fit afterwards.

### Code and engine

- [ ] **Performance on a real graphics card.** Simon wants the game as fast as it can be. What the tests can measure is done (`USUAL` in `test/perf.mjs`), but they draw in software only. `Pace` in the bug report says whether the processor or the graphics card holds a match up:
  - Simon's computer holds 239 FPS, the limit of the screen, with 2 ms on the processor. What is missing is the line of a friend with a weak laptop. What it names is next. If it is the graphics card, the most is left in plants (Mill) and soldiers up close.
  - **No visible difference:** nothing gets worse without asking Simon. Pictures before and after are looked at side by side (`test/compare.mjs`).
  - One improvement at a time, each with its number before and after. What changes a shader or the way something is drawn is opened once on a real Windows computer before it goes live: `node build.mjs` makes one file that can be sent.

### Later

- [ ] **Relay server for multiplayer:** joining can fail in strict networks, a relay would solve it. Can wait, says Simon. `ICE` in `src/net.js` only has STUN servers so far, a TURN server would be one more entry there.

## Sounds for ChatGPT

Sounds without a good free recording. Each gets a line with purpose, length and finished prompt. Simon makes them, Claude builds them in.

Until they are there, a level-up has the sounds `platein` and `captured`, prestige has `slam` and the music `victory`.

- **Level-up**, 1.2 s: "A heavy steel badge slams into a metal socket, one hard close impact, then a short bright metallic ring that fades out. Dry, realistic recording, no music, no voice, no synthesizer. 1.2 seconds, impact at 0.0 s."
- **Prestige**, 3 s: "A thick metal emblem cracks and bursts into many heavy metal shards that scatter; after one second the shards are pulled back together with a rising metallic rush, and at exactly 1.2 seconds one massive, deep steel impact with a long ring in a large hall. Realistic recording, no music, no voice. 3 seconds."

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
