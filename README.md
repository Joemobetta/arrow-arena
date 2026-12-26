# Arrow Arena

A bright, cheerful multiplayer bow-and-arrow arena game for the browser. Draw the bow. Aim true. Let it fly!

Open the page, pick a mode, type a name, pick an archer, a weapon, a skill and a perk, and play. There are **four modes** (Story, Online, PvE and Custom), **5 maps**, **44 weapons in 10 classes**, **5 active skills**, **6 perks** and **12 pick-ups** (11 power-up buffs plus health). Bots fill the arena, and they carry their own weapons, skills and perks too. Power-up items and health pick-ups drop on the map when the rules allow. No login, no install.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Joemobetta/arrow-arena)

![Arrow Arena title screen with the weapon picker](docs/screenshots/p1-title.webp)

## Play now

- Permanent public URL: **https://arrow-arena-us34.onrender.com** (hosted on Render, free plan; see ["Deploy on Render"](#deploy-on-render-permanent-public-url) below to change or redeploy it)
- Repo: **https://github.com/Joemobetta/arrow-arena**
- Preview link from the build session (private, opens for the owner): **https://pv-5b4d94f9a464-agent37-b5257302-d834-4741-8ff0-cd41e2004d39.freebuff.site/**
- Fastest way to play anywhere: run it on your own machine with one command (see "Run it locally" below).

### About the live links

The game needs a Node server (for the room server and state sync), so a plain static page cannot host it.

- The preview link above points to the preview server on the build machine. It works while that machine runs and needs the owner to be signed in to Freebuff. It is not permanent.
- Render hosts the same server at a permanent HTTPS address (https://arrow-arena-us34.onrender.com) and supports WebSockets. See "Deploy on Render" for how to redeploy it or make your own copy.
- Or run it on your own machine with one command (see "Run it locally").

## Screenshots from real play

| Two players in one room | Drawing the bow | Perks in the round |
| --- | --- | --- |
| ![Two human players in the same arena](docs/screenshots/play-duo.webp) | ![Full draw with the charge ring](docs/screenshots/play-draw.webp) | ![Perk chip, leaderboard perks and Swift in play](docs/screenshots/play-swift.webp) |

| Perk pick on the title screen | Perk pick on a phone (landscape) | Early round with bots |
| --- | --- | --- |
| ![Six perk cards on the title screen](docs/screenshots/title.webp) | ![Phone layout of the perk picker](docs/screenshots/title-perks-phone.webp) | ![Early round with bots](docs/screenshots/play-1.webp) |

All screenshots come from the running game in a browser.

### Weapons and skills (piece 1)

| Desktop title screen (Launch game, Thrown tab) | Launchers picked on the title screen |
| --- | --- |
| ![Title screen with the weapon picker](docs/screenshots/p1-title.webp) | ![Bazooka and Bubble Shield picked](docs/screenshots/p1-title-weapons.webp) |

| Assault Rifle + Sentry in a round | Katana melee in a round | Phone (portrait) play with touch controls |
| --- | --- | --- |
| ![Assault Rifle and sentry turret](docs/screenshots/p1-play-gun.webp) | ![Katana melee swap](docs/screenshots/p1-play-melee.webp) | ![Phone gameplay with joystick, aim pad and SKILL button](docs/screenshots/p1-play-phone.webp) |

| Phone title screen | Phone weapon picker | Phone in-game HUD with the touch hint |
| --- | --- | --- |
| ![Phone title screen](docs/screenshots/p1-picker-phone-top.webp) | ![Phone weapon picker in portrait](docs/screenshots/p1-picker-phone.webp) | ![Phone HUD with skill button and touch hint](docs/screenshots/p1-play-phone-hint.webp) |

### Maps and power-ups (piece 4)

| Map picker on desktop | Sunny Island | Lagoon Lanes |
| --- | --- | --- |
| ![Custom setup with the six map cards](docs/screenshots/p4-setup-desktop.webp) | ![Sunny Island with the map name on the HUD](docs/screenshots/p4-map-island.webp) | ![Lagoon Lanes with water channels and wooden bridges](docs/screenshots/p4-map-lagoon.webp) |

| Ruined Courtyard | Frostbite Ridge | Tower Spire |
| --- | --- | --- |
| ![Ruined Courtyard with tight stone walls](docs/screenshots/p4-map-ruins.webp) | ![Frostbite Ridge with Pale snow and ice patches](docs/screenshots/p4-map-frost.webp) | ![Tower Spire with the central pit, ramps and tower platform](docs/screenshots/p4-map-spire.webp) |

| Random map picked on the loading line | Power-ups in play | Phone: story with stage 6 next |
| --- | --- | --- |
| ![Loading line showing the random map pick](docs/screenshots/p4-online-random.webp) | ![Toast for a picked power-up and the HUD rules line with the map name](docs/screenshots/p4-pickups-desktop.webp) | ![Phone story list with stages 1 to 5 cleared and stage 6 next](docs/screenshots/p4-phone-story.webp) |

![Phone loading line naming the random map picked by the server](docs/screenshots/p4-phone-random-loading.webp)

## Game modes (piece 2)

After the title logo you pick a mode from four cards. Each card has a one-line description; the grid is 4 across on desktop and 2 x 2 in portrait on a phone. Every mode then opens a setup screen with a **‹ Modes** back button, your name, the mode options and the full weapon / skill / perk pickers.

| Mode | What it is |
| --- | --- |
| **Story** | Play alone through 8 stages in order. Each stage has a name, an intro line and a clear goal. |
| **Online** | The public arena: 2 minute rounds, infinite lives, items and health on, bots fill empty seats, other players can join. |
| **PvE** | Play alone against bots. Pick the bot count (1 to 6) and the difficulty (Easy, Normal or Hard). 2 minute match, infinite lives, items and health on. |
| **Custom** | Play a match with your own rules (below). |

![Mode select on desktop](docs/screenshots/p2-desktop-modes.webp)

### Custom match settings

| Setting | Options | In the match |
| --- | --- | --- |
| **Match time** | Slider from Infinite to 1 hour (whole minutes, 0 to 60). Shown in words, for example "Infinite time" or "45 minutes". | ∞ on the clock for infinite time, otherwise the timer counts down. Time up ends the match: top score wins. |
| **Lives** | Infinite lives, or stock lives from 1 to 10 (shared by you and the bots). Shown as "3 lives" or "∞ lives". | Stock lives show as hearts in the vitals bar. A knockout costs one life; at zero the fighter is out, stays down and spectates ("Out of lives - spectating") until the match ends. With stock lives the match also ends when one fighter is left standing. |
| **Pick-up timer** | Off, Slow, Normal or Fast (piece 4). | Off turns all spawns off (both toggles lock off). Slow x1.6, Normal x1, Fast x0.6 on both timers below. |
| **Power-up items** | On / off toggle. | When on, a random buff orb drops on open ground every 9 s (first at 4 s, up to 3 on the map, each fades after 14 s). 11 buffs plus health = 12 pick-ups (piece 4): Power Up (+35% damage), Rapid Fire (40% shorter cooldown), Swift Feet (+30% speed), Guard Bubble (40 point shield) for 8 s; Shield Charge (instant 55 point bubble, 6 s), Haste Burst (+55% speed, 3.5 s), Vampiric Tip (heal 25% of damage dealt, 10 s), Bouncy Shot (arrows bounce off walls one more time, 10 s), Twin Shot (two arrows per shot, 10 s), Heavy Tip (60% more knockback, 10 s); and the rare Golden Orb (weight 0.14 against 1) that gives one random strong buff for 12 s (for example 70% more damage, or 42% shorter cooldown). |
| **Health pick-ups** | On / off toggle. | When on, a health pack drops every 11 s (first at 5 s): heals 35 HP. It stays on the ground at full HP. |
| **Bots** | Slider from 0 to 6 bots. | Fixed bot count; the server adds exactly that many bots. |
| **Bot difficulty** | Easy, Normal or Hard. | Hard bots aim tighter, think faster and dry-fire less; Easy bots are loose. |

Pick-ups are drawn on the map with a coloured orb, a matching icon and a label (POWER UP, RAPID FIRE, SWIFT FEET, GUARD BUBBLE, SHIELD CHARGE, HASTE BURST, VAMPIRIC TIP, BOUNCY SHOT, TWIN SHOT, HEAVY TIP, GOLDEN ORB, HEALTH), they pulse, sparkle and play a spawn ding when they drop and a pickup sound when collected, with a short toast that names the buff (a Golden Orb toast also names the strong buff it gave). Buffs refresh their timer instead of stacking. With a toggle off (or the timer set to Off), nothing of that kind ever drops. The live rules line under the HUD clock shows every rule in words plus the map name (for example "Infinite time · 3 lives · items on · health off · spawns fast · 2 bots · Hard bots · Frostbite Ridge"). The **Map** picker on the setup screen shows simple cards with a drawn thumbnail, name and one-line description (Random plus the five maps; Story adds "Stage map"). Online picks a random map unless the first player picks one, and the loading line says which map was picked ("Map: Lagoon Lanes · starting…").

![Custom match setup on desktop](docs/screenshots/p2-desktop-custom-setup.webp)

![Custom match with infinite time, stock lives and pick-ups on the map](docs/screenshots/p2-desktop-custom-out.webp)

### Story mode

Eight stages in order, each one fight against bots. Stages 1 to 5 are the original run; stages 6 to 8 add one stage on each new map:

| # | Stage | Map | Goal | Time | Lives | Bots |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Sunny Shore | Sunny Island | Knock out 3 scouts | 90 s | 3 | 3 Easy (pistol, sword, bow) |
| 2 | Bouncy Meadow | Sunny Island | Survive 45 seconds without going down | 45 s | 1 | 3 Normal (boomerang, bouncy ball, chakram) |
| 3 | Blast Yard | Ruined Courtyard | Knock out 5 rivals | 100 s | 3 | 4 Normal (launchers and bombs) |
| 4 | Storm Tower | Tower Spire | Survive 60 seconds against hard bots | 60 s | 2 | 3 Hard (elemental weapons) |
| 5 | Crown of Crag | Sunny Island | Knock out Captain Crag, the boss | 120 s | 3 | 2 Hard side bots + the boss |
| 6 | Tidepool Trial | Lagoon Lanes | Knock out 5 raiders | 100 s | 3 | 4 Normal (spear, boomerang, crossbow, twin pistols) |
| 7 | Frostbite Ridge | Frostbite Ridge | Survive 60 seconds on the ice | 60 s | 2 | 3 Hard (frost wand, frost orb, crossbow, battleaxe) |
| 8 | Baron Bumbershoot | Tower Spire | Knock out Baron Bumbershoot, the boss | 150 s | 3 | 2 Hard side bots + the boss |

- **Captain Crag** (stage 5) is a boss bot with **300 HP**, a bazooka, one life and a gold crown; his HP bar is drawn above him. When he is down the stage is cleared.
- **Baron Bumbershoot** (stage 8) is the goofy final boss: **450 HP** (1.5x the normal boss), a bouncy ball, one life, and a special move. Every 6 s he fires **Bounce Barrage**: a ring of 10 bouncing balls, with a red toast and a boom. Knock him out to clear the stage and the run.
- Stage cards show the stage number, name, goal, the stage map and a tag (NEXT, LOCKED, CLEARED). A finished stage stays finished: cleared stage ids are stored in the browser (`localStorage`, key `arrow-arena-save`) and the Story card shows "N / 8 stages cleared". Only the next stage is open; a cleared stage can be replayed.
- **Old saves keep working:** a save that cleared stages 1 to 5 (ids `shore`, `meadow`, `yard`, `tower`, `crag`) keeps them all and shows stage 6 as NEXT. The Story setup also has a Map picker: "Stage map" (default, each stage's own map), Random, or any of the five maps.

| Story on a phone: stage 6 next | Phone map picker | Stage 6 on Lagoon Lanes |
| --- | --- | --- |
| ![Phone story list with stages 1 to 5 cleared](docs/screenshots/p4-phone-story.webp) | ![Phone map picker in two columns](docs/screenshots/p4-phone-mappicker.webp) | ![Stage 6 running on Lagoon Lanes on a phone](docs/screenshots/p4-phone-stage6.webp) |
- The win and lose screens show the stage name, the reason, the ranking and the buttons: **NEXT STAGE** and **REPLAY** after a win, **RETRY** after a loss, plus **MENU**. Custom and PvE matches end on a **You win! / Match over** screen with **PLAY AGAIN** and **MENU**.

![Story stage list on desktop](docs/screenshots/p2-desktop-story-setup.webp)

![Stage cleared screen](docs/screenshots/p2-desktop-story-cleared.webp)

### PvE setup

![PvE setup with bot count and difficulty](docs/screenshots/p2-desktop-pve-setup.webp)

### Phone (390 x 844 portrait, touch controls)

| Mode select | Custom setup | Story stages | In a custom match |
| --- | --- | --- | --- |
| ![Mode cards on a phone](docs/screenshots/p2-phone-modes.webp) | ![Custom settings on a phone](docs/screenshots/p2-phone-custom-setup.webp) | ![Story stage list on a phone](docs/screenshots/p2-phone-story.webp) | ![Phone HUD with rules line, lives hearts and raised SKILL button](docs/screenshots/p2-phone-custom-play.webp) |

### Who sets the rules

The server sets the rules for every room from the room type and the options of the client that created it (`rulesForRoom` in `server/rooms/ArenaRoom.ts`):

- `arena` is the shared Online room (`joinOrCreate`). Its rules are always the online rules.
- `story`, `pve` and `custom` are fresh rooms made per match (`create`), with one player for story and PvE and up to 8 in custom.
- Client input is cleaned on the server (`sanitizeCustom`, `sanitizePve`, `stageIndex`): timers, lives and bot counts are clamped to their ranges, unknown difficulties fall back to Normal, and bad stage ids fall back to stage 1.
- A client that joins a custom room that is already running cannot change its rules: join options are only read when the room is created, and there is no rule-change message. Story and PvE rooms refuse a second player.
- Every rule (timer, lives, spawns, bots, difficulty, story goal, boss weapon, stage name) lives in the shared `MatchRules` object inside `ArenaSim`, so the simulation, the synced room state (`mode`, `rulesText`, `timerInfinite`, `stageName`, `goalText`, `pickups`), the HUD and the tests all read the same source.

## Progression: XP, levels, skill tree and save (piece 3)

Every fighter earns XP in every mode that has bots or real players. XP is awarded on the server, inside the match result itself (`endRound` and `finishMatch` in `src/shared/sim.ts`), and rides on the player's row of the result payload (`xp`); bot rows are always 0. The client never asks for XP or levels.

| You earn XP for | XP |
| --- | --- |
| Each knockout (Online round, or a finished Story, PvE or Custom match) | 10 |
| Finishing an Online round | 20, plus 10 for topping the board |
| Finishing a Story, PvE or Custom match | 20 |
| Winning a Story stage | 40 more (on top of the finish award and the knockout XP) |
| Beating the boss stage (Stage 5) | 20 more |

- **20 levels, each one a bit longer.** XP to go from level `L` to `L + 1` is `round(40 * 1.22^(L-1))`: level 2 at 40 XP, level 3 at 49 more, level 4 at 60 more, and so on to 1,435 for level 20 (7,770 XP in total). The curve and the awards live in `src/shared/progress.ts`.
- **Quick at the start.** One Online round with two knockouts (40 XP) reaches level 2, and so do two finished matches with no knockouts. Each level gives **1 skill point** (19 points at level 20).
- **End screens.** The Online round-end card and the Story / PvE / Custom match-end card show a block with `+N XP`, your level, a short XP bar, the XP left for the next level, and on a level up a gold "LEVEL UP! You got N skill points" line. (The `+N XP` already includes the Fast Learner node bonus.)
- **Menu save bar.** A card at the top of the mode select shows level, XP and the short bar, unspent skill points (gold and the Skill tree button glows when you have points), a small stats line (`KO · Wins · Best stage`), the **Skill tree** button and **Reset progress**.

### Skill tree

Four short branches, 14 nodes, 3 to 5 nodes each. A node that "Needs" another node first shows the requirement and stays locked until it is met; some need 2 points in that branch (`Quick Recovery` needs Light Feet 2, `Sturdy Bubble` needs Thick Skin 2). Every card shows the effect numbers, a plain line of what it does, rank pips and `rank / max`.

| Branch | Node | Needs | Max | Effect per rank |
| --- | --- | --- | --- | --- |
| **Offense** | Sharpened Tips | - | 3 | +6% damage (shots and swings) |
| | Quick Hands | Sharpened Tips 1 | 2 | -7% attack cooldown |
| | Steady Draw | Quick Hands 1 | 2 | -12% charge draw time |
| | Heavy Hitter | Steady Draw 1 | 2 | +12% melee and explosion damage |
| **Mobility** | Light Feet | - | 3 | +5% move speed |
| | Swift Dash | Light Feet 1 | 2 | -12% Dash cooldown (other skills unchanged) |
| | Quick Recovery | Light Feet 2 | 2 | -12% respawn time |
| | Ready Guard | Quick Recovery 1 | 2 | +0.4 s spawn protection |
| **Survivability** | Thick Skin | - | 3 | +8 max HP |
| | Better Mend | Thick Skin 1 | 2 | +15% Mend healing |
| | Sturdy Bubble | Thick Skin 2 | 2 | +12% Bubble Shield points |
| **Utility** | Strong Pick-ups | - | 2 | +10% pick-up strength (power, rapid, swift, Guard Bubble shield, health packs) |
| | Long Buffs | Strong Pick-ups 1 | 2 | +15% buff time (including the Guard Bubble) |
| | Fast Learner | Strong Pick-ups 1 | 2 | +10% XP gain |

- **Real match numbers on the server.** The spent nodes are sent with the join request in every mode (`JoinExtra.nodes` -> `JoinOptions.nodes`). `ArenaRoom.onJoin` cleans them with `sanitizeNodes` (ranks clamped to each node maximum, unmet requirements dropped, unknown nodes dropped, at most 19 points) and gives them to the fighter once, at join. `ArenaSim` turns them into `SkillBonuses` (`skillBonusesFor`) and reads those numbers in movement, weapon cooldown and draw time, shot / swing / blast damage, Dash cooldown, respawn time, spawn protection, max HP, Mend, Bubble Shield, pick-ups and buff timers.
- **Bots keep their baseline.** Bots never get nodes: their `nodes` are `{}` and their `bonus` equals `EMPTY_BONUS`. The balance runner and the 78 existing tests run with no nodes, so nothing about the default simulation changed.
- **Perks stay separate.** The 6 perks work exactly as before; a perk and the skill tree both apply (for example Swift + Light Feet stack speed).
- **No mid-match changes.** There is no message that sets nodes, points, levels or XP. The server cleans the join options once; a client that sends an unknown message type (such as `nodes` or `xp`) is disconnected by Colyseus and no fighter number changes. XP is only ever computed by the server from the result rows.
- **Skill tree UI.** Open it with **Skill tree** on the menu: header with level, XP bar and points to spend, four coloured branch blocks with large tap targets (about 287 x 67 px on a 390 px phone), locked / "Tap to add +1" / "Maxed" / "No points left" states, and **Reset points** (two taps: "Tap again to refund", disarms after 3.5 s). Back with **‹ Menu**.

### Save and continue

- One `localStorage` record, key `arrow-arena-save`, holds `{ v, xp, level, points, nodes, unlockedPerks, storyCleared, stats: { knockouts, wins, matches, bestStage } }`. It is written on every change (XP award, node spent, points or progress reset) and survives a reload and a browser restart. It is read and cleaned on load (`sanitizeProgress`): level and points are always recomputed from XP and spent nodes, so an edited save cannot hold free points or a level it did not earn.
- A piece 2 story save (`arrow-arena-story`) is migrated once into the new record; a broken save starts fresh.
- **Reset progress** sits on the menu save bar behind a two-tap confirm ("Tap again to reset ALL", disarms after 3.5 s) and wipes XP, level, points, nodes, story progress and stats back to a new player.
- `Wins` counts Online rounds won (top score) plus Story, PvE and Custom match wins; `Best stage` is the highest cleared story stage number.

![Menu with the save bar on desktop](docs/screenshots/p3-menu.webp)
![Skill tree on desktop](docs/screenshots/p3-tree-desktop.webp)

| ![XP and level on the match end card](docs/screenshots/p3-levelup.webp) | ![Thick Skin 1 raises max HP to 108 in a real match](docs/screenshots/p3-match-hp.webp) |
| --- | --- |

### Phone (390 x 844 portrait, touch controls)

| ![Save bar on a phone](docs/screenshots/p3-phone-menu.webp) | ![Skill tree top on a phone](docs/screenshots/p3-phone-tree.webp) | ![Skill tree lower branches on a phone](docs/screenshots/p3-phone-tree-lower.webp) | ![Match on a phone with the MEND skill cooling down](docs/screenshots/p3-phone-match-skill.webp) |
| --- | --- | --- | --- |

## Loadout: weapon, skill and perk

Before you press PLAY, pick a **weapon**, a **skill** and a **perk**. The title screen has three pickers with cards that show real stats and plain words:

- **Weapon:** ten class tabs (Bows 5, Melee 8, Pistols 3, Rifles 3, SMGs 2, Shotguns 3, Snipers 3, Launchers 5, Elemental 5, Thrown 7). Each card shows the name, damage, attack rate, range word, tags for its mechanics, a short blurb and a small drawn icon.
- **Skill:** five cards, each with what it does and its cooldown.
- **Perk:** six cards, each with one small edge for the round.

Your picks are saved in the browser (`localStorage`) and sent with the join request. The server cleans bad values (by key or index) and falls back to the Recruit Bow, Dash and Swift.

### The 44 weapons

Every weapon is a data row in `src/shared/weapons.ts`. Each class plays in its own way, and no two weapons share the same set of mechanics.

| Class | Weapons | Real mechanics that set them apart |
| --- | --- | --- |
| **Bows** (5) | Recruit Bow, Longbow, Twin Bow, Crossbow, Repeating Crossbow | Hold to draw and release (Recruit, Longbow, Twin), or instant bolts (Crossbow, Repeater). Pierce 1, two-arrow fan, rapid small bolts, long range. |
| **Melee** (8) | Wooden Sword, Broadsword, Twin Daggers, Spear, Battle Axe, War Hammer, Katana, Scythe | Swing arcs with reach and no projectile. Wide arc that knocks back, very fast stabs with lifesteal, narrow thrust that hits every foe in line, heavy slam that stuns and throws, huge scythe sweep that drains life from all it hits. |
| **Pistols** (3) | Pea Pistol, Twin Pistols, Hand Cannon | Quick single shots with light spread, two bullets in a fan per shot, slow heavy shot with knockback. |
| **Rifles** (3) | Assault Rifle, Burst Carbine, Battle Rifle | Steady stream of bullets, a tight 3-bullet burst, slower strong shots that pierce one foe. |
| **SMGs** (2) | Bee SMG, Pop SMG | Very fast tiny bullets at close range. One has loose spread; the other heals a sliver on hit. |
| **Shotguns** (3) | Scatter Shotgun, Double Barrel, Dragon Breath | 6 or 9 pellets in a wide cone with knockback, or a short burning cone that sets foes on fire. |
| **Snipers** (3) | Hunting Rifle, Railgun, Bubble Sniper | Very fast long shots. One pierces 1, one pierces every foe in line, one freezes and slows the foe. |
| **Launchers** (5) | Bazooka, Grenade Launcher, Cluster Launcher, Sticky Bomber, Mortar | Rockets that burst on impact, lobbed grenades that bounce then burst, a shell that splits into 4 bomblets, a sticky bomb on a fuse, a high mortar lob with a big blast. All have splash radius and a capped self-damage share. |
| **Elemental** (5) | Flamethrower, Frost Wand, Frost Orb, Lightning Rod, Storm Staff | Flame stream that burns over time, frost shots that slow, a slow orb that bursts and freezes all it splashes, lightning that jumps to 2 more foes, a storm orb that chains to 3 and stuns. |
| **Thrown** (7) | Throwing Knives, Boomerang, Chakram, Bouncy Ball, Throwing Axe, Spike Bomb, Storm Shuriken | Fast piercing knives, a boomerang that hits on the way out and back, a chakram that pierces and bounces, a ball that bounces off walls 4 times, a heavy axe with knockback, a lobbed bomb on a fuse, a 3-blade fan. |

Mechanics used across the table (all in `WeaponDef`): flight speed, attack rate, cooldown, range, charge time, melee arc and reach, pellets and spread, pierce, wall bounce, explosion radius, splash damage, capped self-damage, lob gravity, fuse time, sticky, cluster children, chain count and jump range, burn damage over time, freeze (slow), stun, knockback, lifesteal and return to owner. Charge bows hold to draw and release to shoot; guns, melee, launchers, thrown weapons and the flame stream fire or swing while the button is held, as soon as the cooldown is ready.

### Skills

One active skill per player, on its own button with a cooldown. Dash, Bubble Shield and Reflect are the defensive picks (dodge with a moment of protection, soak damage, or send shots back).

| Skill | Cooldown | What it does |
| --- | --- | --- |
| **Dash** | 4.5 s | Dart forward at 950 units/s. You cannot be hurt for 0.28 s. |
| **Bubble Shield** | 12 s | A bubble soaks 60 damage for 4 s. |
| **Reflect** | 14 s | For 1.5 s, shots that hit you fly back at the shooter at 1.25x damage. |
| **Mend** | 15 s | Heal 45 HP right away. |
| **Sentry** | 16 s | Drop a small sentry turret for 6 s (9 damage per shot, 460 ms between shots, 540 range). |

The skill button sits at the bottom centre on desktop (key `Q`, `E`, `Space` or right click also work) and above the aim pad on touch screens (tap `SKILL`). It shows the cooldown count while it recharges. The server triggers the skill when the input counter changes, so a client cannot spam it.

### Perks

Every archer in the room has one perk: you, other humans, and the bots. Each perk changes one thing by a modest amount and leaves everything else alone.

| Perk | What it does | How it changes the round |
| --- | --- | --- |
| **Swift** | Move 15% faster. | You reach cover first and dodge arrows more easily. |
| **Quick Draw** | Draw the bow 20% faster. | A full draw takes 0.68 s instead of 0.85 s. You get your strong shot out sooner. |
| **Long Shot** | Shots fly 25% farther. | A full-draw arrow reaches 1875 units instead of 1500. Longer lanes open up. |
| **Sturdy** | Start with 20 extra HP. | 120 HP. Three full-draw hits (114 damage) knock out a base archer, but not you; you need four. |
| **Second Wind** | Respawn 40% faster. | You are back in the fight after 2.1 s instead of 3.5 s. |
| **Wide Tip** | Shots are easier to hit with. | Your shots hit an archer 46 units from the shot's line instead of 38. Near misses become hits. |

Where you see the perk:

- **Title screen:** six cards below the weapon and skill pickers, each with the perk name and one short line. Your pick is saved in the browser.
- **HUD:** your perk and your weapon sit in chips in the top-left corner (under the minimap on touch screens).
- **Leaderboard:** every row shows the player's weapon in colour, so you can see what each archer carries.
- **Round scoreboard:** every row shows the player's weapon and perk.
- **Kill feed:** knockouts show the weapon used, for example "Milo knocked out Buffy".

Bots pick too. Each bot takes the next weapon, skill and perk in rotating lists starting from a random point, so a room always has a mix. Bots use every mechanic: melee bots brawl, gunners keep their distance, lobbers arc their shots, and bots trigger skills (heal when low, shield, reflect, dash, sentry).

### Balance

No weapon clearly dominates. Each one is tuned to land near the damage of its class.

- `npm run balance` runs bot rounds across all 44 weapons: mirror rounds (every bot has the same weapon, different perks and skills) give damage, knockouts, shots and hits; class race rounds (bots carry different weapons of the same class in one round) give a real first-place share. It prints a table per class with each weapon's damage as a percent of its class mean and flags anything outside 68% to 140%. `npm run balance -- 4` runs more rounds for a tighter read; `--strict` exits non-zero when a weapon is off target.
- `npm test` includes a balance guard: 2 rounds per weapon must do more than 80 damage and at least 0.2 knockouts per bot-round, and stay within 0.6x to 1.45x of their class mean.
- Last 4-round report: overall mean 606.3 damage per bot-round. Class means: Bows 520.2, Melee 750.4, Pistols 607.6, Rifles 703.8, SMGs 629.8, Shotguns 575.0, Snipers 836.9, Launchers 390.1, Elemental 558.5, Thrown 557.2. Every weapon landed in the 68% to 140% band (lowest: Spike Bomb 70%, Flamethrower 79%; highest: Crossbow 131%, Storm Shuriken 125%).
- Perk balance is checked separately: 30 seeded rounds with one bot per perk in one room. Every perk lands between 0.68x and 1.38x of the room average score.

## Controls

### Desktop

| Action | Control |
| --- | --- |
| Move | `W` `A` `S` `D` or the arrow keys |
| Aim | Move the mouse |
| Attack | Hold the left mouse button. Charge bows hold to draw (a ring fills) and fire on release; guns, melee, launchers and thrown weapons fire or swing while held. |
| Use skill | `Q`, `E`, `Space`, right click, or the round SKILL button |
| Mute / unmute | Speaker button at the top of the screen |

### Phone and tablet

- **Move:** left thumb on the left side of the screen (the joystick appears where you touch).
- **Aim and attack:** put your right thumb on the right side of the screen and drag. For charge bows, let go to shoot; for everything else, keep holding to keep firing or swinging.
- **Skill:** tap the round `SKILL` button just above the aim pad. It shows the cooldown count.
- **Weapon, skill, perk:** tap the class tabs and cards on the title screen before you press PLAY. The tabs scroll sideways; the cards stack in one column in portrait.
- The game switches to touch controls by itself on a touch screen. There is also a "Touch controls" button on the title screen.
- Portrait and landscape both work. In portrait the title screen scrolls; PLAY sits at the top.

## Rules

- Every archer has **100 HP** (120 with Sturdy).
- **Base bow (Recruit Bow):** a full-draw arrow does **38** damage, so three full-draw hits knock out a base archer. Shots fly at **2200 units/s** at full draw (1100 at the smallest draw), about twice the old speed, and reach 1500 units. Spread is tight (0.012 rad).
- **Generous hit detection:** a shot hits an archer 38 units from the shot's line (20 player radius + 6 shot radius + 12 bonus), 46 with Wide Tip. Shots are simulated on the server, so a hit that lands on your screen lands on the server too.
- A round lasts **2 minutes** in Online and PvE. In Custom the length is set by the match time slider (Infinite to 1 hour); in Story each stage has its own time. In Online, most knockouts wins the round, then 8 seconds of scoreboard and a new round starts. In PvE and Custom the match ends once and shows the result.
- **Knockout:** with infinite lives you go down and respawn after 3.5 seconds (2.1 with Second Wind) with 1.6 seconds of protection. With stock lives each knockout costs one life, and a fighter at zero lives is out for the rest of the match.
- **Pick-ups:** 12 pick-ups: 11 power-up buffs (Power Up, Rapid Fire, Swift Feet, Guard Bubble, Shield Charge, Haste Burst, Vampiric Tip, Bouncy Shot, Twin Shot, Heavy Tip and the rare Golden Orb, which gives a random strong buff) and health packs (35 HP) drop at random open spots on a timer when the rules allow. Each buff is timed and refreshes instead of stacking.
- **Maps:** five maps (Sunny Island, Lagoon Lanes, Ruined Courtyard, Frostbite Ridge, Tower Spire). The server owns the collisions: walls and rocks stop players and shots; water and pits stop walking only; ice patches make players slide; bridges and ramps are free ground.
- **No attacking while knocked out.** Each weapon has its own cooldown; drawing a charge bow slows you down.
- Walls and rocks stop shots (some bounce off walls). Bushes are soft cover and just for show.
- Explosions hurt the shooter too, up to a capped share of the splash damage.
- Burn damage over time is credited to the player who set it. Freeze slows the target; stun stops movement and attacks.
- Cover is stone blocks, rocks and bushes on one island arena.
- Bots fill the room: with one human there are 5 bots, with two humans there are 4 bots. Up to 8 humans can share a room.

## Run it locally

Needs Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open **http://localhost:5173**. The dev command starts two things at once:
- the game server (Colyseus) on port 2567, and
- the Vite web dev server on port 5173, which passes `/matchmake`, `/rooms`, `/health` and the WebSocket to the game server.

Want to try the game with a friend on your network? Open `http://<your-lan-ip>:5173` on the other device.

### Production-style run (one server, one port)

```bash
npm run build
npm start            # serves the built game and the WebSocket on http://localhost:3000
PORT=8080 npm start  # or pick another port
```

`npm start` serves the built `dist/` folder and the Colyseus room server from the same Express app. `GET /health` returns `{"ok":true,"service":"arrow-arena",...}` for uptime checks.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Game server + Vite dev server with hot reload |
| `npm run build` | Builds the browser client into `dist/` |
| `npm start` | Runs the production server (needs `npm run build` first) |
| `npm test` | Runs the Vitest suite (simulation, weapons, skills, modes and custom rules, story stages, rooms and balance tests) |
| `npm run balance` | Runs the bot balance report across all 44 weapons (`-- 4` for more rounds, `--strict` to fail when off target) |
| `npm run typecheck` | TypeScript check, no emit |

## Deploy on Render (permanent public URL)

Arrow Arena is one Node web service: the same Express app serves the built game and the Colyseus WebSocket on one port. [Render](https://render.com) hosts that with a permanent HTTPS address, supports WebSockets, and deploys again from the dashboard or the API. The repo ships a `render.yaml` blueprint, so the setup is short.

**The live site:** https://arrow-arena-us34.onrender.com. It runs on the Render free plan (region Oregon, runtime Node, service name `arrow-arena`, service ID `srv-dcnfl4avcj2c73dipuo0`, dashboard: https://dashboard.render.com/web/srv-dcnfl4avcj2c73dipuo0). It was made through the Render API from the public repository URL, with these settings:

| Setting | Value |
| --- | --- |
| Build command | `npm install --include=dev && npm run build` |
| Start command | `npm start` |
| Health check path | `/health` |
| Environment variables | `NODE_VERSION=20`, `NODE_ENV=production` |
| Branch | `main` |

A service made from a public repository URL does not auto-deploy from Git pushes (see "Redeploy after a change" below).

### Make your own copy with one click (recommended for a new setup)

1. Open **https://render.com/deploy?repo=https://github.com/Joemobetta/arrow-arena** (or click the "Deploy to Render" button at the top of this README).
2. Sign in to Render. Signing in with GitHub is easiest. If Render asks for access to the `Joemobetta/arrow-arena` repository, allow it.
3. Check the blueprint Render shows you: service `arrow-arena`, branch `main`, plan Free, build command `npm install --include=dev && npm run build`, start command `npm start`, health check `/health`.
4. Click **Apply**. Render clones the repo, builds the client, starts the server (about 1 to 2 minutes).
5. Your URL appears at the top of the service page, like `https://arrow-arena.onrender.com`. Open it, type a name, pick an archer, a weapon, a skill and a perk, press PLAY. Open the same URL on a phone to play with touch controls in the same room.

### Manual setup (same result, by hand)

1. Open **https://dashboard.render.com**, sign in, and click **New +** then **Web Service**.
2. Connect your GitHub account and pick the `Joemobetta/arrow-arena` repository.
3. Fill in these settings:

   | Setting | Value |
   | --- | --- |
   | Language / Runtime | Node |
   | Branch | `main` |
   | Region | any (for example Oregon) |
   | Build Command | `npm install --include=dev && npm run build` |
   | Start Command | `npm start` |
   | Instance Type | Free |
   | Health Check Path (under Advanced) | `/health` |

4. Under **Advanced → Environment Variables**, add `NODE_VERSION` with value `20`. (Render sets `PORT` for you; the server reads `PORT` and `HOST`, and listens on `0.0.0.0`.)
5. Click **Create Web Service** and wait for the first build to finish.

Do not set `NODE_ENV=production` on Render unless you also keep `--include=dev` in the build command: the build needs the dev dependencies (Vite and TypeScript). `render.yaml` already sets both correctly.

### Redeploy after a change

The live service was created through the Render API from the public repository URL (`https://github.com/Joemobetta/arrow-arena`). Render does not auto-deploy services made from a public URL, so a push to GitHub does not deploy by itself. Use one of these:

- **By hand (works now):** Render dashboard → open the `arrow-arena` service → **Manual Deploy** → **Deploy latest commit**. Wait 1 to 2 minutes. The same button on a fresh service made from the one-click blueprint above also works.
- **With the API (works now):** make a key at https://dashboard.render.com/u/settings?add-api-key, then:

  ```bash
  curl -X POST -H "Authorization: Bearer $RENDER_API_KEY" \
    https://api.render.com/v1/services/srv-dcnfl4avcj2c73dipuo0/deploys
  ```

- **Automatic on every push (one-time setup):** automatic deploys need a linked Git provider.
  1. In Render, open Account Settings → Account Security → Git Deployment Credentials → **Add credential** → **GitHub** and allow access to `Joemobetta/arrow-arena`.
  2. Open the `arrow-arena` service → **Settings** → **Build & Deploy**. If Render offers to change the repository, pick `Joemobetta/arrow-arena` from GitHub and set Auto-Deploy to **Yes (On Commit)**.
  3. If Render does not offer that change: click the **Deploy to Render** button at the top of this README. Render makes a new service linked to GitHub with auto-deploy already on. Delete the old service in the dashboard and update the URL at the top of this file.
  4. From then on, every push to `main` builds and deploys by itself.

- **Check it worked:** open `https://<your-service>.onrender.com/health`. It should return `{"ok":true,"service":"arrow-arena",...}` (the JSON has a `time` number). Then open the page and join a round: that proves the WebSocket is up too. After a deploy, the service URL stays the same.

### Free plan notes

- A free Render web service sleeps after about 15 minutes with no visitors. The next visitor waits about 1 minute while Render wakes it. Nothing is lost: rooms live in memory, so a woken server starts a fresh arena.
- The free plan shares CPU. The default room size (6 archers, 5 of them bots for a solo player) runs fine.
- To avoid the sleep, change the instance type to Starter in the Render dashboard, or use the Docker image on another host.

### Other Node hosts (optional)

The repo also has a `Dockerfile` that builds the game and starts the server on `PORT` (default 3000). It runs on any container host that supports WebSockets, such as Fly.io, Railway, Koyeb or a VPS:

```bash
docker build -t arrow-arena .
docker run -p 3000:3000 -e PORT=3000 arrow-arena
```

On any Node host, use the same three things as on Render: build `npm install --include=dev && npm run build`, start `npm start`, and pass a `PORT` environment variable. The client uses its own page address for the WebSocket, so no URL needs to be set in the client. `GET /health` is there for uptime checks.

## Architecture

```
src/shared/      game rules shared by client and server (no Colyseus, no DOM)
  constants.ts   tuning numbers (speeds, damage, timers, sizes)
  weapons.ts     the 44 weapons in 10 classes: stats, mechanics, tags and card labels
  rules.ts       modes, MatchRules, custom/PvE cleaning, bot difficulty, pickup constants, rules text in words
  story.ts       the 5 story stages: names, intros, goals, timers, lives, bot weapons and the boss
  skills.ts      the 5 active skills: blurbs, cooldowns and the numbers they use
  perks.ts       the 6 perks: names, blurbs, colours and the small stat changes they make
  skilltree.ts   the skill tree: 4 branches, 14 nodes, requirements, sanitizeNodes, skillBonusesFor
  progress.ts    XP curve, awards, levels, skill points, the Progress record and its cleaning
  map.ts         arena layout: stone blocks, rocks, bushes, spawn points
  physics.ts     circle vs. walls, raycast, line of sight
  sim.ts         ArenaSim: the authoritative game simulation (humans, bots, shots, melee, explosions, skills, statuses, turrets, pick-ups and buffs, stock lives, story goals, mode end, rounds, scores)
server/
  index.ts       starts the server on PORT (default 2567)
  app.ts         Express app: Colyseus matchmaking (arena, story, pve, custom rooms) + WebSocket + static dist/ + SPA fallback + /health
  rooms/ArenaRoom.ts   Colyseus room: per-room rules (rulesForRoom), join, leave, reconnect, 60 Hz tick, 20 Hz state sync, events
  rooms/ArenaState.ts  synced schema: ArenaState (mode, rulesText, timerInfinite, stageName, goalText, result), PlayerState (weapon, skill, shield, lives, eliminated, boss, buffs), ProjectileState, TurretState, PickupState
src/             browser client (TypeScript + HTML canvas)
  main.ts        mode select, setup step with per-mode options, save bar, skill tree screen, name / archer / weapon / skill / perk pickers, join flow (with nodes), XP award handling, replay
  save.ts        localStorage save (arrow-arena-save), legacy story save migration, reset
  game.ts        game loop, input to server, own-player prediction, smoothing, HUD, rules line, lives hearts, boss and pick-up drawing, skill button, effects, match end screens
  net.ts         thin Colyseus SDK wrapper (join or create per mode, reconnection, events: pickups, match end)
  input.ts       keyboard, mouse and touch controls (move, attack, skill)
  audio.ts       small WebAudio sound effects made with oscillators (no audio files)
  render/        original canvas art: characters, weapons, projectiles, arena, skins, title scene, particles, minimap
    weapons.ts   drawn weapon shapes, icons, projectiles, swing arcs, explosions, turrets
    pickups.ts   drawn power-up orbs and health packs with labels, pulsing rings and sparkles
  style.css      mode cards, setup options (sliders, segmented buttons, toggles, stage cards), HUD, pick-ups, match end and overlay styles (desktop and phone)
scripts/
  balance.ts     balance runner: bot mirror rounds and class race rounds across all 44 weapons
src/shared/ is imported by both sides; tests/ holds Vitest tests for the simulation, weapons, modes and rooms, progression, skill tree and save, room server and balance
docs/            research notes and screenshots
```

### How it fits together

- **Server is the boss.** The server room runs `ArenaSim` at 60 ticks per second. Clients send only what they intend to do (move direction, aim angle, holding attack, and a skill counter). The server decides where players are, whether a shot, swing or explosion hits, damage, statuses, knockouts, scores, pick-up drops and pick-ups, lives and match end. All projectiles are simulated on the server. A client cannot fake a hit or a score.
- **Rules come from the room.** The room type and the creator's cleaned options set `MatchRules` (mode, timer, lives, spawns, bot count, difficulty, story goal). The same rules drive the simulation, the synced state and the HUD rules line. Joiners can never change them.
- **Match end.** Online rooms keep the repeating rounds (round end, 8 s scoreboard, next round). Story, PvE and custom rooms end once with a `matchEnd` event (outcome, reason, ranking); the client shows the result screen with Retry, Next (story) or Play Again and Menu.
- **Weapons, skills and perks are server-side rules.** The client sends the weapon, skill and perk (index or key) with the join request. The server cleans the values, stores them on the player, and applies them inside the shared simulation: weapon stats and mechanics, skill cooldown and effect, perk bonuses. The client's own-player prediction uses the same shared speed helper, so movement still feels instant.
- **Skill input.** The client counts skill presses (`skillSeq`). The server triggers the skill only when that counter changes, and only when the cooldown is ready.
- **State sync.** Every 50 ms the room copies the sim state into a Colyseus schema (`ArenaState`): players (with weapon, skill, shield and status fields), projectiles, turrets, health, charge, round timer, leaderboard. The client reads `room.state` each frame.
- **Events.** Short-lived things (shot, hit, swing, explosion, chain, reflect, skill, knockout, round end, round start) are sent as Colyseus messages, not state.
- **Own-player prediction.** Your own archer moves at once on your screen using the same shared physics and perk speed, then snaps to the server position when it arrives. Other players and arrows are smoothed with short interpolation.
- **No login.** A name (up to 14 characters), an archer look and a perk are all you send. The server makes a guest player.
- **Dropped tab or lost Wi-Fi.** If the connection drops, a "Reconnecting..." overlay shows and the client tries to come back. The server holds your archer (with its weapon, skill and perk) for 12 seconds. If you are gone longer, your archer leaves and the bots are rebalanced.
- **Shared rules.** Client and server import the same constants, perks, map and physics, so prediction matches the server.

### Two-player check

Two real players in the same room share one arena, one leaderboard and one round timer. When a second human joins, the room removes one bot so the arena stays at 6 archers (2 humans + 4 bots).

## Tests

```bash
npm test
npm run typecheck
```

- `tests/sim.test.ts` (22 tests): shot hits and knockouts, full draw vs. weak draw, cover blocking shots, cooldown, respawn and spawn protection, round timer and round end, ranking, bot fill counts, reconnect grace, bots shooting and moving. Perk tests: perk table sanity, Swift speed, Quick Draw draw speed and full-power shot, Sturdy HP and extra hit, Long Shot range, Second Wind respawn time, Wide Tip hit radius, bots picking a mix of perks, and the 30 round mixed-perk balance test.
- `tests/weapons.test.ts` (19 tests): weapon table rules (44 weapons, 10 classes, unique keys, valid damage and cooldown), every weapon deals damage in a bot round, and one test for each mechanic: pierce, twin fan, wall bounce, lobbed fuse, sticky, cluster children, splash with capped self-damage, chain lightning, burn damage over time, freeze slow, stun, knockback, lifesteal, boomerang return, melee swing arc and reach. Skill tests: dash (speed, i-frames, cooldown), shield soak, reflect sends a shot back, mend heal, sentry turret shoots, cooldown blocks reuse. Bot loadout test: bots get a rotating mix of weapons, skills and perks and trigger skills.
- `tests/room.test.ts` (8 tests): real Colyseus clients joining an `ArenaRoom`: solo player gets 5 bots, a second human gets 4 bots, movement commands move the player on the server, a full-draw release fires a shot and the hit/score flow works, a client that leaves is replaced by a bot, the room keeps the weapon, skill and perk a player picked, cleans bad values, and gives bots a mix. New: a client with a gun fires while holding attack, and a skill press triggers on the server and starts the cooldown.
- `tests/modes.test.ts` (23 tests): custom settings cleaning and clamping, timer words and rules text, custom timer end (win, lose, infinite never ends, online still repeats rounds), stock lives (lose one life and respawn, out at zero and spectate, match ends with one fighter left, killing the last bot wins), spawns off (no pick-ups for 40 s), items on a timer with open spots and a cap of 3, health on a timer only when on, each buff (power, rapid, swift, guard) with its numbers, health heal of 35 and skip at full HP, pick-up expiry, fixed bot count vs. auto-fill, difficulty table and Hard bots out-hitting Easy bots, PvE timer win/lose, and the story flow: eight stages, knockout win and time loss, survive win and loss, boss HP/one life/boss win, side bots, no respawn for the boss and a boss-stage time loss.
- `tests/maps.test.ts` (21 tests, piece 4): five maps with names, blurbs, ten spawn points and valid collision data; each new map's identity (water and bridges, dense ruined walls, ice patches, four pits and ramps); every spawn point can walk to every other on every map; the server simulation loads each map's walls, rocks and spawns and water/pits block walking while shots fly over water and a shot crosses the Lagoon channel; a short-range Broadsword bot reaches and damages a Peashooter bot on every map (45 s); at least ten pick-ups with unique names and colours, every buff can drop and the Golden Orb is rare; spawn timer off/slow/normal/fast timing for items and health plus the next-item interval; cleaning of timer and map settings (off locks both toggles, old settings without a map stay on the island, defaults are random, random resolves with the rng); each new buff with its numbers (Shield Charge 55, Haste x1.55, Vampiric Tip 25%, Heavy Tip x1.6, Twin Shot two arrows fanned by 0.14 rad then back to one, Bouncy Shot bounces off the island wall, Golden Orb picks a strong buff and reports it, strong Power Up does 13 x 1.7); buffs refresh instead of stacking; the 8-stage list, maps and goals; the old save with stages 1 to 5 cleared keeps them and sees stage 6 next; story map override (stage, map id, random, junk); Baron Bumbershoot at 450 HP with a 10-ball bounce barrage around 3.5 s; knocking him out wins stage 8 by `boss`.
- `tests/rooms-modes.test.ts` (7 tests): real Colyseus rooms for each mode: a custom room with infinite time, stock lives, fixed bots and items on drops an item and never health; a joiner with different settings cannot change the rules; a custom room with both spawn toggles off and a 1 minute timer drops nothing for 5.6 s; a PvE room uses the picked bot count and difficulty, spawns on, refuses a second player and clamps 99 bots to 6; story rooms give stage 2 its survive goal and the last stage a 300 HP Captain Crag with 3 lives for the hero; the online room still uses the online rules. New: skill tree nodes are sent at join, cleaned by the server (Thick Skin 2 gives +16 HP; a joining Thick Skin 9 clamps to 3 and an unmet Quick Hands is dropped), and a client that sends a `nodes` message mid-match is dropped without changing anything. Piece 4: every map loads in a real custom room with its `mapId`, `mapName` in the HUD line, a random room gets a concrete map, story stage 6 runs on Lagoon Lanes and stage 8 spawns the 450 HP Baron Bumbershoot on the Spire.
- `tests/balance.test.ts` (1 test): 2 rounds per weapon across all 44 weapons; every weapon does more than 80 damage and at least 0.2 knockouts per bot-round, and lands within 0.6x to 1.45x of its class damage mean.

- `tests/progress.test.ts` (28 tests): the XP curve (20 levels, 40 XP for level 2, every level longer than the last, top level and XP inside a level), XP awards (two knockouts in a round reach level 2, every mode pays for a finish, a story win pays 40 more, the boss 20 more), one skill point per level and 19 at level 20, the skill tree definition rules (4 branches, 3 to 5 nodes, 14 nodes, prerequisites point backwards in the same branch, requirements of 1 and 2 points), `sanitizeNodes` (clamping, prerequisites, unknown nodes, the 19 point cap, a list of ids) and `canBuyNode`, Fast Learner's XP multiplier, `resetSpentNodes`, cleaning a tampered save, stats and story stages, the save round trip in `localStorage` (save, reload, keep level, points and nodes, reset points, reset progress, legacy story migration, broken save), one node per branch changing the right simulation number (Sharpened Tips 13 -> 14.56 damage, Quick Hands 230 -> 197.8 ms cooldown, Steady Draw full draw in 700 ms instead of 850, Heavy Hitter melee 9 -> 9 * 1.06 * 1.24 and more blast damage, Light Feet +10% distance, Swift Dash 4500 -> 3420 ms while Bubble Shield stays 12000, Quick Recovery respawn 3500 -> 2660 ms, Ready Guard 1600 -> 2400 ms protection, Thick Skin +16 max HP and health pack cap, Better Mend 45 -> 58.5 HP, Sturdy Bubble 60 -> 74.4, Strong Pick-ups power 13 -> 18.46 damage / heal 35 -> 42 / Guard Bubble 40 -> 48, Long Buffs +30% buff time, Fast Learner XP 20 -> 24), bots keeping their baseline (`EMPTY_BONUS`, no nodes, perk HP), a levelled human (Sharpened Tips 3 + Thick Skin 3: 124 HP, +18% damage) fighting a level 1 Easy bot (its perk HP, no bonus; first hit 15.34 vs 13) and knocking it out first, and XP on the human result rows for an Online round end and a finished Custom match.

Last run on the build machine: 8 test files, 129 tests passed, `npm run typecheck` passed, and `npm run build` passed. `npm run balance -- 4` also passed: all 44 weapons in the 68% to 140% band (the default simulation used for balance is unchanged: no spawns, Normal bots, 2 minute rounds, Sunny Island map).

### What was checked in a real browser

- **Title screen (desktop, 1280 x 900):** loads with the archer picker, ten weapon class tabs (Bows 5, Melee 8, Pistols 3, Rifles 3, SMGs 2, Shotguns 3, Snipers 3, Launchers 5, Elemental 5, Thrown 7), weapon cards with icon, damage, rate, range word, tags and blurb, five skill cards and six perk cards.
- **Pickers:** clicking the Launchers tab showed 5 cards (Bazooka, Grenade Launcher, Cluster Launcher, Sticky Bomber, Mortar). Picking Bazooka and Bubble Shield highlighted both and sent them to the server (round HUD showed "Bazooka - Hold to fire - splash" and the skill button said Shield).
- **Round with several weapons:** joined 1 human + 5 bots. Bots carried Repeating Crossbow, Wooden Sword, Spear, Broadsword and Twin Daggers in the same round. As Bazooka, a held touch drag fired rockets with explosion and hit events. In a desktop round as Assault Rifle, holding the mouse fired 20 bullets in about a second and `Q` dropped a Sentry turret (visible in the screenshot). In a desktop round as Katana, holding the mouse swung 4 times in 1.4 s with the swing arc drawn. No console errors.
- **Phone size (390 x 844 portrait, touch mode on):** no sideways page scroll on the title screen or in a round; weapon cards stack in one column, class tabs scroll sideways, PLAY sits at the top; in a round the minimap, leaderboard, weapon and perk chips, health, joystick, aim pad and SKILL button all sit inside the screen. The touch hint wraps and stays clear of the HUD.
- **Touch input:** a synthetic touch drag on the right side set the aim angle and fired the weapon while held; tapping the SKILL button popped a 60 HP Bubble Shield and started the 12 s cooldown.
- Earlier checks still pass: PLAY joins 1 human + 5 bots, keyboard movement, mouse aim, bots damaging the player, and two browser tabs in the same room.

### Piece 2 browser checks (modes, custom rules, story, pick-ups)

Checked in the same way, in the running game on this build (local server, Chromium browser):

- **Mode select (desktop 1280 x 800):** four cards with descriptions and a progress pill on Story; cards open each setup screen; the **‹ Modes** back button returns to the cards; no sideways scroll.
- **Custom setup:** the timer slider showed "Infinite time" at 0 and the ends read Infinite / 1 hour; stock lives showed a 1 to 10 slider and "3 lives"; both toggles, bots slider and difficulty buttons worked; the summary line read "Infinite time · 3 lives · items on · health on · 2 bots · Hard bots".
- **Custom match, infinite time + stock lives (2 Hard bots):** HUD showed ∞ on the clock, the rules line `Infinite time · 3 lives · items on · health on · 2 bots · Hard bots`, three hearts and a counting round. A knock-out took a life (hearts 3 to 1) and respawned the fighter; at zero lives the chip switched to OUT, the message "Out of lives - spectating" appeared, and the match kept running with the fighter down. When one bot was left, the **Match over** screen appeared with the ranking and PLAY AGAIN / MENU.
- **Pick-ups:** in a custom match with no bots, orbs and health packs dropped at random open spots about 4 to 5 s in. Walking the fighter onto an orb fired the pickup event, showed the toast ("Power Up! Shots do 35% more damage for 8 s." and "Swift Feet! Move 30% faster for 8 s."), removed the orb and turned on the buff flag on the player. A health pack at full HP stayed on the ground.
- **PvE:** setup showed 2 bots and Easy; the match had 2 Easy bots, a 2:00 clock counting down, no lives chip, an item pickup dropped at 4 s and the SKILL button was present.
- **Story:** stage list showed 5 stages with goals, NEXT / LOCKED tags, the intro and goal line; stage 1 started with "Knock out 3 scouts in 90 seconds · 3 lives", 1:30 on the clock, three hearts and 3 bots. The win result (fed to the client as the server's `matchEnd` payload) showed "Stage cleared!" with NEXT STAGE / REPLAY / MENU and wrote `{"cleared":["shore"]}` to localStorage; NEXT STAGE started Stage 2 (0:45, 1 life, survive goal, 3 bots). Losing stage 2 showed "Try again!" with RETRY / MENU. After a page reload the Story card read "1 / 5 stages cleared", Sunny Shore was CLEARED, Bouncy Meadow was NEXT and open, the rest were LOCKED.
- **Online:** setup note, join gave 1 human + 5 bots, 1:59 clock counting, rules line `2 minutes · ∞ lives · items on · health on · bots fill`, no lives chip, SKILL button present.
- **Phone size (390 x 844 portrait, touch controls on):** mode cards in 2 x 2; custom setup fits the width (no element past the screen edge, sliders 295 px, segmented buttons 145 / 94 px); story stage list fits; in a custom match the rules line wraps in two lines and stays clear of the minimap and leaderboard, the perk and weapon chips sit below it, the touch hint below them, three hearts show in the vitals bar, and the SKILL button was raised so it no longer overlaps the lives chip. PvE and Story also started at this size.
- **Piece 1 regression:** all four mode pickers still show 44 weapons, 5 skills and 6 perks; the SKILL button and the touch hint are unchanged; desktop and phone layouts of the loadout pickers are intact.
- Two layout bugs found and fixed during these checks: the setup panel widened to 700 px on a 390 px phone (the step wrappers now fill the title column), and on touch the SKILL button overlapped the new lives chip (it now sits higher). The desktop key hint also moved above the vitals bar.

### Piece 3 browser checks (progression, skill tree, save)

Checked in the running game on this build (local server, Chromium browser, real server events and real clicks):

- **Earn a level in real matches (desktop 1280 x 800):** Custom with 1 minute, no bots, no spawns and the Quick Draw perk. First real match ended on the clock: the Match over card showed `+20 XP`, `Level 1`, `20 / 40 XP to level 2` and the bar at 50%; the save became `xp: 20`. PLAY AGAIN started a second real match; at the end the card showed `+20 XP`, `Level 2`, `0 / 49 XP to level 3` and "LEVEL UP! You got 1 skill point. Spend it in the Skill tree on the menu." in the gold block; the save became `xp: 40, level: 2, points: 1`.
- **Menu save bar:** after MENU it read `Level 2`, `0 / 49 XP to level 3`, `1 skill point to spend` (gold) and the Skill tree button glowed.
- **Skill tree (desktop):** opened with the header "1 skill point to spend / Level 2", 14 nodes in 4 branches, 63 px rows; locked nodes showed "Needs Sharpened Tips 1" and so on. Tapping Thick Skin spent the point: `1 / 3`, `No points left`, points to spend 0, the survival branch read `1 pt here`, the save held `nodes: { tough: 1 }`. Tapping a locked node (Heavy Hitter) changed nothing.
- **Number changes in a real match:** with Thick Skin 1 and Quick Draw, a new Custom match showed the server-synced HP of **108** (100 + 8) and the HUD HP bar read 108. Before the node it was 100.
- **Reload:** page reload on the menu kept `Level 2`, 40 XP, `nodes: { tough: 1 }`, matches 2 and the stats line; reopening the tree still showed Thick Skin `1 / 3` and `1 pt here`. No sideways scroll.
- **Reset points (two taps):** one tap changed the button to "Tap again to refund" and reset nothing; the second tap refunded to `points: 1, nodes: {}`, the tree showed `0 / 3` and "Tap to add +1", and a reload kept the refund.
- **Reset progress (two taps):** one tap changed the button to "Tap again to reset ALL" and reset nothing; after 4 s it disarmed back to "Reset progress". Two taps reset to `xp: 0, level: 1, points: 0, nodes: {}, stats` all 0; the save bar read `Level 1`, `0 / 40 XP to level 2`, "No skill points to spend", `KO 0 · Wins 0 · Best stage -`; a reload stayed fresh.
- **Phone size (390 x 844, touch controls on):** save bar fits (362 px wide, both buttons 42 px tall, stats wrap to their own line), no horizontal overflow (`scrollWidth` 390); the skill tree is one column with 287 x 67 px node cards, 14 nodes, "Tap to add +1" / "Needs ..." states, and a 46 px full-width Reset points button. Tapping Sharpened Tips took it to `2 / 3` and unlocked Quick Hands. A Custom match on the phone showed the touch stick, HOLD TO ATTACK, the 80 x 80 MEND button, HUD and hint inside the screen; a touch `pointerdown` on MEND started the cooldown (`cooling`, 15 s). Online joined 1 human + 5 bots (2:00, items and health on) with the MEND button and touch controls.
- **Piece 2 regression:** all four mode cards open their setup on the phone (Story, Online, PvE, Custom) with 5 skill cards and 6 perk cards, the save bar stays in sync when switching steps, and the 44 weapons, custom rules, story stages, phone controls and SKILL button work as before.
- Noted while testing: Colyseus disconnects a client that sends a message type the room does not handle (for example `nodes` mid-match) and the room continues unchanged.

### Piece 4 browser checks (maps, map picker, power-ups, 8-stage story)

Checked in the running game on this build (local server, Chromium browser, real server state and real clicks):

- **Map picker (desktop 1280 x 800):** Custom showed six cards (Random plus Sunny Island, Lagoon Lanes, Ruined Courtyard, Frostbite Ridge, Tower Spire) with a drawn thumbnail, name and one-line description; picking a card highlighted it and updated the summary; the six cards share the same picker in Custom, PvE and Story (Story adds "Stage map").
- **Played each map:** a Custom room on each of the five maps started with the right `mapId` / `mapName` in the synced room state, the map name at the end of the HUD rules line and the map name in the round banner, and the arena drawn as that map (water and bridges on Lagoon Lanes, stone walls on Ruined Courtyard, snow and ice on Frostbite Ridge, the pit ring and ramps on Tower Spire). Screenshots of all five are above.
- **Online Random:** with the default picker setting, Online joined and the server rolled Frostbite Ridge; the loading line read "Map: Frostbite Ridge · starting…" and the HUD line ended with "Frostbite Ridge".
- **Pick-up timer:** Custom with Fast and health off read "items on · health off · spawns fast · 1 bot · Normal bots · Sunny Island".
- **Pick-ups in play (desktop, Lagoon Lanes, Custom with fast spawns, health off, 0 to 1 bots):** the test steered the fighter to the nearest orb in the running match. In about 62 s it picked up and showed real toasts for Shield Charge ("An instant 55 point bubble for 6 s."), Guard Bubble and Vampiric Tip, and the Vampiric Tip flag was on the synced player.
- **Phone size (390 x 844, touch controls on):** the map picker is two columns and fits the screen (no sideways scroll; cards 168 px wide). On the same phone layout, a Custom match on Random with fast spawns, health off and no bots showed the summary ending in "Random", the loading line "Map: Sunny Island · starting…" (the map the server rolled) and then the HUD line with "Sunny Island"; steering to orbs in the phone viewport picked up Twin Shot, Bouncy Shot and Shield Charge in 12 s, with the shield bubble drawn around the archer and the three toasts shown.
- **Old save, stage 6 (phone size):** a save with stages 1 to 5 cleared (`shore`, `meadow`, `yard`, `tower`, `crag`, 420 XP) loaded as "5 / 8 stages cleared": stages 1 to 5 CLEARED, stage 6 "Tidepool Trial" NEXT and selected, stages 7 and 8 LOCKED. PLAY started "Stage 6: Tidepool Trial" on Lagoon Lanes (HUD line "Knock out 5 raiders in 100 seconds · 3 lives · Lagoon Lanes") with the loading line "Map: Lagoon Lanes · starting…".
- **Bug found and fixed during these checks:** the title screen used to hide as soon as the room state attached, so the "Map: ... · starting..." line was drawn behind the title and the player never saw it. The title now stays up until the line has shown for 700 ms. The loading line text was also hard to read on the cream panel; it now uses dark text on a yellow pill.
- **Regression:** `npx tsc --noEmit`, `npx vitest run` (8 files, 129 tests, includes the 21 new map / power-up / story tests) and `npx vite build` passed; `npm run balance -- 4` passed; the 44 weapons, 5 skills, 6 perks, save, custom rules and phone controls are unchanged and still work in the same browser run.

### What was not checked in a real browser

- Winning a story stage by actually fighting through it in the browser, and a full PvE or custom match played to the end by hand. Stage wins and losses, boss knockouts, timer ends and stock-lives endings are covered by the simulation and room tests; the browser check fed the client the server's win payload to view the win screen and the save.
- A health pack picked up while hurt in the browser (the heal of 35 HP is covered by the simulation test), and pick-ups in an Online round with other real players.
- Piece 4: the Golden Orb, Heavy Tip, Haste Burst and the strong buff variants were not picked up in the browser (they are covered by the simulation and room tests); Twin Shot, Bouncy Shot and Shield Charge were picked up, and Vampiric Tip, Guard Bubble, Rapid Fire, Swift Feet, Power Up and Shield Charge were seen in play across the checks. Winning stage 6, 7 or 8 by fighting through it in the browser, and the Baron's Bounce Barrage in the browser, were not checked (the tests cover the 450 HP, the barrage and the stage 8 win).
- A physical phone and real finger touches. The phone layouts and touch input were checked with a 390 x 844 viewport and synthetic touch (pointer) events in a desktop browser, not on real hardware.
- Every one of the 44 weapons by hand in the browser. Four weapons were played in the browser (Bazooka, Assault Rifle, Katana and bots with bows/melee); the rest are covered by the automated weapons and balance tests, which run every weapon with bots.
- A clean knockout of another human by the scripted browser test, and real Wi-Fi drops / the reconnect overlay.

## Tuning (in `src/shared/constants.ts` and `src/shared/perks.ts`)

| Setting | Value |
| --- | --- |
| Arena | 1600 x 1200 world units, five maps in `src/shared/maps.ts` (same wall / rock / bush / spawn format plus water, pits, bridges, ramps and ice) |
| Move speed | 235 units/s (62% while drawing a charge bow) |
| Health | 100 HP (120 with Sturdy) |
| Weapons | 44 weapons in 10 classes (stats and mechanics in `src/shared/weapons.ts`) |
| Skills | 5 active skills (in `src/shared/skills.ts`) |
| Base bow damage | 14 at the smallest draw, up to 38 at full draw |
| Full draw time | 0.85 s (0.68 s with Quick Draw) |
| Base bow speed | 1100 to 2200 units/s (other weapons: 760 to 4400 units/s) |
| Base bow range | 800 to 1500 units (x1.25 with Long Shot) |
| Hit radius | 38 units from the shot's line (46 with Wide Tip) |
| Base bow cooldown | 0.46 s |
| Shot stick time in a wall | 3.2 s |
| Splash self-damage | Up to 15% to 40% of the splash damage, depending on the weapon |
| Respawn | 3.5 s (2.1 s with Second Wind), plus 1.6 s protection |
| Round | 2 minutes, then 8 s scoreboard (Online and PvE); Custom 0 to 60 minutes and Story stages 45 s to 120 s |
| Stock lives | Off in Online and PvE; Custom 1 to 10; Story 1 to 3 |
| Pick-ups | Item first at 4 s then every 9 s; health first at 5 s then every 11 s; spawn timer factor Off / Slow x1.6 / Normal x1 / Fast x0.6; fade after 14 s; at most 3 per kind; heal 35 HP; buffs last 8 s (new buffs 3.5 to 10 s, Golden Orb 12 s); Golden Orb weight 0.14 against 1; pickup radius 18 |
| Bot difficulty | Easy / Normal / Hard: aim error x1.8 / x1 / x0.55, think time x1.45 / x1 / x0.65, dry-fire pause x1.5 / x1 / x0.55 (Normal is the balance baseline) |
| Boss | Captain Crag (stage 5): 300 HP (3x), bazooka, 1 life. Baron Bumbershoot (stage 8): 450 HP (1.5x boss HP), bouncy ball, 1 life, Bounce Barrage ring of 10 balls every 6 s |
| Maps | Lagoon Lanes: two water channels crossed by four bridges. Ruined Courtyard: 18 walls. Frostbite Ridge: six ice patches (slide blends over ~280 ms). Tower Spire: four pits (r 82) around a tower platform with a cross of ramps |
| Room size | Up to 8 humans; bots fill to 6 total (at least 4, at most 6 bots) |
| Reconnect window | 12 s |
| XP | 10 per knockout, 20 per finished round or match, +10 for topping an Online round, +40 for a story win, +20 for a boss win |
| Levels | 20; XP to next = round(40 x 1.22^(level-1)); 1 skill point per level (19 total) |
| Skill tree | 4 branches, 14 nodes, max rank 2 or 3; Thick Skin +8 HP, Sharpened Tips +6% damage, Light Feet +5% speed per rank (see the table above) |
| Save | `localStorage` key `arrow-arena-save`; resets need two taps (disarm after 3.5 s) |

## Art and audio

- Every character, weapon, projectile, explosion, turret, tree, block, rock, island, logo, card and sound is original work made for this project. Character poses, held weapons, weapon cards, projectiles, swing arcs, explosions, turrets and the arena are drawn with canvas shapes at runtime; there are no sprite files and no audio files.
- The look is bright and cartoony, with sea blues, grassy greens and sunny yellows, big heads and small bodies: a cheerful Saturday-morning-cartoon island mood.
- It is not based on, or taken from, any Nintendo or Wind Waker asset. No third-party art, fonts, sounds or code are bundled.
- Eight original archer looks: Sunny Scout, Leaf Runner, Coral Dodger, Harbor Hood, Straw Hat Skipper, Plum Pirate, Mint Ranger, Sky Captain.

## Research

We looked at a few existing arrow .io games before building (Arrow.io, Archers.io and browser .io habits in general) and wrote down what makes them fun. Notes and links: [docs/RESEARCH.md](docs/RESEARCH.md). No names, art or code were copied.

## What to add next

1. **Maps and more power-ups (piece 4 of the plan)**: new arenas and more pick-up types. Pieces 1 to 3 already ship the weapons, skills, perks, modes, custom rules, story stages, progression, skill tree and save.
2. **More arenas**: a beach with palm cover, a night harbor with lanterns, a windy cliff with jump pads.
3. **Team mode** (3v3) and first-to-N-knockout matches; custom matches now cover the old "time limited" score-hunt idea.
4. **Ranked or daily leaderboard**: a small server-side board of the best knockout counts per day. No login needed: keep the name on the device.
5. **Better bots**: a few more bot habits (hold a lane, flank, back off when low). Bots already use every weapon type and all five skills, and PvE/custom offer Easy, Normal and Hard.
6. **More perks and weapons** as the roster grows, and a "random loadout" button for quick play.
7. **Phone polish**: a bigger draw ring on small screens and a long-press tooltip on cards.
8. **A real domain**: the game already has a permanent public URL on Render (https://arrow-arena-us34.onrender.com). Next: point your own domain at it, or move to a paid instance so it never sleeps.
9. **Sound options**: separate sliders for music and effects, and one small looping island tune.
10. **Spectator and rematch**: join mid-round right away (already works), and a quick "play again" for the group.

## Credits

- Design, code, art and sound: built for Joseph Goree, Joegetta Mobetta LLC.
- Room server and state sync: [Colyseus](https://colyseus.io/). Web client: [Vite](https://vite.dev/). Tests: [Vitest](https://vitest.dev/).
