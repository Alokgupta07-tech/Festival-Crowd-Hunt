import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Shared silhouettes in metres relative to the head pivot.
function cut(style: number) {
  const pieces: T.BufferGeometry[] = [];
  function lock(x: number, y: number, z: number, w: number, h: number, d: number, tilt = 0) {
    pieces.push(new T.SphereGeometry(1, 10, 7).scale(w, h, d).rotateZ(tilt).translate(x, y, z));
  }
  lock(0, 0.229, -0.016, 0.103, 0.084, 0.126);
  lock(0, 0.159, -0.075, 0.094, 0.115, 0.082);
  for (const s of [-1, 1]) lock(0.079 * s, 0.195, -0.024, 0.022, 0.057, 0.09);
  if (style === 0) {
    for (let i = 0; i < 6; i++) lock((i - 2.5) * 0.022, 0.259 - i * 0.002, 0.038, 0.035, 0.049, 0.073, -0.68);
  } else if (style === 1) {
    lock(0, 0.313, -0.086, 0.066, 0.065, 0.066);
    lock(0, 0.277, -0.066, 0.047, 0.04, 0.065);
    for (const s of [-1, 1]) lock(s * 0.087, 0.155, 0.046, 0.008, 0.077, 0.014, s * 0.13);
  } else if (style === 2) {
    for (let i = 0; i < 21; i++) {
      const a = i * 2.4,
        radius = Math.sqrt(i / 21);
      lock(
        0.091 * radius * Math.sin(a),
        0.286 - 0.075 * radius * radius,
        0.105 * radius * Math.cos(a) - 0.014,
        0.044,
        0.043,
        0.048,
      );
    }
  } else {
    lock(0, 0.111, -0.093, 0.107, 0.159, 0.07);
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++)
        lock(s * (0.094 + i * 0.004), 0.119, -0.06 + i * 0.031, 0.024, 0.139, 0.047, s * 0.09);
  }
  return mergeGeometries(pieces);
}
const cuts = [0, 1, 2, 3].map(cut);
const tones = [0x211619, 0x643120, 0x16141b, 0xc28b56].map(
  (color) => new T.MeshStandardMaterial({ color, roughness: 0.72 }),
);
export function hairFor(mesh: T.SkinnedMesh) {
  const hair = new T.Mesh(cuts[0], tones[0]);
  hair.position.y = -0.019;
  mesh.skeleton.getBoneByName('Head')!.add(hair);
  return (style: number) => {
    hair.geometry = cuts[style];
    hair.material = tones[style];
  };
}
