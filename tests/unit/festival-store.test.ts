import { afterEach, expect, it, vi } from 'vitest';
import { createStore, freshProfile } from '../../server/mp/store';
import { googleReady } from '../../server/mp/index';
import { authConfigFromEnv } from '../../server/mp/auth';

const env = {
  SUPABASE_URL: 'https://fixture.supabase.co',
  SUPABASE_ANON_KEY: 'publishable',
  FESTIVAL_GAME_KEY: 'fixture-only',
  MP_ALLOW_GUESTS: '1',
};
const user = { id: 'guest:test', name: null, email: null, isGuest: true, avatarUrl: null };
afterEach(() => vi.unstubAllGlobals());
it('limits storage to the game RPC and retries conflicting profile versions', async () => {
  const store = createStore(env);
  let version = 1,
    commits = 0;
  const profile = freshProfile(user, 'GuestTest');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe(env.SUPABASE_URL + '/rest/v1/rpc/festival_game_api');
      expect(init.headers).toMatchObject({ apikey: 'publishable', 'x-festival-key': 'fixture-only' });
      const { op, payload } = JSON.parse(String(init.body));
      if (op === 'profiles')
        return Response.json([{ data: { ...profile, coins: version * 100 }, revision: version }]);
      expect(op).toBe('commit');
      expect(payload.updates[0].revision).toBe(version++);
      return Response.json(++commits === 1 ? 'retry' : 'saved');
    }),
  );
  const updated = await store.claimGoal(user.id, 'festival', 25);
  expect(updated.coins).toBe(225);
  expect(commits).toBe(2);
});
it('does not advertise Google when the shared provider is off', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ external: { google: false } })),
  );
  expect(await googleReady(authConfigFromEnv(env))).toBe(false);
});
it('recognises an enabled Google provider', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ external: { google: true } })),
  );
  expect(await googleReady(authConfigFromEnv({ ...env, SUPABASE_URL: 'https://enabled.supabase.co' }))).toBe(
    true,
  );
});
