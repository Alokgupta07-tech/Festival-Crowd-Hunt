/**
 * Production entry point for a deployed online build.
 *
 *   npm run build            # builds dist/ (index.html + mp.html)
 *   node --experimental-strip-types server/mp/standalone.ts   # or: npm run start:online
 *
 * Serves the built files and the multiplayer endpoints from one origin, so the Content-Security
 * Policy stays `connect-src 'self'` and there is no CORS surface at all. On Render the environment
 * supplies PORT; everything else comes from .env.example.
 */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { attachMultiplayer, envAuthConfig, mpConfig, mpGuest } from './index.ts';

const ROOT = resolve(process.env['MP_STATIC_DIR'] ?? 'dist');
const PORT = Number(process.env['PORT'] ?? 8080);
const HOST = process.env['HOST'] ?? '0.0.0.0';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
  '.hdr': 'application/octet-stream',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

import { API_PATH, leaderboardMiddleware } from '../leaderboard/localApi.ts';
import { FileStore } from '../leaderboard/fileStore.ts';
import { MemoryStore } from '../leaderboard/store.ts';
const boardPath = process.env.HUNT_BOARD_FILE || 'data/times.json';
const board = leaderboardMiddleware({
  store: boardPath === ':memory:' ? new MemoryStore() : new FileStore(resolve(boardPath)),
});
const cfg = envAuthConfig();
const server = createServer((req, res) => void route(req, res));
const mp = attachMultiplayer(server, process.env, { auth: cfg });

async function route(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

  if (url.pathname === API_PATH) return board(req, res, () => res.writeHead(404).end());
  if (url.pathname === '/api/mp/config' && (req.method === 'GET' || req.method === 'HEAD'))
    return mpConfig(cfg, res);
  if (url.pathname === '/api/mp/guest' && req.method === 'POST') return mpGuest(cfg, req, res, process.env);
  if (url.pathname === '/healthz') {
    res.setHeader('x-game-commit', process.env['RENDER_GIT_COMMIT'] ?? 'local');
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('ok');
    return;
  }

  /* static files, with a small set of headers the game needs */
  let target: string;
  try {
    target = normalize(join(ROOT, decodeURIComponent(url.pathname)));
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (!target.startsWith(ROOT + sep) && target !== ROOT) {
    res.writeHead(403).end('forbidden');
    return;
  }
  let info = await stat(target).catch(() => null);
  if (info?.isDirectory()) {
    target = join(target, target === ROOT || target === ROOT + sep ? 'royale.html' : 'index.html');
    info = await stat(target).catch(() => null);
  }
  if (!info) {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
    return;
  }

  const supabaseOrigin = cfg.supabaseUrl ? new URL(cfg.supabaseUrl).origin : null;
  const headers: Record<string, string> = {
    'content-type': MIME[extname(target)] ?? 'application/octet-stream',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'strict-transport-security': 'max-age=31536000; includeSubDomains',
    'content-security-policy': [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      `connect-src 'self'${supabaseOrigin ? ` ${supabaseOrigin}` : ''}`,
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
  };
  /* hashed asset names can be cached forever; html must not be */
  headers['cache-control'] = target.endsWith('.html') ? 'no-cache' : 'public, max-age=31536000, immutable';
  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  createReadStream(target).pipe(res);
}

server.listen(PORT, HOST, () => {
  process.stdout.write(`[mp] serving ${ROOT} and the match server on http://${HOST}:${PORT}\n`);
});

async function shutdown(): Promise<void> {
  await mp.close();
  server.close(() => process.exit(0));
}

process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());
