import { it, expect } from 'vitest';
import { Battle } from '../../server/mp/battle';
import { openCity, idle, hz, step, visitor, spawn } from '../../shared/royale';
import { districts, houses, population } from '../../shared/city';
import { zone } from '../../shared/battle';

const look = { shirt: 'blue', pants: 'ink' } as const;
function match(size = 2, landing = 1) {
  const g = new Battle(
    Array.from({ length: size }, (_, i) => ({ id: String(i), look, landing })),
    false,
    19,
  );
  g.embark();
  while (g.flight) g.advance();
  return g;
}
it('lands a full lobby in every district on 48 unique free points', () => {
  for (const [i, d] of districts.entries()) {
    const g = match(48, i);
    expect(new Set(g.players.map(({ body: p }) => [p.x, p.z].join())).size).toBe(48);
    expect(
      g.players.every(({ body: p }) => openCity(p.x, p.z) && Math.hypot(p.x - d.x, p.z - d.z) < 12),
    ).toBe(true);
    expect(g.loot.every((l) => openCity(l.x, l.z, 0.1, l.floor))).toBe(true);
  }
});
it('routes every visitor on clear ground and evacuates by the final ring', () => {
  for (let t = 0; t < 2000; t += 37) {
    for (let i = 0; i < population; i++) {
      const p = visitor(i, t, 19);
      if (!openCity(p.x, p.z)) throw Error(JSON.stringify({ i, t, x: p.x, z: p.z }));
    }
  }
  expect(zone(720 * hz, true).crowd).toBe(0);
});
it('allows entry through both doors and climbing to every terrace', () => {
  for (const h of houses) {
    for (const dir of [-1, 1]) expect(openCity(h.x, h.z + dir * 5)).toBe(true);
    expect(openCity(h.x + 2, h.z + 5)).toBe(false);
    const p = Object.assign(spawn(0, look), { x: h.x + 5, z: h.z + 5.5 });
    for (let i = 1; i <= 42; i++) step(p, { ...idle, z: -1 }, i, 0, -1, 0, true);
    expect(p.floor).toBe(3.6);
    for (let i = 43; i < 63; i++) step(p, { ...idle, x: -1 }, i, 0, -1, 0, true);
    expect(p.floor).toBe(3.6);
  }
});
it('prevents remote looting across floors and applies fitted magazine capacity', () => {
  const g = match(),
    p = g.players[0],
    h = houses[0];
  Object.assign(p.body, { x: h.x + 1, z: h.z });
  g.loot = [{ x: p.body.x, z: p.body.z, floor: 3.6, item: 'Magazine', count: 1, rarity: 2 }];
  g.pickup(p);
  expect(p.fittings).toHaveLength(0);
  p.body.floor = 3.6;
  g.pickup(p);
  expect(p.fittings).toEqual(['Magazine']);
  g.use(p, 'reload');
  for (let i = 0; i < 30; i++) g.advance();
  expect(p.bag[0].mag).toBe(15);
});
it('keeps automatic crowd cover private even during the mask pulse', () => {
  const g = match(),
    [p, q] = g.players;
  Object.assign(p.body, visitor(1, 24, g.seed));
  p.mask = true;
  for (let i = 0; i < 24; i++) g.advance();
  expect(p.body.cover).toBeGreaterThanOrEqual(0);
  g.tick = 900;
  expect(g.frame(q).battle?.others).toHaveLength(0);
  expect(g.frame(q).battle?.contacts).toHaveLength(0);
  g.fire(p);
  expect(g.frame(q).battle?.others).toHaveLength(1);
});
it('enforces mask duration, cooldown and vehicle entry and exit', () => {
  const g = match(),
    p = g.players[0];
  Object.assign(p.body, { x: 0, z: 0 });
  g.pickup(p);
  g.use(p, 'mask');
  expect(p.disguise).toBe(20 * hz);
  expect(p.maskReady).toBe(60 * hz);
  for (let i = 0; i <= 400; i++) g.advance();
  expect(p.disguise).toBe(0);
  g.use(p, 'mask');
  expect(p.disguise).toBe(0);
  const car = g.cars[0];
  Object.assign(p.body, { x: car.x, z: car.z });
  g.use(p, 'ride');
  expect(car.seats).toEqual([0]);
  p.keys.x = 1;
  p.last = g.tick;
  g.advance();
  expect(car.x).toBeGreaterThan(-25);
  g.use(p, 'ride');
  expect(p.ride).toBe(-1);
  expect(openCity(p.body.x, p.body.z)).toBe(true);
});
it('allows an unarmed strategy to win by surviving a lockdown', () => {
  const g = match(),
    [p, q] = g.players;
  Object.assign(p.body, { x: 0, z: 0 });
  Object.assign(q.body, { x: 72, z: 60 });
  for (let i = 0; i < 780 * hz && q.hp; i++) g.advance();
  expect(g.alive()).toEqual([p]);
  expect(p.shot).toBeLessThan(0);
});
it('completes low vaults, high mantles and a full ladder climb', () => {
  const p = spawn(0, look);
  const h = houses[0];
  Object.assign(p, { x: h.x - 4.56, z: h.z });
  for (let i = 1; i <= 45; i++) step(p, { ...idle, x: 1 }, i, 2, -1, 0, true);
  expect(p.floor).toBe(3.6);
  for (const high of [true, false]) {
    const actor = spawn(0, look),
      z = -52 + (high ? 13 : -13);
    Object.assign(actor, { x: 23, z: z - 0.8 });
    for (let i = 0; i < (high ? 18 : 9); i++)
      step(actor, { ...idle, z: 1, jump: high && i === 0 }, i, 2, -1, 0, true);
    expect(actor.floor).toBe(high ? 1.9 : 0);
    expect(actor.z).toBeCloseTo(z + (high ? 0 : 0.8));
  }
});
