import type { PlayerProfile } from './mp.ts';
export const day = 86400000,
  epoch = Date.UTC(2026, 11, 28),
  length = 42 * day;
export const seasonId = (at: number) => Math.max(1, 1 + Math.floor((at - epoch) / length));
export const tiers = ['Chalk', 'Lantern', 'Ribbon', 'Mask', 'Troupe', 'Ringmaster', 'Monarch', 'Legend'];
export function rankName(points: number) {
  const i = Math.min(23, Math.max(0, Math.floor(points / 100)));
  return tiers[Math.floor(i / 3)] + ' ' + ['III', 'II', 'I'][i % 3];
}
export type Result = {
  mode: 'royale' | 'hunt' | 'clash';
  win: boolean;
  draw: boolean;
  kills: number;
  deaths: number;
  damage: number;
  tasks: number;
  revives: number;
  place: number;
  cover: number;
  left: boolean;
};
const metrics = [
  'games',
  'wins',
  'kills',
  'damage',
  'tasks',
  'cover',
  'hunt',
  'clash',
  'royale',
  'top5',
] as const;
type Stat = (typeof metrics)[number];
type Stats = Record<Stat, number>;
const blank = (): Stats => ({
  games: 0,
  wins: 0,
  kills: 0,
  damage: 0,
  tasks: 0,
  cover: 0,
  hunt: 0,
  clash: 0,
  royale: 0,
  top5: 0,
});
export type Season = {
  id: number;
  huntPoints: number;
  huntWins: number;
  rating: number;
  xp: number;
  paid: boolean;
  claimed: number[];
  day: number;
  week: number;
  daily: Stats;
  weekly: Stats;
  total: Stats;
  deaths: number;
  places: number;
  history: Result[];
};
export type Board = { username: string; rating: number; wins: number; games: number };
export function current(old: Season | undefined, at: number): Season {
  const id = seasonId(at),
    d = Math.floor(at / day),
    week = Math.floor((at - epoch) / (7 * day));
  if (!old || old.id !== id)
    return {
      id,
      huntPoints: 0,
      huntWins: 0,
      rating: old ? Math.floor(old.rating * 0.6 ** Math.max(1, id - old.id)) : 0,
      xp: 0,
      paid: false,
      claimed: [],
      day: d,
      week,
      daily: blank(),
      weekly: blank(),
      total: blank(),
      deaths: 0,
      places: 0,
      history: [],
    };
  return {
    ...old,
    day: d,
    week,
    daily: d === old.day ? old.daily : blank(),
    weekly: week === old.week ? old.weekly : blank(),
  };
}
const goals: [Stat, number][][] = [
  [
    ['games', 1],
    ['kills', 3],
    ['cover', 20],
  ],
  [
    ['games', 8],
    ['wins', 2],
    ['damage', 500],
    ['tasks', 3],
    ['clash', 2],
  ],
  [
    ['games', 50],
    ['wins', 10],
    ['kills', 80],
    ['damage', 5000],
    ['tasks', 15],
    ['hunt', 8],
    ['royale', 12],
    ['clash', 8],
  ],
];
export function missions(s: Season) {
  return goals.flatMap((row, i) =>
    row.map(([stat, target]) => ({
      stat,
      target,
      period: ['Daily', 'Weekly', 'Season'][i],
      xp: [50, 150, 400][i],
      progress: [s.daily, s.weekly, s.total][i][stat],
    })),
  );
}
export function achievements(s: Season) {
  return metrics.flatMap((key, i) =>
    [1, 3, 6, 12, 25, 50].map((n) => {
      const target = n * [1, 1, 2, 100, 1, 10, 1, 1, 1, 1][i];
      return { key, target, done: s.total[key] >= target };
    }),
  );
}
export function progress(old: Season | undefined, r: Result, at: number) {
  const prior = current(old, at);
  if (r.left)
    return { ...prior, rating: prior.total.games < 5 ? prior.rating : Math.max(0, prior.rating - 20) };
  const add = (s: Stats) => ({
    ...s,
    games: s.games + 1,
    wins: s.wins + Number(r.win),
    damage: s.damage + r.damage,
    kills: s.kills + r.kills,
    tasks: s.tasks + r.tasks,
    cover: s.cover + r.cover,
    [r.mode]: s[r.mode] + 1,
    top5: s.top5 + Number(r.mode === 'royale' && r.place <= 5),
  });
  const next = {
    ...prior,
    daily: add(prior.daily),
    weekly: add(prior.weekly),
    total: add(prior.total),
    deaths: prior.deaths + r.deaths,
    places: prior.places + r.place,
    history: [r, ...prior.history].slice(0, 3),
  };
  if (r.mode === 'hunt') {
    next.huntWins = (prior.huntWins ?? 0) + Number(r.win);
    next.huntPoints = (prior.huntPoints ?? 0) + (r.win ? 10 : 0) + Math.min(6, r.tasks * 2 + r.kills);
  }
  const before = missions(prior);
  const bonus = missions(next).reduce(
    (n, m, i) => n + (m.progress >= m.target && before[i].progress < m.target ? m.xp : 0),
    0,
  );
  next.xp +=
    50 +
    bonus +
    Math.min(120, r.kills * 10 + Math.floor(r.damage / 20) + 15 * r.tasks + 25 * r.revives) +
    (r.win ? (prior.daily.wins ? 60 : 140) : 0) +
    (r.mode === 'royale' ? Math.max(0, 25 - r.place) : 0);
  const delta = (r.win ? 42 : r.draw ? 6 : -18) + Math.min(15, 3 * (r.kills + r.tasks));
  const floor =
    prior.total.games < 5
      ? prior.rating
      : prior.rating % 100 === 0
        ? Math.max(0, prior.rating - 1)
        : Math.floor(prior.rating / 100) * 100;
  next.rating = Math.min(2399, Math.max(floor, prior.rating + delta));
  return next;
}
export const passTier = (s: Season) => Math.min(60, Math.floor(s.xp / 200));
export const freeTier = (n: number) => n % 5 === 0 || n % 5 === 2;
export const prize = (n: number) => (n % 10 === 0 ? 100 : 25);
export function claim(p: PlayerProfile, id: number, n: number, at: number): PlayerProfile {
  const s = current(p.season, at);
  if (s.id !== id || !Number.isInteger(n) || n < 0 || n > passTier(s)) return p;
  if (!n) return s.paid || p.coins < 500 ? p : { ...p, coins: p.coins - 500, season: { ...s, paid: true } };
  if (s.claimed.includes(n) || (!freeTier(n) && !s.paid)) return p;
  return { ...p, coins: p.coins + prize(n), season: { ...s, claimed: [...s.claimed, n] } };
}
