# Arrow Arena - research notes

Date: 2026-12-25
Tool: Firecrawl (search + scrape)
Goal: learn how existing bow-and-arrow .io games work, so Arrow Arena feels familiar to play. We use the mechanics as ideas only. We did not copy any art, names, code, maps, sounds or text.

## Games we looked at

### 1. Arrow.io (Cheetah Mobile)

- Top-down 3D archer .io game, first made for phones, later a web version.
- Core loop: you are an archer in a closed arena. Shoot other archers to knock them out and get score. Last archer standing wins the match.
- Controls on phone: left joystick moves, right joystick aims, release the stick to shoot. On PC web: WASD to move, mouse button to shoot.
- Progression: kill rabbits first to level up fast, earn upgrade points when you level up, and pick stat upgrades. Low health? Hide in a bush to heal.
- Modes: online match (no respawn), practice vs AI, 5v5 team mode (first to 30 knockouts, 5 second respawn), battle royale ("Grand Escape", gas closes the map), "time limited championship" (most knockouts before the timer runs out), custom rooms, ranked.
- Many heroes with different stats, items, skins, and four arenas.
- Takeaway for us: the charge-aim-release bow feel, bushes as soft cover, short timed rounds, and a clear scoreboard are the heart of the fun. We take the bow feel and timed rounds. We skip heroes, items and leveling in v1.

### 2. Arrow.io on web portals (Titotu, FunnyGames)

- Portal pages repeat the PC controls (WASD + click) and the same loop: hunt animals to level up, spend upgrade points, hide in bushes to restore health.
- Takeaway for us: new players need a very short "what do I do" line on the first screen. Our title screen and HUD stick to one sentence.

### 3. Archers.io (YAD, played on agame.com)

- Top-down 3D archer game built around a "clan": you gather archers and give them orders. Left mouse button held lets you steer the group; archers fire on their own. The clan with the largest flock at the end of the round wins.
- Takeaway for us: the "one player leads a small crowd" idea is fun, but it makes each player control many units. Arrow Arena v1 is one archer per player, with bots filling the arena so a solo player still gets a busy fight.

### 4. Browser .io games in general (Colyseus examples, portal listings)

- No login. Open the page, type a name, press play. The match starts in a second or two.
- One screen of readable arena with cover. Long sight lines punish bad positioning; walls and rocks give you a place to draw your bow in peace.
- Visible, dodgeable projectiles. You can see a slow arrow coming and step aside. This makes aiming and leading a shot a real skill.
- Short rounds with a respawn timer. You are never out of the game for long.
- Live leaderboard, big round timer, and a short scoreboard between rounds.

## What we took into Arrow Arena v1

| Idea from research | How it works in Arrow Arena |
| --- | --- |
| Open page, type name, play | Title screen with a name field, an archer picker and one PLAY button. No account. |
| Aim, hold, release to shoot | Hold the mouse button (or the aim side of the screen) to draw. A ring fills up while you hold. Let go to shoot. Longer draw means a faster, harder-hitting arrow. |
| Visible, dodgeable arrows | Arrows fly at 520-1000 pixels per second and are drawn in the air. You can see them coming and step away. |
| Cover and bushes | The arena has stone blocks, rocks, and bushes. Blocks and rocks stop arrows. Bushes hide nothing but look nice and mark open lanes. |
| Short timed rounds | 2 minute rounds. The scoreboard shows for 8 seconds between rounds, then the next round starts on its own. |
| Respawn | Knock out an archer and you get the point. The knocked-out archer respawns after 3.5 seconds with 1.6 seconds of protection. |
| Busy arena when few humans | Bots fill the room so a single player always has 5 opponents (6 archers in total). With 2 humans there are 4 bots. |
| Live leaderboard and timer | Always on screen, together with your health bar and a minimap. |
| Phone and desktop | Desktop: WASD or arrows to move, mouse to aim, hold and release to shoot. Phone: left thumb stick to move, drag and release on the right side to aim and shoot. |
| Easy to start, hard to master | 100 HP, full draw 34 damage (3 full-draw hits knock out), 0.5 second cooldown, bows only. |

## What we left out of v1

- Heroes with different stats, items, leveling, upgrades, skins shop, ranked mode, team modes, battle royale gas, animals to hunt.
- We also left out arrow drop and wind. Arrows fly straight so the game reads clearly at a glance, even on a small phone screen.
- These are good candidates for v2 (see the roadmap in the README).

## Update (v2): perks

v2 adds the "one small upgrade" idea from the research as six original perks picked on the title screen: Swift (move 15% faster), Quick Draw (draw 20% faster), Long Shot (arrows fly 25% farther), Sturdy (20 extra HP), Second Wind (respawn 40% faster) and Wide Tip (arrows hit more easily). Each perk changes one thing and none changes damage. Bots pick a rotating mix of the same perks, so the room stays fair. A seeded test of 30 mixed-perk rounds checks that no perk pulls ahead: every perk lands between 0.68x and 1.38x of the room average score. Heroes, items, leveling and the rest of the v1 "left out" list stay out for now.

## What we did not copy

- No names, logos, slogans, hero rosters, maps, art, sprites, UI layouts, sounds or code from any game above.
- All art in Arrow Arena is original: 2D characters drawn with canvas shapes, an original island arena, an original sea-and-island title scene. The title scene is bright and cartoony, but it is not a copy of any existing game's art. There are no Nintendo or Wind Waker assets, and no link to them is implied.

## Sources

- titotu.io - Arrow.io play page and description: https://titotu.io/arrow-io
- FunnyGames - Arrow.io page: https://www.funnygames.org/game/arrowio.html
- Namu Wiki - Arrow.io (game modes, controls, progression): https://en.namu.wiki/w/Arrow.io
- agame.com - Archers.io by YAD: https://www.agame.com/game/archersio
- Colyseus docs (room server, state sync, reconnection): https://docs.colyseus.io/

Note: the old arrow.io client itself could not be loaded with the scrape tool (it returned a tunnel error), so the Arrow.io details above come from the wiki, the portal pages and their screenshots. The web version of the game was a phone-first title, so the phone controls are the main reference point.
