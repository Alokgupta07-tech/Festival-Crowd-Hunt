# Lantern Run • Velocity 0.3.0

Open **local/Lantern-Run.html** for offline browser play. The matching **local/Lantern-Run-Test.apk** contains the solo mission. It is the same package as the separately delivered Lantern-Run-Velocity.apk. This is a test build for Android 8 or newer with a current WebGL 2 capable System WebView. The networked modes and classic game remain in the source project. See [PLAY-FIRST](../PLAY-FIRST.md) for controls, multiplayer setup and instructions to rebuild the APK with your own signing key.

## What changed since Monsoon

- Performance mode no longer waits a minimum of 31 ms per render. Android requests a 60 Hz display mode. The game targets 60 rendered frames per second during play, and saves power on the title screen and while paused. Android and the display can override that preference.
- Screen resolution adjusts to recent frame intervals. Only the 3D scene scales. Touch controls and text keep their screen resolution. Performance, Balanced and High have separate pixel limits. High enables dynamic shadows and image-based illumination.
- The solo camera, courier, patrols and mounted scooter interpolate between simulation steps. The underlying game still runs at 20 steps per second. This adds up to one step of visual delay. Large displacements and disguise switches bypass the usual blend.
- Nearby guests retain independent skeletons. Performance and Balanced use a shared 24-pose walk cycle for distant guests. The vertex shader interpolates the captured poses, with per-person phase, proportions and clothing colors. The active disguise always retains its own character. Far hairstyles are simplified, and a change of detail can be visible at the transition.
- Walking cadence responds to movement speed. Relaxed poses include breathing, head turns and weight shifts. Guards respond to stuns. Rigid equipment uses one skinned draw per character. The courier has a brass-clasp satchel, smoked visor highlights, stitched panels and rim lighting. Jackets have light-catching folds.
- Market lights share one instanced halo draw. Mesh complexity is lower on fruit and foliage. Wet paving distorts reflections with its surface normal. The GPU animates rain between game ticks. Searchlight rays intersect stall and tea-room footprints directly.
- The current cast is stylized. The models, fabric and simulated reflections have visible limits at close range. Production photorealism would still require more detailed human scans or authored meshes, texture sets, bespoke motion transitions and art review.

## Performance evidence

No physical Android GPU was available. The comparison below measures the opening crowd scene in **headless Chromium with the SwiftShader software renderer**. Both builds used the same scripted seed, 844 × 390 touch viewport, offline mode, default mobile graphics setting and 464 × 214 sampled adaptive drawing buffer. Each build had three fresh page runs. Each run skipped six frames and sampled twelve. The player stood at the start while people walked past. Timing differs between runs, so individual crowd poses can differ.

| Mean per submitted frame | Monsoon | Velocity | Reduction |
| --- | ---: | ---: | ---: |
| WebGL draw calls | 312.1 | 126.4 | 59.5% |
| Triangles submitted, including instances | 348,505 | 147,221 | 57.8% |
| First draw to flush | 7.02 ms | 3.65 ms | 48.0% |
| Interval between submissions | 917.1 ms | 458.4 ms | 50.0% |

Software frame rates varied from 0.81 to 2.09 FPS for Monsoon and 1.73 to 3.78 FPS for Velocity. This is a heavy software rendering workload. The first-draw-to-flush interval excludes simulation, animation and most GPU work. It cannot establish a device frame rate. The final run overlapped part of a project build. Treat timing as indicative only. The reduced draw and geometry counts are more useful for comparison. See [the six run summaries](velocity-profile.json).

## Reproduce the checks

Run these commands in the extracted project directory after installing the Node version listed in package.json.

```sh
npm ci
npm run build:online
npm run portable
npm test -- --testTimeout=30000 --maxWorkers=2
npx playwright install chromium
node scripts/profile-android.cjs
node scripts/touch-check.cjs
npx playwright test lantern.spec.ts royale.spec.ts
```

Pass the previous standalone HTML path as the first argument to scripts/profile-android.cjs to profile it. The harness uses software GL for comparability. Set CHROME to use a specific Chromium executable. Set SHOTS to an existing folder for the touch screenshots. Rebuilding the APK requires the separate SDK steps in PLAY-FIRST.

## Test on a phone

In Settings choose **Performance** and enable **FPS, resolution and frame time**. Start a Standard run. Ignore the initial loading period. FPS counts frame submissions during the last reporting interval. P95 is the 95th percentile of up to 120 recently submitted frame intervals, rounded to milliseconds. It can take several seconds to settle. At 60 FPS, each frame has about 16.7 ms. A 33 ms P95 indicates recurring missed refreshes on a 60 Hz display. The overlay cannot see all compositor stalls.

Test for 15 minutes across repeated runs, including the starting crowd, sprint turns, heavy rain, shelter interiors, disguise transitions, mounting and dismounting. Check the last five minutes for thermal throttling. Record the phone model, Android version, WebView version, graphics preset, measured FPS and P95. Confirm frame pacing with a device trace before reporting sustained 60 FPS. No phone-specific frame rate or thermal stability is certified by this package.

## Verification for this build

- TypeScript, browser build and server build passed. All 1,650 unit tests passed in 60 files.
- Both browser scenarios passed. They covered solo movement, pause and retry, plus a separate two-player duel with a restored result.
- The offline touch script passed on Chromium, including all three quality settings, the scooter, firing, reloading, cover, crouching and restarting on Expert. No page errors or failed requests were recorded.
- APK version code 2, target API 35, minimum API 26. The package identifier games.lastguest.monsoon and test certificate match the preceding Monsoon test build. Android signature v2 and v3, alignment, ZIP integrity and embedded HTML equality checks passed. Android installation, hardware acceleration and lifecycle behavior still need a physical device.
- APK SHA-256 is `9b82d7c819469f8859ba6ce1d8848f582061d34ffc715da707bcce4e0541df9b`.
