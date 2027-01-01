# The Last Guest • Lantern Run / Drift 0.4.0

From a source checkout, run `npm ci` and `npm run portable` before opening the offline file. The packaged ZIP already contains the game and the test APK.

## Pick your build

- **Browser** — Extract the ZIP and open local/Lantern-Run.html. Start with Standard.
- **Android** — local/Lantern-Run-Test.apk contains the offline solo game in a landscape Android WebView. It is signed with a test certificate. The minimum declared Android version is 8.0 (API 26). The WebView must support WebGL 2 and modern JavaScript. The app requests no network, microphone or storage permissions. An updated Android System WebView is recommended. The APK has not been tested on a physical device.
- **Multiplayer** — Use the local server instructions below. The portable builds include the solo game only.

## Play immediately

Open **local/Lantern-Run.html** in desktop Chrome or Edge with WebGL 2 and graphics acceleration enabled. Download or extract the file first. It runs offline with its own fonts, character model and textures. No sign-in or Node installation is required for the solo mission. Personal bests and settings use local browser storage when available.

**First run** — Choose Standard. At the start of the promenade, stand beside a passing guest and press B once when prompted. Release movement for two seconds, until the objective changes to BLENDED. Move away and follow the diamond through three seals in order. Finish at the north gate. The map is fixed with north at the top. The arrow represents the camera direction.

Stay out of red patrol cones. Guards follow your last visible position. Crouching reduces their vision range, and sprinting in sight raises suspicion faster. Blending lasts up to eight seconds and cools down for five. A full meter or a missed bell ends the run. Standard allows 120 seconds against three guards. Expert allows 80 against four.

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Move | W A S D | Left stick |
| Look | Drag the scene or use arrow keys | Drag the scene |
| Sprint | Hold Shift | Toggle Sprint |
| Crouch or slide from a sprint | C | Crouch |
| Jump or vault a chest while moving towards it | Space | Jump or Vault |
| Prone or rise | Z | Prone or Stand |
| Lean around a corner | Hold X or V | Tap either Lean button again to cancel |
| Strafe | Move while aiming | Aim and move the stick |
| Disguise | Stop beside a guest and press B | Release stick, tap Blend |
| Swap shoulder | K | Swap |
| Aim | Q or right mouse button | Aim |
| Stun or strike | F, or left click while aiming | Fire |
| Reload | R | Tap the ARC counter |
| Ride or dismount | E by the scooter | Ride or Dismount |
| Steer and brake | W forward, A and D turn, S brakes and reverses | Left stick while mounted |
| Pause | Esc or P | Pause icon |

### Break a chase

- Turn toward a guard until the reticle turns teal. Arc charges briefly stun guards. At less than 1.85 metres the same action becomes a strike. Shots use horizontal aim assistance and check whether the path is clear. Guests are never targets.
- Orange lanterns along the stalls can be shattered. An amber ring shows a target. Guards have priority if they share the same direction. Nearby patrols investigate the broken light, and seeing you again draws them back into pursuit.
- Enter either of the two teal tea rooms on the map. The shelves and walls block sight. Guards can still spot you through the doorway.
- The mint scooter starts on your right. Dismount before using the weapon or blending. Speed makes you easier to spot. A hard collision increases suspicion. Wet conditions reduce steering response.
- With headphones, listen for approaching guard footsteps and impact positions.

In Settings, choose Performance for slower devices, Balanced for normal play or High for dynamic shadows and environment lighting. Try landscape orientation on phones. The default build uses stylised characters, procedural animation and an original market setting. This is a playable prototype. Device performance, public matchmaking and large-scale load still need validation.

## Run every mode locally

Install Node.js 24 and use a terminal in the folder containing package.json. The first installation needs internet access. These commands run in Windows PowerShell, macOS and Linux.

```sh
npm ci
npm run build:online
npm run start:online
```

Visit [the lobby](http://localhost:8080/royale.html) and select **Play as guest**. Choose **Train vs bots** for the city or **Rehearse solo** for duel practice. The lobby also links to [Lantern Run](http://localhost:8080/lantern.html). [Classic](http://localhost:8080/index.html) and the [original online hub](http://localhost:8080/mp.html) remain available. Press Ctrl+C in the terminal to stop the server.

The original server listens on all interfaces by default. To keep it on your computer, set HOST to 127.0.0.1 before starting it. In PowerShell use `$env:HOST = '127.0.0.1'`. Guest sessions and local data work without Google credentials. Online accounts need separate configuration. This package does not deploy a public service.

## Build and test

- Run `npm run dev` for the development server at http://localhost:5180/lantern.html.
- Run `npm run portable` after changing solo source. The command replaces local/Lantern-Run.html with a fresh self-contained build.
- Run `npm test` for the unit suite, including routes for both difficulties, guard visibility, disguise, movement and the gate.
- Run `npx playwright install chromium` and `npm run test:e2e -- lantern.spec.ts royale.spec.ts` to check the browser flows.

## Source map

| Area | Files |
| --- | --- |
| Rules, patrols and scoring | src/lantern/run.ts |
| Controls, pause, results and interface | lantern.html, src/lantern/main.ts, src/lantern/lantern.css |
| Seals, minimap, vision cones and sound | src/lantern/effects.ts |
| Streets, costume and camera | src/royale/night.ts, costume.ts and scene.ts |
| Character gait and expression | src/royale/motion.ts and appearance.ts |
| Shared movement and prediction | shared/royale.ts and src/royale/scene.ts |
| Server and classic board integration | server/mp/standalone.ts |

See docs/ASSET_LICENSES.md and the font license files in src/lantern/fonts. The original deployment notes and older screenshots describe previous builds. Check the current build locally before evaluating or publishing it.

## Rebuild Drift

The generated motion and crowd data are included. Recreate them from the included source files with Node.js 24 after npm ci.

```sh
node scripts/retarget.mjs
node scripts/crowd-lod.mjs
npm run build:online
npm run portable
```

To build the offline Android test package, install Python 3, JDK 17 or 21, Android SDK platform 35 and Android SDK Build Tools 35.0.0. Set ANDROID_HOME to your SDK directory. Put java, javac and keytool on PATH. Run the following in the project root.

```sh
python3 android/build.py
```

On Windows use `py android/build.py`. A local test key is generated in your .android folder unless TEST_KEY is set to an alternative test key path. The distributed test key is excluded. A new test key cannot upgrade a build signed with an unrelated certificate. Keep any local scores you need before uninstalling a previous build. Do not use test keys for public distribution.

The build script supports optional TOOLS_DIR and PLATFORM_JAR paths for standalone SDK installations. To use the Eclipse compiler instead of javac, set ECJ_JAR to its JAR path. The delivered test APK used ECJ 3.40.0 with Java 21 and Android Build Tools 35.0.0. It uses Android's system WebView with a local asset response and no JavaScript-to-native bridge.

## Physical phone checklist

Open Settings and choose **Run 60 s benchmark** for an automatic loop. See [the benchmark guide](docs/DRIFT.md) for the performance criteria and limitations.


1. Open Settings and enable FPS, resolution and frame time. Record the phone model, Android and WebView version. Start at Performance.
2. Enter the crowd, blend, leave cover, jump, aim and reload. Use two fingers to move and look together. Verify no buttons are clipped by the camera cutout.
3. Ride through rain, brake near a stall, dismount and enter a tea room. Confirm the controls return, and listen on headphones as a patrol passes.
4. Pause, switch away from the app, resume and retry. Confirm the timer stayed paused, and verify that preferences survive a full restart.
5. Play for 15 minutes, record stutters, sustained FPS and device heating. Repeat on Balanced and High if performance allows. The target is 60 FPS. A sustained P95 above 16.7 ms means some frames exceed that budget. For results and test conditions, see [Drift notes](docs/DRIFT.md).
