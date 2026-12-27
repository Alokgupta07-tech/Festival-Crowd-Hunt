// node scripts/extract-face.mjs /path/to/three.js/examples/models/gltf/facecap.glb
// Export only 16 facial coefficients. No source mesh, audio or head transforms.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const source = readFileSync(process.argv[2]);
if (
  createHash('sha256').update(source).digest('hex') !==
  '6bfce6d0fcbb5839f5102b79733007859fef7c5df6d9eb49e2264542810b5f64'
)
  throw Error('Unexpected Face Cap sample');
const length = source.readUInt32LE(12);
const gltf = JSON.parse(source.toString('utf8', 20, 20 + length));
const names = gltf.meshes[2].extras.targetNames;
const track = gltf.accessors[gltf.animations[0].samplers[0].output];
const offset = 28 + length + gltf.bufferViews[track.bufferView].byteOffset;
const channels = [
  'eyeBlink_L',
  'eyeBlink_R',
  'browInnerUp',
  'jawOpen',
  'mouthSmile_L',
  'mouthSmile_R',
  'mouthFrown_L',
  'mouthFrown_R',
  'mouthPucker',
  'mouthClose',
  'cheekPuff',
  'noseSneer_L',
  'eyeWide_L',
  'eyeWide_R',
  'browDown_L',
  'browDown_R',
];
const frames = track.count / names.length;
const rows = channels.map((name) =>
  Array.from({ length: frames }, (_, i) => source[offset + i * names.length + names.indexOf(name)]),
);
const result = Array.from({ length: 4 }, (_, row) =>
  Array.from({ length: frames }, (_, i) => rows.slice(row * 4, row * 4 + 4).map((r) => r[i])).flat(),
);
writeFileSync('src/royale/performance.json', JSON.stringify(result) + '\n');
