import { expect, it } from 'vitest';
import { Battle } from '../../server/mp/battle';
import { aim, action, zone, tools, guns } from '../../shared/battle';
import { free, hz, openCity } from '../../shared/royale';
const roster = Array.from({ length: 12 }, (_, i) => ({
  id: 'seat' + i,
  look: { shirt: 'ink' as const, pants: 'sage' as const },
}));
const duel = () => new Battle(roster.slice(0, 2), false, 71);
it('allows twelve real seats on clear ground and no client-supplied results', () => {
  const g = new Battle(roster);
  expect(g.players.every((p) => free(p.body.x, p.body.z))).toBe(true);
  expect(g.loot.every((l) => free(l.x, l.z))).toBe(true);
  expect(action.safeParse('win').success).toBe(false);
  expect(aim.safeParse({ ...g.players[0].aim, damage: 500 }).success).toBe(false);
  expect(aim.safeParse({ ...g.players[0].aim, yaw: Infinity }).success).toBe(false);
});
it('consumes ammo only on valid fire and respects walls, armor, cover and reload', () => {
  const g = duel(),
    [a, b] = g.players;
  b.body.z = 4;
  b.armor = 50;
  g.tick = 10;
  g.fire(a);
  g.fire(a);
  expect(a.bag[0].mag).toBe(9);
  expect(b.armor + b.hp).toBe(122);
  b.body.cover = 3;
  g.tick += 10;
  g.fire(a);
  expect(b.armor + b.hp).toBe(122);
  b.body.cover = -1;
  b.body.x = a.body.x = 9;
  a.body.z = 6;
  b.body.z = 0;
  g.tick += 10;
  g.fire(a);
  expect(b.armor + b.hp).toBe(122);
  g.use(a, 'reload');
  g.tick += 10;
  g.fire(a);
  expect(a.bag[0].mag).toBe(7);
  while (a.reload) g.advance();
  expect(a.bag[0].mag).toBe(guns.Pistol.mag);
  expect(a.ammo).toBe(37);
});
it('eliminates once and permits spectating without revealing hidden seats', () => {
  const g = new Battle(roster.slice(0, 3)),
    [a, b, c] = g.players;
  g.damage(b, 150, a);
  g.damage(b, 200, a);
  expect(a.kills).toBe(1);
  expect(b.place).toBe(3);
  c.body.cover = 10;
  expect(g.frame(b).battle?.watching).toBe(true);
  expect(g.frame(a).battle?.others).toHaveLength(0);
  expect(g.frame(b).battle?.others).toHaveLength(0);
});
it('enforces pickup range and changes slot, health and charges on the server', () => {
  const g = duel(),
    p = g.players[0];
  g.loot = [{ x: 0, z: 0, count: 15, rarity: 2, item: 'SMG' }];
  g.pickup(p);
  expect(p.bag).toHaveLength(1);
  p.body.z = 1;
  g.pickup(p);
  expect(p.bag[1].mag).toBe(15);
  expect(g.loot).toHaveLength(0);
  g.use(p, 'switch');
  expect(p.slot).toBe(0);
  g.drop(p);
  expect(g.loot[0].item).toBe('Pistol');
  p.hp = 30;
  g.use(p, 'heal');
  for (let i = 0; i < 40; i++) g.advance();
  expect(p.hp).toBe(80);
  expect(p.meds).toBe(0);
  tools.forEach((_, i) => {
    p.charges[i] = 2;
    p.tool = i;
    p.cooldown = 0;
    g.gadget(p);
    g.gadget(p);
    expect(p.charges[i]).toBe(1);
  });
});
it('warns, evacuates, restricts the arena and resolves a match', () => {
  const g = duel(),
    [p, q] = g.players;
  expect(zone(21 * hz).warning).toBe(true);
  expect(zone(120 * hz).crowd).toBe(0);
  p.body.z = 0;
  while (g.alive().length > 1 && g.tick < 180 * hz) g.advance();
  expect(q.hp).toBe(0);
  expect(g.alive()).toEqual([p]);
});
it('training bots act independently of the human guest', () => {
  const g = new Battle(roster.slice(0, 6), true);
  for (let i = 0; i < 300; i++) g.advance();
  expect(g.players.slice(1).some((p) => p.shot > 0)).toBe(true);
  expect(g.frame(g.players[0]).battle?.training).toBe(true);
});
it('keeps weapons locked throughout deployment, validates landing and allows an early dive', () => {
  const g = new Battle(roster);
  g.embark();
  const p = g.players[0];
  expect(g.frame(p).battle?.flight?.aboard).toHaveLength(12);
  p.keys.jump = true;
  p.keys.run = true;
  p.keys.x = -1;
  p.aim.fire = true;
  g.advance();
  expect(p.riding).toBe(false);
  expect(p.body.y).toBeLessThan(8);
  expect(p.bag[0].mag).toBe(10);
  for (let i = 1; i < 8 * hz; i++) g.advance();
  expect(g.flight).toBe(0);
  expect(g.tick).toBe(0);
  expect(g.players.every((q) => q.body.y === 0 && openCity(q.body.x, q.body.z))).toBe(true);
  g.advance();
  expect(g.tick).toBe(1);
});
it('checks the vertical aim against the target and rejects impossible slopes', () => {
  const g = duel(),
    [a, b] = g.players;
  expect(aim.safeParse({ ...a.aim, slope: 1.1 }).success).toBe(false);
  b.body.z = 4;
  a.aim.slope = 0.45;
  g.fire(a);
  expect(b.hp).toBe(100);
});
