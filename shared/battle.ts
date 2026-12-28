import { population } from './city.ts';
import { z } from 'zod';
import { hz, visitors, type Body, type Look } from './royale.ts';

export const guns = {
  Pistol: { damage: 28, range: 22, interval: 7, mag: 10, reload: 26, kick: 0.045 },
  Carbine: { damage: 32, range: 54, interval: 2, mag: 30, reload: 42, kick: 0.06 },
  SMG: { damage: 24, range: 23, interval: 2, mag: 25, reload: 42, kick: 0.09 },
  Shotgun: { damage: 72, range: 8, interval: 12, mag: 2, reload: 42, kick: 0.17 },
  Marksman: { damage: 72, range: 100, interval: 8, mag: 10, reload: 56, kick: 0.13 },
  Blade: { damage: 55, range: 2.5, interval: 16, mag: 0, reload: 0, kick: 0 },
};
export type Gun = keyof typeof guns;
export const tools = [
  'Echo scanner',
  'Trace lens',
  'Decoy projector',
  'Noise maker',
  'Smoke device',
  'Motion sensor',
  'Disguise kit',
] as const;
export type Tool = (typeof tools)[number];
export const fittings = ['Sight', 'Magazine', 'Grip', 'Muzzle'] as const;
export type Fitting = (typeof fittings)[number];
export type Item =
  | Fitting
  | 'Bandage'
  | 'Energy drink'
  | Gun
  | Tool
  | 'Armor'
  | 'Medkit'
  | 'Ammo'
  | 'Grenade'
  | 'Festival token'
  | 'Masked Mask';
export const gestures = ['emote', 'bow', 'clap', 'salute', 'point', 'dance', 'cheer', 'shrug'] as const;
export const isGesture = (s: string) => gestures.some((g) => g === s);
export const action = z.enum([
  'pickup',
  'drop',
  'switch',
  'heal',
  'reload',
  'gadget',
  'cycle',
  'grenade',
  'melee',
  'bandage',
  'drink',
  'next',
  'mask',
  'firemode',
  'ride',
  ...gestures,
]);
export type Action = z.infer<typeof action>;
export const aim = z
  .object({
    yaw: z.number().min(-Math.PI).max(Math.PI),
    slope: z.number().min(-0.82).max(0.6).default(0),
    zoom: z.boolean(),
    fire: z.boolean(),
    tick: z.number().int().nonnegative(),
  })
  .strict();
export type Point = { x: number; z: number };
export type Loot = Point & { floor?: number; item: Item; rarity: number; count: number };
export type Effect = Point & {
  kind: 'smoke' | 'grenade' | 'decoy' | 'noise' | 'sensor' | 'blast' | 'shot' | 'trace';
  look?: Look;
  end: number;
  owner: number;
};
export type Inventory = { gun: Gun; mag: number }[];
export const stages = [
  { at: 0, r: 24, title: 'Festival open' },
  { at: 30, r: 18, title: 'Gardens closed' },
  { at: 62, r: 13, title: 'Market lockdown' },
  { at: 92, r: 8, title: 'Promenade only' },
  { at: 120, r: 4, title: 'Final arena' },
  { at: 147, r: 1.6, title: 'Last stand' },
];
const cityStages = [120, 91, 72, 55, 36, 18, 9, 4, 1.6].map((r, i) => ({
  r,
  at: i * 90,
  title: [
    'Festival open',
    'Outer cordon',
    'Quays closed',
    'District gates',
    'Inner wards',
    'Promenade',
    'Clock stage',
    'Final arena',
    'Last stand',
  ][i],
}));
export type Playlist = 'royale' | 'hunt' | 'clash';
export function zone(tick: number, city = false, playlist: Playlist = 'royale') {
  if (playlist !== 'royale')
    return {
      stage: 0,
      title: playlist === 'hunt' ? 'Criminal Hunt' : 'Squad Clash',
      seconds: Math.max(0, Math.ceil((playlist === 'hunt' ? 480 : 360) - tick / hz)),
      r: 120,
      next: 120,
      warning: false,
      crowd: population,
    };

  const phases = city ? cityStages : stages;
  const sec = Math.max(0, tick) / hz;
  const i = phases.filter((s) => s.at <= sec).length - 1;
  const current = phases[i],
    next = phases[i + 1];
  const seconds = Math.max(0, Math.ceil((next?.at ?? (city ? 780 : 165)) - sec));
  return {
    stage: i,
    title: current.title,
    seconds,
    r: current.r,
    next: next?.r ?? 0,
    warning: seconds <= (city ? 45 : 10),
    crowd: Math.max(
      0,
      Math.floor((city ? population : visitors) * (1 - Math.min(1, sec / (city ? 630 : 120)))),
    ),
  };
}
export type BattleFrame = {
  flight?: { seconds: number; riding: boolean; region: number; aboard: number[]; self: number };
  city: boolean;
  custom: boolean;
  team: number;
  bleed: number;
  reviving: number;
  revivable: boolean;
  allies: (Point & { name: string; down: boolean; hp: number })[];
  mask: boolean;
  disguise: number;
  maskReady: number;
  feed: string[];
  headshot: boolean;
  mode: string;
  cars: Vehicle[];
  ride: number;
  ack: number;
  training: boolean;
  alive: number;
  total: number;
  playlist: Playlist;
  role: string;
  scores: number[];
  goals: Point[];
  respawn: number;
  shield: number;
  round: number;
  roundLimit: number;
  standings: string[];
  watching: boolean;
  place: number;
  kills: number;
  hp: number;
  armor: number;
  ammo: number;
  meds: number;
  fittings: Fitting[];
  bandages: number;
  drinks: number;
  boost: number;
  healing: number;
  grenades: number;
  tokens: number;
  bag: Inventory;
  slot: number;
  gadget: Tool;
  charges: number[];
  cooldown: number;
  reloading: number;
  heat: number;
  report: string;
  hit: number;
  shot: number;
  others: { witness: boolean; ally: boolean; index: number; body: Body; weapon: Gun | null }[];
  loot: Loot[];
  effects: Effect[];
  contacts: Point[];
  weapon: Gun | null;
};
export type Participant = { id: string; look: Look; landing?: number };

export type Vehicle = Point & {
  truck: boolean;
  speed: number;
  yaw: number;
  hp: number;
  seats: number[];
  flat: boolean;
};
