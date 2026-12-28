# The Last Guest • engineering evidence

## Baseline at f94ef23

Node 24.22.3 and npm ci from the existing lockfile. The original online production build succeeded. Of 1,568 original unit tests, 1,563 passed on the first run. Four exceeded the five-second timeout under CPU load. Classic quick matching published a single occupied seat before assigning the second. The fix waits to publish a public match until both seats are filled. Private hosts still receive the initial state.

## Development branch

- With two workers and 120-second test and hook limits, all 1,572 tests passed including four new movement, collision, input validation and cover tests. No tests skipped. Run npm test -- --maxWorkers=2 --testTimeout=120000 --hookTimeout=120000.
- A subsequent dedicated Vitest run of royale-network.test.ts passed. Two independent Socket.IO clients exercised invalid authentication, duplicate usernames, common seed and positions, invalid movement and forged results, cover privacy, tagging, victory and defeat, then reopened JSON persistence to verify one win.
- Both migrations ran in temporary local PostgreSQL via PGlite 0.6.4 with simulated Supabase roles and auth schema. Submitting one UUID twice left one match per player, one win, 50 and 15 XP respectively. Anonymous finish_duel execution and authenticated profile UPDATE privileges were false. This check does not exercise PostgREST or hosted OAuth.
- Real account tests, full Classic browser regression, physical mobile and desktop frame rates, production art, reconnect recovery and load capacity remain unverified. Guest files are ephemeral on free Render.
- Local Chromium rendered the wardrobe and rehearsal. The initial two-browser pass exposed a timing error where repeated F presses could indefinitely extend the cooldown. The server now ignores early presses while the cooldown is active. Holding F retries the action. The Playwright regression is tests/e2e/royale.spec.ts.

## Player motion

The motion regression loads the shipped GLB and measures deformed shoe vertices at 60 samples per second. It checks walking contact, sprint clearance, jump recovery, mask attachment and angle wrapping. Run `npm test -- tests/unit/royale-motion.test.ts`. These checks measure vertical clearance only. They do not guarantee zero sliding, accurate animation on uneven terrain or physical-device frame rates. Visitors use the shared skeleton with a lighter walking cycle. The sole probes run on the player and exposed rival only.

## Festival Lockdown

The targeted Vitest suite covers the earlier duel, combat, the arena clock, training and Supabase token claim checks. Run the network check against a fresh local server with temporary data. It creates twelve guest accounts and a match record, so use a dedicated test file.

```sh
npm run build:online
PORT=5193 MP_DATA_FILE=data/battle-test.json npm run start:online
# From another terminal
PORT=5193 node scripts/check-battle.cjs
```

The network check joins twelve Socket.IO clients, compares shared state, reconnects a player, withdraws ten players, resolves a two-player firefight and reads back the winner's profile. This exercises a single room. It does not measure how many simultaneous rooms Render can host.

## Google sign-in regression

After building the online server, run `node scripts/check-google.cjs` with Playwright Chromium installed. Set `CHROMIUM_BIN` for a system Chromium executable. This starts an isolated server on localhost port 5196. The browser uses the real Supabase SDK with intercepted provider responses. The test checks the Google redirect, PKCE verifier, account profile, reload and logout. Production credentials and a real Google consent screen still require a separate live test.

## City and Battle Royale development build

- Built the web client and bundled server with `npm run build:online`.
- The local 48-client Socket.IO test connected independent guest sessions to one seed, selected all nine districts and verified landing. The 12-client scenario in `scripts/check-battle.cjs` exercised a reconnect, withdrawals, a firefight and one recorded victory.
- The city and battle unit tests cover deployment, unobstructed visitor routes, both doors and roof access, traversal, inter-floor looting, weapon attachments, mask timing, vehicle entry and exit, hidden transforms and survival without shooting.
- These checks do not measure real mobile frame rates, a full 48-human session or sustained production bandwidth.

## Private team rooms and combat

- With a local online server running, set `PORT` to its port and run `node scripts/check-squads.cjs`. Four separate guest sessions create a room, join in pairs and confirm the launch roster. When the second pair withdraws, both remaining teammates receive an unranked victory.
- `tests/unit/rooms.test.ts` checks host migration, server-controlled team assignment, incomplete teams, friendly fire, downed state, revives, bleed-out, pellet spread and moving out of the path of a marksman round.
- A local Chromium run using Mesa reached Wheel Fair, opened the pack and full map, confirmed the crouch state and left training. An earlier SwiftShader run lost its socket to a ping timeout. Neither check establishes performance on actual phones.

## Hunt, Clash and seasons

- `tests/unit/playlist-network.test.ts` starts local servers and joins independent WebSocket clients at public capacity. It checks one shared seed, four Criminal seats among twenty, and eight Jade seats among sixteen.
- `tests/unit/rooms.test.ts` binds twelve simulated sockets, rejects an early launch, then runs three rounds with controlled eliminations. It checks the top player carries 102 points, one winner is declared and the private results stay unranked.
- `tests/unit/season.test.ts` covers both non-shooting Hunt victories, Witness Bell visibility, baton range, respawn scoring, tier permissions, withdrawal, gesture interruption, rank thresholds and season rollover on synthetic profiles.
- `tests/unit/season-persistence.test.ts` submits five matches twice, races eight identical pass claims, reopens local JSON storage and checks both standings and a single wallet credit.
- `tests/unit/royale-motion.test.ts` checks vertical sole clearance through walk, sprint, jump and stopping. Horizontal drift, terrain IK and motion capture quality are outside that test.
- The browser check used Chromium with software rendering. Automated connections and scripted eliminations do not establish production load capacity, physical device performance or human play balance. The rollover check uses synthetic data and does not migrate production profiles.
