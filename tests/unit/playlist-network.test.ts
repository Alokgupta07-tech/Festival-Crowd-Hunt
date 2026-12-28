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

for (const mode of ['hunt', 'clash'])
  it(
    'synchronizes public ' + mode + ' at capacity',
    async () => {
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
          Array.from({ length: mode === 'hunt' ? 20 : 16 }, async (_, i) => {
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
            mode,
            landing: i % 9,
          }),
        );
        const frames = await drop;
        expect(new Set(frames.map((f) => f.seed)).size).toBe(1);

        expect(frames.every((f) => f.battle?.playlist === mode && !f.battle.training)).toBe(true);
        expect(frames.filter((f) => f.battle?.role === (mode === 'hunt' ? 'Criminal' : 'Jade'))).toHaveLength(
          mode === 'hunt' ? 4 : 8,
        );
      } finally {
        sockets.forEach((s) => s.close());
        await handle.close();
        await rm(dir, { recursive: true, force: true });
      }
    },
    120000,
  );
