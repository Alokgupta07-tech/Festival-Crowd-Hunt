import { it, expect } from 'vitest';
import { Battle } from '../../server/mp/battle';
import { freshProfile, settled } from '../../server/mp/store';
import {
  claim,
  current,
  epoch,
  length,
  rankName,
  passTier,
  achievements,
  missions,
  progress,
  freeTier,
  type Result,
} from '../../shared/season';
import { hz } from '../../shared/royale';
const setup = (mode: 'hunt' | 'clash') => {
  const g = new Battle(
    Array.from({ length: mode === 'hunt' ? 20 : 16 }, (_, i) => ({
      id: String(i),
      look: { shirt: 'blue', pants: 'ink' },
    })),
    false,
    7,
  );
  g.configurePlaylist(mode);
  g.embark();
  return g;
};
it('conceals criminals, marks shots for two seconds and hides blended players', () => {
  const g = setup('hunt');
  const criminals = g.players.filter((p) => !p.team);
  expect(criminals.length).toBe(4);
  const c = criminals[0],
    w = g.players.find((p) => p.team)!;
  expect(g.frame(w).battle!.allies).toEqual([]);
  expect(g.frame(c).battle!.allies).toHaveLength(3);
  const seen = () => g.frame(w).battle!.others.find((q) => q.index === c.index);
  expect(seen()!.witness).toBe(false);
  g.use(c, 'mask');
  expect(c.disguise).toBeGreaterThan(480 * hz);
  c.aim.yaw = 0;
  g.fire(c);
  expect(c.disguise).toBe(0);
  expect(seen()!.witness).toBe(true);
  g.tick += 2 * hz;
  expect(seen()!.witness).toBe(false);
  c.body.cover = 10;
  expect(seen()).toBeUndefined();
});
for (const team of [0, 1])
  it('can win Hunt by objectives without firing on side ' + team, () => {
    const g = setup('hunt'),
      p = g.players.find((q) => q.team === team)!;
    const goals = g.objectives(p);
    expect(goals.length).toBe(team ? 5 : 3);
    for (const marker of [...goals]) {
      Object.assign(p.body, marker);
      g.use(p, 'pickup');
      g.use(p, 'pickup');
    }
    expect(g.done()).toBe(true);
    expect(g.winnerTeam()).toBe(team);
    expect(g.scores[team]).toBe(team ? 5 : 3);
    expect(p.shot).toBeLessThan(0);
  });
it('gives guests a short-range baton rather than a gun', () => {
  const g = setup('hunt'),
    guest = g.players.find((p) => p.team)!,
    c = g.players.find((p) => !p.team)!;
  // Keep other randomly assigned Criminals out of the baton arc.
  for (const other of g.players) if (other !== c && !other.team) other.body.x = 6;
  Object.assign(guest.body, { x: 0, z: 2 });
  Object.assign(c.body, { x: 0, z: 0 });
  guest.aim.yaw = 0;
  g.fire(guest);
  expect(guest.bag[0].mag).toBe(10);
  expect(c.hp).toBe(0);
});
it('respawns defeated guests and awards Clash to the higher score after six minutes', () => {
  const g = setup('clash'),
    a = g.players.find((p) => p.team)!,
    b = g.players.find((p) => !p.team)!;
  expect(g.players.filter((q) => q.team === 0)).toHaveLength(8);
  g.damage(a, 150, b);
  expect(a.hp).toBe(100);
  g.tick = 65;
  g.damage(a, 150, b);
  expect(g.frame(a).battle!.respawn).toBe(80);
  expect(g.done()).toBe(false);
  for (let i = 0; i < 80; i++) g.advance();
  expect(a.hp).toBe(100);
  expect(g.scores).toEqual([1, 0]);
  g.tick = 360 * hz;
  expect(g.done()).toBe(true);
  expect(g.winnerTeam()).toBe(0);
});
const r: Result = {
  mode: 'clash',
  win: true,
  draw: false,
  kills: 3,
  deaths: 1,
  damage: 300,
  tasks: 0,
  revives: 0,
  place: 1,
  cover: 0,
  left: false,
};
const profile = freshProfile(
  { id: 'guest:sample', name: null, email: null, isGuest: true, avatarUrl: null },
  'Lantern',
);
it('keeps distinct divisions, resets at six weeks and carries over sixty percent', () => {
  expect(new Set(Array.from({ length: 24 }, (_, i) => rankName(i * 100))).size).toBe(24);
  const s = progress(undefined, r, epoch);
  expect(s.total.wins).toBe(1);
  expect(missions(s)).toHaveLength(16);
  expect(achievements(s)).toHaveLength(60);
  const next = current(s, epoch + length);
  expect(next.rating).toBe(Math.floor(s.rating * 0.6));
  expect(next.total.games).toBe(0);
  expect(next.id).toBe(s.id + 1);
  expect(next.paid).toBe(false);
});
it('checks tier, period, balance and repeated pass redemptions', () => {
  const s = { ...current(undefined, epoch), xp: 400 };
  const p = { ...profile, season: s, coins: 600 };
  expect(Array.from({ length: 60 }, (_, i) => i + 1).filter(freeTier)).toHaveLength(24);
  expect(passTier(s)).toBe(2);
  for (const n of [1, -1, 3, NaN, 1.5]) expect(claim(p, 1, n, epoch)).toBe(p);
  const paid = claim(p, 1, 0, epoch);
  expect(paid.coins).toBe(100);
  expect(claim(paid, 1, 0, epoch)).toBe(paid);
  const first = claim(paid, 1, 1, epoch);
  expect(first.coins).toBe(125);
  expect(claim(first, 1, 1, epoch)).toBe(first);
  expect(claim(first, 1, 2, epoch + length)).toBe(first);
});
it('settles a team victory for each teammate and rejects rewards for withdrawal', () => {
  const match = {
    id: '1',
    at: epoch,
    seed: 'test',
    winnerId: 'other',
    players: [{ id: profile.id, findMs: [], score: 1, season: r }],
  };
  expect(settled(profile, match).wins).toBe(1);
  expect(progress(undefined, { ...r, left: true }, epoch).xp).toBe(0);
});
it('interrupts gestures on hit and blocks gestures during aim', () => {
  const g = setup('hunt'),
    p = g.players[0];
  g.use(p, 'dance');
  expect(p.body.motion).toBe('dance');
  g.damage(p, 1);
  expect(p.body.motion).toBe('');
  p.aim.zoom = true;
  g.use(p, 'clap');
  expect(p.body.motion).toBe('');
});
it('places all 24 rank thresholds without overlap', () => {
  const names = Array.from({ length: 24 }, (_, i) => rankName(i * 100));
  expect(new Set(names).size).toBe(24);
  names.forEach((name, i) => expect(rankName(i * 100 + 99)).toBe(name));
});
it('counts Hunt wins separately and caps task farming per match', () => {
  const s = progress(undefined, { ...r, mode: 'hunt', tasks: 12 }, epoch);
  expect(s.huntPoints).toBe(16);
  expect(s.huntWins).toBe(1);
  expect(progress(s, r, epoch).huntPoints).toBe(16);
  expect(current(s, epoch + length).huntPoints).toBe(0);
});
