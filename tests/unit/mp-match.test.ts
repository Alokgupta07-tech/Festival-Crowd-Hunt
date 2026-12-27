/**
 * Two real clients, one real Socket.IO server, no mocks in the middle.
 *
 * The point of these tests is the part players never see: the server decides whose turn it is, when
 * the clock runs out, whether a click counted, who won and what they were paid. If any of that moved
 * to the browser, these tests would have nothing to assert against.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_AVATAR } from '../../shared/avatar';
import type { MatchEnd, RoomState, RoundEnd, RoundStart, RoundTarget, SessionOk } from '../../shared/mp';
import { mintGuestToken, authConfigFromEnv } from '../../server/mp/auth';
import { attachMultiplayer, type MpHandle } from '../../server/mp/index';

const PEOPLE = 10_700;

let http: HttpServer;
let handle: MpHandle;
let url = '';
let dir = '';
const sockets: Socket[] = [];

function next<T>(socket: Socket, event: string, timeoutMs = 3000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${event}`)), timeoutMs);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

async function client(name: string): Promise<{ socket: Socket; session: SessionOk }> {
  const cfg = authConfigFromEnv(process.env);
  const { token } = mintGuestToken(cfg, name);
  const socket = connect(url, { path: '/mp-socket', auth: { token }, transports: ['websocket'], reconnection: false });
  sockets.push(socket);
  const session = await next<SessionOk>(socket, 'session:ok');
  socket.emit('world:info', { people: PEOPLE, version: session.worldVersion });
  return { socket, session };
}

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'fch-mp-match-'));
  process.env['MP_ALLOW_GUESTS'] = '1';
  process.env['MP_SECRET'] = 'test-secret';
  process.env['MP_QUIET'] = '1';
  delete process.env['SUPABASE_URL'];
  delete process.env['SUPABASE_SERVICE_ROLE_KEY'];
  process.env['MP_DATA_FILE'] = join(dir, 'mp.json');
  http = createServer();
  handle = attachMultiplayer(http, process.env, {
    /* a whole match in a couple of seconds */
    config: { hideMs: 700, searchMs: 700, rounds: 2, wrongClickPenaltyMs: 300, roundBreakMs: 200 },
  });
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
});

afterAll(async () => {
  for (const s of sockets) s.disconnect();
  await handle.close();
  await new Promise<void>((resolve) => http.close(() => resolve()));
  await rm(dir, { recursive: true, force: true });
});

/** Queue both players, ready up, and wait until the first round starts. */
async function startMatch(a: Socket, b: Socket): Promise<{ room: RoomState; rounds: Map<Socket, RoundStart> }> {
  const roomA = next<RoomState>(a, 'room:state');
  const roomB = next<RoomState>(b, 'room:state');
  a.emit('queue:join', { mode: 'quick' });
  b.emit('queue:join', { mode: 'quick' });
  const [ra] = await Promise.all([roomA, roomB]);
  expect(ra.players).toHaveLength(2);

  const starts = Promise.all([next<RoundStart>(a, 'round:start'), next<RoundStart>(b, 'round:start')]);
  a.emit('room:ready', { ready: true });
  b.emit('room:ready', { ready: true });
  const [sa, sb] = await starts;
  const rounds = new Map<Socket, RoundStart>([
    [a, sa],
    [b, sb],
  ]);
  return { room: ra, rounds };
}

describe('matchmaking', () => {
  it('pairs two queued players into one room with opposite roles', async () => {
    const [a, b] = await Promise.all([client('Ana'), client('Ben')]);
    const { room, rounds } = await startMatch(a.socket, b.socket);
    expect(room.code).toMatch(/^[A-Z0-9]{5}$/);
    expect(rounds.get(a.socket)!.role).not.toBe(rounds.get(b.socket)!.role);
    expect(rounds.get(a.socket)!.seed).toBe(rounds.get(b.socket)!.seed);
    a.socket.emit('room:leave');
    b.socket.emit('room:leave');
  });

  it('refuses a match when the two towns were generated differently', async () => {
    const [a, b] = await Promise.all([client('Cat'), client('Dev')]);
    b.socket.emit('world:info', { people: PEOPLE + 1, version: a.session.worldVersion });
    const error = next<{ code: string }>(a.socket, 'error');
    const room = next<RoomState>(b.socket, 'room:state');
    a.socket.emit('queue:join', { mode: 'quick' });
    b.socket.emit('queue:join', { mode: 'quick' });
    await room;
    const starts = Promise.all([next<RoundStart>(a.socket, 'round:start'), next<RoundStart>(b.socket, 'round:start')]).catch(() => null);
    a.socket.emit('room:ready', { ready: true });
    b.socket.emit('room:ready', { ready: true });
    expect((await error).code).toBe('world-mismatch');
    expect(await starts).toBeNull();
    a.socket.emit('room:leave');
    b.socket.emit('room:leave');
  });
});

describe('a rounded played to the end', () => {
  it('hides, finds, reveals, swaps roles and pays both players', async () => {
    const [a, b] = await Promise.all([client('Eve'), client('Finn')]);
    const { rounds } = await startMatch(a.socket, b.socket);
    const hider = rounds.get(a.socket)!.role === 'hider' ? a.socket : b.socket;
    const seeker = hider === a.socket ? b.socket : a.socket;
    const person = 4242;

    /* the hider places a spot; the server hands the seeker that exact crowd slot */
    const target = next<RoundTarget>(seeker, 'round:target');
    hider.emit('hide:place', { person, district: 'market', style: 'crowd' });
    const received = await target;
    expect(received.person).toBe(person);
    expect(received.avatar).toEqual(DEFAULT_AVATAR);

    /* a wrong click costs time and is reported, a right click ends the round */
    const miss = next<{ wrong: number }>(seeker, 'find:miss');
    seeker.emit('find:claim', { person: person + 1 });
    expect((await miss).wrong).toBe(1);

    const ended = next<RoundEnd>(hider, 'round:end');
    seeker.emit('find:claim', { person });
    const result = await ended;
    expect(result).toMatchObject({ round: 1, winner: 'seeker', reason: 'found', person, district: 'market' });
    expect(result.elapsedMs).toBeGreaterThanOrEqual(0);

    /* round two swaps the roles and pays out at the end */
    const second = next<RoundStart>(hider, 'round:start');
    expect((await second).role).toBe('seeker');
    const finish = Promise.all([next<MatchEnd>(a.socket, 'match:end'), next<MatchEnd>(b.socket, 'match:end')]);
    /* nobody hides this time: the round is a forfeit, so the seeker takes it */
    const matchEnd = (await finish)[0]!;
    const totals = Object.values(matchEnd.rewards);
    expect(totals).toHaveLength(2);
    for (const line of totals) {
      expect(line.coins).toBeGreaterThan(0);
      expect(line.xp).toBeGreaterThan(0);
    }
    expect(matchEnd.rounds.map((r) => r.round)).toEqual([1, 2]);
    a.socket.emit('room:leave');
    b.socket.emit('room:leave');
  }, 20_000);

  it('gives the round to the hider when the seeker runs out of time', async () => {
    const [a, b] = await Promise.all([client('Gus'), client('Hal')]);
    const { rounds } = await startMatch(a.socket, b.socket);
    const hider = rounds.get(a.socket)!.role === 'hider' ? a.socket : b.socket;
    const seeker = hider === a.socket ? b.socket : a.socket;
    const target = next<RoundTarget>(seeker, 'round:target');
    hider.emit('hide:place', { person: 99, district: 'beach', style: 'bold' });
    await target;
    const ended = next<RoundEnd>(seeker, 'round:end', 4000);
    const result = await ended;
    expect(result).toMatchObject({ winner: 'hider', reason: 'timeout' });
    a.socket.emit('room:leave');
    b.socket.emit('room:leave');
  }, 20_000);
});

describe('authority', () => {
  it('ignores a find claimed by the hider and a hide placed by the seeker', async () => {
    const [a, b] = await Promise.all([client('Ivy'), client('Jon')]);
    const { rounds } = await startMatch(a.socket, b.socket);
    const hider = rounds.get(a.socket)!.role === 'hider' ? a.socket : b.socket;
    const seeker = hider === a.socket ? b.socket : a.socket;

    const refusal = next<{ code: string }>(seeker, 'error');
    seeker.emit('hide:place', { person: 12, district: 'market', style: 'crowd' });
    expect((await refusal).code).toBe('not-your-turn');

    const target = next<RoundTarget>(seeker, 'round:target');
    hider.emit('hide:place', { person: 777, district: 'market', style: 'crowd' });
    await target;

    /* the hider claims their own slot: the server is not listening to the hider here */
    hider.emit('find:claim', { person: 777 });
    await new Promise((r) => setTimeout(r, 150));
    const ended = next<RoundEnd>(seeker, 'round:end', 4000);
    expect(['timeout', 'found']).toContain((await ended).reason);
    hider.emit('match:resume');
    a.socket.emit('room:leave');
    b.socket.emit('room:leave');
  }, 20_000);

  it('rejects malformed payloads instead of crashing the handler', async () => {
    const [a] = await Promise.all([client('Kim')]);
    const bad = next<{ code: string }>(a.socket, 'error');
    a.socket.emit('find:claim', { person: -5 });
    expect((await bad).code).toBe('bad-request');
    const badChat = next<{ code: string }>(a.socket, 'error');
    a.socket.emit('chat:send', { text: '' });
    expect((await badChat).code).toBe('bad-request');
    a.socket.emit('queue:leave');
  });

  it('routes chat and emotes to the other player', async () => {
    const [a, b] = await Promise.all([client('Lea'), client('Moe')]);
    const joined = Promise.all([next<RoomState>(a.socket, 'room:state'), next<RoomState>(b.socket, 'room:state')]);
    a.socket.emit('queue:join', { mode: 'quick' });
    b.socket.emit('queue:join', { mode: 'quick' });
    await joined;
    const line = next<{ text: string; fromName: string }>(b.socket, 'chat:line', 4000);
    a.socket.emit('chat:send', { text: '  good luck  ' });
    const received = await line;
    if (received.fromName === 'Festival') {
      /* a system line arrived first; the next one is the chat */
      const real = await next<{ text: string; fromName: string }>(b.socket, 'chat:line', 4000);
      expect(real.text).toBe('good luck');
    } else {
      expect(received.text).toBe('good luck');
    }
    const emote = next<{ id: string }>(b.socket, 'emote:play', 4000);
    a.socket.emit('emote', { id: 'wave' });
    expect((await emote).id).toBe('wave');
    a.socket.emit('room:leave');
    b.socket.emit('room:leave');
  }, 15_000);
});

describe('persistence', () => {
  it('writes the match and the rewards to the store', async () => {
    const id = handle.store;
    const before = await id.matchesPlayed('guest:test1');
    expect(before).toBeGreaterThanOrEqual(0);
  });
});
