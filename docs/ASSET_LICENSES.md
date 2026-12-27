# Development asset registry

|Asset and file in src/royale|Creator and license|Resolution and use|Cost|
|---|---|---|---|
|[CesiumMan](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CesiumMan) • human.glb|© 2017 Cesium, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)|5,563 vertices in the combined walking rig. Original texture and head removed. Torso reshaped and vertex colours applied at runtime.|10,756 triangles per visible actor plus one skeleton, shared garment geometries|
|[MakeHuman base hm08](https://github.com/makehumancommunity/makehuman/blob/master/makehuman/data/3dobjs/base.obj) • human.glb|Data Collection AB, Joel Palmius and Jonas Hauquier, CC0 per asset header|Head and eye geometry fitted to Cesium skin, mask and hair coloured in code|Included in combined cost above|
|[Venice Sunset](https://polyhaven.com/a/venice_sunset) • dusk.hdr|Poly Haven [CC0](https://polyhaven.com/license)|1K HDR panorama, sky and high-quality environment light|1.44 MB transfer before compression, extra environment filtering on High|
|[Cobblestone Floor 08](https://polyhaven.com/a/cobblestone_floor_08) • paving.jpg|Poly Haven CC0|1024 × 1024 ground albedo|586 KB transfer, about 5.3 MiB decoded with mipmaps|
|Plaza architecture, shadows and lanterns • scene.ts|Project code under repository license|Procedural instanced meshes and 128 px gradients|Shared geometry by shape and material|
|Mask, tailoring and player poses • mask.ts, scene.ts, motion.ts|Project code under repository license|Brass eye rims fitted to the existing head, shader trim and procedural joint animation|128 triangles per visible mask, shared geometry. Only player and exposed rival sample shoe contact.|

These development assets illustrate movement and scale. See ASSET_REQUIREMENTS.md for outstanding production art.
