# Development asset registry

|Asset and file in src/royale|Creator and license|Resolution and use|Cost|
|---|---|---|---|
|[MakeHuman base hm08](https://github.com/makehumancommunity/makehuman/blob/master/makehuman/data/3dobjs/base.obj) • guest.glb|Data Collection AB, Joel Palmius and Jonas Hauquier, CC0 per asset header|Face, scalp and eyes remapped to the new head pivot. Runtime jaw, cheek and nose variants.|6,554 total vertices, 12,540 triangles including clothes, excluding mask and hair|
|Festival guest rig, garments and hair • guest.glb and hair.ts|Project code under repository license|13 bones, weighted clothing and procedural hair meshes. Each actor uses a separate garment buffer and one of four shared hair meshes.|One skinned draw plus hair and a nearby mask, excluding shadows|
|[Venice Sunset](https://polyhaven.com/a/venice_sunset) • dusk.hdr|Poly Haven [CC0](https://polyhaven.com/license)|1K HDR panorama, sky and high-quality environment light|1.44 MB transfer before compression, extra environment filtering on High|
|[Cobblestone Floor 08](https://polyhaven.com/a/cobblestone_floor_08) • paving.jpg|Poly Haven CC0|1024 × 1024 ground albedo|586 KB transfer, about 5.3 MiB decoded with mipmaps|
|Plaza architecture, shadows and lanterns • scene.ts|Project code under repository license|Procedural instanced meshes and 128 px gradients|Shared geometry by shape and material|
|[Light skin female freckles](https://static.makehumancommunity.org/assets/assetpacks/skins01.html) • freckles.jpg|MargaretToigo, CC0 collection|640 × 896 face crop aligned to the second UV set|Shared diffuse texture|
|Idle expressions • appearance.ts|Project code|16 procedural weights for blink, mouth and brow movement|335 frames at 30 Hz, shared RGBA texture|
|Skin texture and expressions • appearance.ts|Project code under repository license|Seeded 512 × 512 RGBA map for pigment, pore and freckle details. Animated eye and mouth regions in bind coordinates.|One shared texture, about 1.33 MiB including mipmaps|
|Mask, tailoring and player poses • mask.ts, scene.ts, motion.ts|Project code under repository license|Brass eye rims fitted to the existing head, shader trim and procedural joint animation|128 triangles per visible mask, shared geometry. Only player and exposed rival sample shoe contact.|

These development assets illustrate movement and scale. See ASSET_REQUIREMENTS.md for outstanding production art.

## Rebuilding the guest model

Download the linked MakeHuman base.obj. From the project root run `python3 scripts/build-guests.py /path/to/base.obj` with NumPy installed. The generator checks the source SHA-256 before extracting geometry. It writes `src/royale/guest.glb`. The model uses metres, Y up and positive Z forward. The first UV component stores a garment region index. The game creates all materials and motion at runtime.

## Rebuilding face detail

Extract the young_lightskinned_female_diffuse_freckles.png image from the toigo_light_skin_female_freckles folder in the [CC0 archive](https://files.makehumancommunity.org/asset_packs/skins01/skins01_cc0.zip). Run `convert young_lightskinned_female_diffuse_freckles.png -crop 640x896+1408+640 +repage -quality 94 src/royale/freckles.jpg` with ImageMagick.

The face animation texture is generated at runtime. The Lantern Run display fonts are Bebas Neue, Inter and DM Mono. Their OFL notices are included in src/lantern/fonts and in the standalone build.

## Monsoon build

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

- [CMU Graphics Lab subject 2](https://mocap.cs.cmu.edu/search.php?subjectnumber=2) trials 01, 03, 04 and 05 supply walking, running, jumping and striking joint motion. BVH conversion by Bruce Hahne via [the CMU BVH mirror](https://github.com/una-dinosauria/cmu-mocap/tree/master/data/002). See motion/READMEFIRST.txt for the conversion notes. The game extracts selected joint angles, resamples and blends them into the original rig. Body orientation, jump trajectory and ground contacts are simulated.
- Additional [Poly Haven CC0](https://polyhaven.com/license) textures under src/royale/maps are [Brown Brick 02](https://polyhaven.com/a/brown_brick_02), [Cobblestone Floor 08](https://polyhaven.com/a/cobblestone_floor_08) OpenGL normal map, [Plastered Wall](https://polyhaven.com/a/plastered_wall), [Weathered Brown Planks](https://polyhaven.com/a/weathered_brown_planks) and [Wood Table 001](https://polyhaven.com/a/wood_table_001). These are 1K JPEGs.
- The helmet, utility rig, electric scooter, weather, lantern debris and furnishings are generated in this project. Crowd triangle lists are derived from guest.glb with the Three.js meshoptimizer utility. The sounds use runtime synthesis.
