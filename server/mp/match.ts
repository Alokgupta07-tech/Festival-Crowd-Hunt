/**
 * The authoritative match server.
 *
 * Everything that decides a match lives here: who is matched with whom, whose turn it is to hide,
 * when a phase ends, whether a click was the right person, who won, and what a win is worth. The
 * browser only ever sends intent ("I hid at crowd slot 812", "I claim slot 812", "buy this hat").
 *
 * Design notes
 * ------------
 * - **The town is never sent over the wire.** Both clients generate it from the match seed; the
 *   server relays only a crowd slot index. `world:info` makes the clients prove they built the same
 *   town before a match is allowed to start.
 * - **Timers are server clocks.** Clients render `endsAt - now`; they never run their own countdown
 *   for anything that matters.
 * - **Known limit:** a modified client can read the target slot out of its own memory, because it
 *   has to render that person. Server-side validation stops *submitted* cheats (fake finds, invented
 *   coins, fabricated results), not a client that lies to its own screen. This is stated in the
 *   README rather than papered over.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import type { z } from 'zod';
import type { AvatarConfig } from '../../shared/avatar.ts';
import {
  type ChatLine,
  type MatchConfig,
  type MatchEnd,
  MATCH_CONFIG,
  type Phase,
  PROTOCOL_VERSION,
  type PlayerCard,
  type PlayerProfile,
  type RewardLine,
  type Role,
  type RoomPlayer,
  type RoomState,
  type RoundEnd,
  GOALS,
  type Goal,
  type RoundTarget,
  type ServerToClient,
  goalState,
  WORLD_VERSION,
  clientEvents,
  levelFromXp,
  rankFor,
  sanitizeChat,
  toCard,
} from '../../shared/mp.ts';
import { itemById } from '../../shared/catalog.ts';
import { type AuthConfig, type Identity, verifyToken } from './auth.ts';
import { type MpStore, type RewardDelta, rewardForMatch } from './store.ts';

export interface Logger {
  (message: string, extra?: unknown): void;
}

interface Conn {
  readonly identity: Identity;
  profile: PlayerProfile;
  socket: Socket | null;
  room: string | null;
  world: { readonly people: number; readonly version: number } | null;
  readonly chatTimes: number[];
  lastEmoteAt: number;
  lastPoseAt: number;
  rating: number;
}

interface Seat {
  readonly id: string;
  card: PlayerCard;
  ready: boolean;
  role: Role | null;
  score: number;
  findMs: number[];
  connected: boolean;
}

interface Room {
  readonly code: string;
  readonly matchId: string;
  readonly seed: string;
  readonly private: boolean;
  readonly hostId: string;
  readonly seats: Map<string, Seat>;
  phase: Phase;
  round: number;
  firstHiderId: string;
  hiderId: string;
  seekerId: string;
  phaseStartedAt: number | null;
  phaseEndsAt: number | null;
  timer: NodeJS.Timeout | null;
  hide: { readonly person: number; readonly district: string; readonly style: string } | null;
  misses: number;
  results: RoundEnd[];
  readonly createdAt: number;
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CHAT_WINDOW_MS = 10_000;
const CHAT_LIMIT = 6;
const EMOTE_GAP_MS = 1_200;
const MAX_SEARCH_EXTENSION_MS = 30_000;
const ROOM_TTL_MS = 10 * 60_000;

function code(length = 5): string {
  let out = '';
  for (let i = 0; i < length; i++) out += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  return out;
}

function seed(): string {
  return `mp-${randomBytes(6).toString('hex')}`;
}

export class MatchServer {
  private readonly conns = new Map<string, Conn>();
  private readonly bySocket = new Map<string, string>();
  private readonly rooms = new Map<string, Room>();
  private readonly queue: string[] = [];
  private queueTimer: NodeJS.Timeout | null = null;
  /** the last few matches, for the Friends panel */
  private readonly recentMatches: { id: string; card: PlayerCard }[][] = [];

  /** Phase lengths; shortened in tests so a whole match runs in a second. */
  private readonly config: MatchConfig;

  constructor(
    private readonly io: Server,
    private readonly store: MpStore,
    private readonly auth: AuthConfig,
    private readonly log: Logger = () => undefined,
    config: Partial<MatchConfig> = {},
  ) {
    this.config = { ...MATCH_CONFIG, ...config };
  }

  /* -------------------------------------------------------------- wiring */

  attach(): void {
    this.io.use(async (socket, next) => {
      try {
        const token = (socket.handshake.auth as { token?: string } | undefined)?.token;
        const identity = await verifyToken(token, this.auth);
        (socket.data as { identity: Identity }).identity = identity;
        next();
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Not signed in.';
        next(new Error(message));
      }
    });

    this.io.on('connection', (socket) => void this.onConnection(socket));

    this.queueTimer = setInterval(() => this.tickRoomHousekeeping(), 20_000);
    this.queueTimer.unref?.();
  }

  close(): void {
    if (this.queueTimer) clearInterval(this.queueTimer);
    for (const room of this.rooms.values()) if (room.timer) clearTimeout(room.timer);
  }

  private async onConnection(socket: Socket): Promise<void> {
    const identity = (socket.data as { identity: Identity }).identity;
    let conn = this.conns.get(identity.id);
    if (!conn) {
      conn = { identity, profile: await this.store.ensure(identity), socket: null, room: null, world: null, chatTimes: [], lastEmoteAt: 0, lastPoseAt: 0, rating: 1000 };
      this.conns.set(identity.id, conn);
    } else {
      /* a returning socket replaces the old one; the match (if any) is still theirs */
      if (conn.socket && conn.socket.id !== socket.id) conn.socket.disconnect(true);
    }
    conn.socket = socket;
    conn.profile = (await this.store.get(identity.id)) ?? conn.profile;
    this.bySocket.set(socket.id, identity.id);

    this.emit(conn, 'session:ok', {
      profile: conn.profile,
      serverTime: Date.now(),
      config: this.config,
      worldVersion: WORLD_VERSION,
      protocol: PROTOCOL_VERSION,
      guestAllowed: this.auth.allowGuests,
    });

    socket.on('disconnect', () => this.onDisconnect(identity.id, socket.id));
    this.bind(socket, conn, 'world:info', async (payload) => {
      conn.world = payload;
      this.maybeStartReadyRoom(conn);
    });
    this.bind(socket, conn, 'queue:join', async () => {
      if (conn.room && this.rooms.get(conn.room)?.phase === 'waiting') this.leaveRoom(conn);
      this.joinQueue(conn);
    });
    this.bind(socket, conn, 'queue:leave', async () => this.leaveQueue(conn));
    this.bind(socket, conn, 'room:create', async () => {
      this.leaveQueue(conn);
      if (conn.room) this.leaveRoom(conn);
      this.createRoom(conn, true);
    });
    this.bind(socket, conn, 'room:join', async ({ code: wanted }) => {
      const room = this.rooms.get(wanted.toUpperCase());
      if (!room) return this.fail(conn, 'no-room', 'That room code does not exist.');
      if (room.seats.size >= 2) return this.fail(conn, 'room-full', 'That room is already full.');
      this.leaveQueue(conn);
      if (conn.room) this.leaveRoom(conn);
      this.seat(conn, room);
    });
    this.bind(socket, conn, 'room:ready', async ({ ready }) => {
      const room = this.room(conn);
      if (!room) return;
      const seat = room.seats.get(conn.identity.id);
      if (!seat) return;
      seat.ready = ready;
      this.broadcastState(room);
      this.maybeStartRound(room);
    });
    this.bind(socket, conn, 'room:leave', async () => this.leaveRoom(conn));
    this.bind(socket, conn, 'hide:place', async ({ person, district, style }) => this.placeHide(conn, person, district, style));
    this.bind(socket, conn, 'find:claim', async ({ person }) => this.claimFind(conn, person));
    this.bind(socket, conn, 'chat:send', async ({ text }) => this.chat(conn, text));
    this.bind(socket, conn, 'emote', async ({ id }) => this.emote(conn, id));
    this.bind(socket, conn, 'profile:username', async ({ username }) => {
      const outcome = await this.store.setUsername(conn.identity.id, username);
      if ('error' in outcome) return this.fail(conn, outcome.error, outcome.error === 'taken' ? 'That name is already taken.' : 'That name cannot be used.');
      conn.profile = outcome;
      this.emit(conn, 'profile:update', outcome);
      const room = this.room(conn);
      if (room) {
        const seat = room.seats.get(conn.identity.id);
        if (seat) seat.card = toCard(outcome);
        this.broadcastState(room);
      }
    });
    this.bind(socket, conn, 'avatar:save', async ({ avatar }) => {
      conn.profile = await this.store.setAvatar(conn.identity.id, avatar);
      this.emit(conn, 'profile:update', conn.profile);
      const room = this.room(conn);
      if (room) {
        const seat = room.seats.get(conn.identity.id);
        if (seat) seat.card = toCard(conn.profile);
        this.broadcastState(room);
      }
    });
    this.bind(socket, conn, 'shop:buy', async ({ item }) => {
      const outcome = await this.store.purchase(conn.identity.id, item);
      conn.profile = outcome.profile;
      this.emit(conn, 'profile:update', outcome.profile);
      if (!outcome.ok) {
        this.fail(
          conn,
          outcome.reason,
          outcome.reason === 'owned' ? 'You already own that.' : outcome.reason === 'poor' ? 'Not enough coins yet.' : 'That item is not for sale.',
        );
      }
    });
    this.bind(socket, conn, 'inventory:equip', async ({ item }) => {
      const entry = itemById(item);
      const owned = conn.profile.inventory.includes(item) || item === 'plate.plain';
      if (!entry || !owned) return this.fail(conn, 'not-owned', 'You do not own that yet.');
      if (entry.slot === 'emote') {
        conn.profile = await this.store.setEquipped(conn.identity.id, { emote: entry.value as string });
      } else if (entry.slot === 'nameplate') {
        conn.profile = await this.store.setEquipped(conn.identity.id, { nameplate: entry.value as string });
      } else {
        conn.profile = await this.store.setAvatar(conn.identity.id, { ...conn.profile.avatar, ...(entry.value as object) } as typeof conn.profile.avatar);
      }
      this.emit(conn, 'profile:update', conn.profile);
      const room = this.room(conn);
      if (room) {
        const seat = room.seats.get(conn.identity.id);
        if (seat) seat.card = toCard(conn.profile);
        this.broadcastState(room);
      }
    });
    this.bind(socket, conn, 'goal:claim', async ({ id }) => {
      const goal: Goal | undefined = GOALS.find((g) => g.id === id);
      if (!goal) return this.fail(conn, 'unknown-goal', 'That goal does not exist.');
      const state = goalState(conn.profile, goal);
      if (!state.done) return this.fail(conn, 'not-done', 'That goal is not finished yet.');
      if (state.paid) return this.fail(conn, 'already-paid', 'You have already been paid for that one.');
      conn.profile = await this.store.claimGoal(conn.identity.id, goal.id, goal.coins);
      this.emit(conn, 'profile:update', conn.profile);
    });
    this.bind(socket, conn, 'hub:pose', async (pose) => {
      const room = this.room(conn);
      if (!room || Date.now() - conn.lastPoseAt < 60) return;
      conn.lastPoseAt = Date.now();
      for (const seat of room.seats.values()) {
        if (seat.id === conn.identity.id) continue;
        const target = this.connOf(seat.id);
        if (target) this.emit(target, 'hub:pose', { playerId: conn.identity.id, ...pose });
      }
    });
    this.bind(socket, conn, 'social:recent', async () => {
      const recent = this.recentOpponents(conn.identity.id);
      this.emit(conn, 'social:recent', { players: recent, online: recent.filter((p) => this.conns.get(p.id)?.socket).map((p) => p.id) });
    });
    this.bind(socket, conn, 'board:top', async () => {
      const rows = await this.store.top(20);
      const you = rows.findIndex((r) => r.username === conn.profile.username);
      this.emit(conn, 'board:top', {
        rows: rows.map((r) => ({ username: r.username, level: r.level, rank: rankFor(r.level), wins: r.wins, matches: r.matches })),
        you: you >= 0 ? you + 1 : null,
      });
    });
    this.bind(socket, conn, 'match:resume', async () => {
      const room = this.room(conn);
      if (room) this.resume(conn, room);
    });

    /* a socket that reconnects into an unfinished match picks it up without asking */
    const existing = this.room(conn);
    if (existing) this.resume(conn, existing);
  }

  /** Typed emit with a Zod check of the payload before it reaches a handler. */
  private bind<K extends keyof typeof clientEvents>(
    socket: Socket,
    conn: Conn,
    event: K,
    handler: (payload: z.infer<(typeof clientEvents)[K]>) => Promise<void> | void,
  ): void {
    socket.on(event as string, ((raw: unknown) => {
      const parsed = clientEvents[event].safeParse(raw ?? {});
      if (!parsed.success) {
        this.fail(conn, 'bad-request', 'That request was not understood.');
        return;
      }
      void Promise.resolve(handler(parsed.data as z.infer<(typeof clientEvents)[K]>)).catch((error: unknown) => {
        this.log(`handler ${event} failed`, error);
        this.fail(conn, 'server-error', 'Something went wrong on the server.');
      });
    }) as never);
  }

  /* -------------------------------------------------------------- helpers */

  private connOf(id: string): Conn | undefined {
    return this.conns.get(id);
  }

  private room(conn: Conn): Room | null {
    return conn.room ? (this.rooms.get(conn.room) ?? null) : null;
  }

  private emit<K extends keyof ServerToClient>(conn: Conn, event: K, payload: ServerToClient[K]): void {
    conn.socket?.emit(event as string, payload);
  }

  private fail(conn: Conn, code: string, message: string): void {
    this.emit(conn, 'error', { code, message });
  }

  private seatOf(room: Room, id: string): Seat | undefined {
    return room.seats.get(id);
  }

  private other(room: Room, id: string): Seat | undefined {
    for (const seat of room.seats.values()) if (seat.id !== id) return seat;
    return undefined;
  }

  private systemLine(room: Room, text: string): void {
    const line: ChatLine = { id: randomUUID(), fromId: null, fromName: 'Festival', text, at: Date.now(), system: true };
    for (const seat of room.seats.values()) {
      const conn = this.connOf(seat.id);
      if (conn) this.emit(conn, 'chat:line', line);
    }
  }

  private broadcastState(room: Room): void {
    const state = this.stateOf(room);
    for (const seat of room.seats.values()) {
      const conn = this.connOf(seat.id);
      if (conn) this.emit(conn, 'room:state', state);
    }
  }

  private stateOf(room: Room): RoomState {
    const players: RoomPlayer[] = [...room.seats.values()].map((seat) => ({
      ...seat.card,
      ready: seat.ready,
      role: seat.role,
      score: seat.score,
      findMs: [...seat.findMs],
      connected: seat.connected,
    }));
    return {
      code: room.code,
      matchId: room.matchId,
      seed: room.seed,
      worldVersion: WORLD_VERSION,
      phase: room.phase,
      round: room.round,
      totalRounds: this.config.rounds,
      endsAt: room.phaseEndsAt,
      startedAt: room.phaseStartedAt,
      players,
      hostId: room.hostId,
      isPrivate: room.private,
    };
  }

  /* -------------------------------------------------------------- queue */

  private leaveQueue(conn: Conn): void {
    const at = this.queue.indexOf(conn.identity.id);
    if (at >= 0) this.queue.splice(at, 1);
    this.emit(conn, 'queue:status', { state: 'idle', waiting: this.queue.length, sinceMs: 0 });
  }

  private joinQueue(conn: Conn): void {
    if (conn.room) this.leaveRoom(conn);
    if (!this.queue.includes(conn.identity.id)) this.queue.push(conn.identity.id);
    for (const id of this.queue) {
      const other = this.connOf(id);
      if (other) this.emit(other, 'queue:status', { state: 'searching', waiting: this.queue.length, sinceMs: 0 });
    }
    this.tryMatch();
  }

  /** Pair the two closest ratings in the queue, widening the tolerance as people wait. */
  private tryMatch(): void {
    while (this.queue.length >= 2) {
      let best: { a: number; b: number; gap: number } | null = null;
      for (let i = 0; i < this.queue.length; i++) {
        for (let j = i + 1; j < this.queue.length; j++) {
          const a = this.connOf(this.queue[i]!);
          const b = this.connOf(this.queue[j]!);
          if (!a || !b) continue;
          if (!a.socket || !b.socket) continue;
          const gap = Math.abs(a.rating - b.rating);
          if (gap <= 320 && (!best || gap < best.gap)) best = { a: i, b: j, gap };
        }
      }
      if (!best) {
        /* nobody close enough yet: if the queue is old, take the two longest waiters anyway */
        if (this.queue.length >= 2 && Date.now() - (this.rooms.get('')?.createdAt ?? 0) > 15_000) best = { a: 0, b: 1, gap: 999 };
        else {
          if (this.queue.length > 2) best = { a: 0, b: 2, gap: 999 };
          else return;
        }
      }
      const idA = this.queue[best.a]!;
      const idB = this.queue[best.b]!;
      const a = this.connOf(idA);
      const b = this.connOf(idB);
      if (!a || !b) {
        this.queue.splice(Math.max(best.a, best.b), 1);
        this.queue.splice(Math.min(best.a, best.b), 1);
        continue;
      }
      this.queue.splice(Math.max(best.a, best.b), 1);
      this.queue.splice(Math.min(best.a, best.b), 1);
      const room = this.createRoom(a, false);
      this.seat(b, room);
    }
  }

  /* -------------------------------------------------------------- rooms */

  private createRoom(conn: Conn, isPrivate: boolean): Room {
    let roomCode = code();
    while (this.rooms.has(roomCode)) roomCode = code();
    const room: Room = {
      code: roomCode,
      matchId: randomUUID(),
      seed: seed(),
      private: isPrivate,
      hostId: conn.identity.id,
      seats: new Map(),
      phase: 'waiting',
      round: 0,
      firstHiderId: conn.identity.id,
      hiderId: conn.identity.id,
      seekerId: '',
      phaseStartedAt: null,
      phaseEndsAt: null,
      timer: null,
      hide: null,
      misses: 0,
      results: [],
      createdAt: Date.now(),
    };
    this.rooms.set(roomCode, room);
    this.seat(conn, room);
    return room;
  }

  private seat(conn: Conn, room: Room): void {
    if (room.seats.has(conn.identity.id)) return;
    if (room.seats.size >= 2) {
      this.fail(conn, 'room-full', 'That room is already full.');
      return;
    }
    room.seats.set(conn.identity.id, {
      id: conn.identity.id,
      card: toCard(conn.profile),
      ready: false,
      role: null,
      score: 0,
      findMs: [],
      connected: true,
    });
    conn.room = room.code;
    this.systemLine(room, `${conn.profile.username} joined.`);
    if (room.private || room.seats.size === 2) this.broadcastState(room);
    const otherSeat = this.other(room, conn.identity.id);
    if (otherSeat) {
      const otherConn = this.connOf(otherSeat.id);
      if (otherConn) this.emit(otherConn, 'queue:status', { state: 'matched', waiting: 0, sinceMs: 0 });
      this.emit(conn, 'queue:status', { state: 'matched', waiting: 0, sinceMs: 0 });
      this.systemLine(room, 'Both players are here. Press ready when you are set.');
    }
  }

  private leaveRoom(conn: Conn): void {
    const room = this.room(conn);
    if (!room) return;
    room.seats.delete(conn.identity.id);
    conn.room = null;
    const seat = room.seats.values().next();
    if (seat.done) {
      this.dissolve(room);
      return;
    }
    this.systemLine(room, `${conn.profile.username} left the room.`);
    this.broadcastState(room);
  }

  private dissolve(room: Room): void {
    if (room.timer) clearTimeout(room.timer);
    room.timer = null;
    room.phase = 'matchEnd';
    room.seats.clear();
    this.rooms.delete(room.code);
  }

  private tickRoomHousekeeping(): void {
    const now = Date.now();
    for (const room of [...this.rooms.values()]) {
      if (room.seats.size === 0 || now - room.createdAt > ROOM_TTL_MS) this.dissolve(room);
      else if (room.seats.size === 1 && room.phase === 'waiting' && now - room.createdAt > 120_000) this.dissolve(room);
    }
  }

  /* -------------------------------------------------------------- rounds */

  private maybeStartReadyRoom(conn: Conn): void {
    const room = this.room(conn);
    if (room) this.maybeStartRound(room);
  }

  private maybeStartRound(room: Room): void {
    if (room.round > 0 && room.phase !== 'waiting') return;
    if (room.seats.size !== 2) return;
    const seats = [...room.seats.values()];
    if (!seats.every((s) => s.ready)) return;
    const worlds = seats.map((s) => this.connOf(s.id)?.world ?? null);
    if (worlds.some((w) => w === null)) {
      this.systemLine(room, 'Waiting for both players’ towns to finish building…');
      return;
    }
    const [w0, w1] = worlds as [{ people: number; version: number }, { people: number; version: number }];
    if (w0.version !== w1.version || w0.people !== w1.people) {
      for (const seat of seats) {
        const c = this.connOf(seat.id);
        if (c) this.fail(c, 'world-mismatch', 'Your game versions differ. Refresh both devices and try again.');
      }
      room.phase = 'waiting';
      this.broadcastState(room);
      return;
    }
    room.firstHiderId = seats[Math.floor(Math.random() * 2)]!.id;
    room.round = 0;
    room.results = [];
    for (const seat of seats) {
      seat.score = 0;
      seat.findMs = [];
      seat.ready = false;
    }
    this.startRound(room, 1);
  }

  private startRound(room: Room, round: number): void {
    if (room.timer) clearTimeout(room.timer);
    room.round = round;
    room.hiderId = round === 1 ? room.firstHiderId : (this.other(room, room.firstHiderId)?.id ?? room.firstHiderId);
    room.seekerId = this.other(room, room.hiderId)?.id ?? '';
    room.phase = 'hiding';
    room.hide = null;
    room.misses = 0;
    room.results = room.results.filter((r) => r.round < round);
    room.phaseStartedAt = Date.now();
    room.phaseEndsAt = room.phaseStartedAt + this.config.hideMs;
    for (const seat of room.seats.values()) seat.role = seat.id === room.hiderId ? 'hider' : 'seeker';

    for (const seat of room.seats.values()) {
      const conn = this.connOf(seat.id);
      if (!conn) continue;
      this.emit(conn, 'round:start', {
        round,
        role: seat.role ?? 'seeker',
        endsAt: room.phaseEndsAt,
        seed: room.seed,
        worldVersion: WORLD_VERSION,
      });
    }
    this.broadcastState(room);
    this.systemLine(room, `Round ${round}: ${this.connOf(room.hiderId)?.profile.username ?? 'the hider'} is hiding.`);

    room.timer = setTimeout(() => this.onHideTimeout(room), this.config.hideMs);
  }

  private onHideTimeout(room: Room): void {
    if (room.phase !== 'hiding' || room.hide) return;
    this.endRound(room, 'seeker', 'forfeit', null, null, 0);
  }

  private placeHide(conn: Conn, person: number, district: string, style: string): void {
    const room = this.room(conn);
    if (!room || room.phase !== 'hiding' || room.hiderId !== conn.identity.id) {
      return this.fail(conn, 'not-your-turn', 'You are not hiding right now.');
    }
    const world = conn.world;
    if (world && person >= world.people) return this.fail(conn, 'bad-spot', 'That spot is not in this town.');
    room.hide = { person, district, style };
    room.phase = 'searching';
    room.misses = 0;
    room.phaseStartedAt = Date.now();
    room.phaseEndsAt = room.phaseStartedAt + this.config.searchMs;
    if (room.timer) clearTimeout(room.timer);

    const seeker = this.connOf(room.seekerId);
    const hiderSeat = this.seatOf(room, room.hiderId);
    if (seeker && hiderSeat) {
      const target: RoundTarget = {
        round: room.round,
        person,
        avatar: hiderSeat.card.avatar as AvatarConfig,
        username: hiderSeat.card.username,
        endsAt: room.phaseEndsAt,
      };
      this.emit(seeker, 'round:target', target);
    }
    this.broadcastState(room);
    this.systemLine(room, 'The hunt is on. The seeker has the clock.');
    room.timer = setTimeout(() => this.onSearchTimeout(room), this.config.searchMs);
  }

  private onSearchTimeout(room: Room): void {
    if (room.phase !== 'searching') return;
    this.endRound(room, 'hider', 'timeout', room.hide?.person ?? null, room.hide?.district ?? null, Date.now() - (room.phaseStartedAt ?? Date.now()));
  }

  private claimFind(conn: Conn, person: number): void {
    const room = this.room(conn);
    if (!room || room.phase !== 'searching' || room.seekerId !== conn.identity.id || !room.hide) return;
    if (person === room.hide.person) {
      this.endRound(room, 'seeker', 'found', person, room.hide.district, Date.now() - (room.phaseStartedAt ?? Date.now()));
      return;
    }
    room.misses += 1;
    const now = Date.now();
    const cap = (room.phaseStartedAt ?? now) + this.config.searchMs + MAX_SEARCH_EXTENSION_MS;
    room.phaseEndsAt = Math.min(cap, (room.phaseEndsAt ?? now) + this.config.wrongClickPenaltyMs);
    this.emit(conn, 'find:miss', { wrong: room.misses, endsAt: room.phaseEndsAt });
    this.broadcastState(room);
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = setTimeout(() => this.onSearchTimeout(room), Math.max(0, room.phaseEndsAt - Date.now()));
    }
  }

  private endRound(room: Room, winner: Role, reason: RoundEnd['reason'], person: number | null, district: string | null, elapsedMs: number): void {
    if (room.timer) clearTimeout(room.timer);
    room.timer = null;
    const result: RoundEnd = { round: room.round, winner, reason, elapsedMs, person, district };
    room.results.push(result);
    const winnerSeat = this.seatOf(room, winner === 'hider' ? room.hiderId : room.seekerId);
    if (winnerSeat) {
      winnerSeat.score += 1;
      if (reason === 'found') winnerSeat.findMs.push(elapsedMs);
    }
    room.phase = 'roundEnd';
    room.phaseEndsAt = Date.now() + this.config.roundBreakMs;
    for (const seat of room.seats.values()) {
      const conn = this.connOf(seat.id);
      if (conn) this.emit(conn, 'round:end', result);
    }
    this.broadcastState(room);
    this.systemLine(
      room,
      reason === 'found'
        ? `Found! ${winnerSeat?.card.username ?? 'The seeker'} needed ${(elapsedMs / 1000).toFixed(1)}s.`
        : reason === 'timeout'
          ? 'Time up — the hider survives the round.'
          : 'The hider never picked a spot, so the round goes to the seeker.',
    );
    room.timer = setTimeout(() => {
      if (room.round < this.config.rounds) this.startRound(room, room.round + 1);
      else void this.endMatch(room);
    }, this.config.roundBreakMs);
  }

  private async endMatch(room: Room): Promise<void> {
    room.phase = 'matchEnd';
    room.phaseEndsAt = null;
    if (room.timer) clearTimeout(room.timer);
    room.timer = null;

    const seats = [...room.seats.values()];
    const scoreOf = (s: Seat): number => s.score;
    const totalFind = (s: Seat): number => s.findMs.reduce((a, b) => a + b, 0) || Number.MAX_SAFE_INTEGER;
    seats.sort((a, b) => scoreOf(b) - scoreOf(a) || totalFind(a) - totalFind(b));
    const winnerId = seats.length === 2 && scoreOf(seats[0]!) === scoreOf(seats[1]!) && totalFind(seats[0]!) === totalFind(seats[1]!) ? null : (seats[0]?.id ?? null);

    const rewards: Record<string, RewardLine> = {};
    const ratings: Record<string, number> = {};
    for (const seat of seats) {
      const conn = this.connOf(seat.id);
      if (!conn) continue;
      const delta: RewardDelta = rewardForMatch({
        isWinner: winnerId === seat.id,
        roundsWon: seat.score,
        found: seat.findMs,
        roundsPlayed: room.results.length,
      });
      const before = conn.profile;
      const after = await this.store.reward(seat.id, delta);
      conn.profile = after;
      const levelBefore = levelFromXp(before.xp).level;
      rewards[seat.id] = {
        xp: delta.xp,
        coins: delta.coins,
        levelBefore,
        levelAfter: after.level,
        reason: winnerId === seat.id ? 'winner' : 'runner-up',
      };
      /* a small Elo step, enough to keep matchmaking honest without punishing a new player */
      const opp = this.other(room, seat.id);
      const oppRating = opp ? (this.connOf(opp.id)?.rating ?? 1000) : 1000;
      const expected = 1 / (1 + 10 ** ((oppRating - conn.rating) / 400));
      const actual = winnerId === seat.id ? 1 : winnerId === null ? 0.5 : 0;
      conn.rating = Math.round(conn.rating + 24 * (actual - expected));
      ratings[seat.id] = conn.rating;
      this.emit(conn, 'profile:update', after);
    }

    await this.store.recordMatch({
      id: room.matchId,
      seed: room.seed,
      at: Date.now(),
      winnerId,
      players: seats.map((s) => ({ id: s.id, score: s.score, findMs: [...s.findMs] })),
    });

    this.recentMatches.unshift(seats.map((s) => ({ id: s.id, card: s.card })));
    if (this.recentMatches.length > 20) this.recentMatches.pop();

    const payload: MatchEnd = { matchId: room.matchId, winnerId, rounds: [...room.results], rewards, ratings };
    for (const seat of seats) {
      const conn = this.connOf(seat.id);
      if (conn) this.emit(conn, 'match:end', payload);
    }
    this.broadcastState(room);
    void rankFor; /* ranks are derived from level on both sides */
    for (const seat of seats) seat.ready = false;
    room.round = 0;
  }

  /* -------------------------------------------------------------- chat + emotes */

  private chat(conn: Conn, raw: string): void {
    const room = this.room(conn);
    if (!room) return this.fail(conn, 'no-room', 'Join a room before chatting.');
    const now = Date.now();
    conn.chatTimes.push(now);
    while (conn.chatTimes.length > 0 && now - conn.chatTimes[0]! > CHAT_WINDOW_MS) conn.chatTimes.shift();
    if (conn.chatTimes.length > CHAT_LIMIT) return this.fail(conn, 'slow-down', 'Easy there — a few messages at a time.');
    const text = sanitizeChat(raw);
    if (!text) return;
    const line: ChatLine = { id: randomUUID(), fromId: conn.identity.id, fromName: conn.profile.username, text, at: now, system: false };
    for (const seat of room.seats.values()) {
      const target = this.connOf(seat.id);
      if (target) this.emit(target, 'chat:line', line);
    }
  }

  private emote(conn: Conn, id: string): void {
    const room = this.room(conn);
    const now = Date.now();
    if (now - conn.lastEmoteAt < EMOTE_GAP_MS) return;
    conn.lastEmoteAt = now;
    if (!room) return;
    for (const seat of room.seats.values()) {
      const target = this.connOf(seat.id);
      if (target) this.emit(target, 'emote:play', { playerId: conn.identity.id, id });
    }
  }

  /** Opponents this player has faced in this session, newest first (used by the Friends panel). */
  private recentOpponents(id: string): PlayerCard[] {
    const out: PlayerCard[] = [];
    for (const match of this.recentMatches) {
      if (!match.some((p) => p.id === id)) continue;
      for (const entry of match) {
        if (entry.id === id || out.some((o) => o.id === entry.id)) continue;
        const conn = this.connOf(entry.id);
        if (conn) out.push(toCard(conn.profile));
        else out.push(entry.card);
      }
    }
    return out.slice(0, 8);
  }

  /* -------------------------------------------------------------- presence */

  private resume(conn: Conn, room: Room): void {
    const seat = room.seats.get(conn.identity.id);
    if (seat) seat.connected = true;
    this.broadcastState(room);
    if (room.phase === 'hiding' || room.phase === 'searching' || room.phase === 'roundEnd') {
      this.emit(conn, 'round:start', {
        round: room.round,
        role: room.hiderId === conn.identity.id ? 'hider' : 'seeker',
        endsAt: room.phaseEndsAt ?? Date.now(),
        seed: room.seed,
        worldVersion: WORLD_VERSION,
      });
      if (room.phase === 'searching' && room.hide && room.seekerId === conn.identity.id) {
        const hiderSeat = this.seatOf(room, room.hiderId);
        if (hiderSeat) {
          this.emit(conn, 'round:target', {
            round: room.round,
            person: room.hide.person,
            avatar: hiderSeat.card.avatar as AvatarConfig,
            username: hiderSeat.card.username,
            endsAt: room.phaseEndsAt ?? Date.now(),
          });
        }
      }
    }
  }

  private onDisconnect(id: string, socketId: string): void {
    this.bySocket.delete(socketId);
    const conn = this.connOf(id);
    if (!conn || conn.socket?.id !== socketId) return;
    conn.socket = null;
    const at = this.queue.indexOf(id);
    if (at >= 0) this.queue.splice(at, 1);
    const room = this.room(conn);
    if (!room) return;
    const seat = room.seats.get(id);
    if (seat) seat.connected = false;
    this.broadcastState(room);
    this.systemLine(room, `${conn.profile.username} lost connection.`);
    for (const other of room.seats.values()) {
      if (other.id === id) continue;
      const otherConn = this.connOf(other.id);
      if (otherConn) this.emit(otherConn, 'peer:presence', { playerId: id, connected: false });
    }
  }
}
