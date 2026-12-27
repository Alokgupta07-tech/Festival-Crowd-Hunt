import { expect, it } from 'vitest';
import { nearestGuest, nearby, canTag, free, hz, idle, input, spawn, step, visitor, visitors, wardrobe } from '../../shared/royale';
const look = { shirt: 'coral', pants: 'blue' } as const;
it('keeps visitor routes out of scenery', () => {
  for (let i = 0; i < visitors; i++)
    for (let t = 0; t < 1800; t += 5) {
      const { x, z } = visitor(i, t, 94);
      if (!free(x, z)) throw Error('blocked route');
    }
});
it('limits diagonal speed and accepts only controls', () => {
  const p = spawn(0, look);
  step(p, { ...idle, x: 1, z: 1, run: true }, 1, 0);
  expect(Math.hypot(p.x, p.z - 5)).toBeCloseTo(5.6 / hz);
  for (const patch of [{ damage: 10 }, { score: 9 }, { x: 2 }, { coins: 3 }, { kill: true }, { y: 1 }])
    expect(input.safeParse({ ...idle, ...patch }).success).toBe(false);
  expect(wardrobe.safeParse({ ...look, practice: true, username: 'admin' }).success).toBe(false);
});
it('jumps, lands and stops at the market wall', () => {
  const p = spawn(0, look);
  p.z = 3;
  step(p, { ...idle, jump: true }, 1, 0);
  expect(p.y).toBeGreaterThan(0);
  for (let i = 2; i < 90; i++) step(p, { ...idle, x: 1 }, i, 0);
  expect(p.y).toBe(0);
  expect(p.x).toBeLessThan(7.1);
  expect(p.x).toBeGreaterThan(6.8);
});
it('requires proximity, protects cover and enforces a cooldown', () => {
  const a = spawn(0, look),
    b = spawn(1, look);
  expect(canTag(a, b, 10)).toBe(false);
  step(a, { ...idle, blend: true }, 1, 0);
  expect(a.cover).toBe(-1);
  const { x, z } = visitor(0, 2, 0);
  Object.assign(a, { x, z });
  Object.assign(b, { x, z });
  step(a, { ...idle, blend: true }, 2, 0);
  expect(a.cover).toBe(0);
  expect(canTag(b, a, 2)).toBe(false);
  step(a, { ...idle, x: 1 }, 3, 0);
  expect(canTag(b, a, 3)).toBe(true);
  step(a, { ...idle, blend: true }, 4, 0);
  expect(a.cover).toBe(-1);
});

it('guides a distant player without granting cover or choosing an occupied guest', () => {
  const start = spawn(0, look);
  const { id, metres } = nearestGuest(start, 12, 97);
  expect(metres).toBeGreaterThan(1.85);
  expect(nearby(start, 12, 97)).toBe(-1);
  const target = visitor(id, 12, 97);
  expect(nearby(target, 12, 97)).toBe(id);
  expect(nearby(target, 12, 97, id)).not.toBe(id);
});
