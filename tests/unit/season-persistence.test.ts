import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it, expect } from 'vitest';
import { JsonStore } from '../../server/mp/store';
import { seasonId, prize } from '../../shared/season';

it('persists both boards and pays once across concurrent redemptions and a restart', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'festival-season-'));
  try {
    const file = join(dir, 'players.json');
    const store = new JsonStore(file);
    const id = 'guest:fixture';
    const p = await store.ensure({ id, name: null, isGuest: true, avatarUrl: null, email: null });
    const at = Date.now();
    const season = seasonId(at);
    const result = {
      mode: 'hunt' as const, win: true, draw: false, kills: 0, deaths: 0, damage: 0,
      tasks: 3, revives: 0, place: 1, cover: 30, left: false,
    };
    for (let i = 0; i < 5; i++) {
      const record = {
        id: String(i), at, winnerId: id, seed: 'hunt',
        players: [{ id, score: 150, findMs: [], season: result }],
      };
      await store.finishDuel(record);
      await store.finishDuel(record);
    }
    await Promise.all(Array.from({ length: 8 }, () => store.claimPass(id, season, 2)));
    await store.close();
    const reopened = new JsonStore(file);
    expect((await reopened.get(id))?.coins).toBe(p.coins + prize(2));
    expect((await reopened.seasonBoard(season))[0].games).toBe(5);
    expect((await reopened.seasonBoard(season, true))[0].rating).toBe(80);
    await reopened.close();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
