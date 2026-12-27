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

// Deform in bind space before skeletal skinning. UV.y staggers expressions.
export const expression = `
garment = vec4(position,uv.x);
if ((uv.x==3.0 || uv.x==6.0) && position.z>.032 && position.y>1.49) {
  float clock = elapsed + uv.y;
  float side = abs(position.x);
  float blink = 1.-smoothstep(.012,.105,abs(mod(clock,3.79)-.13));
  float eye = 1.-smoothstep(.011,.027,length(vec2((side-.0325)*.72,position.y-1.618)));
  if (uv.x==6.) {
    transformed.y=mix(position.y,1.616,blink);
    transformed.z-=blink*.016;
    garment.x-=.0028*tanh(4.*sin(clock*1.67));
  } else {
    transformed.y+=eye*blink*(1.616-position.y);
    transformed.z+=eye*blink*.003;
    float smile=smoothstep(.15,.94,sin(clock*1.09));
    float lips=1.-smoothstep(.004,.026,length(vec2(side-.021,position.y-1.538)));
    transformed.y+=smile*lips*.005;
    transformed.x+=sign(position.x)*smile*lips*.002;
    transformed.y+=.002*sin(clock*1.7)*(1.-smoothstep(.005,.018,abs(position.y-1.645)));
  }
}`;
export const complexion = `
  float cheek=1.-smoothstep(.006,.042,length(vec2(side-.047,h-1.586)));
  diffuseColor.rgb *= vec3(1.+.085*cheek,1.-.075*cheek,1.-.051*cheek);
  diffuseColor.rgb *= 1.+(detail.r-.5)*.29+(detail.g-.5)*.085-detail.b*(.13+.38*cheek);
  float lip=1.-smoothstep(.007,.013,length(vec2(side*.43,h-1.538)));
  diffuseColor.rgb *= mix(vec3(1.),vec3(.88,.43,.46),lip);
  float brow=1.-smoothstep(.001,.005,abs(h-1.643+.36*abs(side-.034)));
  diffuseColor.rgb *= 1.-.69*brow*smoothstep(.009,.022,side)*(1.-smoothstep(.043,.063,side));
`;
