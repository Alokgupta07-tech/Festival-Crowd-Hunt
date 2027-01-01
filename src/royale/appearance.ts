import * as T from 'three';

// Shoulder, waist, hip and limb proportions. Keep the head, feet and
// collision envelope fixed. Scale each leg around its own centre line.
const builds = [
  [1, 1, 1, 1],
  [0.89, 0.83, 0.91, 0.87],
  [1.2, 1.03, 1.05, 1.13],
  [1.09, 1.29, 1.16, 1.15],
];
export function proportions(part: number, x: number, y: number, build: number) {
  const [chest, waist, hips, limb] = builds[build];
  const width = T.MathUtils.lerp(
    T.MathUtils.lerp(hips, waist, T.MathUtils.smoothstep(y, 0.86, 1.07)),
    chest,
    T.MathUtils.smoothstep(y, 1.07, 1.31),
  );
  if (part === 1) return [x * T.MathUtils.lerp(width, 1, T.MathUtils.smoothstep(y, 1.38, 1.46)), width];
  if (part === 2) {
    const factor = T.MathUtils.smoothstep(y, 0.14, 0.82);
    const pivot = Math.sign(x) * 0.098;
    return [T.MathUtils.lerp(x, pivot * hips + (x - pivot) * limb, factor), 1 + (hips - 1) * factor];
  }
  if (part === 5 || (part === 4 && Math.abs(x) > 0.18 && y < 0.8)) {
    const shift = Math.sign(x) * 0.21 * (Math.max(width, hips) - 1);
    return [x + shift, limb];
  }
  return [x, 1];
}

// Tileable skin detail in bind space. Channels hold pigment variation,
// microrelief and sparse freckle coverage. Mips filter pores at a distance.
export function skinTexture() {
  const size = 512,
    pixels = new Uint8Array(size * size * 4);
  let seed = 73891;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const grain = Float32Array.from({ length: size * size }, random);
  const at = (x: number, y: number) => grain[(y & 511) * size + (x & 511)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      let pigment = 0;
      for (const n of [4, 16, 64]) {
        const a = Math.floor(x / n),
          b = Math.floor(y / n),
          cells = size / n;
        const get = (u: number, v: number) => at(u % cells, v % cells);
        const tx = T.MathUtils.smoothstep(x % n, 0, n),
          ty = T.MathUtils.smoothstep(y % n, 0, n);
        pigment += T.MathUtils.lerp(
          T.MathUtils.lerp(get(a, b), get(a + 1, b), tx),
          T.MathUtils.lerp(get(a, b + 1), get(a + 1, b + 1), tx),
          ty,
        );
      }
      pixels[i] = Math.round(pigment * 85);
      pixels[i + 1] = Math.round(255 * at(x, y));
      pixels[i + 3] = 255;
    }
  for (let k = 0; k < 430; k++) {
    const x = random() * size,
      y = random() * size,
      r = 0.7 + random() * 2;
    for (let u = Math.floor(x) - 3; u <= x + 3; u++)
      for (let v = Math.floor(y) - 3; v <= y + 3; v++) {
        const i = ((v & 511) * size + (u & 511)) * 4 + 2;
        pixels[i] = Math.max(pixels[i], 220 * (1 - T.MathUtils.smoothstep(Math.hypot(u - x, v - y), 0, r)));
      }
  }
  const map = new T.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

// Generate a seamless 30 Hz idle expression with slightly staggered eyelids.
export function captureMap() {
  const samples = new Uint8Array(335 * 16);
  for (let i = 0; i < 335; i++) {
    const phase = (2 * Math.PI * i) / 335;
    const wave = (n: number, b = 0) => 0.5 + 0.5 * Math.sin(phase * n + b);
    const pulse = (c: number, w: number) => Math.exp(-(((i - c) / w) ** 2));
    const blink = (delay: number) =>
      pulse(31 + delay, 2.5) + pulse(127 + delay, 2.8) + pulse(139 + delay, 2) + pulse(251 + delay, 2.9);
    const smile = 0.35 * pulse(92, 22) + 0.26 * pulse(212, 26);
    const channels = [
      blink(0),
      blink(0.35),
      0.19 * wave(3),
      0.09 * wave(5),
      smile,
      smile * 0.9,
      0.16 * wave(4, 0.1),
      0.12 * wave(3, 0.45),
      0.14 * wave(3, 0.6),
      0.08 * wave(4),
      0.08 * wave(2),
      0.12 * wave(3, 1.5),
      0.15 * wave(4),
      0.17 * wave(4, 0.3),
      0.18 * wave(3, 0.7),
      0.16 * wave(3, 0.85),
    ];
    channels.forEach(
      (v, c) => (samples[4 * (335 * (c >> 2) + i) + (c % 4)] = Math.round(Math.min(1, v) * 255)),
    );
  }
  const map = new T.DataTexture(samples, 335, 4);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export const expression = `
faceUV=headUV;
garment = vec4(position,uv.x);
if ((uv.x==3.0 || uv.x==6.0) && position.z>.032 && position.y>1.49) {
  float frame = mod((elapsed+uv.y)*30.,335.);
  float u=(frame+.5)/335.;
  float fade=smoothstep(0.,7.,min(frame,335.-frame));
  vec4 eyes=texture2D(capture,vec2(u,.125))*fade;
  vec4 lips=texture2D(capture,vec2(u,.375))*fade;
  vec4 jaw=texture2D(capture,vec2(u,.625))*fade;
  vec4 brow=texture2D(capture,vec2(u,.875))*fade;
  float side=abs(position.x);
  float left=step(0.,position.x);
  float blink=smoothstep(.07,.76,mix(eyes.y,eyes.x,left));
  float wide=mix(brow.y,brow.x,left);
  float eye=1.-smoothstep(.011,.027,length(vec2((side-.0325)*.72,position.y-1.618)));
  if (uv.x==6.) {
    transformed.y=mix(position.y,1.616,blink);
    transformed.z-=blink*.016;
  } else {
    transformed.y+=eye*(blink-.25*wide)*(1.616-position.y);
    transformed.z+=eye*blink*.003;
    float smile=mix(lips.y,lips.x,left)-mix(lips.w,lips.z,left);
    float corner=1.-smoothstep(.004,.026,length(vec2(side-.021,position.y-1.538)));
    float mouth=1.-smoothstep(.01,.036,length(vec2(side,position.y-1.538)));
    transformed.y+=smile*corner*.007;
    transformed.x+=sign(position.x)*smile*corner*.004-jaw.x*mouth*position.x*.31;
    transformed.z+=jaw.x*mouth*.008;
    transformed.y-=max(0.,eyes.w-jaw.y)*.012*(1.-smoothstep(1.531,1.546,position.y));
    transformed.z+=jaw.z*.006*(1.-smoothstep(.012,.039,length(vec2(side-.045,position.y-1.574))));
    transformed.y+=jaw.w*.003*(1.-smoothstep(.009,.026,length(vec2(side,position.y-1.575))));
    transformed.y+=(eyes.z*.006-mix(brow.w,brow.z,left)*.005)*(1.-smoothstep(.005,.019,abs(position.y-1.645)));
  }
}`;
export const complexion = `
  float cheek=1.-smoothstep(.006,.042,length(vec2(side-.047,h-1.586)));
  vec3 pigment=clamp(albedo/vec3(.69,.39,.247),vec3(.09),vec3(1.7));
  float coverage=smoothstep(.0,.04,min(faceUV.x,faceUV.y))*smoothstep(1.49,1.53,h);
  diffuseColor.rgb*=mix(vec3(1.),pigment,coverage*.93);
  diffuseColor.rgb*=vec3(1.+.065*cheek,1.-.035*cheek,1.-.025*cheek);
  diffuseColor.rgb*=1.+(detail.r-.5)*.16+(detail.g-.5)*.075-detail.b*.12;
  // Warm cheeks, shaded eye sockets, a subtle lip edge and jaw occlusion.
  float socket=length(vec2((side-.033)*.71,h-1.621));
  float lip=smoothstep(.009,.0+0.010,.010-abs(h-1.539+.1*side));
  float mouth=1.-smoothstep(.009,.026,side);
  float jawShade=smoothstep(1.50,1.56,h);
  diffuseColor.rgb*=.83+.17*jawShade;
  diffuseColor.rgb*=1.-.21*(1.-smoothstep(.009,.022,socket));
  diffuseColor.rgb*=mix(vec3(1.),vec3(.76,.48,.49),lip*mouth);
  float brow=1.-smoothstep(.001,.005,abs(h-1.643+.36*abs(side-.034)));
  diffuseColor.rgb*=1.-.69*brow*smoothstep(.009,.022,side)*(1.-smoothstep(.043,.063,side));
`;
