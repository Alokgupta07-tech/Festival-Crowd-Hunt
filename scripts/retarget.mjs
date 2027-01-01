import { BVHLoader } from 'three/addons/loaders/BVHLoader.js';
import { Vector3, AnimationMixer } from 'three';
import fs from 'node:fs';
const source = process.argv[2] || 'motion';
const out = {};
for (const id of ['01', '03', '04', '05']) {
  const { skeleton, clip } = new BVHLoader().parse(fs.readFileSync(source + '/02_' + id + '.bvh', 'utf8'));
  const root = skeleton.bones[0],
    mx = new AnimationMixer(root);
  mx.clipAction(clip).play();
  const pos = (k) => skeleton.getBoneByName(k).getWorldPosition(new Vector3());
  const frames = [];
  for (let i = 0; i < clip.tracks[0].times.length - 1; i++) {
    mx.setTime(i / 120);
    const side = pos('LeftUpLeg').sub(pos('RightUpLeg')).normalize();
    const up = new Vector3(0, 1, 0);
    const ahead = side.clone().cross(up).normalize();
    const joints = [];
    for (const k of ['Left', 'Right']) {
      const vec = (a, b) =>
        pos(k + b)
          .sub(pos(k + a))
          .normalize();
      const pitch = (v) => Math.atan2(-v.dot(ahead), -v.y);
      const leg = vec('UpLeg', 'Leg'),
        tibia = vec('Leg', 'Foot'),
        arm = vec('Arm', 'ForeArm'),
        fore = vec('ForeArm', 'Hand');
      joints.push(pitch(leg), leg.angleTo(tibia), pitch(arm), -arm.angleTo(fore), Math.asin(arm.dot(side)));
    }
    frames.push([...joints, root.position.y].map((n) => +n.toFixed(3)));
  }
  if (process.env.PROBE) {
    console.log(id, frames.length);
    for (let i = 0; i < frames.length; i += id === '05' ? 70 : 16)
      console.log(i, ...[0, 1, 2, 3, 5, 7, 10].map((k) => frames[i][k].toFixed(1)));
  }
  const [start, n] = { '01': [128, 132], '03': [34, 94], '04': [98, 112], '05': [108, 124] }[id];
  // Sample the useful joint channels at 60 Hz and crossfade the two loop boundaries.
  out[id] = Array.from({ length: n / 2 }, (_, i) =>
    frames[start + 2 * i].slice(0, 10).map((v, j) => {
      const blend = id < '04' ? Math.max(0, 1 - (n / 2 - i) / 7) : 0;
      return +(v * (1 - blend) + (frames[start + 2 * i - n]?.[j] ?? v) * blend).toFixed(3);
    }),
  );
}
fs.writeFileSync('src/royale/capture.json', JSON.stringify(out));
