import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import { attachMultiplayer } from '../../server/mp/index';
import { authConfigFromEnv, mintGuestToken } from '../../server/mp/auth';
import { type Frame } from '../../shared/royale';

it('synchronizes 48 independent Festival Royale clients', async () => {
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

    const clients = await Promise.all(
      Array.from({ length: 48 }, async (_, i) => {
        const c = connect(mintGuestToken(cfg, 'Player' + i).token);
        await wait(c, 'profile');
        return c;
      }),
    );
    const drop = Promise.all(clients.map((c) => wait<Frame>(c, 'frame')));
    clients.forEach((c, i) =>
      c.emit('join', {
        username: 'Player' + i,
        shirt: 'sage',
        pants: 'ink',
        practice: false,
        mode: 'battle',
        landing: i % 9,
      }),
    );
    const frames = await drop;
    expect(new Set(frames.map((f) => f.seed)).size).toBe(1);
    expect(frames.every((f, i) => f.battle?.alive === 48 && f.battle.flight?.region === i % 9)).toBe(true);
    clients.forEach((c) => c.emit('move', { x: 0, z: 0, jump: true, blend: false, run: true, tag: false }));
    const landed = await Promise.all(
      clients.map(
        (c) =>
          new Promise<Frame>((resolve) =>
            c.on('frame', (f) => {
              if (f.tick >= 2) resolve(f);
            }),
          ),
      ),
    );
    expect(landed.every((f) => !f.battle?.flight && f.self.y === 0)).toBe(true);
  } finally {
    sockets.forEach((s) => s.close());
    await handle.close();
    await rm(dir, { recursive: true, force: true });
  }
}, 120000);
