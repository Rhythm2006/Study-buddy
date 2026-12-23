# Study Buddy

Study Buddy has two multiplayer worlds. Choose a world when creating a room.
Existing rooms default to Sakura. Everyone who joins inherits the owner's choice.
Both worlds use PartyServer on Cloudflare Workers and Durable Objects for shared
timers, presence, seating and proximity chat.

## SIDE B · Tokyo 199X

Choose SIDE B in the world selector. Existing night rooms keep their IDs, access
rules and books. The listening lounge and rooftop share a clock and a record.
Press E near the lift or tap it to switch floors. Move with WASD, arrows or a tap. On narrow screens
you can swipe across the scene. Click a seat to walk over or press E nearby.

- The lounge has five desk chairs and three sofa seats. Press P while seated
  indoors for a private PDF, Space for timer controls, G for shared goals,
  B for the library and Enter for proximity chat. The CRT shows the countdown.
- The rooftop has a sofa, two cocktail chairs and four poolside seats. Sit by
  the pool or on the sofa for Tape Share. This switches to a separate shared
  music channel until you stand. Sound is optional on each device.
- Press M for the record selector or the shared tape. L opens Beat Lab, a
  room-wide 16-step drum sequencer. Keys plays notes to your floor with 1–8.
  The three original Web Audio loops use server time. Opening Beat Lab temporarily
  monitors the main mix even at a Tape Share seat.
- Tap the rooftop payphone for a private text exchange with someone downstairs.
  Stay near the phone to receive a reply. Tap the glasses for a toast or
  use the telescope for a closer look at the skyline.
- Wardrobe saves your character and accessory locally. Photo and Film camera
  download the scene as a PNG, including visible chat. Headphones toggle sound,
  the cassette selects tapes and the rose sends a reaction.

SIDE B uses Canvas 2D, hand-drawn 320×180 scenery and Sakura’s 16×22 sprite frames.
Sakura uses Phaser 3. The room directory adds a world column on first use.
Run `python3 tests/side_b.py` against a disposable local Wrangler instance with
the same dependencies and LOBBY_PORT setting as `tests/movement.py`.

**Live:** https://study-buddy.cozy-study.workers.dev

## Run it

```bash
npm install
npm run dev
```

- Web client: http://localhost:5173 (Vite, hot reload)
- Room server: http://localhost:8787 (`wrangler dev`, real workerd + Durable Objects)

`npm run dev` builds once, then starts both; Vite proxies `/parties` to the
local room server so the client always talks to its own origin. Open a room,
copy the invite link, and open it in a second browser tab (or send it to a
friend) to see each other.

Sign-in and room entry require the Worker. After joining, the app can continue
the timer locally during a temporary disconnect.

### Accounts and rooms

Choose a username and password. Sessions last 30 days. There is no email or
password recovery. The directory saves avatars, pet selections and seated focus
time. Rooms default to private. Owners can copy or replace the invite link
and block or restore members from Manage. A replacement link leaves existing
members in place. Blocking also rotates the link. Anyone signed in can join
a public room unless the owner has blocked them. Accounts can own ten rooms.

After seven continuous days with no connected players, the directory checks
occupancy, prevents new joins and removes the room, membership records and
stored PDFs in batches. Local downloads remain on users' devices. A single
connected person keeps the room active. The directory imports pre-login rooms
as unlisted when first opened via their original codes. Their retention period
starts at import. Prior browser IDs are not accepted as proof of ownership.

Run `node --test tests/lobby.integration.mjs` against a disposable local
Wrangler instance on localhost:8787 (override with LOBBY_PORT). This creates
two accounts and rooms and exercises membership, upload and removal.

### Run the production build locally

```bash
npm run build      # or let `npm run dev:room` be preceded by a build
npm run dev:room   # Worker serves dist/ AND the rooms at http://localhost:8787
```

`npm run preview` (http://localhost:4173) also works, proxying `/parties` to
the local `dev:room` server. In production the Worker serves both the page and
the rooms, so neither proxy is involved.

## How to play

| Input | Action |
| --- | --- |
| `WASD` / arrows | walk around the room (does nothing while seated) |
| `E` | sit at the nearest free chair / stand up — the only way out of a chair |
| `Space` | start a 25-minute focus session, or resume a paused one |
| `1` – `4` | emote (👋 ☕ 💛 ✨) |
| bottom buttons | start / resume, skip to break, end break, reset |
| `persona` button | pick one of 8 looks; applies instantly and syncs to everyone |

- There are **8 seats** around the common table. Sitting down puts a mug on the
  table for you.
- **Sitting locks you in.** Arrow/WASD keys don't walk you out of the chair;
  only `E` stands you up.
- The timer is **shared by the room**: 25 min focus → 5 min break → done. It is
  owned by the server so everybody sees the same clock.
- **Leaving pauses the clock exactly where it is.** When nobody is left at the
  table, the remaining time freezes (the panel dims to "paused"). Sitting back
  down — or pressing Space / "resume" — continues from that same second. If
  someone else is still seated, the timer keeps running when you leave.
- **Personas** are 8 color palettes (`clay`, `moss`, `lilac`, `honey`, `sea`,
  `rose`, `oat`, `jade`). The persona button saves your choice to your account.
- For private rooms, use Copy invite. The room URL alone excludes the secret.

## How it's built

```
src/
  main.ts                    Sign-in, lobby and membership
  room.ts                    Phaser boot + integer canvas scaling
  styles.css                 HUD, panel, modal, nameplate styling
  game/
    scenes/RoomScene.ts      world, input, movement, timer, rendering, sync
    net.ts                   PartySocket wrapper (status, reconnect, hello)
    audio.ts                 Web Audio rain + chimes (no audio files)
    hud.ts                   DOM HUD, floating nameplates and emote bubbles
    room-code.ts             ?room= code handling
    art/
      room.ts                pixel-art room, furniture, glows, vignette
      characters.ts          13-frame walk/idle sprite sheets x 8 looks
party/
  server.ts                  authoritative room (Durable Object): players, seats, shared timer
wrangler.jsonc               Worker config: room server + static dist/ + Durable Object binding
shared/
  layout.ts                  seats, blockers, walk bounds, timing constants
  timer.ts                   pure timer transitions (start/pause/resume/flip), shared by server + solo fallback
  protocol.ts                message + snapshot types
```

- **Client:** renders at 320×180 with `pixelArt: true` and is CSS-scaled by
  whole-number multiples only. The world is one fixed room (no scrolling
  camera), which keeps the art direction tight.
- **Server:** a `StudyRoom` Durable Object per room, routed at
  `/parties/main/<room>`. Holds the player list, seat assignments and the timer
  — including pausing/resuming it. Broadcasts a full snapshot at 10 Hz while
  anyone is connected. Clients send movement at up to ~12 Hz and interpolate
  remote avatars locally.
- **Timer durability:** the timer is mirrored to Durable Object storage on every
  change. If the object is recycled or redeployed mid-session, it comes back
  **paused where it stopped** (never reset). Players and seats are tied to live
  connections, so after a recycle everyone simply sits back down to continue.
- **Solo fallback:** if the socket is down, movement and the timer keep working
  locally; the timer state lives only in the tab.

## What's next

- **Room codes / visiting friends** — already works through the URL; a nicer
  "copy invite" confirmation and a "who's here" list would round it out.
- **Decorating** — layout + placed items serialized to room storage.
- **The growing plant** — a plant in the corner that only grows while you
  focus. Visible accumulation, no points.
- **Real art** — the procedural art is here to prove the feel and can be
  swapped for commissioned tilesets without touching the netcode.

## Deploying

Keep the existing BOOKS Workers KV binding in wrangler.jsonc. Local development
uses Wrangler's simulated storage. No additional storage service is required.

```bash
npx wrangler login   # once
npm run deploy       # typecheck + vite build + wrangler deploy
```

That uploads the Worker (`cozy-study`), its `StudyRoom` Durable Object and the
built client in `dist/` as static assets. The public address forwards to this Worker via a service binding. Run `npx wrangler deploy -c wrangler.study-buddy.jsonc` only when changing the forwarding Worker.

```
https://study-buddy.cozy-study.workers.dev
```

(`<worker-name>.<your-workers-dev-subdomain>.workers.dev`, both configurable in
`wrangler.jsonc` / the Cloudflare dashboard.) `npm run tail` streams live logs.

The v2 migration in `wrangler.jsonc` adds the SQLite Directory alongside
StudyRoom. Keep the site, WebSocket and API on one origin for session cookies.
Use HTTPS in production.

## PDF delivery

The Worker checks the room timer and catalogue on every PDF GET and HEAD.
New book IDs start with `v1-`. The Worker stores one KV value per MiB,
up to 20 writes per upload. Deletion uses the same number of deletes.
Monitor KV quotas. New writes can take time to propagate between regions.
Older UUIDs still use one KV value, so the Worker reads the entire legacy
object internally even when the browser requests a small range.

The browser requests 256 KiB sections on demand. IndexedDB retains the last
book's fetched sections across restarts. The reader checks the room and timer
with HEAD before opening cached content. If storage is unavailable it falls
back to tab memory. Clearing site data removes the local copy. The break
check controls access through the app and cannot revoke downloaded bytes.

Run `node --test tests/pdf.test.mjs` with Node 24 to check range handling.

## Cozy corner

Open **Cozy corner** beside the emotes. Home lets you name your pet, choose a mug
and highlight a favourite free chair. A room's first visitor sets its fixed UTC
offset. Everyone sees the same clock, weather and occasional window visitors.
The room saves its colour theme and collective focus minutes in Durable Object
storage. Hanging plants grow every 15 seated focus minutes.

Friends lists connected visitors. Send a warm drink or a firefly, share a blanket
when close, or click a pet to give it a heart. Postcards appear immediately and
sticky notes appear at break time. The server forwards text to the recipient's
live connection only. The recipient's browser stores it on arrival, including
unopened notes. The album retains the latest 12 items per room on that browser.
Room photos capture the game canvas without the nameplate and controls overlay.
Anyone using the same browser profile can access its local memories.

Sounds mixes eight generated loops locally. Choose a preset, then adjust each
track. The main sound switch mutes the whole mix.

Run `node --test tests/*.test.mjs` on Node 24 for weather, events and PDF tests.

## Sakura grove

In **Cozy corner → Home → Room theme**, choose **sakura** to take everyone
outdoors. Choose amber, rose or pine to return inside. Seats and the shared
timer carry over. Walk along the path and press E near the bench or grass to
sit. The bookshelf remains available from the bottom controls.

The generated background in `src/assets/sakura.png` is based on the supplied
reference. Lantern light, fireflies and petals are separate animated layers.
Reduced motion keeps the lights steady and turns off falling petals.
