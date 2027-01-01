import * as T from 'three';
import { zone, type Gun } from '../../shared/battle';
import { type Frame, stalls } from '../../shared/royale';

export function armament(root: T.Group) {
  const weapon = new T.Group();
  const metal = new T.MeshStandardMaterial({ color: 0x252631, roughness: 0.37, metalness: 0.5 }),
    trim = new T.MeshStandardMaterial({ color: 0xc18c52 });
  const part = (w: number, h: number, d: number, y: number, z: number, m = metal) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), m);
    mesh.position.set(0, y, z);
    weapon.add(mesh);
    return mesh;
  };
  part(0.09, 0.1, 0.31, 0, 0);
  part(0.07, 0.16, 0.08, -0.08, -0.06, trim).rotation.x = 0.2;
  const barrel = part(0.047, 0.055, 0.39, 0, 0.31),
    mag = part(0.06, 0.17, 0.1, -0.11, 0.09),
    scope = part(0.058, 0.06, 0.22, 0.079, 0.01, trim);
  const grip = part(0.05, 0.16, 0.05, -0.09, 0.21, trim);
  for (let i = 0; i < 6; i++) part(0.094, 0.036, 0.009, 0.026, -0.12 + i * 0.022, trim);
  const muzzle = part(0.058, 0.053, 0.054, 0.014, 0.17, metal);
  part(0.028, 0.018, 0.029, 0.056, 0.124, trim);
  const flash = new T.Mesh(new T.OctahedronGeometry(0.079), new T.MeshBasicMaterial({ color: 0xffdb86 }));
  weapon.add(flash);
  weapon.position.set(-0.12, 1.26, 0.45);
  root.add(weapon);
  weapon.visible = false;
  return (gun: Gun | null, recoil = 0, height = 0, slope = 0, reload = false, mods: string[] = [],lean=0,prone=false) => {
    weapon.visible = !!gun;
    flash.visible = recoil > 0.085;
    flash.position.set(0, 0, gun === 'Pistol' ? 0.22 : 0.55);
    flash.scale.set(1, 1, 1.9);
    muzzle.visible = gun === 'Pistol';
    barrel.visible = mag.visible = gun !== 'Pistol';
    scope.visible = gun === 'Marksman' || mods.includes('Sight');
    mag.scale.y = mods.includes('Magazine') ? 1.5 : 1;
    barrel.scale.z = mods.includes('Muzzle') ? 1.5 : 1;
    grip.visible = mods.includes('Grip');
    weapon.position.x=-.12-lean*.19;
    weapon.rotation.z=lean*.19;
    weapon.position.y = height + (reload ? 1.06 : 1.26);
    weapon.rotation.x = reload ? 0.68 : -recoil - Math.atan(slope);
    weapon.position.z = (prone?1.17:0.45) - recoil * 0.28;
    weapon.scale.z = gun === 'SMG' ? 0.74 : gun === 'Marksman' ? 1.3 : 1;
  };
}
export function surroundings(scene: T.Scene) {
  const group = new T.Group();
  scene.add(group);
  const barrier = new T.Mesh(
    new T.CylinderGeometry(1, 1, 1.4, 96, 1, true),
    new T.MeshBasicMaterial({
      color: 0xf69e4d,
      opacity: 0.17,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  barrier.position.y = 0.7;
  const edge = new T.Mesh(
    new T.RingGeometry(0.988, 1, 96),
    new T.MeshBasicMaterial({ color: 0xffc25d, side: T.DoubleSide }),
  );
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.045;
  const shutters = new T.InstancedMesh(
    new T.BoxGeometry(0.09, 1.45, 4),
    new T.MeshStandardMaterial({ color: 0x322c39 }),
    stalls.length,
  );
  stalls.forEach((s, i) =>
    shutters.setMatrixAt(i, new T.Matrix4().makeTranslation(s.x - Math.sign(s.x) * 1.61, 1.72, s.z)),
  );
  const crates = new T.InstancedMesh(
    new T.BoxGeometry(0.47, 0.32, 0.36),
    new T.MeshStandardMaterial({ color: 0x20222c }),
    160,
  );
  const strips = new T.InstancedMesh(new T.BoxGeometry(0.49, 0.06, 0.38), new T.MeshBasicMaterial(), 160);
  const signals = new T.InstancedMesh(
    new T.SphereGeometry(1, 10, 8),
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.71, depthWrite: false }),
    256,
  );
  const palette = [0xeee1bd, 0x51ec93, 0x6ebcff, 0xc877ff, 0xffac48];
  const object = new T.Object3D();
  group.add(barrier, edge, crates, strips, signals, shutters);
  for (const g of [crates, strips, signals]) g.frustumCulled = false;
  // Each sky ferry folds into a striped canopy as its passenger jumps.
  const craft = Array.from({ length: 48 }, (_, i) => {
    const rig = new T.Group();
    const basket = new T.Mesh(
      new T.CylinderGeometry(0.72, 0.57, 0.55, 12, 1, true),
      new T.MeshStandardMaterial({ color: 0x773923, side: T.DoubleSide }),
    );
    basket.position.y = 0.24;
    const dome = new T.Group();
    const silk = [0xffbd5b, i % 2 ? 0x9c2845 : 0x176462].map(
      (color) => new T.MeshStandardMaterial({ color, side: T.DoubleSide }),
    );
    for (let j = 0; j < 10; j++) {
      dome.add(
        new T.Mesh(new T.SphereGeometry(1, 4, 7, (j * Math.PI) / 5, Math.PI / 5, 0, 1.53), silk[j % 2]),
      );
    }
    dome.position.y = 3;
    const cords = [];
    for (const x of [-1, 1])
      for (const z of [-1, 1])
        cords.push(new T.Vector3(x * 0.32, 1.2, z * 0.2), new T.Vector3(x * 0.69, 3, z * 0.69));
    const lines = new T.LineSegments(
      new T.BufferGeometry().setFromPoints(cords),
      new T.LineBasicMaterial({ color: 0xffdfa2 }),
    );
    rig.add(basket, dome, lines);
    group.add(rig);
    return { rig, basket, dome };
  });
  const beacons = Array.from({ length: 5 }, () => {
    const node = new T.Group();
    const shell = new T.Mesh(new T.OctahedronGeometry(0.41), new T.MeshBasicMaterial({ color: 0xffce56 }));
    const ring = new T.Mesh(
      new T.TorusGeometry(1, 0.055, 6, 32),
      new T.MeshBasicMaterial({ color: 0xffdb8b }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.06;
    node.add(shell, ring);
    group.add(node);
    return { node, shell };
  });
  const marks = Array.from({ length: 20 }, () => {
    const mesh = new T.Mesh(new T.TorusGeometry(0.55, 0.042, 6, 20), new T.MeshBasicMaterial());
    mesh.rotation.x = Math.PI / 2;
    group.add(mesh);
    return mesh;
  });
  return (f: Frame | null) => {
    group.visible = !!f?.battle;
    if (!f?.battle) return;
    const area = zone(f.tick, f.battle.city, f.battle.playlist);
    shutters.visible = area.stage >= 2;
    barrier.scale.set(area.r, 1, area.r);
    edge.scale.set(area.r, area.r, 1);
    const b = f.battle;
    beacons.forEach(({ node, shell }, i) => {
      const g = b.goals[i];
      node.visible = !!g;
      if (g) {
        node.position.set(g.x, 0, g.z);
        shell.position.y = 1.9 + Math.sin(f.tick * 0.08) * 0.12;
        shell.rotation.y = f.tick * 0.05;
      }
    });
    const marked = b.others.filter((q) => q.ally || q.witness);
    marks.forEach((m, i) => {
      const q = marked[i];
      m.visible = !!q;
      if (q) {
        m.material.color.setHex(q.witness ? 0xffce58 : 0x51ffb4);
        m.position.set(q.body.x, q.body.floor + 0.08, q.body.z);
      }
    });
    for (const c of craft) c.rig.visible = false;
    if (b.flight) {
      const flight = b.flight;
      for (const { index, body } of [...b.others, { index: flight.self, body: f.self }]) {
        const c = craft[index];
        c.rig.visible = body.y > 0;
        c.rig.position.set(body.x, body.y, body.z);
        c.basket.visible = flight.aboard.includes(index);
        c.dome.scale.set(1, c.basket.visible ? 1.5 : 0.47, 1);
      }
    }
    crates.count = strips.count = Math.min(b.loot.length, 160);
    for (let i = 0; i < crates.count; i++) {
      const l = b.loot[i];
      object.position.set(l.x, 0.18 + (l.floor ?? 0), l.z);
      object.scale.setScalar(1);
      object.updateMatrix();
      crates.setMatrixAt(i, object.matrix);
      strips.setMatrixAt(i, object.matrix);
      strips.setColorAt(i, new T.Color(palette[l.rarity]));
    }
    signals.count = 0;
    for (const e of b.effects) {
      if (signals.count >= 256) break;
      const size = e.kind === 'smoke' ? 6 : e.kind === 'blast' ? 1.9 : e.kind === 'trace' ? 0.08 : 0.16;
      const color = {
        smoke: 0x9d9baf,
        blast: 0xff6622,
        shot: 0xffcf48,
        noise: 0xf0a32b,
        grenade: 0xff3040,
        trace: 0x63fff3,
        decoy: 0x513452,
        sensor: 0x66ffbe,
      }[e.kind];
      object.position.set(
        e.x,
        e.kind === 'trace' ? 0.08 : e.kind === 'shot' || e.kind === 'smoke' ? 1.15 : 0.28,
        e.z,
      );
      object.scale.setScalar(size);
      object.updateMatrix();
      signals.setMatrixAt(signals.count, object.matrix);
      signals.setColorAt(signals.count++, new T.Color(color));
    }
    for (const g of [crates, strips, signals]) {
      g.instanceMatrix.needsUpdate = true;
      if (g.instanceColor) g.instanceColor.needsUpdate = true;
    }
  };
}
