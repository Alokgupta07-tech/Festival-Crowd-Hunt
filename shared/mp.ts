/**
 * Multiplayer protocol shared by the browser and the authoritative server.
 *
 * Every message is validated with Zod on the server before it is acted on, so the types here are the
 * contract *and* the input filter. Keep this file free of DOM, Three.js and Node imports: both sides
 * bundle it.
 */
import { z } from 'zod';
import { type AvatarConfig, avatarConfig } from './avatar.ts';

/** Bumped whenever the generated town changes shape; a match only starts between equal versions. */
export const WORLD_VERSION = 1;
export const PROTOCOL_VERSION = 1;

export type Phase = 'waiting' | 'ready' | 'hiding' | 'searching' | 'roundEnd' | 'matchEnd';
export type Role = 'hider' | 'seeker';

export interface MatchConfig {
  /** how long the hider has to choose a spot */
  readonly hideMs: number;
  /** how long the seeker gets per round */
  readonly searchMs: number;
  /** rounds per match (roles swap once with the default of 2) */
  readonly rounds: number;
  /** seconds added to the seeker's clock for a wrong click, on top of the miss counter */
  readonly wrongClickPenaltyMs: number;
  /** how long the round result stays up before the next round */
  readonly roundBreakMs: number;
}

export const MATCH_CONFIG: MatchConfig = {
  hideMs: 120_000,
  searchMs: 90_000,
  rounds: 2,
  wrongClickPenaltyMs: 3_000,
  roundBreakMs: 7_000,
};

/* ------------------------------------------------------------------ profiles */

export interface PlayerProfile {
  readonly season?: import("./season.ts").Season;
  readonly id: string;
  readonly username: string;
  readonly displayName: string;
  readonly avatar: AvatarConfig;
  readonly level: number;
  readonly xp: number;
  readonly rank: string;
  readonly coins: number;
  readonly matches: number;
  readonly wins: number;
  readonly losses: number;
  readonly winStreak: number;
  readonly bestStreak: number;
  readonly inventory: readonly string[];
  /** ids of the goals in shared/goals.ts this player has already been paid for */
  readonly claimedGoals: readonly string[];
  readonly equippedEmote: string;
  readonly nameplate: string;
  readonly isGuest: boolean;
}

export interface PlayerCard {
  readonly id: string;
  readonly username: string;
  readonly level: number;
  readonly rank: string;
  readonly avatar: AvatarConfig;
  readonly nameplate: string;
}

/** What the other player may see during a match. No email, no account id, no role leak. */
export function toCard(p: PlayerProfile): PlayerCard {
  return { id: p.id, username: p.username, level: p.level, rank: p.rank, avatar: p.avatar, nameplate: p.nameplate };
}

/* ------------------------------------------------------------------ room state */

export interface RoomPlayer extends PlayerCard {
  readonly ready: boolean;
  readonly role: Role | null;
  /** rounds won */
  readonly score: number;
  /** milliseconds this player needed to find their opponent, per round */
  readonly findMs: readonly number[];
  readonly connected: boolean;
}

export interface RoomState {
  readonly code: string;
  readonly matchId: string;
  readonly seed: string;
  readonly worldVersion: number;
  readonly phase: Phase;
  readonly round: number;
  readonly totalRounds: number;
  /** server clock (ms) when the current phase ends; null while waiting */
  readonly endsAt: number | null;
  /** server clock (ms) when the current phase began */
  readonly startedAt: number | null;
  readonly players: readonly RoomPlayer[];
  readonly hostId: string;
  readonly isPrivate: boolean;
}

/* ------------------------------------------------------------------ payloads */

export interface RoundStart {
  readonly round: number;
  readonly role: Role;
  readonly endsAt: number;
  readonly seed: string;
  readonly worldVersion: number;
  /** seeker only: the crowd slot to dress up as the hider, and the outfit to use */
  readonly target?: { readonly person: number; readonly avatar: AvatarConfig; readonly username: string };
  /** hider only: the districts still on offer, with how many verified spots each holds */
  readonly districts?: readonly { readonly id: string; readonly name: string; readonly spots: number }[];
}

export interface RoundEnd {
  readonly round: number;
  readonly winner: Role;
  readonly reason: 'found' | 'timeout' | 'forfeit';
  readonly elapsedMs: number;
  /** the person index the hider was hiding as (revealed once the round is over) */
  readonly person: number | null;
  readonly district: string | null;
}

export interface RewardLine {
  readonly xp: number;
  readonly coins: number;
  readonly levelBefore: number;
  readonly levelAfter: number;
  readonly reason: string;
}

export interface MatchEnd {
  readonly matchId: string;
  readonly winnerId: string | null;
  readonly rounds: readonly RoundEnd[];
  readonly rewards: Readonly<Record<string, RewardLine>>;
  readonly ratings: Readonly<Record<string, number>>;
}

export interface ChatLine {
  readonly id: string;
  readonly fromId: string | null;
  readonly fromName: string;
  readonly text: string;
  readonly at: number;
  readonly system: boolean;
}

export interface BoardRow {
  readonly username: string;
  readonly level: number;
  readonly rank: string;
  readonly wins: number;
  readonly matches: number;
}

export interface ServerError {
  readonly code: string;
  readonly message: string;
}

/* ------------------------------------------------------------------ client → server */

export const clientEvents = {
  'queue:join': z.object({ mode: z.enum(['quick', 'private']).default('quick') }).strict(),
  'queue:leave': z.object({}).strict(),
  'room:create': z.object({}).strict(),
  'room:join': z.object({ code: z.string().trim().min(4).max(8).regex(/^[A-Z0-9]+$/i) }).strict(),
  'room:ready': z.object({ ready: z.boolean() }).strict(),
  'room:leave': z.object({}).strict(),
  /** the hider confirms a spot: a crowd slot the seeker must find, plus the district it is in */
  'hide:place': z.object({ person: z.number().int().min(0), district: z.string().min(2).max(24), style: z.enum(['crowd', 'sneaky', 'bold']) }).strict(),
  /** the seeker claims a crowd slot. The server decides whether it was the right one. */
  'find:claim': z.object({ person: z.number().int().min(0) }).strict(),
  'chat:send': z.object({ text: z.string().trim().min(1).max(240) }).strict(),
  emote: z.object({ id: z.string().min(2).max(24) }).strict(),
  /** asked for on reconnect to resume an unfinished match */
  'match:resume': z.object({}).strict(),
  /** reported once per session so the server can refuse a match between different world builds */
  'world:info': z.object({ people: z.number().int().min(1), version: z.number().int().min(1) }).strict(),
  'profile:username': z.object({ username: z.string().trim().regex(/^[a-zA-Z0-9_]{3,16}$/) }).strict(),
  'avatar:save': z.object({ avatar: avatarConfig }).strict(),
  'shop:buy': z.object({ item: z.string().min(2).max(40) }).strict(),
  'inventory:equip': z.object({ item: z.string().min(2).max(40) }).strict(),
  'goal:claim': z.object({ id: z.string().min(2).max(40) }).strict(),
  /** hub presence: where this player is walking, forwarded to the other player in the room */
  'hub:pose': z
    .object({
      x: z.number().finite().min(-140).max(140),
      z: z.number().finite().min(-105).max(105),
      heading: z.number().finite().min(-7).max(7),
      move: z.enum(['idle', 'walk', 'run', 'jump']),
    })
    .strict(),
  'social:recent': z.object({}).strict(),
  'board:top': z.object({}).strict(),
} as const;

export type ClientEvent = keyof typeof clientEvents;

/* ------------------------------------------------------------------ server → client */

export interface SessionOk {
  readonly profile: PlayerProfile;
  readonly serverTime: number;
  readonly config: MatchConfig;
  readonly worldVersion: number;
  readonly protocol: number;
  readonly guestAllowed: boolean;
}

export interface QueueStatus {
  readonly state: 'idle' | 'searching' | 'matched';
  readonly waiting: number;
  readonly sinceMs: number;
}

export interface RoundTarget {
  readonly round: number;
  /** the crowd slot the seeker must click, dressed as the hider */
  readonly person: number;
  readonly avatar: AvatarConfig;
  readonly username: string;
  /** server clock when the search phase ends */
  readonly endsAt: number;
}

export interface FindMiss {
  readonly wrong: number;
  readonly endsAt: number;
}

export interface ServerToClient {
  'session:ok': SessionOk;
  'profile:update': PlayerProfile;
  'queue:status': QueueStatus;
  'room:state': RoomState;
  'round:start': RoundStart;
  'round:target': RoundTarget;
  'find:miss': FindMiss;
  'round:end': RoundEnd;
  'match:end': MatchEnd;
  'chat:line': ChatLine;
  'emote:play': { readonly playerId: string; readonly id: string };
  'peer:presence': { readonly playerId: string; readonly connected: boolean };
  'social:recent': { readonly players: readonly PlayerCard[]; readonly online: readonly string[] };
  'hub:pose': { readonly playerId: string; readonly x: number; readonly z: number; readonly heading: number; readonly move: 'idle' | 'walk' | 'run' | 'jump' };
  'board:top': { readonly rows: readonly BoardRow[]; readonly you: number | null };
  error: ServerError;
}

export type ServerEvent = keyof ServerToClient;

/* ------------------------------------------------------------------ helpers */

/** Coin and XP rules, all applied server-side. */
export const REWARDS = {
  participation: 20,
  findWin: 60,
  hideSurvive: 80,
  findTimeBonusMax: 30,
  matchWin: 50,
  xpParticipation: 40,
  xpFindWin: 70,
  xpHideSurvive: 90,
  xpMatchWin: 60,
} as const;

/** Ranks by level; the boundaries are configuration, not magic numbers in the UI. */
export const RANKS: readonly { readonly min: number; readonly name: string }[] = [
  { min: 51, name: 'Legend' },
  { min: 36, name: 'Master' },
  { min: 21, name: 'Expert' },
  { min: 11, name: 'Adventurer' },
  { min: 6, name: 'Explorer' },
  { min: 1, name: 'Beginner' },
];

export function rankFor(level: number): string {
  return (RANKS.find((r) => level >= r.min) ?? RANKS[RANKS.length - 1]!).name;
}

/** XP needed to reach the next level: gentle at the start, never steep enough to feel like a wall. */
export function xpForLevel(level: number): number {
  return 120 + (level - 1) * 60;
}

export function levelFromXp(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  let left = Math.max(0, Math.floor(xp));
  while (left >= xpForLevel(level) && level < 99) {
    left -= xpForLevel(level);
    level += 1;
  }
  return { level, into: left, need: xpForLevel(level) };
}

const USERNAME = /^[a-zA-Z0-9_]{3,16}$/;

export const usernameSchema = z.string().trim().regex(USERNAME, 'Use 3-16 letters, digits or _');
export const avatarSchema = avatarConfig;

export function sanitizeChat(text: string): string {
  return text.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240);
}

/* ------------------------------------------------------------------ goals */

/**
 * Long-run goals, paid out by the server once each. Progress comes from counters the server already
 * keeps, so the numbers on the panel cannot be inflated from the browser.
 */
export type GoalKind = 'matches' | 'wins' | 'streak' | 'level' | 'purchases';

export interface Goal {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly kind: GoalKind;
  readonly target: number;
  readonly coins: number;
}

export const GOALS: readonly Goal[] = [
  { id: 'first-steps', name: 'Festival regular', description: 'Finish 3 matches', kind: 'matches', target: 3, coins: 150 },
  { id: 'hat-trick', name: 'Hat trick', description: 'Win 3 matches', kind: 'wins', target: 3, coins: 250 },
  { id: 'on-a-roll', name: 'On a roll', description: 'Win 3 in a row', kind: 'streak', target: 3, coins: 300 },
  { id: 'outfitter', name: 'Outfitter', description: 'Own 5 shop items', kind: 'purchases', target: 5, coins: 200 },
  { id: 'ten-crowds', name: 'Ten crowds', description: 'Finish 10 matches', kind: 'matches', target: 10, coins: 400 },
  { id: 'sharp-eyes', name: 'Sharp eyes', description: 'Reach level 5', kind: 'level', target: 5, coins: 350 },
  { id: 'veteran', name: 'Town veteran', description: 'Win 15 matches', kind: 'wins', target: 15, coins: 600 },
  { id: 'hunter', name: 'Master hunter', description: 'Reach level 10', kind: 'level', target: 10, coins: 800 },
];

export function goalProgress(profile: PlayerProfile, goal: Goal): number {
  switch (goal.kind) {
    case 'matches':
      return profile.matches;
    case 'wins':
      return profile.wins;
    case 'streak':
      return profile.bestStreak;
    case 'level':
      return profile.level;
    case 'purchases':
      return Math.max(0, profile.inventory.length - 5);
  }
}

export function goalState(profile: PlayerProfile, goal: Goal): { readonly progress: number; readonly done: boolean; readonly paid: boolean } {
  const progress = Math.min(goalProgress(profile, goal), goal.target);
  return { progress, done: progress >= goal.target, paid: profile.claimedGoals.includes(goal.id) };
}
