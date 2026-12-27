import { expect, it } from 'vitest';
import { HairSpring } from '../../src/royale/hair';
import { proportions, skinTexture } from '../../src/royale/appearance';
import { visitor, visitors } from '../../shared/royale';

it('varies shoulders and waist independently without changing stance or mask fit', () => {
  const builds = new Set(Array.from({ length: visitors }, (_, i) => visitor(i, 0, 0).features.build));
  expect(builds.size).toBe(4);
  for (const build of builds) {
    expect(proportions(4, 0.1, 0.05, build)).toEqual([0.1, 1]);
    expect(proportions(3, 0.05, 1.62, build)).toEqual([0.05, 1]);
    const x = proportions(1, 0.2, 1.3, build)[0];
    expect(proportions(1, -0.2, 1.3, build)[0]).toBeCloseTo(-x);
  }
  expect(proportions(1, 0.2, 1.32, 2)[0]).toBeGreaterThan(proportions(1, 0.2, 1.32, 3)[0]);
  expect(proportions(1, 0.2, 1.07, 3)[0]).toBeGreaterThan(proportions(1, 0.2, 1.07, 2)[0]);
});

it('keeps spring movement stable across frame rates and settles after release', () => {
  for (const fps of [10, 25, 60, 144]) {
    const spring = new HairSpring();
    for (let i = 0; i < fps; i++) spring.step(1 / fps, 10, 5, 0);
    expect(spring.sway).toBeCloseTo(1, 2);
    expect(spring.lift).toBeCloseTo(0.6, 2);
    for (let i = 0; i < 2 * fps; i++) spring.step(1 / fps, 0, 0, 0);
    expect(spring.sway).toBeCloseTo(0, 3);
    expect(spring.lift).toBeCloseTo(0, 3);
  }
});

it('generates reproducible skin detail with sparse freckles', () => {
  const a = skinTexture(),
    b = skinTexture();
  const pixels = a.image.data;
  if (!pixels || !b.image.data) throw new Error("Missing skin data");
  expect(Buffer.from(pixels.buffer).equals(Buffer.from(b.image.data.buffer))).toBe(true);
  let count = 0;
  for (let i = 2; i < pixels.length; i += 4) if (pixels[i] > 0) count++;
  expect(count).toBeGreaterThan(500);
  expect(count).toBeLessThan(pixels.length / 40);
  a.dispose();
  b.dispose();
});
