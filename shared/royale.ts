import { outskirts, houseAt, hurdleAt, cityFree, floorAt, inWater } from './city.ts';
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
    landing: z.number().int().min(0).max(8).optional(),
    mode: z
      .enum(['battle', 'training', 'host', 'invite', 'hunt', 'clash', 'huntPractice', 'clashPractice', 'cup'])
      .optional(),
    roomCode: z
      .string()
      .regex(/^[A-Z0-9]{6}$/)
      .optional(),
    roundLimit: z.union([z.literal(1), z.literal(3), z.literal(5)]).optional(),
    teamSize: z.union([z.literal(1), z.literal(2), z.literal(4)]).optional(),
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
    revive: z.boolean().optional(),
    stance: z.enum(['stand', 'crouch', 'prone']).optional(),
    lean: z.number().int().min(-1).max(1).optional(),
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
export function openCity(x: number, z: number, r = 0.32, y = 0) {
  return (
    cityFree(x, z, r, y) && !stalls.some((b) => Math.abs(x - b.x) < 1.65 + r && Math.abs(z - b.z) < 2 + r)
  );
}
export function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
export function visitor(i: number, tick: number, seed: number) {
  const outer = i >= visitors ? outskirts[(i - visitors) % 8] : undefined;
  const serial = outer ? Math.floor((i - visitors) / 8) : i;
  // Parallel oval promenades with staggered starts. All paths clear the stalls.
  const lane = serial % (outer ? 8 : 4),
    w = outer ? 2 + lane : 3 + lane,
    h = outer ? 9 + (serial % 5) * 2.75 : 15 + lane * 0.65;
  const dir = lane % 2 === 0 ? 1 : -1;
  const t =
    ((outer ? Math.floor(serial / 8) / 23 : Math.floor(i / 4) / 16) +
      seed * 0.001 +
      lane * 0.13 +
      (dir * tick) / (hz * (50 + lane * 4))) *
    Math.PI *
    2;
  return {
    x: (outer?.x ?? 0) + w * Math.sin(t),
    z: (outer?.z ?? 0) + h * Math.cos(t),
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
    vx: 0,
    vz: 0,
    cover: -1,
    until: 0,
    ready: 0,
    score: 0,
    tagReady: 0,
    down: false,
    kneel: false,
    stance: 'stand' as 'stand' | 'crouch' | 'prone',
    stamina: 180,
    slide: 0,
    lean: 0,
    floor: 0,
    swim: false,
    motion: '',
    motionAt: -100,
    hitAt: -100,
    hitFrom: 0,
    firedAt: -100,
    moveYaw: 0,
    rest: 0,
    still: 0,
    vault: 0,
    direction: 0,
    buffer: 0,
    grace: 0,
    dive: 0,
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
// Normalized stick response, with a small radial dead zone and no walk/run discontinuity.
export function travelSpeed(stick: number, sprint: boolean) {
  const t = Math.max(0, Math.min(1, (stick - 0.06) / 0.94));
  return t * (sprint ? 6.4 : 2.2 + 2.4 * t);
}
export function step(
  p: Body,
  key: Input,
  tick: number,
  seed: number,
  occupied: number | Set<number> = -1,
  count = visitors,
  city = false,
  collision: typeof openCity = openCity,
) {
  const len = Math.hypot(key.x, key.z);
  // A deliberate pose change breaks cover. Holding a pose must not trigger idle blending.
  const poseChange = city && ((key.lean && key.lean !== p.lean) ||
    (key.stance && key.stance !== p.stance));
  if (p.cover >= 0 && (tick >= p.until || len > 0.1 || key.jump || key.tag || poseChange)) {
    p.cover = -1;
    p.ready = tick + hz * 5;
  }
  if (city) {
    p.swim = inWater(p.x, p.z);
    p.lean = key.lean ?? 0;
    if (key.stance === 'crouch' && p.stance === 'stand' && p.speed > 5 && p.y === 0) p.slide = 14;
    p.stance = key.stance ?? 'stand';
    if (p.stance === 'prone' || key.jump) p.slide = 0;
    if (p.swim) {
      p.stance = 'stand';
      p.slide = 0;
      p.dive = key.blend ? Math.min(120, p.dive + 1) : 0;
    } else p.dive = 0;
    p.still = p.stance === 'stand' && !p.lean && len < 0.05 && !p.swim && !p.floor && p.cover < 0 ? p.still + 1 : 0;
  }
  if (
    !p.down &&
    !p.kneel &&
    (key.blend || p.still === 24) &&
    !p.swim &&
    !p.floor &&
    len < 0.1 &&
    p.y === 0 &&
    !key.jump &&
    !key.tag &&
    tick >= p.ready &&
    p.cover < 0
  ) {
    p.cover = nearby(p, tick, seed, occupied, count);
    p.until = tick + hz * 8;
  }
  if (p.cover >= 0) {
    const { x, z, yaw } = visitor(p.cover, tick, seed);
    Object.assign(p, { x, z, yaw, speed: 1.3, vx: 0, vz: 0 });
    p.score++;
    return;
  }
  if (city) {
    if (key.jump) p.buffer = 3;
    if (!p.y) p.grace = 3;
    const h = houseAt(p.x, p.z);
    if (!p.down && !p.kneel && !p.vault && !p.floor && !p.y && p.stance === 'stand') {
      const dir = Math.sign(key.z);
      const obstacle = hurdleAt(p.x, p.z + dir * 0.94);
      if (h && Math.abs(p.x - h.x + 4.52) < 0.26 && Math.abs(p.z - h.z) < 0.58 && key.x > 0.55) {
        p.vault = 45;
        p.motion = 'ladder';
        p.motionAt = tick;
        p.yaw = Math.PI / 2;
        p.x = h.x - 4.56;
        p.z = h.z;
      } else if (
        dir &&
        obstacle &&
        Math.abs(p.x - obstacle.x) < 1.58 &&
        (p.buffer || (obstacle.height === 1 && len > 0.55))
      ) {
        p.direction = dir;
        p.vault = obstacle.height === 1 ? 9 : 18;
        p.motion = p.vault === 9 ? 'vault' : 'mantle';
        p.motionAt = tick;
        p.yaw = dir > 0 ? 0 : Math.PI;
        p.z = obstacle.z - dir * 0.8;
      }
    }
    if (p.vault) {
      const ladder = p.motion === 'ladder',
        high = p.motion === 'mantle',
        frames = ladder ? 45 : high ? 18 : 9;
      const t = 1 - --p.vault / frames;
      p.vy = p.buffer = p.grace = p.slide = 0;
      p.vx = p.vz = 0;
      p.speed = ladder ? 1.6 : high ? 1 : 4;
      if (ladder) {
        p.y = 3.6 * t;
        p.x += Math.max(0, Math.min(1, t * 45 - 40)) * 0.22;
      } else if (high) {
        p.y = Math.min(1, t * 1.4) * 1.9;
        p.z += p.direction * (t > 0.5 ? 0.8 / 9 : 0);
      } else {
        p.z += (p.direction * 1.6) / 9;
        p.y = 1.18 * Math.sin(t * Math.PI);
      }
      if (!p.vault) {
        p.floor = ladder ? 3.6 : high ? 1.9 : 0;
        p.y = 0;
      }
      return;
    }
    const sprint = key.run && len > 0.06 && p.stance === 'stand' && !p.swim && p.rest === 0;
    if (sprint) {
      if (--p.stamina <= 0) p.rest = 80;
    } else {
      p.stamina = Math.min(180, p.stamina + 2.25);
      if (p.rest) p.rest--;
    }
    if (p.buffer && p.grace && !p.swim && p.stance === 'stand') {
      p.vy = 5.2;
      p.buffer = p.grace = 0;
    }
    if (p.buffer) p.buffer--;
    if (p.grace) p.grace--;
    p.vy -= 18 / hz;
    p.y = Math.max(0, p.y + p.vy / hz);
    const ox = p.x,
      oz = p.z;
    const analog = Math.min(1, Math.max(0, (len - 0.06) / 0.94));
    const speed = p.down
      ? 0.6 * analog
      : p.swim
        ? 2 * analog
        : p.stance === 'crouch'
          ? 1.4 * analog
          : p.stance === 'prone'
            ? 0.8 * analog
            : travelSpeed(len, sprint);
    const sx = key.x / (len || 1),
      sz = key.z / (len || 1);
    if (p.slide) {
      const rate = 2 + p.slide-- * 0.35;
      p.vx = Math.sin(p.moveYaw) * rate;
      p.vz = Math.cos(p.moveYaw) * rate;
    } else {
      // Velocity lives in the shared simulation: replaying an input after a correction
      // must produce the same acceleration, stop distance and wall contact.
      const dx = sx * speed - p.vx,
        dz = sz * speed - p.vz;
      const braking = speed < p.speed || sx * p.vx + sz * p.vz < 0;
      const accel = p.y > 0 ? 16 : braking ? 46 : 42;
      const alpha = Math.min(1, accel / hz / (Math.hypot(dx, dz) || 1));
      p.vx += dx * alpha;
      p.vz += dz * alpha;
      if (p.down || p.kneel) {
        const cap = Math.min(1, speed / (Math.hypot(p.vx, p.vz) || 1));
        p.vx *= cap;
        p.vz *= cap;
      }
      if (Math.hypot(p.vx, p.vz) > 0.05) p.moveYaw = Math.atan2(p.vx, p.vz);
    }
    const x = ox + p.vx / hz,
      z = oz + p.vz / hz;
    if (collision(x, oz, 0.32, p.floor)) p.x = x;
    else p.vx = 0;
    if (collision(p.x, z, 0.32, p.floor)) p.z = z;
    else p.vz = 0;
    const next = floorAt(p.x, p.z, p.floor);
    if (next < p.floor - 0.32) p.y += p.floor - next;
    p.floor = next;
    if (!p.y) {
      if (p.vy < -9 && p.stance === 'crouch') {
        p.motion = 'roll';
        p.motionAt = tick;
      }
      p.vy = 0;
    }
    p.speed = Math.hypot(p.x - ox, p.z - oz) * hz;
    if (len > 0.05) p.yaw = p.moveYaw;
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
  if (len > 0.05) p.moveYaw = p.yaw = Math.atan2(key.x, key.z);
}
export function canTag(a: Body, b: Body, tick: number) {
  if (a.cover >= 0 || b.cover >= 0 || tick < a.tagReady || distance(a, b) > 2.5) return false;
  for (let i = 1; i < 12; i++)
    if (!free(a.x + ((b.x - a.x) * i) / 12, a.z + ((b.z - a.z) * i) / 12, 0)) return false;
  return true;
}
