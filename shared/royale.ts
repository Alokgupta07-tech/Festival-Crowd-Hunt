import { royaleFeatures } from './avatar.ts';
import { z } from 'zod';
import { usernameSchema } from './mp.ts';

export const colors = ['coral', 'blue', 'sage', 'ink', 'ivory', 'butter'] as const;
export const choices = {
  build: ['Classic', 'Lean', 'Athletic', 'Full'],
  face: ['Oval', 'Angular', 'Round', 'Long'],
  hair: ['Side sweep', 'High bun', 'Curls', 'Golden bob'],
  cut: ['Tuxedo', 'Brocade coat', 'Waistcoat'],
  tone: ['Porcelain', 'Honey', 'Bronze', 'Umber'],
} as const;
export const wardrobe = z
  .object({
    username: usernameSchema.refine((n) => !/^(admin|moderator|support|staff)|fuck|shit|nazi/i.test(n)),
    shirt: z.enum(colors),
    pants: z.enum(colors),
    practice: z.boolean(),
    landing: z.number().int().min(0).max(2).optional(),
    mode: z.enum(['battle', 'training']).optional(),
    features: royaleFeatures.optional(),
  })
  .strict();
export type Look = Pick<z.infer<typeof wardrobe>, 'shirt' | 'pants' | 'features'>;
export const input = z
  .object({
    x: z.number().min(-1).max(1),
    z: z.number().min(-1).max(1),
    run: z.boolean(),
    jump: z.boolean(),
    blend: z.boolean(),
    tag: z.boolean(),
    seq: z.number().int().min(0).max(2147483647).optional(),
  })
  .strict();
export type Input = z.infer<typeof input>;
export const idle: Input = { x: 0, z: 0, run: false, jump: false, blend: false, tag: false };
export const hz = 20,
  duration = 90 * hz,
  visitors = 64;
export const stalls = [-1, 1].flatMap((s) => [-15, -9, -3, 3, 9, 15].map((z) => ({ x: s * 9, z })));
type Point = { x: number; z: number };
export function free(x: number, z: number, r = 0.32) {
  return (
    Math.abs(x) < 13 - r &&
    Math.abs(z) < 19 - r &&
    !stalls.some((b) => Math.abs(x - b.x) < 1.65 + r && Math.abs(z - b.z) < 2 + r)
  );
}
export function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
export function visitor(i: number, tick: number, seed: number) {
  // Parallel oval promenades with staggered starts. All paths clear the stalls.
  const lane = i % 4,
    w = 3 + lane,
    h = 15 + lane * 0.65;
  const dir = lane % 2 === 0 ? 1 : -1;
  const t =
    (Math.floor(i / 4) / 16 + seed * 0.001 + lane * 0.13 + (dir * tick) / (hz * (50 + lane * 4))) *
    Math.PI *
    2;
  return {
    x: w * Math.sin(t),
    z: h * Math.cos(t),
    yaw: Math.atan2(dir * w * Math.cos(t), -dir * h * Math.sin(t)),
    features: {
      build: Math.floor(i / 5) % 4,
      face: (i * 7 + Math.floor(i / 4)) % 4,
      hair: (i + Math.floor(i / 8)) % 4,
      cut: Math.floor(i / 4) % 3,
      tone: Math.floor(i / 3) % 4,
    },
    shirt: colors[i % 6],
    pants: colors[(i * 7 + 2) % 6],
  };
}
export function spawn(side: number, look: Look) {
  return {
    ...look,
    x: 0,
    y: 0,
    z: side ? -5 : 5,
    yaw: side ? 0 : Math.PI,
    vy: 0,
    speed: 0,
    cover: -1,
    until: 0,
    ready: 0,
    score: 0,
    tagReady: 0,
  };
}
export type Body = ReturnType<typeof spawn>;
export type Frame = {
  battle?: import('./battle.ts').BattleFrame;
  tick: number;
  seed: number;
  self: Body;
  rival: Body | null;
  practice: boolean;
};
export function nearestGuest(
  p: Point,
  tick: number,
  seed: number,
  occupied: number | Set<number> = -1,
  count = visitors,
) {
  let best = Infinity,
    id = -1;
  for (let i = 0; i < count; i++) {
    const d = distance(p, visitor(i, tick, seed));
    if ((typeof occupied === 'number' ? i !== occupied : !occupied.has(i)) && d < best) {
      best = d;
      id = i;
    }
  }
  return { id, metres: best };
}
export const blendRange = 1.85;
export function nearby(
  p: Point,
  tick: number,
  seed: number,
  occupied: number | Set<number> = -1,
  count = visitors,
) {
  const guest = nearestGuest(p, tick, seed, occupied, count);
  return guest.metres < blendRange ? guest.id : -1;
}
export function step(
  p: Body,
  key: Input,
  tick: number,
  seed: number,
  occupied: number | Set<number> = -1,
  count = visitors,
) {
  const len = Math.hypot(key.x, key.z);
  if (p.cover >= 0 && (tick >= p.until || len > 0.1 || key.jump || key.tag)) {
    p.cover = -1;
    p.ready = tick + hz * 5;
  }
  if (key.blend && len < 0.1 && p.y === 0 && !key.jump && !key.tag && tick >= p.ready && p.cover < 0) {
    p.cover = nearby(p, tick, seed, occupied, count);
    p.until = tick + hz * 8;
  }
  if (p.cover >= 0) {
    const { x, z, yaw } = visitor(p.cover, tick, seed);
    Object.assign(p, { x, z, yaw, speed: 1.3 });
    p.score++;
    return;
  }
  if (key.jump && p.y === 0) p.vy = 5.1;
  p.vy -= 14 / hz;
  p.y = Math.max(0, p.y + p.vy / hz);
  if (!p.y) p.vy = 0;
  const stride = (key.run ? 5.6 : 2.55) / hz / Math.max(1, len);
  const x = p.x + stride * key.x,
    z = p.z + stride * key.z;
  const ox = p.x,
    oz = p.z;
  if (free(x, p.z)) p.x = x;
  if (free(p.x, z)) p.z = z;
  p.speed = Math.hypot(p.x - ox, p.z - oz) * hz;
  if (len > 0.05) p.yaw = Math.atan2(key.x, key.z);
}
export function canTag(a: Body, b: Body, tick: number) {
  if (a.cover >= 0 || b.cover >= 0 || tick < a.tagReady || distance(a, b) > 2.5) return false;
  for (let i = 1; i < 12; i++)
    if (!free(a.x + ((b.x - a.x) * i) / 12, a.z + ((b.z - a.z) * i) / 12, 0)) return false;
  return true;
}
