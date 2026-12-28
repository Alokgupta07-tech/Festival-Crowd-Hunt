import { current, seasonId } from '../../shared/season.ts';
import { battleManager } from './battle.ts';
import type { Server, Socket } from 'socket.io';
import { randomInt, randomUUID } from 'node:crypto';
import { type AuthConfig, verifyToken } from './auth.ts';
import type { MpStore } from './store.ts';
import {
  canTag,
  duration,
  hz,
  idle,
  input,
  spawn,
  step,
  wardrobe,
  type Body,
  type Input,
  type Frame,
} from '../../shared/royale.ts';

interface Seat {
  socket: Socket;
  id: string;
  body: Body;
  keys: Input;
  last: number;
  room?: Room;
  busy: boolean;
}
interface Room {
  players: Seat[];
  tick: number;
  seed: number;
}
export function attachRoyale(io: Server, store: MpStore, cfg: AuthConfig) {
  const ns = io.of('/royale'),
    active = new Map<string, Seat>(),
    rooms = new Set<Room>();
  const battle = battleManager(store);
  let waiting: Seat | undefined;
  ns.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (typeof token !== 'string') throw Error();
      const identity = await verifyToken(token, cfg);
      if (active.has(identity.id)) return next(Error('This account is already in the festival.'));
      socket.data.identity = identity;
      next();
    } catch {
      next(Error('Session invalid. Sign in again.'));
    }
  });
  async function finish(room: Room, winner: Seat | undefined, reason: string, save: boolean) {
    if (!rooms.delete(room)) return;
    const players = room.players;
    let saved = false;
    try {
      if (save) {
        await store.finishDuel({
          id: randomUUID(),
          seed: 'duel-' + room.seed,
          at: Date.now(),
          winnerId: winner?.id ?? null,
          players: players.map((s) => ({ id: s.id, score: s.body.score, findMs: [] })),
        });
        saved = true;
      }
    } catch {
      console.error('[royale] Unable to save match');
    }
    for (const s of players) {
      s.room = undefined;
      s.socket.emit('result', {
        title:
          players.length === 1
            ? 'Rehearsal ended'
            : !save
              ? 'Duel cancelled'
              : winner
                ? winner === s
                  ? 'Victory'
                  : 'Defeat'
                : 'Draw',
        reason,
        saved,
        score: s.body.score,
      });
    }
  }
  function leave(s: Seat, disconnected = false) {
    if (battle.leave(s.id, disconnected)) return;
    if (waiting === s) waiting = undefined;
    if (s.room) void finish(s.room, undefined, 'A guest left the plaza.', false);
  }
  ns.on('connection', (socket) => {
    const identity = socket.data.identity;
    const id = identity.id;
    if (active.has(id)) {
      socket.disconnect();
      return;
    }
    const s: Seat = {
      socket,
      id,
      keys: { ...idle },
      body: spawn(0, { shirt: 'blue', pants: 'ink' }),
      last: 0,
      busy: true,
    };
    active.set(id, s);
    let budget = 60,
      reset = Date.now();
    socket.use((_, next) => {
      if (Date.now() - reset >= 1000) {
        budget = 60;
        reset = Date.now();
      }
      if (--budget < 0) {
        socket.disconnect();
        return;
      }
      next();
    });
    socket.on('disconnect', () => {
      active.delete(id);
      leave(s, true);
    });
    socket.on('leave', () => leave(s));
    async function profile() {
      const p = await store.ensure(identity);
      const season = current(p.season, Date.now());
      socket.emit('profile', {
        season,
        coins: p.coins,
        username: p.username,
        shirt: p.avatar.shirt,
        pants: p.avatar.pants,
        features: p.avatar.royale,
        wins: p.wins,
        matches: p.matches,
        xp: p.xp,
        leaders: await store.top(10),
      });
    }
    let lastBoard = -Infinity;
    socket.on('seasonTable', async () => {
      if (!store.seasonBoard || Date.now() - lastBoard < 2500) return;
      lastBoard = Date.now();
      try {
        const id = seasonId(Date.now());
        const [rows, hunt] = await Promise.all([store.seasonBoard(id), store.seasonBoard(id, true)]);
        socket.emit('standings', rows, hunt);
      } catch {
        socket.emit('notice', 'Leaderboard unavailable.');
      }
    });
    socket.on('pass', async (v) => {
      if (
        !store.claimPass ||
        s.busy ||
        battle.has(id) ||
        s.room ||
        waiting === s ||
        !Number.isInteger(v?.id) ||
        !Number.isInteger(v?.tier)
      )
        return;
      s.busy = true;
      try {
        const profile = await store.claimPass(id, v.id, v.tier);
        socket.emit('passState', { season: current(profile.season, Date.now()), coins: profile.coins });
      } catch {
        socket.emit('notice', 'Pass unavailable. Please retry.');
      } finally {
        s.busy = false;
      }
    });
    if (battle.bind(id, socket)) s.busy = false;
    else
      void profile()
        .then(() => (s.busy = false))
        .catch(() => {
          socket.emit('notice', 'Profile unavailable. Check database settings and retry.');
          socket.disconnect();
        });
    socket.on('refresh', () => {
      if (!battle.has(id) && !s.room && !s.busy && waiting !== s) {
        s.busy = true;
        void profile()
          .catch(() => socket.emit('notice', 'Profile unavailable'))
          .finally(() => (s.busy = false));
      }
    });
    socket.on('join', async (raw) => {
      if (battle.has(id) || s.busy || s.room || waiting === s) return;
      const data = wardrobe.safeParse(raw);
      if (!data.success)
        return socket.emit(
          'notice',
          'Choose 3–16 letters, digits or underscores. Reserved names are unavailable.',
        );
      s.busy = true;
      try {
        const { username, shirt, pants, practice, features } = data.data;
        const user = await store.setUsername(id, username);
        if ('error' in user) return socket.emit('notice', 'That username is unavailable.');
        await store.setAvatar(id, { ...user.avatar, shirt, pants, royale: features ?? user.avatar.royale });
        if (!socket.connected) return;
        s.body = spawn(!practice && waiting ? 1 : 0, {
          shirt,
          pants,
          features: features ?? user.avatar.royale,
        });
        s.keys = { ...idle };
        if (data.data.mode) {
          battle.join(
            { ...s, landing: data.data.landing, username: user.username, level: user.level, rank: user.rank },
            data.data.mode === 'training' || data.data.mode.endsWith('Practice'),
            data.data.mode,
            data.data.roomCode,
            data.data.teamSize,
            data.data.roundLimit,
          );
          return;
        }
        if (!practice && !waiting) {
          waiting = s;
          socket.emit('queued');
          return;
        }
        const players = practice ? [s] : [waiting!, s];
        if (!practice) waiting = undefined;
        const room = { players, tick: 0, seed: randomInt(100000) };
        rooms.add(room);
        players.forEach((player) => (player.room = room));
      } catch {
        socket.emit('notice', 'Could not save your look. Retry with a unique name.');
      } finally {
        s.busy = false;
      }
    });
    socket.on('move', (raw, aim) => {
      const parsed = input.safeParse(raw);
      if (!parsed.success) return;
      const k = parsed.data;
      if (battle.move(id, k, aim) || !s.room) return;
      s.keys = {
        ...k,
        blend: k.blend || s.keys.blend,
        jump: k.jump || s.keys.jump,
        tag: k.tag || s.keys.tag,
      };
      s.last = Date.now();
    });
  });
  const timer = setInterval(() => {
    battle.tick();
    for (const room of rooms) {
      const { players, seed } = room,
        tick = ++room.tick;
      const [a, b] = players;
      for (const s of players) {
        if (Date.now() - s.last > 500) s.keys = { ...idle };
        if (!b) s.keys.tag = false;
        step(s.body, s.keys, tick, seed, (s === a ? b : a)?.body.cover);
      }
      const hits = players.filter((s, i) => s.keys.tag && b && canTag(s.body, players[1 - i].body, tick));
      for (const [i, s] of players.entries()) {
        const rival = players[1 - i]?.body;
        if (s.keys.tag && tick >= s.body.tagReady) s.body.tagReady = tick + hz;
        s.keys.tag = s.keys.jump = s.keys.blend = false;
        s.socket.volatile.emit('frame', {
          tick,
          seed,
          self: s.body,
          rival: rival?.cover === -1 ? rival : null,
          practice: !b,
        } satisfies Frame);
      }
      if (hits.length)
        void finish(
          room,
          hits.length === 1 ? hits[0] : undefined,
          hits.length === 1 ? 'Close-range tag' : 'Simultaneous tags',
          true,
        );
      else if (tick >= duration)
        void finish(
          room,
          !b || a.body.score === b.body.score ? undefined : a.body.score > b.body.score ? a : b,
          b ? 'Time expired · highest cover time wins' : 'Practice does not affect your record.',
          !!b,
        );
    }
  }, 1000 / hz);
  timer.unref();
  return () => {
    clearInterval(timer);
    rooms.clear();
  };
}
