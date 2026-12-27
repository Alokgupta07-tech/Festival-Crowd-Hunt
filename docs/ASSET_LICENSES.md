# Development asset registry

|Asset and file in src/royale|Creator and license|Resolution and use|Cost|
|---|---|---|---|
|[MakeHuman base hm08](https://github.com/makehumancommunity/makehuman/blob/master/makehuman/data/3dobjs/base.obj) • guest.glb|Data Collection AB, Joel Palmius and Jonas Hauquier, CC0 per asset header|Face, scalp and eyes remapped to the new head pivot. Runtime jaw, cheek and nose variants.|6,554 total vertices, 12,540 triangles including clothes, excluding mask and hair|
|Festival guest rig, garments and hair • guest.glb and hair.ts|Project code under repository license|13 bones, weighted clothing and procedural hair meshes. Each actor uses a separate garment buffer and one of four shared hair meshes.|One skinned draw plus hair and a nearby mask, excluding shadows|
|[Venice Sunset](https://polyhaven.com/a/venice_sunset) • dusk.hdr|Poly Haven [CC0](https://polyhaven.com/license)|1K HDR panorama, sky and high-quality environment light|1.44 MB transfer before compression, extra environment filtering on High|
|[Cobblestone Floor 08](https://polyhaven.com/a/cobblestone_floor_08) • paving.jpg|Poly Haven CC0|1024 × 1024 ground albedo|586 KB transfer, about 5.3 MiB decoded with mipmaps|
|Plaza architecture, shadows and lanterns • scene.ts|Project code under repository license|Procedural instanced meshes and 128 px gradients|Shared geometry by shape and material|
|[Light skin female freckles](https://static.makehumancommunity.org/assets/assetpacks/skins01.html) • freckles.jpg|MargaretToigo, CC0 collection|640 × 896 face crop aligned to the second UV set|Shared diffuse texture|
|[Face Cap sample](https://github.com/mrdoob/three.js/blob/dev/examples/models/gltf/facecap.glb) • performance.json|[Provided by the Face Cap creator](https://github.com/mrdoob/three.js/pull/22514) to [Three.js](THREE-LICENSE.txt). No separate sample license identified.|16 recorded facial weights, no source mesh or audio|335 frames at 30 Hz, shared RGBA texture|
|Skin texture and expressions • appearance.ts|Project code under repository license|Seeded 512 × 512 RGBA map for pigment, pore and freckle details. Animated eye and mouth regions in bind coordinates.|One shared texture, about 1.33 MiB including mipmaps|
|Mask, tailoring and player poses • mask.ts, scene.ts, motion.ts|Project code under repository license|Brass eye rims fitted to the existing head, shader trim and procedural joint animation|128 triangles per visible mask, shared geometry. Only player and exposed rival sample shoe contact.|

These development assets illustrate movement and scale. See ASSET_REQUIREMENTS.md for outstanding production art.

## Rebuilding the guest model

Download the linked MakeHuman base.obj. From the project root run `python3 scripts/build-guests.py /path/to/base.obj` with NumPy installed. The generator checks the source SHA-256 before extracting geometry. It writes `src/royale/guest.glb`. The model uses metres, Y up and positive Z forward. The first UV component stores a garment region index. The game creates all materials and motion at runtime.

## Rebuilding face detail

Extract the young_lightskinned_female_diffuse_freckles.png image from the toigo_light_skin_female_freckles folder in the [CC0 archive](https://files.makehumancommunity.org/asset_packs/skins01/skins01_cc0.zip). Run `convert young_lightskinned_female_diffuse_freckles.png -crop 640x896+1408+640 +repage -quality 94 src/royale/freckles.jpg` with ImageMagick.

Download the linked facecap.glb and run `node scripts/extract-face.mjs /path/to/facecap.glb`. The script checks the source hash before writing the performance.
