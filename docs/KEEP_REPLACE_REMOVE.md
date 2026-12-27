# System decisions

|System|Decision|Reason and dependency boundary|
|---|---|---|
|TypeScript, Vite, Three, Vitest, Playwright|KEEP|Existing lockfile, build and browser tooling support multiple entries.|
|Core math, seeded RNG and district layout pattern|KEEP|Repeatable simulation and metre coordinates.|
|Town, props, static batching, palette and world shaders|ARCHIVE|Remain coupled to Classic's view and art scale.|
|GPU crowd, motion stores and pose baking|IMPROVE|Retain Classic performance baseline. Future distant skinned LOD needs a new joint mapping.|
|Pivot body, accessory rig and clips|REPLACE|Use a skinned walk cycle at eye level.|
|Wardrobe and disguise|IMPROVE|Keep validated colour fields. Server must authorize entering a moving group.|
|Camera, picking, target validation, timer|REPLACE|Perspective camera, physical boundaries and server range checks.|
|Original HUD, solo and pass-and-play, online search, dev tools|ARCHIVE|Keep original entry points and regression suites separate.|
|Times board|REPLACE|Use authenticated match records and profile wins for online rankings.|
|Auth, shared schemas, storage, migrations|IMPROVE|Reuse identity flow and harden RPC permissions.|
|Socket transport and server boot|KEEP|Isolate new rules in a separate namespace.|
|Alternating search rooms|REPLACE|Both players need simultaneous control.|
|Catalog, purchases, goals and chat|ARCHIVE|Reassess after the first verified duel.|
|Pages, Docker, Render, benchmarks and scripts|IMPROVE|Keep static Classic. Check online commit independently.|

No source deletion required. The baseline remains recoverable at f94ef23.
