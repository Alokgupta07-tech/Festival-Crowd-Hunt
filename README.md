# Masquerade Royale • The Last Guest

**[Play Masquerade Royale on Render](https://festival-crowd-hunt.onrender.com/)** · [Classic](https://festival-crowd-hunt.onrender.com/index.html) · [Online hub](https://festival-crowd-hunt.onrender.com/mp.html)

Development milestone for the original Festival Crowd Hunt repository. The online build adds a third-person stealth duel and rehearsal. The game uses a custom 13-bone character rig, procedural plaza and temporary guests by default. See [status and test evidence](docs/TEST_REPORT.md) and [remaining stages](docs/DEVELOPMENT_ROADMAP.md).

Run `npm ci && npm run build:online && npm run start:online` with Node 22.14 or 24. Open http://localhost:8080/ in separate browser profiles for two identities. For Vite development use /royale.html. See [deployment](docs/DEPLOYMENT.md) for account configuration.

In Face view, rotate the guest to inspect the freckled skin, moving hair strands and prerecorded facial expressions. See the [asset registry](docs/ASSET_LICENSES.md) for sources and rebuild instructions.

Choose a build, face, skin tone, hairstyle, outfit and colours. Builds are cosmetic and share movement and tag rules. Use Face view to inspect the mask or drag to rotate. Joining a rehearsal or duel saves the outfit to the current profile. Walk with WASD, drag or use the arrow keys to look around, hold Shift to sprint and press Space to jump. Stop beside a visitor and press B to follow for up to eight seconds. Move to leave cover. Tag an exposed rival with F within 2.5 metres or accumulate the most cover over 90 seconds. Rehearsals and interrupted duels do not count.

## Classic mode

The original game remains at /index.html and its online hub at /mp.html. The original documentation follows.

# Festival Crowd Hunt

A fully code-created 3D find-the-man-in-the-crowd game: a miniature seaside festival town with
twelve connected districts, about 10,700 animated people, 161 authored little stories and thousands
of procedural props, in a six-colour soft palette. There are no image assets and no downloaded
models. Every mesh, pattern and animation is generated from source.

**Play solo** or **pass the device between two players** - one hides Ziggy in a disguise of their
choosing, the other searches for him.

![The festival town at the start of a game](docs/screenshot.jpg)

You look down on the town at a fixed scale and pan around to find one man: striped shirt, bobble
hat, round glasses, blue trousers, walking stick. He is somewhere different on every visit and never
on the opening screen. There are no hints.

- [Play Classic on Render](https://festival-crowd-hunt.onrender.com/index.html)
- **Stack:** TypeScript (strict) · [Three.js](https://threejs.org) · [Vite](https://vite.dev) · no framework
- **Tests:** 1,527 unit tests, a Playwright end-to-end suite, zero runtime dependencies beyond
  Three.js and Zod

## Run it

You need [Node.js](https://nodejs.org) 22 (22.12 or newer), 24, or 26 and later.

```bash
npm install
npm run dev
```

Then open <http://127.0.0.1:5180>. To play the optimised build instead:

```bash
npm run build
npm run preview
```

and open <http://127.0.0.1:5181>.

The offline game sends nothing anywhere: no request leaves your machine, and there are no accounts,
analytics or advertising. The one link that leaves is **Share on X**, and only when you click it.
Online play is a separate page (`/mp.html`) that has to be served by the game server — see
[Online play](#online-play-hide-and-seek-against-another-person).

## Play

- **Start:** a small how-to-play card opens every visit: it names Ziggy's outfit (the character is
  this project's own, so nobody has to guess what to look for) and nothing else. The clock starts
  when you press Start. Until then the town cannot be moved or clicked (the crowd keeps moving
  behind the card).
- **Look around:** drag, two-finger scroll, or arrow keys / WASD. There is no in-game zoom (browser
  zoom still works).
- **Guess:** click or tap the person you think is Ziggy. Wrong guesses are counted. The clock stops
  when you find him.
- **New scene:** refresh the page. Every visit gets a fresh random seed, a varied arrangement and a
  new hiding place.

## Two players: pass & play

The opening card has a **Solo / 2 players** switch. With two players the device is passed between
a hider and a finder, so the same screen serves both roles.

**Player 1 hides.** The hiding card offers three independent choices:

| Choice | Options |
| --- | --- |
| Outfit | 6 disguises: classic stripes, polka dots, green checks, wide stripes, sailor, blue bobble |
| Part of town | any of the 12 districts (each labelled with how many verified hiding spots it holds) or anywhere |
| Style | **Crowded** (the most people pressed around him), **Half hidden** (something in front of him) or **Open** (no cover at all) |

Roughly 4,500 standing spots are eligible across the town before a choice narrows them down, so the
same seed can be hidden in thousands of ways. Press **Hide me** and the game picks a spot inside the
choice that passes the same visibility check solo play uses (clear of the world edge, in company,
and measured visible in the render) — then **Try another spot** re-rolls it. The hider never sees
where he went, so handing the device over leaks nothing.

**Player 2 finds.** The hand-over card names the outfit and nothing else, and resets the camera far
from him. The finder also picks how many **extra objects** to hunt besides Ziggy (0, 3, 5, 8 or 12,
taken from the 161 authored stories in the town), which is shown as a live count in the top-left
badge. The clock starts on **I'm ready — start the clock**.

**Scoring.** Under a minute the finder wins; over a minute the hider wins. The win card names the
district and the disguise either way, and **Play again** starts a fresh hiding round.

![Player 1 choosing an outfit, a district and a hiding style](docs/two-players.png)

Two-player rounds are pass & play on one device: there is no networking and no server state.

## Online play: hide and seek against another person

`/mp.html` is the same town, played live. One player hides, one searches, roles swap for round two,
and the server — not the browser — owns the clock, the verdicts, the coins and the XP.

```bash
npm install
npm run dev            # http://localhost:5180  (solo)   /mp.html  (online)
```

Open `/mp.html?name=Ana` in one tab and `/mp.html?name=Ben` in another, press **Quick match** in
both, ready up, and one of you picks a hiding style. Both tabs build the *same* town from the same
fixed seed (`festival-online-v1`), so the crowd slot the hider took over is the same person in both
windows.

With no configuration at all, players are **guests**: real profiles with coins, a wardrobe, levels
and ranks, stored in `data/multiplayer.json` on the server. Guests are per-browser and per-server —
configure Google sign-in below to keep progress across devices.

### What is in it

| Area | What it does |
| --- | --- |
| **Matchmaking** | Quick match pairs the two closest ratings in the queue (widening while you wait); private rooms get a five-character code to share. Both players press ready, then the server starts the round for both. |
| **The round** | The hider picks a style — *in the thick of it*, *at the edge*, *out in the open* — and the game runs the offline game's own verified-spot search (supported ground, in company, visible on screen) to place their character in the crowd. The seeker receives only a **crowd slot index** plus the outfit; a wrong tap costs three seconds, three taps and the clock can be extended by up to thirty seconds. |
| **After the round** | Roles swap, the fastest find breaks a tie, and the server pays coins and XP for participation, rounds won, the win and a speed bonus. |
| **Social hub** | WASD / arrows / thumb stick, shift to run, space to jump, emotes from the wardrobe, chat with speech bubbles, nameplates with level and rank, and the other player in the room walking around beside you. |
| **Avatar studio** | Skin, hair, hat and hat colour, glasses, shirt and second colour, seven shirt patterns, trousers, shoes, sleeves and legs, four presets. Saved on the server and used in the hub *and* as your hiding outfit — the same character everywhere. |
| **Shop, coins, goals** | 42 items across nine slots with rarities and previews. Purchases, equips, goal payouts and match rewards are all written server-side; the browser only ever sends intent. |
| **Leaderboard / friends** | The board is the server's own win table. Friends shows the players you have actually shared a match with on this server, and whether they are online right now. |
| **Settings** | Render quality (low / medium / high / auto), reduced motion, sign out. |
| **Solo and pass & play** | Untouched. `index.html` is still the offline game, and the published GitHub Pages build contains only that. |

### How it works

- **One contract for both sides.** `shared/mp.ts` holds the Zod schemas and TypeScript types for
  every message. The server validates each payload before acting on it, so a malformed or hostile
  message is rejected instead of being half-applied.
- **The server decides everything that is worth anything.** Phase timers, whose turn it is, whether
  a claim was the right person, the winner, the coins, the level. `server/mp/match.ts` is that state
  machine; `server/mp/store.ts` is the only thing that writes a profile.
- **The town is never sent over the wire.** Both clients generate it; the server relays a slot index.
  Before a match starts, each client reports the size of the town it built (`world:info`) and the
  server refuses to start if they disagree.
- **Reconnecting works.** The socket carries its token, a returning player is recognised by their
  profile, and an unfinished room is handed back to them (`match:resume`).
- **Rooms live in memory.** That is the one piece of state a restart loses. Profiles, coins and match
  history are written to disk (or Supabase) as they change.

### Accounts: Google sign-in through Supabase (optional)

1. Create a Supabase project, then run `supabase/migrations/0001_multiplayer.sql` (SQL editor, or
   `supabase db push`). It creates the seventeen tables, the `public_profiles` view, row-level
   security on everything, and the four `security definer` functions that move money atomically.
2. Authentication → Providers → enable **Google**, and add your site's URL to the redirect allow
   list (`http://localhost:5180/**` while developing).
3. Copy the project URL and the **anon** key into your environment. Put the **service-role** key
   there too — it belongs on the server only, never in a browser build:

```bash
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
```

With those set, `/mp.html` offers **Continue with Google**. Without them, guests play instead. To
require accounts on a server, set `MP_ALLOW_GUESTS=0`. Every variable is documented in
[`.env.example`](.env.example).

### Deploy the online server

GitHub Pages cannot host it — there is no server there, which is why the Pages build is the offline
game (see above). The server needs a Node host:

```bash
npm run build            # dist/index.html + dist/mp.html
npm run start:online     # one process: static files, /mp-socket, /api/mp/*, /api/leaderboard
```

`render.yaml` is a ready Render blueprint for exactly that (health check on `/healthz`). One click:

**<https://render.com/deploy?repo=https://github.com/Alokgupta07-tech/Festival-Crowd-Hunt>**

You get a real public hostname on HTTPS — `https://festival-crowd-hunt.onrender.com/` for the game
and `/mp.html` for online play — with no domain to buy. A `Dockerfile` is included for any container
host, and [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) covers custom domains, persistent storage,
Supabase, cold starts and the post-deploy checks. On a free instance, rooms and the JSON profile file
are lost on restart: attach a disk for `MP_DATA_FILE`, or use Supabase, to keep progress.

## Deploy

Two supported targets. Both build the same `dist/`.

### GitHub Pages — the game, free, no server

Static, so nothing can fail at runtime: the page, the crowd, both game modes and the clock are all
client-side. `scripts/deploy-pages.sh` builds with the repository name as the base path (and
`VITE_STATIC=1`, which leaves out the leaderboard panel instead of asking for an endpoint that is
not there), then pushes the result to the `gh-pages` branch.

```bash
./scripts/deploy-pages.sh
```

One-time setup on GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a
branch → Branch: `gh-pages` / `(root)`**. The game then lives at
`https://<username>.github.io/<repo>/`, and every later run of the script updates it.

There is also [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), the same build as an
Actions job. It is started by hand (`workflow_dispatch`) rather than on push, because some accounts
have Actions restricted — every job then fails at startup with no steps and no logs, which would put
a red mark on each commit. Add a `push:` trigger back if Actions work for you.

### Render — the game *with* the shared leaderboard

[`render.yaml`](render.yaml) is a blueprint: **New → Blueprint → this repository → Apply**. It runs
`npm ci && npm run build` and then `npm start`, which serves `dist/` and answers
`GET/POST /api/leaderboard` with the same handler the tests cover (`server/leaderboard/*`).

- The free plan sleeps after 15 minutes idle; the first visit afterwards takes about 30 seconds.
- The free plan's disk is wiped on each deploy, so saved times start over. Attach a persistent disk
  and set `HUNT_BOARD_FILE` to a path on it to keep them.
- Times are only accepted from the site's own page (`server/leaderboard/origin.ts`), and every
  request is rate limited.

Any other Node host works the same way: `npm ci && npm run build && npm start` with `HUNT_HOST=0.0.0.0`.


## Leaderboard

The **top ten** is always on screen in the top right corner, under the clock: one place per person
(their best time; usernames are compared without regard to letter case). It can be closed to a
small "Top 10" button. After finding Ziggy, the card shows your time and asks for a username to
save it under.

Saved times live in one file on your machine, `data/leaderboard.json`. It is created on the first
save and git ignores it. The file is the board: delete it to clear the board, or edit it to remove
someone, and the change shows on the next page load with no restart. `npm run dev` and
`npm run preview` share the same file.

If the file is ever not a valid leaderboard file (a typing mistake while editing, say), the server
leaves it exactly as it is. It never overwrites, moves or deletes a file it does not understand.
The win card says the leaderboard is not available, the terminal names the file, and everything
works again as soon as the file is put right or removed.

| Setting | Effect |
| --- | --- |
| `HUNT_BOARD_FILE=friends.json` | keep the times in `data/friends.json` |
| `HUNT_BOARD_FILE=/some/where/times.json` | keep them in a file anywhere else (an absolute path) |
| `HUNT_BOARD_FILE=:memory:` | keep them only until the server stops |

The times are whatever the browser reports. They are checked for plausibility (2 seconds to
6 hours, whole milliseconds, a clean username) but anyone at the keyboard can post a made-up time,
and the developer switches below show where Ziggy is. This is a board for you and the people you
hand the laptop to, not a competition.

## Security

The game is built to be run on the machine you play it on, and the defaults reflect that:

- **This machine only.** Both servers listen on `127.0.0.1`. Other devices on your network cannot
  reach them.
- **Other websites cannot use your board.** A page from another site, open in the same browser,
  could try to call a server on your machine. The leaderboard refuses every request that a browser
  marks as coming from another site's page (`server/leaderboard/origin.ts`), the server gives no
  other origin permission to read its answers, and it does not answer under any other host name.
- **Everything received is treated as untrusted.** Submissions are validated with zod, limited to
  1 KB and rate-limited. Usernames are cleaned of control characters, invisible characters and
  angle brackets, and are only ever put on the page as text. The saved-times file is checked the
  same way every time it is read.
- **The page loads only its own files.** A content security policy forbids outside scripts, frames
  and requests (`vite.config.ts`).
- **No secrets in the offline build.** The offline game has no API keys, tokens or accounts, and
  needs none. Online play is the only part that can hold a secret, and it keeps it on the server:
  the Supabase **service-role** key is read by `server/mp` and never sent to a browser, which only
  ever sees the public **anon** key.
- **Online: the server is the referee.** Every message from a browser is validated against the Zod
  schema in `shared/mp.ts` before it is used. Coins, XP, inventory and match results are written only
  by the server (`server/mp/store.ts`); the SQL that does the money movements is `security definer`
  and revoked from `anon`/`authenticated`, so a client that talks to PostgREST directly still cannot
  mint anything. Row-level security is on for all seventeen tables, and other players are only ever
  readable through `public_profiles`, which has no email and no wallet.
- **Online: no personal data beyond a name.** A profile holds a username, an outfit, and counters.
  The email from Google is stored for the account owner's row only and is never included in the card
  another player receives (`toCard` in `shared/mp.ts`), never in chat, and never in a match result.
- **Sharing gives nothing away.** The Share on X text holds your time and nothing else. A link to
  the game is only added when the game is on a public address, never for this machine or a home
  network.

If you change `HOST` in `vite.config.ts` or put the game on a public server, you are outside what
this offline setup was designed for. The rate limits assume one trusted machine, the leaderboard has
no moderation tools, and you would need to serve the page over HTTPS and decide who may save times.
The developer switches turn themselves off on any host that is not local.

Online play is the part meant for a public server, and it has its own protections: a signed session
per socket (Supabase JWT verified against the project's keys, or a server-minted guest token), a chat
rate limit of six messages per ten seconds, one emote per 1.2 s, guest sessions capped per IP, and a
1 KB cap on any JSON body it accepts. There is no moderation queue — reports are recorded in the
`reports` table for the operator to look at, and nothing is actioned automatically.

Found a security problem? Please open an issue, or contact the maintainer privately if it should
not be public yet.

## Develop

```bash
npm test                          # unit tests: generation, placement, clips, props, leaderboard
npx playwright install chromium   # once
npm run test:e2e                  # gameplay tests against the production build, headless
npm run typecheck
```

The gameplay tests start their own server on port 5182 with an in-memory leaderboard, so they never
add test names to your saved times. Online play is tested twice: `tests/unit/mp-match.test.ts` drives
two real socket clients through matchmaking, hiding, a wrong click, a right click, a timeout, a
forfeit and the payouts; `tests/e2e/multiplayer.spec.ts` does the same with a real browser against a
real server. Both need no network access and no Supabase project.

Software WebGL builds the town in about two minutes, so the online end-to-end test is slow by
nature; it is one browser page plus one socket client, not two browsers, exactly so it stays
runnable on a modest machine.

Developer switches in the address work on localhost only: `?dev` installs inspection hooks on
`window.__ziggy`, `?seed=anything` reproduces a scene, `?quality=low|medium|high` pins the render
quality, and `?noStatics=1`, `?noCrowd=1` and similar isolate parts of the render
(`src/dev/debugParams.ts`, `src/main.ts`).

```bash
node scripts/bench.mjs http://127.0.0.1:5181 60 bench-2 desktop   # frame pacing (needs `npm run preview`)
npm run zfight -- seed-a seed-b                                   # coincident surfaces that would flicker
```

The benchmark opens a browser window and writes its results to `bench-results/`. Measured numbers,
method and caveats are in [PERFORMANCE.md](PERFORMANCE.md).

## How it is built

TypeScript (strict), [Three.js](https://threejs.org) and [Vite](https://vite.dev). No framework.

| Area | Where | Notes |
| --- | --- | --- |
| Geometry kit | `src/core/geo.ts` | Immutable vertex-coloured meshes; `detail()` / `farOnly()` tag level of detail |
| Palette | `src/core/palette.ts` | The six colour tokens plus controlled light/shade derivations |
| Prop libraries | `src/props/*` | About 730 registered props and parametric builders (houses, stalls, bridges, rides, boats, trees…) |
| Crowd | `src/crowd/*` | One GPU-posed rig, 291 baked clips, about 280 wearable/holdable options, analytic motion |
| World | `src/world/*` | Town plan, district authoring kit, static batching, moving props, density pass, depth separation |
| Districts | `src/world/districts/*` | One authored module per district (stories, routes, staging) |
| Game | `src/game/*` | Seeded composition, hero placement verified against the render, GPU picking, two-player disguises (`disguises.ts`) |
| Rendering | `src/render/*` | Engine loop, orthographic pan camera, shared world material |
| HUD | `src/ui/*` | Clock, how-to-play card, hiding and hand-over cards (`duoCards.ts`), win card, corner leaderboard |
| Leaderboard contract | `shared/leaderboard.ts` | Types, limits, name cleaning and ordering used by browser and server |
| Leaderboard server | `server/leaderboard/*` | Request handling, validation, rate limits, the saved-times file, the Vite plugin that mounts it |
| Dev tools | `src/dev/devTools.ts` | Only with `?dev` on localhost: counts, picking probes, benchmark (`?dev=free` adds a free camera) |

### Tuning notes

- Game scale: `basePpm()` in `src/game/composition.ts` (34 px per metre on desktop, less on phones).
- Crowd density top-up: `FILL_DENSITY` in `src/world/town.ts`.
- Quality is locked to medium (`Engine` in `src/render/engine.ts`); `?quality=low|high` overrides it
  for measurements.
- Hero fairness thresholds (`MIN_VISIBLE`, `MIN_HEAD_VISIBLE`, `MIN_COMPANY`) are in
  `src/game/game.ts`: a hiding place is only accepted if his body and head are measurably visible in
  the id buffer and he stands on supported ground among other people.

## Known limitations

- **Online play trusts the client's rendering, not its honesty.** The seeker's browser has to know
  which crowd slot to draw, so a modified client can read the answer out of its own memory (this is
  the same in every browser hide-and-seek game). Everything *submitted* is checked: fake finds,
  invented coins, out-of-turn hides and fabricated results are all refused by the server.
- **The online camera is isometric.** The renderer has one orthographic camera, so "third person" in
  the social hub means the camera rides with your character; there is no over-the-shoulder
  perspective mode.
- **Voice chat is not implemented.** Chat, quick emotes and speech bubbles are; the protocol has room
  for an audio channel without touching the match logic.

- The HUD is intentionally minimal: there are no on-screen pause, reduced-motion or quality
  controls. Pause and reduced motion are implemented and tested through the game API. The game
  always starts fully animated: it does not switch to reduced motion from the OS setting, because
  the overlay offers no way to switch it back.
- Performance was measured on one machine (Apple M3, Chromium). See PERFORMANCE.md for what was and
  was not verified. A GPU is expected; software rendering will be slow.
- A few authored details may show small placement flaws (props slightly floating or intersecting).
  The districts were spot-checked, not exhaustively inspected.

## Credits

The town generation, crowd renderer and game loop of this project began as the MIT-licensed
**Waldo Stripes Soft**; that copyright notice is kept in [LICENSE](LICENSE) as the licence requires.
Everything since — the rebrand, the two-player pass & play mode, the disguise system, the hiding
choice of district and style, the finder's extra-object options and the deployment setup — is this
project's own work.

## License

[MIT](LICENSE). Copyright notices of the original work are retained.
