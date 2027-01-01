import { Strands } from './strands';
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
  const geometry = mergeGeometries(pieces);
  const p = geometry.getAttribute('position');
  const sway = p.clone(),
    lift = p.clone();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const strand = 0.9 + 0.1 * Math.sin(p.getX(i) * 46 + p.getZ(i) * 23);
    const loose = (1 - T.MathUtils.smoothstep(y, -0.035, 0.19)) * [0.004, 0.013, 0.012, 0.056][style];
    const tip = T.MathUtils.smoothstep(y, 0.24, 0.36) * [0.006, 0.01, 0.015, 0.005][style];
    sway.setXYZ(i, (loose + tip) * strand, 0, 0);
    lift.setXYZ(i, 0, 0.32 * loose + tip, -loose * 0.93);
  }
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = [sway, lift];
  return geometry;
}
const distantHair = new T.SphereGeometry(1,8,6).scale(.104,.103,.133).translate(0,.224,-.026);
const cuts = [0, 1, 2, 3].map(cut);
const tones = [0x211619, 0x643120, 0x16141b, 0xc28b56].map(
  (color) => new T.MeshStandardMaterial({ color, roughness: 0.72 }),
);
export function hairFor(mesh: T.SkinnedMesh, detailed = false, helmet = false) {
  const hair = new T.Mesh(cuts[0], tones[0]);
  hair.visible = !helmet;
  hair.position.y = -0.019;
  mesh.skeleton.getBoneByName('Head')!.add(hair);
  const strands = detailed ? new Strands(helmet?116:192) : null;
  if (strands) hair.add(strands.lines);
  let spring = new HairSpring();let styleIndex=0;
  return {
    update(dt: number, turn: number, speed: number, vertical: number, reset: boolean) {
      if (reset) spring = new HairSpring();
      spring.step(dt, turn, speed, vertical);
      if(strands?.lines.visible&&hair.visible)strands.update(dt, turn, speed, vertical, reset);
      hair.morphTargetInfluences![0] = spring.sway;
      hair.morphTargetInfluences![1] = spring.lift;
    },
    expose(visible:boolean, close:boolean){hair.visible=visible;if(strands)strands.lines.visible=close},
    detail(close:boolean){hair.geometry=close?cuts[styleIndex]:distantHair;},
    style(style: number) {
      styleIndex=style;
      strands?.groom(style);
      hair.geometry = cuts[style];
      hair.material = tones[style];
    },
  };
}

// A damped spring per actor. Fixed maximum substeps keep the response
// stable when the renderer drops frames. Roots stay attached to the scalp.
export class HairSpring {
  sway = 0;
  lift = 0;
  private vx = 0;
  private vy = 0;
  step(dt: number, turn: number, speed: number, vertical: number) {
    const steps = Math.max(1, Math.ceil(dt * 120));
    const h = dt / steps;
    const x = T.MathUtils.clamp(turn * 0.14, -1, 1);
    const y = T.MathUtils.clamp(speed * 0.12 - vertical * 0.16, -1, 1);
    for (let i = 0; i < steps; i++) {
      this.vx += ((x - this.sway) * 165 - 15 * this.vx) * h;
      this.vy += ((y - this.lift) * 135 - 12 * this.vy) * h;
      this.sway += h * this.vx;
      this.lift += h * this.vy;
    }
  }
}
