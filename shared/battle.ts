import { z } from 'zod';
import { hz, visitors, type Body, type Look } from './royale.ts';

export const guns = {
  Pistol: { damage: 28, range: 22, interval: 7, mag: 10, reload: 26, kick: 0.045 },
  Carbine: { damage: 23, range: 32, interval: 3, mag: 24, reload: 36, kick: 0.06 },
  SMG: { damage: 16, range: 15, interval: 2, mag: 30, reload: 32, kick: 0.09 },
  Shotgun: { damage: 72, range: 8, interval: 18, mag: 5, reload: 42, kick: 0.17 },
  Marksman: { damage: 85, range: 44, interval: 24, mag: 4, reload: 48, kick: 0.13 },
  Blade: { damage: 48, range: 2, interval: 10, mag: 0, reload: 0, kick: 0 },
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
export type Item = Gun | Tool | 'Armor' | 'Medkit' | 'Ammo' | 'Grenade' | 'Festival token';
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
  'next',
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
export type Loot = Point & { item: Item; rarity: number; count: number };
export type Effect = Point & {
  kind: 'smoke' | 'grenade' | 'decoy' | 'noise' | 'sensor' | 'blast' | 'shot' | 'trace';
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
export function zone(tick: number) {
  const sec = Math.max(0, tick) / hz;
  const i = stages.filter((s) => s.at <= sec).length - 1;
  const current = stages[i],
    next = stages[i + 1];
  const seconds = Math.max(0, Math.ceil((next?.at ?? 165) - sec));
  return {
    stage: i,
    title: current.title,
    seconds,
    r: current.r,
    next: next?.r ?? 0,
    warning: seconds <= 10,
    crowd: Math.max(0, Math.floor(visitors * (1 - Math.min(1, sec / 120)))),
  };
}
export type BattleFrame = {
  flight?: { seconds: number; riding: boolean; region: number; aboard: number[]; self: number };
  ack: number;
  training: boolean;
  alive: number;
  total: number;
  watching: boolean;
  place: number;
  kills: number;
  hp: number;
  armor: number;
  ammo: number;
  meds: number;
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
  others: { index: number; body: Body; weapon: Gun | null }[];
  loot: Loot[];
  effects: Effect[];
  contacts: Point[];
  weapon: Gun | null;
};
export type Participant = { id: string; look: Look; landing?: number };
