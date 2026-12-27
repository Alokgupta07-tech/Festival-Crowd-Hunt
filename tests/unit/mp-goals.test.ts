/**
 * Goals and the profile fields that feed them. Small, but this is the code that decides whether a
 * button that promises coins actually has coins behind it.
 */
import { describe, expect, it } from 'vitest';
import { GOALS, goalProgress, goalState, levelFromXp } from '../../shared/mp';
import type { Identity } from '../../server/mp/auth';
import { freshProfile } from '../../server/mp/store';

const guest: Identity = { id: 'guest:goals', isGuest: true, email: null, name: 'Goals', avatarUrl: null };

describe('goals', () => {
  it('measures progress from the counters the server keeps', () => {
    const profile = { ...freshProfile(guest, 'Goalish'), matches: 4, wins: 3, bestStreak: 2, level: 5, inventory: ['a', 'b', 'c', 'd', 'e', 'f'] };
    const byId = (id: string) => GOALS.find((g) => g.id === id)!;
    expect(goalProgress(profile, byId('first-steps'))).toBe(4);
    expect(goalProgress(profile, byId('hat-trick'))).toBe(3);
    expect(goalProgress(profile, byId('on-a-roll'))).toBe(2);
    expect(goalProgress(profile, byId('sharp-eyes'))).toBe(5);
    /* five starter items are not purchases */
    expect(goalProgress(profile, byId('outfitter'))).toBe(1);
  });

  it('caps progress, reports completion and remembers what has been paid', () => {
    const profile = { ...freshProfile(guest, 'Goalish'), matches: 50, claimedGoals: ['first-steps'] };
    const goal = GOALS.find((g) => g.id === 'first-steps')!;
    expect(goalState(profile, goal)).toEqual({ progress: goal.target, done: true, paid: true });
    const unpaid = GOALS.find((g) => g.id === 'hat-trick')!;
    expect(goalState(profile, unpaid)).toEqual({ progress: 0, done: false, paid: false });
  });

  it('never reports more than the target, so a bar cannot overflow', () => {
    for (const goal of GOALS) {
      const profile = { ...freshProfile(guest, 'Goalish'), matches: 999, wins: 999, bestStreak: 999, level: 99, inventory: new Array<string>(60).fill('x') };
      const state = goalState(profile, goal);
      expect(state.progress).toBeLessThanOrEqual(goal.target);
      expect(state.done).toBe(true);
    }
  });

  it('pays every goal at least once', () => {
    for (const goal of GOALS) {
      expect(goal.coins).toBeGreaterThan(0);
      expect(goal.target).toBeGreaterThan(0);
    }
  });

  it('levels up when a goal payout pushes xp over a threshold', () => {
    expect(levelFromXp(0).level).toBe(1);
    expect(levelFromXp(120).level).toBe(2);
    expect(levelFromXp(120 + 180).level).toBe(3);
  });
});
