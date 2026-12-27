# Baseline review • f94ef23

The uploaded GitHub archive identifies the exact main revision. Inventory covers 484 tracked files, including 154 prop files, 130 world files, 62 crowd files, 44 unit test files and two browser suites. Review included the module structure, representative implementations, public interfaces, migration, build and test paths. This is a systems audit, not line-by-line security certification.

* src/main → game/composition → world/town assembles seeded district builders and props. layout.ts defines metres, waterways and bounds. These are visual surfaces without a corresponding third-person collision scene.
* crowd/stores and pose bake sparse joint poses into textures. crowdRenderer culls, instances accessories and has a joint pass and GPU picking. body.ts targets 43 px adults at about 600 triangles. Its pivot rig cannot directly consume a skinned GLB.
* game/disguises swaps complete looks for handover. The local camera, click target and clock solve a different trust problem from live movement. The UI, dev probes and screenshots assume the same projected view.
* server/leaderboard stores submitted times. Separate server/mp already has signed guests, Supabase JWT verification, queue and room lifecycle, player profiles, purchases and rewards. Its alternating hider and seeker phases lack authoritative locomotion. src/mp/session uses PKCE. Guest IDs cannot satisfy the database UUID foreign keys. The SQL definer functions also need default PUBLIC execute revoked.
* Vite builds separate static and online targets. Pages is manual. Render runs standalone with Socket.IO and an ephemeral filesystem. No credentials or persistent disk are included in the archive. See TEST_REPORT for baseline and changes.
