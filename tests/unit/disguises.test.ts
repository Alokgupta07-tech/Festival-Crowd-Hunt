import { describe, expect, it } from 'vitest';
import { DEFAULT_DISGUISE, DISGUISES, disguiseById } from '../../src/game/disguises';
import { HERO_LOOK } from '../../src/crowd/look';

describe('disguises', () => {
  it('offers a handful of distinct outfits, classic first', () => {
    expect(DISGUISES.length).toBeGreaterThanOrEqual(4);
    expect(new Set(DISGUISES.map((d) => d.id)).size).toBe(DISGUISES.length);
    expect(DISGUISES[0]?.id).toBe(DEFAULT_DISGUISE);
  });

  it('describes every outfit without giving away a place', () => {
    const places = /\b(harbou?r|market|cafe|music|funfair|garden|sport|tram|canal|rooftop|craft|beach|stripe street|district|north|south|east|west)\b/i;
    for (const d of DISGUISES) {
      expect(d.label.trim().length).toBeGreaterThan(0);
      expect(d.blurb.trim().length).toBeGreaterThan(0);
      expect(d.blurb).not.toMatch(places);
    }
  });

  it('keeps the classic outfit identical to solo play', () => {
    expect(disguiseById('classic').look).toBe(HERO_LOOK);
  });

  it('falls back to the classic outfit for an unknown id', () => {
    expect(disguiseById('no-such-outfit').id).toBe(DEFAULT_DISGUISE);
  });

  it('gives every outfit a hat or a face accessory to pick out of the crowd', () => {
    for (const d of DISGUISES) {
      expect(d.look.hat !== null || d.look.glasses !== null).toBe(true);
      expect(d.look.extras.length).toBeGreaterThan(0);
    }
  });
});
