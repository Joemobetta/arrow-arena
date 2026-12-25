# Arrow Arena

A bright, cheerful multiplayer bow-and-arrow arena game for the browser. Draw the bow. Aim true. Let it fly!

Open the page, type a name, pick an archer and play. Bots fill the arena, so you always have someone to fight. Real players join the same room as they arrive. No login, no install.

![Arrow Arena title screen](docs/screenshots/title.webp)

## Play now

- Repo: **https://github.com/Joemobetta/arrow-arena**
- Preview link from the build session (private, opens for the owner): **https://pv-5b4d94f9a464-agent37-b5257302-d834-4741-8ff0-cd41e2004d39.freebuff.site/**
- Fastest way to play anywhere: run it on your own machine with one command (see "Run it locally" below).

### About the live links

The game needs a Node server (for the room server and state sync), so a plain static page cannot host it.

- The preview link above points to the preview server on the build machine. It works while that machine runs and needs the owner to be signed in to Freebuff.
- A free public tunnel was tested too: the game loaded over it and a player joined the room through it. The free tunnel drops after a few minutes, so it is not listed here as a permanent link.
- For a permanent public address, deploy the server to a Node host such as Render, Railway, Fly.io or Colyseus Cloud (see "Deploy" below).

## Screenshots from real play

| Two players in one room | Drawing the bow | A fight with bots |
| --- | --- | --- |
| ![Two human players in the same arena](docs/screenshots/play-duo.webp) | ![Full draw with the charge ring](docs/screenshots/play-draw.webp) | ![Early round with bots](docs/screenshots/play-1.webp) |

All screenshots come from the running game in a browser. "Two players in one room" shows two browser tabs in the same arena: Buffy and Blinky, plus four bots. The leaderboard correctly lists two players named Blinky and Buffy as the two human players.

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
- The game switches to touch controls by itself on a touch screen. There is also a "Touch controls" button on the title screen.
- Turn the phone sideways for the best view.

## Rules

- Every archer has **100 HP**. A full-draw arrow does **34** damage, so three full-draw hits knock out an archer.
- A round lasts **2 minutes**. Most knockouts wins the round. After 8 seconds of scoreboard, a new round starts on its own.
- **Knockout:** you go down, you respawn after 3.5 seconds with 1.6 seconds of protection.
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

### Deploy

The repo is one Node app. On a host that runs Node (Render, Railway, Fly.io, a VPS, Colyseus Cloud, and so on):

1. Build command: `npm install && npm run build`
2. Start command: `npm start`
3. The host must give the app a `PORT` environment variable. The server reads `PORT` and `HOST` (default host `0.0.0.0`).
4. Make sure the host passes WebSocket traffic to the same port.

The client uses its own page address for the WebSocket, so no URL needs to be set in the client.

## Architecture

```
src/shared/      game rules shared by client and server (no Colyseus, no DOM)
  constants.ts   tuning numbers (speeds, damage, timers, sizes)
  map.ts         arena layout: stone blocks, rocks, bushes, spawn points
  physics.ts     circle vs. walls, raycast, line of sight
  sim.ts         ArenaSim: the authoritative game simulation (humans, bots, arrows, rounds, scores)
server/
  index.ts       starts the server on PORT (default 2567)
  app.ts         Express app: Colyseus matchmaking + WebSocket + static dist/ + SPA fallback + /health
  rooms/ArenaRoom.ts   Colyseus room: join, leave, reconnect, 60 Hz tick, 20 Hz state sync, events
  rooms/ArenaState.ts  synced schema: ArenaState, PlayerState, ArrowState
src/             browser client (TypeScript + HTML canvas)
  main.ts        title screen, name and archer picker, join flow, rejoin screen
  game.ts        game loop, input to server, own-player prediction, smoothing, HUD, effects
  net.ts         thin Colyseus SDK wrapper (join, reconnection, events)
  input.ts       keyboard, mouse and touch controls
  audio.ts       small WebAudio sound effects made with oscillators (no audio files)
  render/        original canvas art: characters, arena, skins, title scene, particles, minimap
  style.css      title, HUD and overlay styles (desktop and phone)
tests/           Vitest tests for the simulation and the room server
docs/            research notes and screenshots
```

### How it fits together

- **Server is the boss.** The server room runs `ArenaSim` at 60 ticks per second. Clients send only what they intend to do (move direction, aim angle, charging, releasing). The server decides where players are, whether an arrow hits, damage, knockouts, scores and round changes. A client cannot fake a hit or a score.
- **State sync.** Every 50 ms the room copies the sim state into a Colyseus schema (`ArenaState`). The client reads `room.state` each frame: players, arrows, health, charge, round timer, leaderboard.
- **Events.** Short-lived things (a hit, a knockout, round end, round start) are sent as Colyseus messages, not state.
- **Own-player prediction.** Your own archer moves at once on your screen using the same shared physics, then snaps to the server position when it arrives. Other players and arrows are smoothed with short interpolation, so they move cleanly at any ping.
- **No login.** A name (up to 14 characters) and an archer look are all you send. The server makes a guest player.
- **Dropped tab or lost Wi-Fi.** If the connection drops, a "Reconnecting..." overlay shows and the client tries to come back. The server holds your archer for 12 seconds. Come back in time and you are in the same round with the same score. If you are gone longer, your archer leaves and the bots are rebalanced.
- **Shared rules.** Client and server import the same constants, map and physics, so prediction matches the server.

### Two-player check

Two real players in the same room share one arena, one leaderboard and one round timer. When a second human joins, the room removes one bot so the arena stays at 6 archers (2 humans + 4 bots).

## Tests

```bash
npm test
npm run typecheck
```

- `tests/sim.test.ts` (13 tests): arrow hit and knockouts, full draw vs. weak draw, cover blocking arrows, arrows sticking in walls, cooldown, respawn and spawn protection, round timer and round end, ranking, bot fill counts, reconnect grace, bots shooting and moving.
- `tests/room.test.ts` (5 tests): real Colyseus clients joining an `ArenaRoom`: solo player gets 5 bots, a second human gets 4 bots, movement commands move the player on the server, a full-draw release fires an arrow and the hit/score flow works, a client that leaves is replaced by a bot.

Last run on the build machine: 2 test files, 18 tests passed, and `npm run typecheck` passed.

### What was checked in a real browser

- Title screen loads with the original island scene, name field, archer picker and PLAY button.
- PLAY joins the arena: 1 human + 5 bots, HUD, leaderboard, minimap, health bar and timer all show.
- Keyboard movement works (position changed on the server after holding `D`).
- Mouse aim and hold-to-draw work: the charge ring fills to full, the draw pose shows, release fires the arrow and the arrow flies.
- Bots move, draw, shoot and damage the player (health bar dropped to 8 in one run).
- Two browser tabs join the same room: `humans: 2` on both sides, 4 bots + 2 humans, and each tab sees the other player's name and archer.
- The public tunnel link works in a browser: page loads over the tunnel, and a client joins the room through the public address.

### What was not checked in a real browser

- A clean knockout of another player by the scripted browser test (the human player was knocked out by bots several times, but the scripted aiming did not land a clean three-hit knockout before the round ended). Arrow hits, damage, knockouts and score events are covered by the automated tests. A quick hand check in a live game is the best way to see the hit marker, hit sound and knockout toast.
- Real phones and real Wi-Fi drops. Touch controls, reconnection and the "Rejoining..." screen were tested only in code and with automated tests, not on a physical phone.

## Tuning (in `src/shared/constants.ts`)

| Setting | Value |
| --- | --- |
| Arena | 1600 x 1200 world units, one island with blocks, rocks and bushes |
| Move speed | 235 units/s (62% while drawing the bow) |
| Health | 100 HP |
| Arrow damage | 12 at the smallest draw, up to 34 at full draw |
| Full draw time | 0.85 s (shortest useful draw 0.1 s) |
| Arrow speed | 520 to 1000 units/s |
| Arrow range | 620 to 1320 units |
| Bow cooldown | 0.5 s |
| Arrow stick time in a wall | 3.2 s |
| Respawn | 3.5 s, plus 1.6 s protection |
| Round | 2 minutes, then 8 s scoreboard |
| Room size | Up to 8 humans; bots fill to 6 total (at least 4, at most 6 bots) |
| Reconnect window | 12 s |

## Art and audio

- Every character, arrow, tree, block, rock, island, logo and sound is original work made for this project. Character poses and the arena are drawn with canvas shapes at runtime; there are no sprite files and no audio files.
- The look is bright and cartoony, with sea blues, grassy greens and sunny yellows, big heads and small bodies: a cheerful Saturday-morning-cartoon island mood.
- It is not based on, or taken from, any Nintendo or Wind Waker asset. No third-party art, fonts, sounds or code are bundled.
- Eight original archer looks: Sunny Scout, Leaf Runner, Coral Dodger, Harbor Hood, Straw Hat Skipper, Plum Pirate, Mint Ranger, Sky Captain.

## Research

We looked at a few existing arrow .io games before building (Arrow.io, Archers.io and browser .io habits in general) and wrote down what makes them fun. Notes and links: [docs/RESEARCH.md](docs/RESEARCH.md). No names, art or code were copied.

## What to add next

1. **Heroes and small perks** at the title screen: for example a faster draw, a stronger full-draw arrow, or a wider dodge. Keeps the bow-only feel, adds variety.
2. **A second and third arena**: a beach with palm cover, a night harbor with lanterns, a windy cliff with jump pads.
3. **Power-ups** that drop in the middle: a speed feather, a multi-shot quiver, a healing fruit.
4. **Team mode** (3v3) and short first-to-15-knockout matches for faster games, plus a "time limited" score-hunt mode as in the original .io games.
5. **Ranked or daily leaderboard**: a small server-side board of the best knockout counts per day. No login needed: keep the name on the device.
6. **Better bots**: difficulty levels (easy, normal, hard) and a few bot habits (hold a lane, flank, back off when low).
7. **Phone polish**: a bigger draw ring on small screens, a short first-time tip for touch controls ("left thumb moves, right thumb aims").
8. **Permanent public server**: deploy to Colyseus Cloud or a small Node host, and use a real domain.
9. **Sound options**: separate sliders for music and effects, and one small looping island tune.
10. **Spectator and rematch**: join mid-round right away (already works), and a quick "play again" for the group.

## Credits

- Design, code, art and sound: built for Joseph Goree, Joegetta Mobetta LLC.
- Room server and state sync: [Colyseus](https://colyseus.io/). Web client: [Vite](https://vite.dev/). Tests: [Vitest](https://vitest.dev/).
