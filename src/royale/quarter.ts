import {chests} from '../lantern/market';
import * as T from 'three';
import { createRng } from '../core/rng';
import brick from './maps/brown_brick_02_diff_1k.jpg';
import wood from './maps/weathered_brown_planks_diff_1k.jpg';
import wall from './maps/plastered_wall_diff_1k.jpg';
import counter from './maps/wood_table_001_diff_1k.jpg';
import bumps from './maps/cobblestone_floor_08_nor_gl_1k.jpg';
export async function quarter(
  scene: T.Scene,
  ground: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>,
  solo: boolean,
) {
  const rng = createRng('monsoon');
  const maps = await Promise.all(
    [brick, wood, wall, counter, bumps].map((url) => new T.TextureLoader().loadAsync(url)),
  );
  maps.forEach((map, i) => {
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 4;
    if (i !== 4) map.colorSpace = T.SRGBColorSpace;
  });
  maps[4].repeat.set(54, 54);
  ground.material.normalMap = maps[4];
  ground.material.normalScale.set(0.6, 0.6);
  ground.material.bumpMap = null;
  const surfaces = maps
    .slice(0, 4)
    .map((map, i) => new T.MeshStandardMaterial({ map, roughness: i === 3 ? 0.52 : 0.89 }));
  const paper = new T.MeshBasicMaterial({ color: 0xffbd73 });
  const batches = new Map<T.Material, T.Matrix4[]>();
  function block(x: number, y: number, z: number, w: number, h: number, d: number, i: number, roll = 0) {
    const mat = surfaces[i] ?? paper;
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat)!.push(
      new T.Matrix4()
        .makeRotationZ(roll)
        .scale(new T.Vector3(w, h, d))
        .setPosition(x, y, z),
    );
  }
  for (const s of [-1, 1]) {
    for (const z of [-12, -6, 6, 12]) {
      block(13.49 * s, 3.2, z, 0.09, 6.4, 5.94, 0);
      block(13.48 * s, 7.33, z, 0.085, 1.81, 5.94, 2);
      for (const y of [3.78, 6.78]) {
        block(12.82 * s, y, z, 1.28, 0.12, 5.56, 1);
        for (const end of [-1, 1]) block(12.38 * s, y + 0.37, z + end * 2.45, 0.14, 0.81, 0.14, 1);
      }
    }
    for (const z of [-15, -9, -3, 3, 9, 15]) {
      if (solo && z === -3) continue;
      block(7.21 * s, 0.52, z, 0.07, 0.65, 3.9, 1);
      block(9 * s, 1.064, z, 3.43, 0.035, 4.06, 3);
      for (const end of [-1, 1]) block(9 * s, 0.48, z + end * 2, 3.31, 0.96, 0.05, 1);
    }
    if (solo) {
      const x = 9 * s;
      block(x, 2.93, -3, 3.7, 0.2, 4.33, 1);
      block(x, 3.37, -3, 3.31, 0.72, 4, 2);
      block(x, 3.8, -3, 3.85, 0.18, 4.45, 1);
      block(x + s * 1.61, 1.42, -3, 0.13, 2.88, 4, 0);
      block(x, 0.024, -3, 3.2, 0.042, 3.85, 1);
      for (const a of [-1, 1]) {
        block(x, 1.44, -3 + a * 1.96, 3.31, 2.88, 0.15, 2);
        block(x - 1.57 * s, 1.41, -3 + a * 1.43, 0.16, 2.82, 1.04, 0);
        block(x - 1.68 * s, 1.18, -3 + a * 0.93, 0.19, 2.36, 0.15, 1);
        block(x - 1.78 * s, 1.89, -3 + a * 1.33, 0.16, 0.4, 0.2, 4);
        block(x - 1.79 * s, 2.13, -3 + a * 1.33, 0.23, 0.09, 0.3, 1);
      }
      block(x - 1.6 * s, 2.58, -3, 0.29, 0.55, 4, 1);
      block(x - 1.77 * s, 2.58, -3, 0.045, 0.048, 3.84, 4);
      block(x + 1.37 * s, 0.52, -3, 0.55, 1.04, 3.7, 1);
      for (const y of [1.1, 1.68, 2.26]) {
        block(x + 1.34 * s, y, -3, 0.51, 0.1, 3.76, 3);
        for (let k = -5; k <= 5; k++)
          block(x + 1.35 * s, y + 0.18, -3 + k * 0.31, 0.2, 0.26, 0.2, k % 4 === 0 ? 4 : 1);
      }
      const light = new T.PointLight(0xffa054, 5, 3.7);
      light.position.set(x, 2.3, -3);
      scene.add(light);
    }
  }
  if(solo) for(const z of chests){
    // Hinged wooden freight trunks, metal bands and illuminated end markers.
    block(0,.36,z,1.8,.72,.5,1);
    block(0,.734,z,1.84,.05,.53,3);
    for(const sign of [-1,1]){
      block(sign*.69,.38,z,.074,.77,.55,0);
      for(const face of [-1,1]){
        block(sign*.69,.56,z+face*.281,.091,.105,.025,4);
        block(sign*.69,.56,z+face*.298,.05,.063,.012,1);
        block(sign*.29,.61,z+face*.255,.17,.041,.018,4,-sign*.42);
      }
    }
  }
  const cube = new T.BoxGeometry();
  for (const [mat, parts] of batches) {
    const batch = new T.InstancedMesh(cube, mat, parts.length);
    parts.forEach((m, i) => batch.setMatrixAt(i, m));
    batch.receiveShadow = batch.castShadow = mat !== paper;
    scene.add(batch);
  }
  // Clustered leaf cards are aligned along branches, with separate sun and shade colours.
  const leaves: T.Matrix4[] = [],
    colors: T.Color[] = [];
  const trunks: T.Matrix4[] = [];
  for (const s of [-1, 1])
    for (const z of [-17, -0.5, 17]) {
      const x = 12.94 * s;
      trunks.push(
        new T.Matrix4()
          .makeRotationZ(0.035 * s)
          .scale(new T.Vector3(0.29, 5.9, 0.29))
          .setPosition(x, 2.95, z),
      );
      for (let j = 0; j < 12; j++) {
        const a = j * 2.4,
          h = 3.5 + j * 0.235,
          dx = Math.sin(a) * 1.37,
          dz = Math.cos(a) * 1.54;
        const b = new T.Vector3(dx, 1.37, dz);
        trunks.push(
          new T.Matrix4().compose(
            new T.Vector3(x + dx / 2, h - 0.69, z + dz / 2),
            new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().normalize()),
            new T.Vector3(0.092, b.length(), 0.092),
          ),
        );
        for (let i = 0; i < 37; i++) {
          const dy = rng.range(-0.59, 0.65);
          leaves.push(
            new T.Matrix4()
              .makeRotationFromEuler(new T.Euler(rng.range(0.4, 2.7), rng.range(0, 6), rng.range(0, 6)))
              .scale(new T.Vector3(0.207, 0.42, 0.125))
              .setPosition(x + dx + rng.range(-0.86, 0.86), h + dy, z + dz + rng.range(-0.95, 0.95)),
          );
          colors.push(
            new T.Color(
              rng.pick(dy > 0.22 ? [0x9aa34c, 0x588448, 0x5b764b] : [0x1a413e, 0x304c38, 0x254435]),
            ),
          );
        }
      }
    }
  for (const [geo, items] of [
    [new T.TetrahedronGeometry(.88), leaves],
    [new T.CylinderGeometry(0.37, 0.61, 1, 7), trunks],
  ] as const) {
    const m = new T.InstancedMesh(
      geo,
      new T.MeshLambertMaterial({ color: items === leaves ? 0xffffff : 0x503e36 }),
      items.length,
    );
    items.forEach((v, i) => {
      m.setMatrixAt(i, v);
      if (items === leaves) m.setColorAt(i, colors[i]);
    });
    m.castShadow = true;
    scene.add(m);
  }
}
