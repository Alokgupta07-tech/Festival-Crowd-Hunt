import { randomBytes } from 'node:crypto';
import type { PlayerProfile } from '../../shared/mp.ts';
import type { AvatarConfig } from '../../shared/avatar.ts';
import type { Identity } from './auth.ts';
import {
  applyPurchase,
  applyReward,
  freshProfile,
  type MatchRecord,
  type MpStore,
  type PurchaseResult,
  type RewardDelta,
} from './store.ts';

type Row = { data: PlayerProfile; revision: number };
type Commit = 'saved' | 'retry' | 'taken';

// Private game schema on a shared Supabase project. Only the game API accepts this credential.
export class FestivalStore implements MpStore {
  constructor(
    private readonly url: string,
    private readonly publishable: string,
    private readonly key: string,
  ) {}
  private async call<T>(op: string, payload: unknown): Promise<T> {
    const res = await fetch(this.url + '/rest/v1/rpc/festival_game_api', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: { apikey: this.publishable, 'x-festival-key': this.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ op, payload }),
    });
    if (!res.ok) throw new Error('Festival database ' + op + ' failed (' + res.status + ')');
    return (await res.json()) as T;
  }
  private rows(ids: string[]) {
    return this.call<Row[]>('profiles', { ids });
  }
  async get(id: string) {
    return (await this.rows([id]))[0]?.data ?? null;
  }
  async ensure(identity: Identity) {
    for (let i = 0; i < 4; i++) {
      const username = (identity.isGuest ? 'Guest' : 'Player') + randomBytes(4).toString('hex');
      // Do not copy the account email, Google name or picture into the game.
      const profile = freshProfile({ ...identity, name: null }, username);
      const result = await this.call<PlayerProfile | 'taken'>('create', profile);
      if (result !== 'taken') return result;
    }
    throw new Error('Could not allocate a username');
  }
  // Version checks avoid lost updates between Classic, Royale and match settlement.
  private async change(id: string, update: (p: PlayerProfile) => PlayerProfile) {
    for (let i = 0; i < 5; i++) {
      const [row] = await this.rows([id]);
      if (!row) throw new Error('Unknown game profile');
      const data = update(row.data);
      if (data === row.data) return data;
      const status = await this.call<Commit>('commit', { updates: [{ data, revision: row.revision }] });
      if (status === 'saved') return data;
      if (status === 'taken') throw new NameTaken();
    }
    throw new Error('Game profile busy');
  }
  async setUsername(id: string, username: string) {
    try {
      return await this.change(id, (p) => (p.username === username ? p : { ...p, username }));
    } catch (e) {
      if (e instanceof NameTaken) return { error: 'taken' as const };
      throw e;
    }
  }
  setAvatar(id: string, avatar: AvatarConfig) {
    return this.change(id, (p) => ({ ...p, avatar }));
  }
  setEquipped(id: string, patch: { emote?: string; nameplate?: string }) {
    return this.change(id, (p) => ({
      ...p,
      equippedEmote: patch.emote ?? p.equippedEmote,
      nameplate: patch.nameplate ?? p.nameplate,
    }));
  }
  async purchase(id: string, itemId: string) {
    let outcome!: PurchaseResult;
    await this.change(id, (p) => {
      outcome = applyPurchase(p, itemId);
      return outcome.profile;
    });
    return outcome;
  }
  reward(id: string, delta: RewardDelta) {
    return this.change(id, (p) => applyReward(p, delta));
  }
  claimGoal(id: string, goal: string, coins: number) {
    return this.change(id, (p) =>
      p.claimedGoals.includes(goal)
        ? p
        : { ...p, claimedGoals: [...p.claimedGoals, goal], coins: p.coins + coins },
    );
  }
  top(limit: number) {
    return this.call<Awaited<ReturnType<MpStore['top']>>>('top', { limit });
  }
  matchesPlayed(id: string) {
    return this.call<number>('count', { id });
  }
  async recordMatch(match: MatchRecord) {
    await this.call('commit', { match, updates: [] });
  }
  async finishDuel(match: MatchRecord) {
    const ids = match.players.map((p) => p.id);
    for (let i = 0; i < 5; i++) {
      const rows = await this.rows(ids);
      if (rows.length !== ids.length) throw new Error('Missing participant');
      const updates = rows.map(({ data, revision }) => {
        const win = data.id === match.winnerId;
        return {
          revision,
          data: applyReward(data, {
            win,
            loss: !win && match.winnerId !== null,
            played: true,
            coins: 0,
            xp: win ? 50 : 15,
          }),
        };
      });
      if ((await this.call<Commit>('commit', { match, updates })) === 'saved') return;
    }
    throw new Error('Match persistence busy');
  }
  async close() {}
}
class NameTaken extends Error {}
