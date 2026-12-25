# Arrow Arena

A bright, cheerful multiplayer bow-and-arrow arena game for the browser. Draw the bow. Aim true. Let it fly!

Open the page, type a name, pick an archer and a perk, and play. Bots fill the arena, so you always have someone to fight. Real players join the same room as they arrive. No login, no install.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Joemobetta/arrow-arena)

![Arrow Arena title screen with the perk picker](docs/screenshots/title.webp)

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

## Perks

Before you press PLAY, pick one perk. Every archer in the room has one: you, other humans, and the bots. Each perk changes one thing by a modest amount and leaves everything else alone.

| Perk | What it does | How it changes the round |
| --- | --- | --- |
| **Swift** | Move 15% faster. | You reach cover first and dodge arrows more easily. |
| **Quick Draw** | Draw the bow 20% faster. | A full draw takes 0.68 s instead of 0.85 s. You get your strong shot out sooner. |
| **Long Shot** | Arrows fly 25% farther. | A full-draw arrow reaches 1650 units instead of 1320. Longer lanes open up. |
| **Sturdy** | Start with 20 extra HP. | 120 HP. Three full-draw hits (102 damage) no longer knock you out; you need four. |
| **Second Wind** | Respawn 40% faster. | You are back in the fight after 2.1 s instead of 3.5 s. |
| **Wide Tip** | Arrows are easier to hit with. | Your arrows hit an archer 34 units from the arrow's line instead of 26. Near misses become hits. |

Where you see the perk:

- **Title screen:** six cards next to the archer picker, each with the perk name and one short line. Your pick is saved in the browser.
- **HUD:** your perk name and its short line sit in the top-left corner (under the minimap on touch screens).
- **Leaderboard:** every row shows the player's perk in colour, so you can see what each archer picked.
- **Round scoreboard:** every row shows the player's perk.
- **Kill feed:** knockouts show the shooter's perk, for example "Milo (Swift) knocked out Buffy".

Bots pick perks too. Each bot takes the next perk in a rotating list starting from a random point, so a room with 4 to 6 bots always has a mix of perks and never a room of all Swift.

### Balance

No perk is clearly the best. Each one is a small edge in a different area, and none changes arrow damage.

- `npm test` runs 30 seeded 2 minute rounds with one bot per perk in the same room. It checks that every perk's average score is close to the room average (within 0.55x to 1.6x), that every perk wins at least 2 rounds, and that most rounds end within one knockout of the top score.
- The numbers are tuned from real simulations: over 30 mixed rounds every perk lands between 0.68x and 1.38x of the room average score.

## Controls

### Desktop

| Action | Control |
| --- | --- |
| Move | `W` `A` `S` `D` or the arrow keys |
| Aim | Move the mouse |
| Draw the bow | Hold the left mouse button. A ring fills up while you hold. |
| Shoot | Release the left mouse button. A fuller ring means a faster, stronger arrow. |
| Mute / unmute | Speaker button at the top of the screen |

### Phone and tablet

- **Move:** left thumb on the left side of the screen (the joystick appears where you touch).
- **Aim and shoot:** put your right thumb on the right side of the screen and drag. The bow follows your thumb. Let go to shoot.
- **Perk:** tap a perk card on the title screen before you press PLAY.
- The game switches to touch controls by itself on a touch screen. There is also a "Touch controls" button on the title screen.
- Turn the phone sideways for the best view. The title screen, perk cards and PLAY fit on one screen in landscape.

## Rules

- Every archer has **100 HP** (120 with Sturdy). A full-draw arrow does **34** damage, so three full-draw hits knock out a base archer.
- A round lasts **2 minutes**. Most knockouts wins the round. After 8 seconds of scoreboard, a new round starts on its own.
- **Knockout:** you go down, you respawn after 3.5 seconds (2.1 with Second Wind) with 1.6 seconds of protection.
- **No shooting while knocked out.** The bow needs 0.5 seconds to get ready again after each shot. Drawing the bow slows you down.
- Walls and rocks stop arrows. Arrows that hit a wall stick in it for a moment. Bushes are soft cover and just for show.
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
| `npm test` | Runs the Vitest suite (simulation and room tests) |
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
5. Your URL appears at the top of the service page, like `https://arrow-arena.onrender.com`. Open it, type a name, pick an archer and a perk, press PLAY. Open the same URL on a phone to play with touch controls in the same room.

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
  perks.ts       the 6 perks: names, blurbs, colours and the small stat changes they make
  map.ts         arena layout: stone blocks, rocks, bushes, spawn points
  physics.ts     circle vs. walls, raycast, line of sight
  sim.ts         ArenaSim: the authoritative game simulation (humans, bots, arrows, rounds, scores)
server/
  index.ts       starts the server on PORT (default 2567)
  app.ts         Express app: Colyseus matchmaking + WebSocket + static dist/ + SPA fallback + /health
  rooms/ArenaRoom.ts   Colyseus room: join, leave, reconnect, 60 Hz tick, 20 Hz state sync, events
  rooms/ArenaState.ts  synced schema: ArenaState, PlayerState (with perk), ArrowState
src/             browser client (TypeScript + HTML canvas)
  main.ts        title screen, name / archer / perk pickers, join flow, rejoin screen
  game.ts        game loop, input to server, own-player prediction, smoothing, HUD, effects
  net.ts         thin Colyseus SDK wrapper (join, reconnection, events)
  input.ts       keyboard, mouse and touch controls
  audio.ts       small WebAudio sound effects made with oscillators (no audio files)
  render/        original canvas art: characters, arena, skins, title scene, particles, minimap
  style.css      title, perk cards, HUD and overlay styles (desktop and phone)
tests/           Vitest tests for the simulation and the room server
docs/            research notes and screenshots
```

### How it fits together

- **Server is the boss.** The server room runs `ArenaSim` at 60 ticks per second. Clients send only what they intend to do (move direction, aim angle, charging, releasing). The server decides where players are, whether an arrow hits, damage, knockouts, scores and round changes. A client cannot fake a hit or a score.
- **Perks are server-side rules.** The client sends the perk index with the join request. The server cleans the value (bad input falls back or wraps to a valid perk), stores it on the player, and applies the perk inside the shared simulation: move speed, draw time, max HP, range, respawn time and hit radius. The client's own-player prediction uses the same shared speed helper, so movement still feels instant.
- **State sync.** Every 50 ms the room copies the sim state into a Colyseus schema (`ArenaState`), including each player's perk. The client reads `room.state` each frame: players, arrows, health, charge, round timer, leaderboard.
- **Events.** Short-lived things (a hit, a knockout, round end, round start) are sent as Colyseus messages, not state.
- **Own-player prediction.** Your own archer moves at once on your screen using the same shared physics and perk speed, then snaps to the server position when it arrives. Other players and arrows are smoothed with short interpolation.
- **No login.** A name (up to 14 characters), an archer look and a perk are all you send. The server makes a guest player.
- **Dropped tab or lost Wi-Fi.** If the connection drops, a "Reconnecting..." overlay shows and the client tries to come back. The server holds your archer (and its perk) for 12 seconds. If you are gone longer, your archer leaves and the bots are rebalanced.
- **Shared rules.** Client and server import the same constants, perks, map and physics, so prediction matches the server.

### Two-player check

Two real players in the same room share one arena, one leaderboard and one round timer. When a second human joins, the room removes one bot so the arena stays at 6 archers (2 humans + 4 bots).

## Tests

```bash
npm test
npm run typecheck
```

- `tests/sim.test.ts` (22 tests): arrow hit and knockouts, full draw vs. weak draw, cover blocking arrows, arrows sticking in walls, cooldown, respawn and spawn protection, round timer and round end, ranking, bot fill counts, reconnect grace, bots shooting and moving. Perk tests: perk table sanity, Swift speed, Quick Draw draw speed and full-power shot, Sturdy HP and extra hit, Long Shot range, Second Wind respawn time, Wide Tip hit radius, bots picking a mix of perks, and the 30 round mixed-perk balance test.
- `tests/room.test.ts` (6 tests): real Colyseus clients joining an `ArenaRoom`: solo player gets 5 bots, a second human gets 4 bots, movement commands move the player on the server, a full-draw release fires an arrow and the hit/score flow works, a client that leaves is replaced by a bot, and the room keeps the perk a player picked, cleans bad perk values (wrap or key), and gives bots a mix of perks.

Last run on the build machine: 2 test files, 28 tests passed, and `npm run typecheck` passed.

### What was checked in a real browser

- Title screen loads with the original island scene, name field, archer picker, six perk cards (each with name and short line) and PLAY.
- Picking a perk works: the card highlights, the pick is saved in the browser, and the server gets the selected perk (for example with Sturdy the archer started at 120 HP, and the HUD showed 89 after a 31-damage hit).
- In the round, the HUD shows the perk name and its line ("Sturdy - Start with 20 extra HP."), the leaderboard shows each player's perk in colour, and the bots in the room had five different perks.
- Perk effects show in the round: with Sturdy the archer starts at 120 HP; with Quick Draw the bow reached full charge in about 721 ms in the browser, against 856 ms for a non-draw perk; with Swift the archer moved faster than a base archer.
- Phone-sized layouts: the title screen with the perk picker fits on one screen at 844 x 390 (landscape) and 390 x 844 (portrait), and the HUD perk chip does not overlap the minimap, leaderboard or health bar in either view.
- Earlier checks still pass: PLAY joins 1 human + 5 bots, keyboard movement, mouse aim, hold-to-draw and release, bots damaging the player, and two browser tabs in the same room (`humans: 2`, 4 bots + 2 humans).

### What was not checked in a real browser

- A clean knockout of another player by the scripted browser test. Arrow hits, damage, knockouts and score events are covered by the automated tests. A quick hand check in a live game is the best way to see the hit marker, hit sound and knockout toast (now with the shooter's perk).
- A physical phone. The phone layouts were checked with phone-sized viewports and the touch-controls switch in a desktop browser, not on real hardware. Touch input itself (thumb joystick and drag-to-aim) is the same code as v1.
- Real Wi-Fi drops and the reconnect overlay.

## Tuning (in `src/shared/constants.ts` and `src/shared/perks.ts`)

| Setting | Value |
| --- | --- |
| Arena | 1600 x 1200 world units, one island with blocks, rocks and bushes |
| Move speed | 235 units/s (62% while drawing the bow) |
| Health | 100 HP (120 with Sturdy) |
| Arrow damage | 12 at the smallest draw, up to 34 at full draw |
| Full draw time | 0.85 s (0.68 s with Quick Draw) |
| Arrow speed | 520 to 1000 units/s |
| Arrow range | 620 to 1320 units (x1.25 with Long Shot) |
| Hit radius | 26 units from the arrow's line (34 with Wide Tip) |
| Bow cooldown | 0.5 s |
| Arrow stick time in a wall | 3.2 s |
| Respawn | 3.5 s (2.1 s with Second Wind), plus 1.6 s protection |
| Round | 2 minutes, then 8 s scoreboard |
| Room size | Up to 8 humans; bots fill to 6 total (at least 4, at most 6 bots) |
| Reconnect window | 12 s |

## Art and audio

- Every character, arrow, tree, block, rock, island, logo, perk card and sound is original work made for this project. Character poses and the arena are drawn with canvas shapes at runtime; there are no sprite files and no audio files.
- The look is bright and cartoony, with sea blues, grassy greens and sunny yellows, big heads and small bodies: a cheerful Saturday-morning-cartoon island mood.
- It is not based on, or taken from, any Nintendo or Wind Waker asset. No third-party art, fonts, sounds or code are bundled.
- Eight original archer looks: Sunny Scout, Leaf Runner, Coral Dodger, Harbor Hood, Straw Hat Skipper, Plum Pirate, Mint Ranger, Sky Captain.

## Research

We looked at a few existing arrow .io games before building (Arrow.io, Archers.io and browser .io habits in general) and wrote down what makes them fun. Notes and links: [docs/RESEARCH.md](docs/RESEARCH.md). No names, art or code were copied.

## What to add next

1. **A second and third arena**: a beach with palm cover, a night harbor with lanterns, a windy cliff with jump pads.
2. **Power-ups** that drop in the middle: a speed feather, a multi-shot quiver, a healing fruit.
3. **Team mode** (3v3) and short first-to-15-knockout matches for faster games, plus a "time limited" score-hunt mode as in the original .io games.
4. **Ranked or daily leaderboard**: a small server-side board of the best knockout counts per day. No login needed: keep the name on the device.
5. **Better bots**: difficulty levels (easy, normal, hard), bots that use their perk (for example Long Shot bots keeping their distance), and a few bot habits (hold a lane, flank, back off when low).
6. **More perks** as the roster grows, and a "random perk" button for quick play.
7. **Phone polish**: a bigger draw ring on small screens, a short first-time tip for touch controls, and a perk tooltip on long press.
8. **A real domain**: the game already has a permanent public URL on Render (https://arrow-arena-us34.onrender.com). Next: point your own domain at it, or move to a paid instance so it never sleeps.
9. **Sound options**: separate sliders for music and effects, and one small looping island tune.
10. **Spectator and rematch**: join mid-round right away (already works), and a quick "play again" for the group.

## Credits

- Design, code, art and sound: built for Joseph Goree, Joegetta Mobetta LLC.
- Room server and state sync: [Colyseus](https://colyseus.io/). Web client: [Vite](https://vite.dev/). Tests: [Vitest](https://vitest.dev/).
