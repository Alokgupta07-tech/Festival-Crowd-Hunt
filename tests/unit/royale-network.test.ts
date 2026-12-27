import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import { attachMultiplayer } from '../../server/mp/index';
import { authConfigFromEnv, mintGuestToken } from '../../server/mp/auth';
import { idle, type Frame } from '../../shared/royale';
import { JsonStore } from '../../server/mp/store';

it('filters hidden transforms, validates the duel and commits exactly one result', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'guest-duel-'));
  const env = { MP_SECRET: 'local tests', MP_DATA_FILE: join(dir, 'duels.json'), MP_QUIET: '1' };
  const http = createServer();
  const handle = attachMultiplayer(http, env);
  const sockets: Socket[] = [];
  try {
    http.listen(0, '127.0.0.1');
    await once(http, 'listening');
    const address = http.address();
    if (!address || typeof address === 'string') throw Error('No server address');
    const url = 'http://127.0.0.1:' + address.port + '/royale';
    const connect = (token: string) => {
      const s = io(url, {
        path: '/mp-socket',
        auth: { token },
        transports: ['websocket'],
        reconnection: false,
        forceNew: true,
      });
      sockets.push(s);
      return s;
    };
    const wait = <T>(s: Socket, event: string) => new Promise<T>((resolve) => s.once(event, resolve));
    const cfg = authConfigFromEnv(env);
    await wait(connect('invalid'), 'connect_error');
    const alice = mintGuestToken(cfg, 'Alice');
    const a = connect(alice.token);
    await wait(a, 'profile');
    const b = connect(mintGuestToken(cfg, 'Ben').token);
    await wait(b, 'profile');
    const features = { build: 3, face: 3, tone: 2, hair: 1, cut: 1 };
    const joinData = { features, shirt: 'blue', pants: 'ink', practice: false };
    a.emit('join', { ...joinData, username: 'Alice', practice: true });
    await wait(a, 'frame');
    a.emit('move', { ...idle, tag: true });
    await wait(a, 'frame');
    expect((await wait<Frame>(a, 'frame')).self.tagReady).toBe(0);
    a.emit('leave');
    await wait(a, 'result');
    a.emit('join', { ...joinData, username: 'Alice' });
    await wait(a, 'queued');
    b.emit('join', { ...joinData, username: 'alice' });
    await wait(b, 'notice');
    b.emit('join', { ...joinData, username: 'Ben' });
    const frame = (s: Socket) => wait<Frame>(s, 'frame');
    const [f, g] = await Promise.all([frame(a), frame(b)]);
    expect(g.rival?.features).toEqual(features);
    expect(f.seed).toBe(g.seed);
    expect(f.rival?.z).toBe(g.self.z);
    a.emit('move', { ...idle, z: -100, score: 999 });
    a.emit('result', { title: 'Victory' });
    expect((await frame(a)).self.z).toBe(5);
    async function travel(x: number, z: number) {
      for (let i = 0; i < 80; i++) {
        const { self: p } = await frame(a);
        const dx = x - p.x,
          dz = z - p.z,
          d = Math.hypot(dx, dz);
        if (d < 0.34) {
          a.emit('move', idle);
          return;
        }
        a.emit('move', { ...idle, run: true, x: dx / d, z: dz / d });
      }
      throw Error('Could not reach target');
    }
    await travel(3, 5);
    for (let i = 0; i < 60; i++) {
      a.emit('move', { ...idle, blend: true });
      if ((await frame(a)).self.cover >= 0) break;
    }
    expect((await frame(b)).rival).toBeNull();
    await travel(0, -4);
    const results = Promise.all([
      wait<{ title: string; saved: boolean }>(a, 'result'),
      wait<{ title: string }>(b, 'result'),
    ]);
    a.emit('move', { ...idle, tag: true });
    const [win, loss] = await results;
    expect(win.title).toBe('Victory');
    expect(win.saved).toBe(true);
    expect(loss.title).toBe('Defeat');
    const stored = new JsonStore(env.MP_DATA_FILE);
    expect((await stored.get(alice.identity.id))?.wins).toBe(1);
    expect((await stored.get(alice.identity.id))?.avatar.royale).toEqual(features);
    expect(await stored.matchesPlayed(alice.identity.id)).toBe(1);
  } finally {
    sockets.forEach((s) => s.close());
    await handle.close();
    await rm(dir, { recursive: true, force: true });
  }
}, 30000);
