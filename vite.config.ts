import path from 'node:path';
import { defineConfig } from 'vitest/config';
import { FileStore } from './server/leaderboard/fileStore.ts';
import { leaderboardApi } from './server/leaderboard/localApi.ts';
import { multiplayer } from './server/mp/plugin.ts';
import { MemoryStore, type ScoreStore } from './server/leaderboard/store.ts';

/**
 * The game is served to this machine only. Changing this address puts the game, its leaderboard
 * and its developer switches on your network: read the "Security" part of the README first.
 */
/* the game listens on this machine only; HUNT_HOST=0.0.0.0 opens it to a sandbox preview, which
 * also has to accept the preview's own host name */
const HOST = process.env.HUNT_HOST ?? '127.0.0.1';
const ALLOWED_HOSTS = process.env.HUNT_HOST ? true : undefined;
/**
 * Saved times live in data/ (which git ignores). HUNT_BOARD_FILE names another file: a bare
 * name stays inside data/, an absolute path goes wherever it says, and ":memory:" keeps the times
 * only until the server stops.
 */
const DATA_FOLDER = 'data';
const DEFAULT_BOARD_FILE = 'leaderboard.json';
const IN_MEMORY = ':memory:';

/* the page may only load what this server itself sends: no outside scripts, frames or requests */
const CONTENT_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  /* the HUD is styled by a stylesheet plus a small block in index.html */
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

/* Google sign-in talks to Supabase directly, so its origin has to be allowed when it is configured */
const SUPABASE_ORIGIN = process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL).origin : null;
const CONNECT_SRC = ["'self'", SUPABASE_ORIGIN].filter(Boolean).join(' ');
const CONTENT_POLICY_ONLINE = CONTENT_POLICY.replace("connect-src 'self'", `connect-src ${CONNECT_SRC}`) +
  (SUPABASE_ORIGIN ? ` ${SUPABASE_ORIGIN}` : '');

const HEADERS = {
  'content-security-policy': CONTENT_POLICY_ONLINE,
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'cross-origin-resource-policy': 'same-origin',
};

const toTerminal = (detail: unknown): void => {
  process.stderr.write(`[leaderboard] ${detail instanceof Error ? detail.message : String(detail)}\n`);
};

function scoreStore(): ScoreStore {
  const chosen = process.env['HUNT_BOARD_FILE']?.trim() || DEFAULT_BOARD_FILE;
  return chosen === IN_MEMORY ? new MemoryStore() : new FileStore(path.resolve(import.meta.dirname, DATA_FOLDER, chosen));
}

/**
 * The static build includes both offline games. GitHub Pages has no match server, so
 * mp.html is not built at all and nothing on the site links to it.
 */
const STATIC_ONLY = process.env.VITE_STATIC === '1';

export default defineConfig({
  plugins: [leaderboardApi({ store: scoreStore(), onError: toTerminal }), multiplayer()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
    rollupOptions: STATIC_ONLY
      ? { input: { main: path.resolve(import.meta.dirname, 'index.html'), lantern: path.resolve(import.meta.dirname,'lantern.html') } }
      : {
          input: {
            main: path.resolve(import.meta.dirname, 'index.html'),
            royale: path.resolve(import.meta.dirname, 'royale.html'),
            lantern: path.resolve(import.meta.dirname, 'lantern.html'),
            mp: path.resolve(import.meta.dirname, 'mp.html'),
          },
        },
  },
  /* cors: false = no other origin, not even another local server, is told it may read a response */
  server: { host: HOST, hmr: false, cors: false, headers: HEADERS, allowedHosts: ALLOWED_HOSTS },
  preview: { host: HOST, cors: false, headers: HEADERS, allowedHosts: ALLOWED_HOSTS },
  test: { maxWorkers: 2, environment: 'node', include: ['tests/unit/**/*.test.ts'] },
});
