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
