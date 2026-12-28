import * as T from 'three';
import { houses, hurdles, outskirts, population } from '../../shared/city';
import { visitor, hz, type Frame } from '../../shared/royale';
import { zone } from '../../shared/battle';

export function cityScene(scene: T.Scene) {
  const group = new T.Group();
  scene.add(group);
  const gold = 0xf9b85c,
    cream = 0xffdfae,
    iron = 0x292339,
    wood = 0x873c28;
  const cube = new T.BoxGeometry(),
    sphere = new T.SphereGeometry(0.5, 8, 6),
    spire = new T.ConeGeometry(0.7, 1, 4).rotateY(Math.PI / 4);
  const batches = new Map<T.BufferGeometry, { matrix: T.Matrix4; color: number }[]>();
  const part = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    geo: T.BufferGeometry = cube,
    angle = 0,
  ) => {
    const m = new T.Matrix4()
      .makeRotationZ(angle)
      .scale(new T.Vector3(w, h, d))
      .setPosition(x, y, z);
    if (!batches.has(geo)) batches.set(geo, []);
    batches.get(geo)!.push({ matrix: m, color });
  };
  for (const { x, z, height } of hurdles) {
    part(x, height / 2, z, 3.5, height, 0.68, wood);
    part(x, height, z, 3.55, 0.09, 0.74, gold);
    for (const s of [-1, 1]) part(x + s * 1.4, height / 2, z, 0.15, height, 0.72, iron);
  }
  for (const { x, z, color } of houses) {
    for (const s of [-1, 1]) part(x - 4.24, 1.98, z + s * 0.47, 0.1, 3.96, 0.09, iron);
    for (let j = 1; j <= 12; j++) part(x - 4.24, j * 0.3, z, 0.09, 0.08, 1, gold);
    part(x, 3.48, z, 8.4, 0.24, 10.4, cream);
    part(x, 3.27, z, 8.55, 0.12, 10.5, wood);
    for (const side of [-1, 1]) {
      part(x + side * 4.14, 0.27, z, 0.14, 0.54, 10, wood);
      part(x + side * 4.15, 2.91, z, 0.16, 0.15, 10, gold);
      for (const offset of [-3.8, 0, 3.8]) part(x + side * 4.17, 1.7, z + offset, 0.14, 3.4, 0.16, wood);
      for (const a of [-2.35, 2.35]) {
        part(x + side * 4.28, 1.7, z + a, 0.12, 0.1, 2.35, wood);
        part(x + side * 4.28, 1.7, z + a, 0.12, 1.68, 0.1, wood);
        part(x + side * 4.3, 0.86, z + a, 0.28, 0.14, 2.6, cream);
      }
    }
    part(x, 0.015, z, 7.95, 0.03, 10, 0x935e42);
    part(x - 2.6, 0.49, z, 1.36, 0.98, 3, wood);
    part(x - 2.6, 1, z, 1.45, 0.12, 3.1, gold);
    for (const a of [-1, 1]) {
      part(x + 4 * a, 1.72, z, 0.26, 3.44, 10, color);
      part(x, 3, z + 5 * a, 8, 0.78, 0.28, color);
      part(x, 2.68, z + 5.22 * a, 3, 0.14, 0.56, gold);
      part(x, 3.1, z + 5.19 * a, 2.5, 0.46, 0.12, iron);
      for (const b of [-1, 1]) {
        part(x + b * 2.65, 1.35, z + 5 * a, 2.7, 2.7, 0.26, color);
        part(x + b * 2.65, 1.6, z + 5.16 * a, 1.55, 1.65, 0.12, iron);
        for (const k of [-0.33, 0.33]) part(x + b * 2.65 + k, 1.62, z + 5.24 * a, 0.57, 1.41, 0.06, cream);
        part(x + b * 3.9, 1.85, z + a * 5, 0.24, 3.7, 0.48, wood);
        part(x + b * 1.5, 2.28, z + a * 5.38, 0.38, 0.58, 0.38, gold, sphere);
        part(x + a * 4.14, 1.7, z + b * 2.35, 0.1, 1.7, 2.4, wood);
        part(x + a * 4.22, 1.7, z + b * 2.35, 0.08, 1.55, 2.2, cream);
      }
    }
    for (let i = 0; i < 20; i++) {
      const height = Math.min(3.6, 0.2 * (i + 1));
      part(x + 5, height / 2, z + 4.75 - i * 0.5, 2, height, 0.5, i % 2 ? 0xcc966b : 0xbe8158);
    }
    part(x - 3.65, 4.6, z - 4.5, 0.08, 2, 0.08, iron);
    part(x - 3, 5.24, z - 4.5, 1.32, 0.65, 0.06, color);
  }
  for (const d of outskirts) {
    const { x, z, color } = d;
    part(x, 0.006, z, 20, 0.01, 47, d.name === 'Jade Gardens' ? 0x60815a : 0xc98c61);
    for (const s of [-1, 1]) {
      part(x + s * 9, 0.022, z, 0.21, 0.015, 46, cream);
      for (let i = -2; i <= 2; i++) {
        const tx = x + s * 23,
          tz = z + i * 9;
        part(tx, 1.7, tz, 0.31, 3.4, 0.31, wood);
        for (let j = 0; j < 3; j++)
          part(
            tx + Math.cos(j * 2),
            3.75 + j * 0.43,
            tz + Math.sin(j * 2),
            3.3,
            3,
            3.3,
            d.name === 'Silk Quarter' ? 0xe28a91 : j === 2 ? 0x517940 : 0x284e38,
            sphere,
          );
      }
    }
    for (const a of [-16, 0, 16]) {
      part(x, 6, z + a, 23, 0.045, 0.05, iron);
      for (let j = -5; j <= 5; j++) {
        part(x + j * 2, 5.76, z + a, 0.05, 0.46, 0.05, iron);
        part(x + j * 2, 5.32, z + a, 0.65, 0.84, 0.65, j % 2 ? gold : color, sphere);
        part(x + j * 2, 4.9, z + a, 0.2, 0.16, 0.2, cream);
      }
    }
    const label = document.createElement('canvas');
    label.width = 512;
    label.height = 80;
    const ctx = label.getContext('2d')!;
    ctx.fillStyle = '#22182c';
    ctx.fillRect(0, 0, 512, 80);
    ctx.fillStyle = '#ffda96';
    ctx.font = 'bold 44px Georgia';
    ctx.textAlign = 'center';
    ctx.fillText(d.name.toUpperCase(), 256, 56);
    const tex = new T.CanvasTexture(label);
    tex.colorSpace = T.SRGBColorSpace;
    const sign = new T.Sprite(new T.SpriteMaterial({ map: tex }));
    sign.position.set(x, 6.8, z);
    sign.scale.set(8, 1.25, 1);
    group.add(sign);
  }
  // Clock Court, the fairground, harbour crane and shrine gates.
  part(-52, 11, -24, 5, 22, 5, wood);
  for (const y of [6, 12, 16, 22]) part(-52, y, -24, 5.8, 0.4, 5.8, gold);
  part(-52, 25, -24, 6, 6, 6, iron, spire);
  part(-52, 19, -21.43, 4.4, 4.4, 0.24, cream, sphere);
  part(-52, 19.7, -21.2, 0.12, 1.6, 0.12, iron);
  part(-51.5, 19.3, -21.2, 0.14, 1.2, 0.14, iron, cube, -1);
  const wheel = new T.Group();
  group.add(wheel);
  wheel.position.set(52, 13, -23);
  const rim = new T.Mesh(new T.TorusGeometry(10, 0.24, 6, 72), new T.MeshStandardMaterial({ color: gold }));
  wheel.add(rim);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    const arm = new T.Mesh(cube, new T.MeshStandardMaterial({ color: cream }));
    arm.scale.set(10, 0.09, 0.13);
    arm.rotation.z = a;
    arm.position.set(5 * Math.cos(a), 5 * Math.sin(a), 0);
    wheel.add(arm);
    const gondola = new T.Mesh(sphere, new T.MeshStandardMaterial({ color: i % 2 ? 0xd73348 : 0x46999f }));
    gondola.scale.setScalar(2);
    gondola.position.set(10 * Math.cos(a), 10 * Math.sin(a), 0);
    wheel.add(gondola);
  }
  for (const a of [-1, 1]) part(52 + a * 2, 6.5, -23.6, 0.7, 14, 0.75, iron, cube, a * 0.3);
  part(-52, 8, 75, 2, 16, 2, gold);
  part(-46, 16, 75, 24, 1, 1.4, gold);
  part(-36, 11, 75, 0.12, 10, 0.12, iron);
  part(-52, 0.07, 77, 50, 0.1, 6, 0x337e94);
  for (let i = 0; i < 5; i++)
    part(-52, 4.5 + i * 2, -76, 14 - i * 1.8, 3, 13 - i * 1.6, i % 2 ? wood : iron, spire);
  for (const a of [-1, 1]) part(-52 + 5 * a, 2.5, -76, 0.65, 5, 0.65, wood);
  for (const a of [-1, 1]) {
    part(a * 78.6, 0.7, 0, 1, 1.4, 158, iron);
    part(0, 0.7, a * 78.6, 158, 1.4, 1, iron);
  }
  const structures = new T.MeshLambertMaterial();
  for (const [geo, parts] of batches) {
    const chunks = new Map<string, typeof parts>();
    for (const p of parts) {
      const m = p.matrix.elements;
      const k = Math.round(m[12] / 52) + ',' + Math.round(m[14] / 52);
      if (!chunks.has(k)) chunks.set(k, []);
      chunks.get(k)!.push(p);
    }
    for (const list of chunks.values()) {
      const mesh = new T.InstancedMesh(geo, structures, list.length);
      list.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, new T.Color(color));
      });
      group.add(mesh);
    }
  }
  const cars = Array.from({ length: 6 }, (_, i) => {
    const root = new T.Group();
    group.add(root);
    const box = (x: number, y: number, z: number, w: number, h: number, l: number, c: number) => {
      const m = new T.Mesh(cube, new T.MeshStandardMaterial({ color: c }));
      m.position.set(x, y, z);
      m.scale.set(w, h, l);
      root.add(m);
      return m;
    };
    const truck = i % 2 !== 0;
    const base = box(0, 0.53, 0, 1.6, 0.52, truck ? 3.8 : 2.6, truck ? 0x37766c : 0xbf3c33);
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        box(0.69 * a, 1.2, b * 0.93, 0.09, 1.2, 0.09, iron);
        box(0.8 * a, 0.35, b * 0.93, 0.26, 0.67, 0.55, 0x161524);
      }
    box(0, 1.86, 0, 1.8, 0.14, 2.3, gold);
    if (truck) box(0, 1.15, -1.27, 1.61, 0.8, 1.25, wood);
    return { root, base };
  });
  // Keep skeletal actors close, render distant visitors with instanced body parts.
  const bodies = new T.InstancedMesh(
    new T.CylinderGeometry(0.19, 0.156, 1, 5),
    new T.MeshLambertMaterial(),
    population * 14,
  );
  bodies.frustumCulled = false;
  group.add(bodies);
  const palette = [
    0x992638, 0x195982, 0x287453, 0x292339, 0xffebc2, 0xf7ad32, 0xbf8963, 0x35222a, 0x152035, 0xf5d5a0,
    0x78402b,
  ].map((c) => new T.Color(c));
  const mat = new T.Matrix4(),
    scale = new T.Vector3();
  return (f: Frame | null, tick: number, near: number) => {
    const b = f?.battle;
    group.visible = !!b?.city;
    if (!f || !b?.city) return null;
    wheel.rotation.z = tick * 0.0017;
    b.cars.forEach((v, i) => {
      const c = cars[i];
      c.root.position.set(v.x, (0.05 * Math.sin(tick * 0.42) * v.speed) / 12, v.z);
      c.root.rotation.y = v.yaw;
      c.base.material.color.set(!v.hp ? iron : v.truck ? 0x37766c : 0xbf3c33);
    });
    const ids: number[] = [],
      count = zone(tick, true, b.playlist).crowd;
    bodies.count = 0;
    const angles = new T.Euler(0, 0, 0, 'YXZ');
    const limb = (
      x: number,
      y: number,
      z: number,
      r: number,
      h: number,
      c: number,
      yaw = 0,
      tilt = 0,
      depth = r,
    ) => {
      const i = bodies.count++;
      mat
        .makeRotationFromEuler(angles.set(tilt, yaw, 0))
        .scale(scale.set(r, h, depth))
        .setPosition(x, y, z);
      bodies.setMatrixAt(i, mat);
      bodies.setColorAt(i, palette[c]);
    };
    const ordered: { id: number; d: number }[] = [];
    for (let i = 0; i < count; i++) {
      const p = visitor(i, tick, f.seed);
      const d = (p.x - f.self.x) ** 2 + (p.z - f.self.z) ** 2;
      if (d < (near < 20 ? 44 : 75) ** 2 || i === f.self.cover)
        ordered.push({ id: i, d: i === f.self.cover ? -1 : d });
    }
    ordered.sort((a, b) => a.d - b.d);
    for (const { id, d } of ordered) {
      if (ids.length < near && d < 17 * 17) {
        ids.push(id);
        continue;
      }
      const { x, z, yaw } = visitor(id, tick, f.seed);
      const phase = (tick / hz) * 5.34 + id * 1.87;
      const stride = 0.34 * Math.sin(phase),
        bob = 0.023 * Math.cos(phase * 2),
        sn = Math.sin(yaw),
        cs = Math.cos(yaw);
      const tone = [9, 6, 10, 6][id % 4],
        trousers = (id * 7 + 2) % 6;
      for (const sign of [-1, 1]) {
        const dx = sign * 0.102 * cs,
          dz = -sign * 0.102 * sn;
        const sx = sign * stride * sn,
          sz = sign * stride * cs;
        limb(x + dx + sx * 0.4, 0.46 + bob, z + dz + sz * 0.4, 0.45, 0.83, trousers, yaw, -sign * stride);
        limb(
          x + 2.1 * dx - sx * 0.31,
          1.12 + bob,
          z + 2.1 * dz - sz * 0.31,
          0.35,
          0.64,
          id % 6,
          yaw,
          sign * stride,
        );
        if (d < 24 ** 2) {
          limb(
            x + dx + sx * 0.8 + sn * 0.06,
            0.067,
            z + dz + sz * 0.8 + cs * 0.06,
            0.43,
            0.13,
            8,
            yaw,
            0,
            0.73,
          );
          limb(x + 2.1 * dx - sx * 0.61, 0.79 + bob, z + 2.1 * dz - sz * 0.61, 0.34, 0.14, 7);
          limb(
            x + dx * 0.58 + sn * 0.115,
            1.61 + bob,
            z + dz * 0.58 + cs * 0.115,
            0.24,
            0.06,
            1,
            yaw,
            0,
            0.08,
          );
        }
      }
      limb(x, 1.13 + bob, z, 1.1, 0.7, id % 6, yaw, 0.04, 0.78);
      limb(x, 1.59 + bob, z, 0.72, 0.27, tone);
      limb(x - 0.02 * sn, 1.71 + bob, z - 0.02 * cs, 0.79, 0.12, id % 4 === 3 ? 5 : 7);
      if (d < 24 ** 2) limb(x + sn * 0.14, 1.32 + bob, z + cs * 0.14, 0.4, 0.27, 4, yaw, 0, 0.12);
    }
    bodies.instanceMatrix.needsUpdate = true;
    if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
    return ids;
  };
}
