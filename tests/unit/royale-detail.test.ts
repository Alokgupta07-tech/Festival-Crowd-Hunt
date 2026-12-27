import { expect, it } from 'vitest';
import { Strands } from '../../src/royale/strands';
import { captureMap } from '../../src/royale/appearance';

it('has a nonconstant 335-frame facial take with independent eye and mouth channels', () => {
  const take = captureMap();
  expect([take.image.width, take.image.height]).toEqual([335, 4]);
  const bytes = take.image.data!;
  for (let row = 0; row < 4; row++)
    for (let c = 0; c < 4; c++) {
      const samples = Array.from({ length: 335 }, (_, i) => bytes[4 * (row * 335 + i) + c]);
      expect(Math.max(...samples)).toBeGreaterThan(Math.min(...samples));
    }
  take.dispose();
});

it('pins roots and conserves individual segment lengths during turns and jumps', () => {
  const strands = new Strands(12);
  for (let style = 0; style < 4; style++) {
    strands.groom(style);
    const size = strands.points.length / strands.count;
    for (let frame = 0; frame < 30; frame++) {
      strands.update(frame % 2 ? 0.12 : 1 / 60, 10, 5.6, frame < 15 ? 4 : -4, frame === 0);
    }
    const tips = [];
    for (let i = 0; i < strands.points.length; i++) {
      const p = strands.points[i],
        r = strands.rest[i];
      if (i % size === 0) expect(p.distanceTo(r)).toBe(0);
      else expect(p.distanceTo(strands.points[i - 1])).toBeCloseTo(r.distanceTo(strands.rest[i - 1]), 6);
      if (i % size === size - 1) tips.push(p.distanceTo(r));
    }
    expect(Math.max(...tips) - Math.min(...tips)).toBeGreaterThan(0.0001);
    expect(Math.max(...tips)).toBeLessThan(0.19);
  }
});
