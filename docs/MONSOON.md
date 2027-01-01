# Lantern Run • Monsoon edition

This is the second playable build of the original Festival Crowd Hunt project. It retains Three.js, TypeScript, the existing server and the classic game. The main playable target is Lantern Run, a compact single-player escape mission. The goal is a believable festival chase with a distinctive disguise mechanic. It is still stylized.

| Stage | Playable changes | Scope and limits |
| --- | --- | --- |
| 1. Characters | A helmet with smoked visor, ear protection, shoulder plates, radio, layered webbing, knee guards and animated fabric. Cloth gets fold geometry and material variation. | Original 13-bone rig, stylized proportions. The hero and patrols have the new kit. A detailed human scan, hand articulation and a larger wardrobe remain art-production work. |
| 2. Motion | Retargeted walk, run, jump and punch recordings. Motion blends with procedural turning, landing, aim, crouch, cloth and foot-height compensation. | Ten joint channels per sample. Jump height and displacement follow simulation physics. The strike uses a shortened clip. Horizontal foot locking and full-body IK remain open. |
| 3. Streets | Textured plaster, brick and timber, tree branches and leaf clusters, surface normals on cobbles, two accessible tea rooms with solid back shelves and patrol sight checks. | The new rooms are in solo play. Most distant windows are scenery. |
| 4. Combat | Assisted horizontal targeting, temporary stun, close strike, trigger delay, recoil, charge counter, timed reload, tracer and hit particles. | The solo stun tool protects the stealth loop. It cannot harm guests. Existing competitive combat remains server-controlled. |
| 5. Weather and destruction | Rain changes over time. The fog, lighting, pavement response and scooter grip change with it. Four breakable lanterns have flying fragments and can distract nearby patrols. | Discrete props break. Buildings and terrain stay intact. |
| 6. Transport and sound | Steerable electric scooter, acceleration, braking, reversing, wheel motion, collision response and dismount checks. Relative direction and distance shape patrol steps, impacts and shattering glass through Web Audio. | A simplified ground vehicle model. No rigid-body suspension. Audio is synthesized. Headphones are recommended. |
| 7. Android | Offline test APK with a local WebView, landscape mode, touch controls, startup and pause handling. Optional FPS and resolution readout, adaptive render scale, separate near and distant meshes. | Android installation, device compatibility, thermal behavior, audio quality and battery draw need physical tests. This is a test build. |

## Source and regeneration

The project includes the runtime assets, source BVH recordings under motion, conversion code, platform wrapper, and offline packager. No game account is needed to try the mission. See [PLAY-FIRST.md](../PLAY-FIRST.md) for build and test commands and [ASSET_LICENSES.md](ASSET_LICENSES.md) for licenses and provenance.

| System | Files relative to project root |
| --- | --- |
| Courier and watcher kit | src/royale/costume.ts, src/royale/hair.ts |
| Motion processing | scripts/retarget.mjs, src/royale/capture.json, src/royale/motion.ts |
| Crowd detail | scripts/crowd-lod.mjs, src/royale/lod.json, src/royale/scene.ts |
| Architecture and weather | src/royale/quarter.ts, src/royale/night.ts, src/lantern/market.ts, src/lantern/monsoon.ts |
| Combat, patrols and scoring | src/lantern/run.ts, src/royale/arena.ts |
| Input, HUD and audio | src/lantern/main.ts, src/lantern/lantern.css, src/lantern/effects.ts, lantern.html |
| Scooter | src/lantern/ride.ts |
| Android shell and icon | android/MarketActivity.java, android/AndroidManifest.xml, android/res/drawable/lantern.xml, android/build.py |

## What the checks establish

- The mission tests exercise winning both difficulties, getting caught, timeout, seal and disguise requirements, collisions, weapon state, steering, lantern breakage and data integrity. Browser checks use real keyboard, pointer and touch inputs.
- Android Build Tools verified the test APK's v2 and v3 signatures, alignment, manifest and embedded HTML. The packaged HTML matches the browser version byte for byte.
- The test computer runs Chromium with a software graphics backend. The optional overlay sometimes reported 0–2 submitted frames per second in active touch tests. Slow frames and delays were visible. Numbers collected under software rendering are unsuitable for predicting phone FPS. The near and far crowd meshes use 2,899 and 930 triangles respectively, compared with 12,540 for the original guest body. Hair and props add geometry.
- Network tests used local clients. There is no public deployment, measured public server capacity or validated device performance claim.

## Most important next work

Measure frame time, memory and sustained performance on a target Android device first. Use the same route and graphics setting for comparisons. Test the two tea-room doors and scooter dismount while a patrol is nearby. Evaluate readability on a small phone under bright ambient light. Then budget higher-detail human models, physically based clothing, hands, and additional motion clips against the measured frame cost.

### Verification record

| Check | Result |
| --- | --- |
| TypeScript and bundled online client/server | Passed |
| Unit suite | 1,641 tests across 59 files passed with two workers. The larger parallel run timed out on the town determinism check. No assertions were removed. |
| Browser automation | Two tests passed, covering solo input, pause, difficulty selection and a two-guest duel with result restoration. |
| Offline Chromium touch simulation | Mount, dismount, fire, reload, blend, crouch, pause and retry passed. Portrait and landscape tested. |
| Local server | 12 clients synchronized, a client reconnected, a victory was saved, and two teams completed a four-guest private match. |
| Android package | Signing, alignment and embedded game comparison passed. Installation and sustained performance on a phone are unverified. |
