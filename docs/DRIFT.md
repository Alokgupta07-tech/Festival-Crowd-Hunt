# Lantern Run • Drift 0.4.0

The offline Android and browser builds run the solo festival chase. The online server still hosts the city, duel and classic modes. The new traversal mechanics and performance test are specific to the solo chase.

## How to play

The first seal is straight ahead. Close the distance at a sprint, tap Crouch to slide, then stand up before jumping. Two wooden trunks cross the center lane at z = 5 and z = −6. Approach either broad side and press Jump while moving toward the trunk. You can also go around. A vault lasts 11 simulation ticks. You cannot fire, blend or mount a scooter mid-vault.

Use **Prone** or **Z** to crawl at 0.8 m/s. Patrol range falls to 41% of standing range. **Stand** returns you to your feet. Aim slows movement and lets you strafe with the camera facing forward. Tap a Lean button or hold X or V to peek. The firing origin moves with the shoulder when the adjacent space is clear. Tap Swap or press K to change camera shoulder. The bar below the movement stick shows sprint stamina while draining or recovering.

The courier starts without a helmet. A communications headset, facial shading, hair strands in close views, and directional joint movement make the character more expressive. Settings retains the earlier helmet option. Stylized faces and clothing, simplified distant silhouettes, assisted horizontal aiming, and occasional clipping between crowd members remain visible. This is an original game with a compact map and no claim of photorealistic fidelity.

## Measure your phone

1. Use the Android test APK and choose Settings → Performance → Run 60 s benchmark. Leave the app in the foreground. The stop button cancels without recording a partial score.
2. After a four-second warm-up, the camera follows a seeded automatic run through the crowd with four patrols, rain, turns, aiming, lean and stance changes. Scores and personal bests are untouched.
3. The result reports the average frame submission rate, P95, P99, the longest interval, intervals over 25 ms and final scene resolution. Settings retains the latest summary when local storage works.
4. Repeat after 15 minutes of normal play to check thermal behavior. Compare the same preset, device, refresh settings and WebView version.

The in-game target requires at least 59 FPS, P95 ≤ 18 ms, P99 ≤ 21 ms and a worst interval below 50 ms. The clock samples WebGL submissions after flush. It cannot measure every display or compositor stall. Resolution adjusts to load. At extremely low rates, catch-up is limited to avoid a runaway simulation. A passing run is local evidence for that device and session only.

## Build and deployment

Use the commands in [PLAY-FIRST](../PLAY-FIRST.md). The source repository omits generated files under local/ and private signing material. The distributed archive includes both the HTML and APK. The Android package is games.lastguest.monsoon, version code 3, minimum API 26. A recent WebGL 2 capable Android System WebView is required. The APK uses the earlier test certificate. Rebuilding with a new certificate produces a separate signing identity.

The full deployment builds with `npm run build:online` and starts with `npm run start:online`. The solo game route is `/lantern.html`. Static builds with VITE_STATIC=1 also generate lantern.html and hide the multiplayer link. The Pages workflow is manual. A push alone does not confirm that a host deployed the revision.

Run `node scripts/drift-check.cjs` after generating the portable build and installing Playwright Chromium. It exercises the automatic benchmark, movement controls, helmet setting and cancellation. The broader offline checks in `scripts/touch-check.cjs` exercise all presets. Both accept a CHROME executable path.

## Local performance record

A complete automatic loop of the packaged build in offline Chromium with an 844 × 390 touch viewport and SwiftShader software graphics averaged 2.5 FPS. P95 was 1,451 ms, P99 was 2,232.9 ms and the slowest interval was 2,355.7 ms. All 152 intervals exceeded 25 ms. The adaptive buffer finished at 464 × 214. This run missed the target. The host has no connected physical Android device. These values cannot predict a phone's GPU performance.

APK SHA-256 is `ebcb64b7c8575764645d6f36ccaa7711eaead2a68e7f6c2b40ff5c2971a895b2`. Signing schemes v2 and v3, alignment and embedded HTML equality passed.
