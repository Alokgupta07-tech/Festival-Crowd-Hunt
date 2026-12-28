import { progress, claim, type Result, type Board } from '../../shared/season.ts';
/**
 * Persistence for profiles, wallets, inventories and match history.
 *
 * Three drivers behind one interface:
 *  - FestivalStore uses a game-only API and private tables on a shared Supabase project.
 *
 *  - `JsonStore` — a single file under `data/` (git-ignored). Used for development, for the demo
 *    deployment and by the tests. Writes are serialised and atomic (write, then rename).
 *  - `SupabaseStore` — the production path: Supabase Postgres through the service-role key, which
 *    must never reach the browser. Purchases go through the `purchase_cosmetic` SQL function so the
 *    debit, the inventory row and the ledger entry happen in one transaction.
 *
 * Every mutation the browser can trigger goes through here. The client never sends a new coin
 * balance, an XP total or a match outcome: it sends *intent* (buy this, equip that) and the server
 * writes the consequence.
 */
import { FestivalStore } from './festival-store.ts';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { type AvatarConfig, DEFAULT_AVATAR } from '../../shared/avatar.ts';
import { STARTER_ITEMS, itemById } from '../../shared/catalog.ts';
import { type PlayerProfile, REWARDS, levelFromXp, rankFor } from '../../shared/mp.ts';
import type { Identity } from './auth.ts';

export interface MatchRecord {
  readonly id: string;
  readonly seed: string;
  readonly at: number;
  readonly winnerId: string | null;
  readonly players: readonly {
    readonly id: string;
    readonly score: number;
    readonly season?: Result;
    readonly findMs: readonly number[];
  }[];
}

export interface RewardDelta {
  readonly xp: number;
  readonly coins: number;
  readonly win: boolean;
  readonly loss: boolean;
  readonly played: boolean;
}

export type PurchaseResult =
  | { readonly ok: true; readonly profile: PlayerProfile }
  | {
      readonly ok: false;
      readonly reason: 'unknown-item' | 'owned' | 'poor';
      readonly profile: PlayerProfile;
    };

export function settled(profile: PlayerProfile, match: MatchRecord) {
  const result = match.players.find((q) => q.id === profile.id)?.season;
  const win = result ? result.win && !result.left : profile.id === match.winnerId;
  const season = result ? progress(profile.season, result, match.at) : profile.season;
  const bonus = season ? season.xp - (profile.season?.id === season.id ? profile.season.xp : 0) : 0;
  const next = applyReward(profile, {
    win,
    loss: result ? !win && !result.draw : !win && match.winnerId !== null,
    played: true,
    coins: 0,
    xp: result ? bonus : win ? 50 : 15,
  });
  return season ? { ...next, season } : next;
}
export interface MpStore {
  seasonBoard?(id: number, hunt?: boolean): Promise<Board[]>;
  claimPass?(id: string, season: number, n: number): Promise<PlayerProfile>;
  /** Get the profile, creating it on first sight of this identity. */
  ensure(identity: Identity): Promise<PlayerProfile>;
  get(id: string): Promise<PlayerProfile | null>;
  setUsername(id: string, username: string): Promise<PlayerProfile | { readonly error: 'taken' | 'invalid' }>;
  setAvatar(id: string, avatar: AvatarConfig): Promise<PlayerProfile>;
  setEquipped(
    id: string,
    patch: { readonly emote?: string; readonly nameplate?: string },
  ): Promise<PlayerProfile>;
  purchase(id: string, itemId: string): Promise<PurchaseResult>;
  reward(id: string, delta: RewardDelta): Promise<PlayerProfile>;
  claimGoal(id: string, goalId: string, coins: number): Promise<PlayerProfile>;
  /** best players by wins, for the leaderboard panel */
  top(
    limit: number,
  ): Promise<
    readonly {
      readonly username: string;
      readonly level: number;
      readonly wins: number;
      readonly matches: number;
    }[]
  >;
  finishDuel(record: MatchRecord): Promise<void | PlayerProfile[]>;
  recordMatch(record: MatchRecord): Promise<void>;
  matchesPlayed(id: string): Promise<number>;
  close(): Promise<void>;
}

export function freshProfile(identity: Identity, username: string): PlayerProfile {
  const level = 1;
  return {
    id: identity.id,
    username,
    displayName: identity.name ?? username,
    avatar: DEFAULT_AVATAR,
    level,
    xp: 0,
    rank: rankFor(level),
    coins: 250,
    matches: 0,
    wins: 0,
    losses: 0,
    winStreak: 0,
    bestStreak: 0,
    inventory: [...STARTER_ITEMS],
    claimedGoals: [],
    equippedEmote: 'wave',
    nameplate: 'plain',
    isGuest: identity.isGuest,
  };
}

/** Applies a match reward to a profile, returning the new profile. Pure, so the tests can call it. */
export function applyReward(profile: PlayerProfile, delta: RewardDelta): PlayerProfile {
  const xp = profile.xp + delta.xp;
  const { level } = levelFromXp(xp);
  const winStreak = delta.win ? profile.winStreak + 1 : delta.loss ? 0 : profile.winStreak;
  return {
    ...profile,
    xp,
    level,
    rank: rankFor(level),
    coins: Math.max(0, profile.coins + delta.coins),
    matches: profile.matches + (delta.played ? 1 : 0),
    wins: profile.wins + (delta.win ? 1 : 0),
    losses: profile.losses + (delta.loss ? 1 : 0),
    winStreak,
    bestStreak: Math.max(profile.bestStreak, winStreak),
  };
}

/** Applies a purchase to a profile. Pure, and the single place where coins are debited. */
export function applyPurchase(profile: PlayerProfile, itemId: string): PurchaseResult {
  const item = itemById(itemId);
  if (!item) return { ok: false, reason: 'unknown-item', profile };
  if (profile.inventory.includes(item.id)) return { ok: false, reason: 'owned', profile };
  if (profile.coins < item.price) return { ok: false, reason: 'poor', profile };
  return { ok: true, profile: { ...profile, coins: profile.coins - item.price, inventory: [...profile.inventory, item.id] } };
}

/* ------------------------------------------------------------------ JSON store */

interface JsonShape {
  readonly version: 1;
  readonly profiles: Record<string, PlayerProfile>;
  readonly identities: Record<string, { readonly email: string | null; readonly name: string | null }>;
  readonly matches: MatchRecord[];
}

export class JsonStore implements MpStore {
  private data: JsonShape = { version: 1, profiles: {}, identities: {}, matches: [] };
  private queue: Promise<unknown> = Promise.resolve();
  private loaded = false;

  constructor(private readonly file: string) {}

  private async load(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const raw = await readFile(this.file, 'utf8');
      const parsed = JSON.parse(raw) as JsonShape;
      if (parsed && parsed.version === 1) this.data = parsed;
    } catch {
      /* first run: start empty, the file appears on the first write */
    }
  }

  /** All writes go through one queue, so two requests can never interleave a read-modify-write. */
  private mutate<T>(fn: (data: JsonShape) => { readonly next: JsonShape; readonly result: T }): Promise<T> {
    const run = async (): Promise<T> => {
      await this.load();
      const { next, result } = fn(this.data);
      this.data = next;
      await this.save();
      return result;
    };
    const chained = this.queue.then(run, run);
    this.queue = chained.catch(() => undefined);
    return chained;
  }

  private async save(): Promise<void> {
    await mkdir(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(this.data), 'utf8');
    await rename(tmp, this.file);
  }

  async ensure(identity: Identity): Promise<PlayerProfile> {
    const existing = await this.get(identity.id);
    if (existing) return existing;
    return this.mutate((data) => {
      const already = data.profiles[identity.id];
      if (already) return { next: data, result: already };
      const suffix = Math.floor(Math.random() * 9000 + 1000);
      let username = `${identity.isGuest ? 'Guest' : 'Player'}${suffix}`;
      let guard = 0;
      while (
        Object.values(data.profiles).some((p) => p.username.toLowerCase() === username.toLowerCase()) &&
        guard++ < 50
      ) {
        username = `${identity.isGuest ? 'Guest' : 'Player'}${Math.floor(Math.random() * 9000 + 1000)}`;
      }
      const profile = freshProfile(identity, username);
      return {
        next: {
          ...data,
          profiles: { ...data.profiles, [identity.id]: profile },
          identities: { ...data.identities, [identity.id]: { email: identity.email, name: identity.name } },
        },
        result: profile,
      };
    });
  }

  async get(id: string): Promise<PlayerProfile | null> {
    await this.load();
    return this.data.profiles[id] ?? null;
  }

  async setUsername(
    id: string,
    username: string,
  ): Promise<PlayerProfile | { readonly error: 'taken' | 'invalid' }> {
    return this.mutate<PlayerProfile | { readonly error: 'taken' | 'invalid' }>((data) => {
      const current = data.profiles[id];
      if (!current) return { next: data, result: { error: 'invalid' as const } };
      const taken = Object.values(data.profiles).some(
        (p) => p.id !== id && p.username.toLowerCase() === username.toLowerCase(),
      );
      if (taken) return { next: data, result: { error: 'taken' as const } };
      const next = { ...current, username };
      return { next: { ...data, profiles: { ...data.profiles, [id]: next } }, result: next };
    });
  }

  async setAvatar(id: string, avatar: AvatarConfig): Promise<PlayerProfile> {
    return this.mutate((data) => {
      const current = data.profiles[id];
      if (!current) throw new Error('unknown profile');
      const next = { ...current, avatar };
      return { next: { ...data, profiles: { ...data.profiles, [id]: next } }, result: next };
    });
  }

  async setEquipped(
    id: string,
    patch: { readonly emote?: string; readonly nameplate?: string },
  ): Promise<PlayerProfile> {
    return this.mutate((data) => {
      const current = data.profiles[id];
      if (!current) throw new Error('unknown profile');
      const next: PlayerProfile = {
        ...current,
        equippedEmote: patch.emote ?? current.equippedEmote,
        nameplate: patch.nameplate ?? current.nameplate,
      };
      return { next: { ...data, profiles: { ...data.profiles, [id]: next } }, result: next };
    });
  }

  async purchase(id: string, itemId: string): Promise<PurchaseResult> {
    return this.mutate<PurchaseResult>((data) => {
      const current = data.profiles[id];
      if (!current) throw new Error('unknown profile');
      const outcome = applyPurchase(current, itemId);
      if (!outcome.ok) return { next: data, result: outcome };
      return { next: { ...data, profiles: { ...data.profiles, [id]: outcome.profile } }, result: outcome };
    });
  }

  async reward(id: string, delta: RewardDelta): Promise<PlayerProfile> {
    return this.mutate((data) => {
      const current = data.profiles[id];
      if (!current) throw new Error('unknown profile');
      const next = applyReward(current, delta);
      return { next: { ...data, profiles: { ...data.profiles, [id]: next } }, result: next };
    });
  }

  async claimGoal(id: string, goalId: string, coins: number): Promise<PlayerProfile> {
    return this.mutate((data) => {
      const current = data.profiles[id];
      if (!current) throw new Error('unknown profile');
      if (current.claimedGoals.includes(goalId)) return { next: data, result: current };
      const next: PlayerProfile = {
        ...current,
        coins: current.coins + coins,
        claimedGoals: [...current.claimedGoals, goalId],
      };
      return { next: { ...data, profiles: { ...data.profiles, [id]: next } }, result: next };
    });
  }

  async top(
    limit: number,
  ): Promise<
    readonly {
      readonly username: string;
      readonly level: number;
      readonly wins: number;
      readonly matches: number;
    }[]
  > {
    await this.load();
    return Object.values(this.data.profiles)
      .filter((p) => p.matches > 0)
      .sort((a, b) => b.wins - a.wins || b.level - a.level || a.matches - b.matches)
      .slice(0, limit)
      .map((p) => ({ username: p.username, level: p.level, wins: p.wins, matches: p.matches }));
  }

  async seasonBoard(id: number, hunt = false) {
    if (hunt) {
      await this.load();
      return Object.values(this.data.profiles)
        .filter((p) => p.season?.id === id && p.season.total.hunt >= 5)
        .map((p) => ({
          username: p.username,
          rating: p.season!.huntPoints,
          games: p.season!.total.hunt,
          wins: p.season!.huntWins,
        }))
        .sort((a, b) => b.rating - a.rating || b.wins - a.wins)
        .slice(0, 20);
    }
    await this.load();
    return Object.values(this.data.profiles)
      .filter((p) => p.season?.id === id && p.season.total.games >= 5)
      .map((p) => ({
        username: p.username,
        rating: p.season!.rating,
        games: p.season!.total.games,
        wins: p.season!.total.wins,
      }))
      .sort((a, b) => b.rating - a.rating || b.wins - a.wins)
      .slice(0, 20);
  }
  claimPass(id: string, season: number, n: number) {
    return this.mutate((data) => {
      const next = claim(data.profiles[id]!, season, n, Date.now());
      return { next: { ...data, profiles: { ...data.profiles, [id]: next } }, result: next };
    });
  }
  async finishDuel(record: MatchRecord): Promise<void | PlayerProfile[]> {
    return this.mutate<void | PlayerProfile[]>((data) => {
      if (data.matches.some((m) => m.id === record.id)) return { next: data, result: undefined };
      const profiles = { ...data.profiles };
      for (const { id } of record.players) {
        profiles[id] = settled(profiles[id]!, record);
      }
      return {
        next: { ...data, profiles, matches: [...data.matches.slice(-499), record] },
        result: record.players.map(({ id }) => profiles[id]!),
      };
    });
  }

  async recordMatch(record: MatchRecord): Promise<void> {
    await this.mutate((data) => ({
      next: { ...data, matches: [...data.matches.slice(-499), record] },
      result: undefined,
    }));
  }

  async matchesPlayed(id: string): Promise<number> {
    await this.load();
    return this.data.matches.filter((m) => m.players.some((p) => p.id === id)).length;
  }

  async close(): Promise<void> {
    await this.queue.catch(() => undefined);
  }
}

/* ------------------------------------------------------------------ Supabase store */

/**
 * Production driver. Uses the service-role key, so this object must never be constructed in the
 * browser bundle path — it is only ever created on the server (see server/mp/index.ts).
 */
export class SupabaseStore implements MpStore {
  constructor(
    private readonly url: string,
    private readonly serviceKey: string,
  ) {}

  private async rest<T>(path: string, init: RequestInit & { readonly prefer?: string } = {}): Promise<T> {
    const headers: Record<string, string> = {
      apikey: this.serviceKey,
      authorization: `Bearer ${this.serviceKey}`,
      'content-type': 'application/json',
    };
    if (init.prefer) headers['prefer'] = init.prefer;
    const response = await fetch(`${this.url}/rest/v1/${path}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string> | undefined) } });
    if (!response.ok) throw new Error(`supabase ${path} -> ${response.status} ${await response.text()}`);
    const text = await response.text();
    return (text ? JSON.parse(text) : null) as T;
  }

  private async row(id: string): Promise<PlayerProfile | null> {
    const rows = await this.rest<ProfileRow[]>(`profiles?id=eq.${encodeURIComponent(id)}&select=*`);
    const row = rows[0];
    return row ? fromRow(row) : null;
  }

  async ensure(identity: Identity): Promise<PlayerProfile> {
    const existing = await this.row(identity.id);
    if (existing) return existing;
    const username = `${identity.isGuest ? 'Guest' : 'Player'}${Math.floor(Math.random() * 9000 + 1000)}`;
    await this.rest('profiles', {
      method: 'POST',
      prefer: 'return=minimal,resolution=ignore-duplicates',
      body: JSON.stringify({
        id: identity.id,
        username,
        display_name: identity.name ?? username,
        account_email: identity.email,
        is_guest: identity.isGuest,
        avatar: DEFAULT_AVATAR,
        coins: 250,
        xp: 0,
        inventory: STARTER_ITEMS,
        equipped_emote: 'wave',
        nameplate: 'plain',
      }),
    });
    return (await this.row(identity.id))!;
  }

  async get(id: string): Promise<PlayerProfile | null> {
    return this.row(id);
  }

  async setUsername(id: string, username: string): Promise<PlayerProfile | { readonly error: 'taken' | 'invalid' }> {
    const clash = await this.rest<{ id: string }[]>(`profiles?username=ilike.${encodeURIComponent(username)}&select=id`);
    if (clash.some((r) => r.id !== id)) return { error: 'taken' };
    await this.rest(`profiles?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', prefer: 'return=minimal', body: JSON.stringify({ username }) });
    return (await this.row(id))!;
  }

  async setAvatar(id: string, avatar: AvatarConfig): Promise<PlayerProfile> {
    await this.rest(`profiles?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', prefer: 'return=minimal', body: JSON.stringify({ avatar }) });
    return (await this.row(id))!;
  }

  async setEquipped(id: string, patch: { readonly emote?: string; readonly nameplate?: string }): Promise<PlayerProfile> {
    const body: Record<string, string> = {};
    if (patch.emote) body['equipped_emote'] = patch.emote;
    if (patch.nameplate) body['nameplate'] = patch.nameplate;
    await this.rest(`profiles?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', prefer: 'return=minimal', body: JSON.stringify(body) });
    return (await this.row(id))!;
  }

  async purchase(id: string, itemId: string): Promise<PurchaseResult> {
    const item = itemById(itemId);
    if (!item) return { ok: false, reason: 'unknown-item', profile: (await this.row(id))! };
    /* one transaction inside Postgres: debit, inventory row and ledger entry */
    const result = await this.rest<{ ok: boolean; reason: string | null }>('rpc/purchase_cosmetic', {
      method: 'POST',
      body: JSON.stringify({ p_user: id, p_item: itemId, p_price: item.price }),
    });
    const profile = (await this.row(id))!;
    if (result.ok) return { ok: true, profile };
    const reason = result.reason === 'owned' ? 'owned' : result.reason === 'unknown-item' ? 'unknown-item' : 'poor';
    return { ok: false, reason, profile };
  }

  async reward(id: string, delta: RewardDelta): Promise<PlayerProfile> {
    await this.rest('rpc/apply_match_reward', {
      method: 'POST',
      body: JSON.stringify({ p_user: id, p_xp: delta.xp, p_coins: delta.coins, p_win: delta.win, p_loss: delta.loss, p_played: delta.played }),
    });
    return (await this.row(id))!;
  }

  async claimGoal(id: string, goalId: string, coins: number): Promise<PlayerProfile> {
    await this.rest('rpc/claim_goal', { method: 'POST', body: JSON.stringify({ p_user: id, p_goal: goalId, p_coins: coins }) });
    return (await this.row(id))!;
  }

  async top(limit: number): Promise<readonly { readonly username: string; readonly level: number; readonly wins: number; readonly matches: number }[]> {
    const rows = await this.rest<{ username: string; xp: number; wins: number; matches: number }[]>(
      `profiles?matches=gt.0&select=username,xp,wins,matches&order=wins.desc,xp.desc&limit=${Math.max(1, Math.min(50, limit))}`,
    );
    return rows.map((r) => ({ username: r.username, level: levelFromXp(r.xp).level, wins: r.wins, matches: r.matches }));
  }

  async recordMatch(record: MatchRecord): Promise<void> {
    return this.writeResult('record_match', record);
  }

  async finishDuel(record: MatchRecord): Promise<void> {
    return this.writeResult('finish_duel', record);
  }

  private async writeResult(rpc: string, record: MatchRecord): Promise<void> {
    await this.rest('rpc/' + rpc, {
      method: 'POST',
      prefer: 'return=minimal',
      body: JSON.stringify({
        p_match: record.id,
        p_seed: record.seed,
        p_winner: record.winnerId,
        p_players: record.players,
        p_at: new Date(record.at).toISOString(),
      }),
    });
  }

  async matchesPlayed(id: string): Promise<number> {
    const rows = await this.rest<{ count: number }[]>(`match_players?player_id=eq.${encodeURIComponent(id)}&select=count`);
    return rows[0]?.count ?? 0;
  }

  async close(): Promise<void> {
    /* nothing to release: the REST client is stateless */
  }
}

interface ProfileRow {
  readonly id: string;
  readonly username: string;
  readonly display_name: string | null;
  readonly avatar: AvatarConfig;
  readonly xp: number;
  readonly coins: number;
  readonly inventory: string[];
  readonly claimed_goals: string[] | null;
  readonly equipped_emote: string | null;
  readonly nameplate: string | null;
  readonly matches: number;
  readonly wins: number;
  readonly losses: number;
  readonly win_streak: number;
  readonly best_streak: number;
  readonly is_guest: boolean;
}

function fromRow(row: ProfileRow): PlayerProfile {
  const { level } = levelFromXp(row.xp);
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name ?? row.username,
    avatar: row.avatar,
    level,
    xp: row.xp,
    rank: rankFor(level),
    coins: row.coins,
    matches: row.matches,
    wins: row.wins,
    losses: row.losses,
    winStreak: row.win_streak,
    bestStreak: row.best_streak,
    inventory: row.inventory,
    claimedGoals: row.claimed_goals ?? [],
    equippedEmote: row.equipped_emote ?? 'wave',
    nameplate: row.nameplate ?? 'plain',
    isGuest: row.is_guest,
  };
}

export function createStore(env: NodeJS.ProcessEnv = process.env): MpStore {
  const url = env['SUPABASE_URL']?.trim();
  const gameKey = env['FESTIVAL_GAME_KEY']?.trim();
  if (gameKey) {
    const publishable = env['SUPABASE_ANON_KEY']?.trim();
    if (!url || !publishable) throw new Error('Missing Supabase game settings');
    return new FestivalStore(url.replace(/\/+$/, ''), publishable, gameKey);
  }
  const key = env['SUPABASE_SERVICE_ROLE_KEY']?.trim();
  if (url && key) return new SupabaseStore(url, key);
  return new JsonStore(env['MP_DATA_FILE']?.trim() || 'data/multiplayer.json');
}

/** Reward table for one match, from round outcomes. Kept next to the store so rules live in one place. */
export function rewardForMatch(input: {
  readonly isWinner: boolean;
  readonly roundsWon: number;
  readonly found: readonly number[];
  readonly roundsPlayed: number;
}): RewardDelta {
  const fastFind = input.found.length > 0 ? Math.max(0, REWARDS.findTimeBonusMax - Math.round(Math.min(...input.found) / 4000)) : 0;
  const coins =
    REWARDS.participation +
    input.roundsWon * REWARDS.findWin +
    (input.isWinner ? REWARDS.matchWin : 0) +
    fastFind;
  const xp = REWARDS.xpParticipation + input.roundsWon * REWARDS.xpFindWin + (input.isWinner ? REWARDS.xpMatchWin : 0);
  return { xp, coins, win: input.isWinner, loss: !input.isWinner, played: input.roundsPlayed > 0 };
}
