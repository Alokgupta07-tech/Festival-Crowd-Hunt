import { expect, it } from 'vitest';
import { LanternRun, visible, inSight } from '../../src/lantern/run';
import { idle, travelSpeed, hz, distance, visitor, free } from '../../shared/royale';

it('maps analog travel continuously through the former walk/run boundary and caps the stick', () => {
  expect(travelSpeed(0.05, true)).toBe(0);
  expect(travelSpeed(0.55, false) - travelSpeed(0.54, false)).toBeLessThan(0.08);
  expect(travelSpeed(Math.SQRT2, true)).toBe(6.4);
});
it('accelerates into a diagonal sprint and brakes to a complete stop', () => {
  const r = new LanternRun(false, 0);
  const key = { ...idle, x: 1, z: -1, run: true };
  r.advance(key);
  expect(r.hero.speed).toBeGreaterThan(0);
  expect(r.hero.speed).toBeLessThan(6.4);
  for (let i = 0; i < 5; i++) r.advance(key);
  expect(r.hero.speed).toBeCloseTo(6.4);
  r.advance(idle);
  expect(r.hero.speed).toBeGreaterThan(0);
  for (let i = 0; i < 4; i++) r.advance(idle);
  expect(r.hero.speed).toBe(0);
});
it('blocks watch through stalls and protects a blended player even at close range', () => {
  const r = new LanternRun(false, 0);
  expect(visible({ x: 6, z: 3 }, { x: 12, z: 3 })).toBe(false);
  expect(visible({ x: 6, z: 0 }, { x: 12, z: 0 })).toBe(true);
  r.advance({ ...idle, blend: true });
  expect(r.hero.cover).toBeGreaterThanOrEqual(0);
  expect(inSight({ ...r.guards[0], x: r.hero.x, z: r.hero.z }, r.hero, 7)).toBe(false);
  r.advance({ ...idle, z: -1 });
  expect(r.hero.cover).toBe(-1);
  expect(r.ready).toBe(false);
});
it.each([
  [false, 0, 'escaped'],
  [true, 12, 'escaped'],
  [true, 0, 'captured'],
] as const)('plays a complete route with normal inputs, expert %s, seed %s', (hard, seed, expected) => {
  const r = new LanternRun(hard, seed);
  for (let i = 0; i < 500 && r.outcome === 'playing'; i++) {
    const p = r.hero;
    if (p.score < 42 && (p.cover >= 0 || r.ready)) {
      r.advance({ ...idle, blend: true });
      continue;
    }
    const dest = p.score < 42 ? visitor(r.near.id, r.tick, r.seed) : r.target;
    const d = distance(p, dest) || 1;
    r.advance({ ...idle, x: (dest.x - p.x) / d, z: (dest.z - p.z) / d, run: true });
    expect(free(p.x, p.z)).toBe(true);
  }
  expect(r.outcome).toBe(expected);
  if (r.escaped) {
    expect(r.seals).toBe(3);
    expect(r.hero.score).toBeGreaterThanOrEqual(2 * hz);
    expect(r.score).toBeGreaterThan(1000);
  } else expect(r.suspicion).toBe(100);
  const tick = r.tick;
  r.advance(idle);
  expect(r.tick).toBe(tick);
});
it('requires both the seals and a disguise to unlock the gate', () => {
  const r = new LanternRun(false, 1);
  Object.assign(r.hero, r.targets[3]);
  r.advance(idle);
  expect(r.seals).toBe(0);
  r.seals = 3;
  r.advance(idle);
  expect(r.escaped).toBe(false);
  r.hero.score = 2 * hz;
  r.advance(idle);
  expect(r.escaped).toBe(true);
});
it('ends at the bell and never awards points for a timeout', () => {
  const r = new LanternRun(false, 0);
  for (let i = 0; i < 120 * hz; i++) r.advance(idle);
  expect(r.time).toBe(0);
  expect(r.outcome).toBe('late');
  expect(r.score).toBe(0);
});
import { walkable, indoors } from '../../src/lantern/market';
it('enters both tea rooms and stops at shelves and walls', () => {
  for (const side of [-1, 1]) {
    const r = new LanternRun(false, 4);
    Object.assign(r.hero, { x: side * 6, z: -3 });
    for (let i = 0; i < 20; i++) r.advance({ ...idle, x: side });
    expect(indoors(r.hero.x, r.hero.z)).toBe(true);
    expect(walkable(side * 10.5, -3)).toBe(false);
    expect(visible({ x: 6 * side, z: -3 }, { x: 9 * side, z: -3 })).toBe(true);
    expect(visible({ x: 6 * side, z: -1.6 }, { x: 9 * side, z: -1.6 })).toBe(false);
  }
});
it('stuns a visible guard, prevents rapid fire, and conserves charges through reload', () => {
  const r = new LanternRun(false, 1);
  Object.assign(r.guards[0], { x: 0, z: 10 });
  r.fire(Math.PI);
  expect(r.stunned[0]).toBeGreaterThan(r.tick);
  expect(r.magazine).toBe(3);
  r.fire(0);
  expect(r.magazine).toBe(3);
  r.reload();
  for (let i = 0; i < 26; i++) r.advance(idle);
  expect([r.magazine, r.spare]).toEqual([4, 7]);
});
it('blocks arc shots through stalls and uses a strike at close range', () => {
  const r = new LanternRun(false, 1);
  Object.assign(r.hero, { x: 6, z: 3 });
  Object.assign(r.guards[0], { x: 11, z: 3 });
  expect(r.lock(Math.PI / 2)).toBe(-1);
  Object.assign(r.guards[0], { x: 7, z: 3 });
  r.fire(Math.PI / 2);
  expect(r.hero.motion).toBe('melee');
  expect(r.magazine).toBe(4);
});
it('shatters an aimed lantern once and changes weather over time', () => {
  const r = new LanternRun(false, 5),
    l = r.lamps[0],
    start = r.rain;
  Object.assign(r.hero, { x: -5, z: 9 });
  r.advance({ ...idle }, { fire: true, yaw: -Math.PI / 2 });
  expect(l.broken).toBe(1);
  expect(r.lampLock(-Math.PI / 2)).toBeUndefined();
  for (let i = 0; i < 25; i++) r.advance(idle);
  expect(r.rain).toBeGreaterThan(start);
});
it('mounts, accelerates, steers, brakes, and returns control to the courier', () => {
  const r = new LanternRun(false, 1);
  r.advance(idle, { mount: true });
  expect(r.scooter.mounted).toBe(true);
  for (let i = 0; i < 12; i++) r.advance(idle, { throttle: 1, steer: 0.5, fire: true });
  expect(r.scooter.speed).toBeGreaterThan(4);
  expect(r.scooter.heading).toBeLessThan(Math.PI);
  expect(r.magazine).toBe(4);
  r.advance(idle, { throttle: -1 });
  expect(r.scooter.speed).toBeLessThan(5);
  r.advance(idle, { mount: true });
  expect(r.scooter.mounted).toBe(false);
  expect(walkable(r.hero.x, r.hero.z)).toBe(true);
});
it('stops a scooter at the gate', () => {
  const r = new LanternRun(false, 3);
  Object.assign(r.scooter, { mounted: true, speed: 8, z: -18.01, x: 0 });
  r.advance(idle, { throttle: 1 });
  expect(r.scooter.speed).toBe(0);
  expect(r.scooter.impact).toBe(1);
});
import lod from '../../src/royale/lod.json';
import take from '../../src/royale/capture.json';
it('uses finite samples and reduced crowd triangles',()=>{
  for(const frames of Object.values(take)){
    expect(frames.length).toBeGreaterThan(40);
    expect(frames.every(f=>f.length===10&&f.every(Number.isFinite))).toBe(true);
  }
  expect(lod.near.length).toBeLessThan(9000);expect(lod.far.length).toBeLessThan(3000);
  for(const list of Object.values(lod))expect(list.every(i=>i>=0&&i<6554)).toBe(true)
});
