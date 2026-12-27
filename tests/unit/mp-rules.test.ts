/**
 * Rules that decide money and progression, tested without a server.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_AVATAR } from '../../shared/avatar';
import { CATALOG, STARTER_ITEMS, itemById } from '../../shared/catalog';
import { levelFromXp, rankFor, toCard, usernameSchema, sanitizeChat } from '../../shared/mp';
import type { Identity } from '../../server/mp/auth';
import { JsonStore, applyPurchase, applyReward, freshProfile, rewardForMatch } from '../../server/mp/store';

const guest = (n: number): Identity => ({ id: `guest:test${n}`, isGuest: true, email: null, name: `Tester ${n}`, avatarUrl: null });

const temporary = async (): Promise<{ store: JsonStore; dir: string }> => {
  const dir = await mkdtemp(join(tmpdir(), 'fch-mp-'));
  return { store: new JsonStore(join(dir, 'mp.json')), dir };
};

describe('profile bootstrapping', () => {
  it('creates one profile per identity and gives it a starter wardrobe', async () => {
    const { store, dir } = await temporary();
    const a = await store.ensure(guest(1));
    const again = await store.ensure(guest(1));
    expect(again.id).toBe(a.id);
    expect(a.coins).toBe(250);
    expect(a.level).toBe(1);
    expect(a.rank).toBe('Beginner');
    for (const item of STARTER_ITEMS) expect(a.inventory).toContain(item);
    expect(a.avatar).toEqual(DEFAULT_AVATAR);
    await rm(dir, { recursive: true, force: true });
  });

  it('never puts an email on the card another player sees', async () => {
    const identity: Identity = { ...guest(2), email: 'someone@example.com' };
    const profile = freshProfile(identity, 'Somebody');
    const card = toCard(profile);
    expect(JSON.stringify(card)).not.toContain('@');
    expect(card).not.toHaveProperty('email');
    expect(card).not.toHaveProperty('coins');
  });

  it('keeps usernames unique, case-insensitively', async () => {
    const { store, dir } = await temporary();
    const a = await store.ensure(guest(3));
    const b = await store.ensure(guest(4));
    const renamed = await store.setUsername(a.id, 'Festival_Fox');
    expect('id' in renamed).toBe(true);
    const clash = await store.setUsername(b.id, 'festival_fox');
    expect(clash).toEqual({ error: 'taken' });
    await rm(dir, { recursive: true, force: true });
  });
});

describe('purchases', () => {
  it('debits coins exactly once and refuses a second copy', async () => {
    const { store, dir } = await temporary();
    const p = await store.ensure(guest(5));
    const item = itemById('hat.sun')!;
    const first = await store.purchase(p.id, item.id);
    expect(first.ok).toBe(true);
    if (!first.ok) throw new Error('unreachable');
    expect(first.profile.coins).toBe(p.coins - item.price);
    expect(first.profile.inventory).toContain(item.id);

    const second = await store.purchase(p.id, item.id);
    expect(second).toMatchObject({ ok: false, reason: 'owned' });
    expect(second.profile.coins).toBe(first.profile.coins);
    await rm(dir, { recursive: true, force: true });
  });

  it('refuses when the wallet is short, and never goes negative', async () => {
    const broke = { ...freshProfile(guest(6), 'Broke'), coins: 10 };
    const outcome = applyPurchase(broke, 'hat.top');
    expect(outcome).toMatchObject({ ok: false, reason: 'poor' });
    expect(outcome.profile.coins).toBe(10);
  });

  it('refuses an item that is not in the catalogue', () => {
    const profile = freshProfile(guest(7), 'Curious');
    expect(applyPurchase(profile, 'hat.does-not-exist')).toMatchObject({ ok: false, reason: 'unknown-item' });
  });

  it('every catalogue item has a sane price, and the free ones are starters', () => {
    for (const item of CATALOG) {
      expect(Number.isInteger(item.price)).toBe(true);
      expect(item.price).toBeGreaterThanOrEqual(0);
      expect(item.name.length).toBeGreaterThan(0);
      if (item.price === 0) expect(STARTER_ITEMS).toContain(item.id);
    }
  });
});

describe('progression', () => {
  it('levels up exactly at the threshold', () => {
    expect(levelFromXp(0)).toEqual({ level: 1, into: 0, need: 120 });
    const justUnder = levelFromXp(119);
    expect(justUnder.level).toBe(1);
    const justOver = levelFromXp(120);
    expect(justOver.level).toBe(2);
    expect(justOver.into).toBe(0);
  });

  it('maps levels to ranks', () => {
    expect(rankFor(1)).toBe('Beginner');
    expect(rankFor(6)).toBe('Explorer');
    expect(rankFor(11)).toBe('Adventurer');
    expect(rankFor(21)).toBe('Expert');
    expect(rankFor(36)).toBe('Master');
    expect(rankFor(51)).toBe('Legend');
    expect(rankFor(999)).toBe('Legend');
  });

  it('counts a win streak but resets it on a loss', () => {
    let profile = freshProfile(guest(8), 'Streaky');
    profile = applyReward(profile, { xp: 500, coins: 100, win: true, loss: false, played: true });
    profile = applyReward(profile, { xp: 500, coins: 100, win: true, loss: false, played: true });
    expect(profile.winStreak).toBe(2);
    expect(profile.bestStreak).toBe(2);
    expect(profile.wins).toBe(2);
    expect(profile.matches).toBe(2);
    profile = applyReward(profile, { xp: 0, coins: 0, win: false, loss: true, played: true });
    expect(profile.winStreak).toBe(0);
    expect(profile.bestStreak).toBe(2);
    expect(profile.losses).toBe(1);
  });

  it('pays a fast finder more than a slow one, and a winner more than a loser', () => {
    const fast = rewardForMatch({ isWinner: true, roundsWon: 2, found: [4000], roundsPlayed: 2 });
    const slow = rewardForMatch({ isWinner: true, roundsWon: 2, found: [60_000], roundsPlayed: 2 });
    const loser = rewardForMatch({ isWinner: false, roundsWon: 0, found: [], roundsPlayed: 2 });
    expect(fast.coins).toBeGreaterThan(slow.coins);
    expect(slow.coins).toBeGreaterThan(loser.coins);
    expect(loser.xp).toBeGreaterThan(0);
  });
});

describe('input hygiene', () => {
  it('rejects usernames that could break a nameplate or a URL', () => {
    expect(usernameSchema.safeParse('ok_name9').success).toBe(true);
    for (const bad of ['a', 'has space', 'emoji😀', '<script>', 'x'.repeat(17)]) {
      expect(usernameSchema.safeParse(bad).success, bad).toBe(false);
    }
  });

  it('strips control characters from chat and caps its length', () => {
    expect(sanitizeChat('  hello\u0000 there\n')).toBe('hello there');
    expect(sanitizeChat('x'.repeat(500)).length).toBe(240);
  });
});
