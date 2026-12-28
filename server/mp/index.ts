import { attachRoyale } from './royale.ts';
/**
 * Boots the Socket.IO server onto an existing HTTP server and answers the two small JSON endpoints
 * the browser needs before it can open a socket:
 *
 *   GET  /api/mp/config  → is this a multiplayer server, and how do I sign in?
 *   POST /api/mp/guest   → a signed guest session, when guests are allowed
 *
 * The service-role key never leaves this process; only the anon key (public by design) is returned.
 */
import type { IncomingMessage, Server as HttpServer, ServerResponse } from 'node:http';
import { Server as SocketServer } from 'socket.io';
import { PROTOCOL_VERSION, WORLD_VERSION, type MatchConfig } from '../../shared/mp.ts';
import { type AuthConfig, authConfigFromEnv, mintGuestToken } from './auth.ts';
import { MatchServer } from './match.ts';
import { type MpStore, createStore } from './store.ts';

export interface MpHandle {
  readonly io: SocketServer;
  readonly match: MatchServer;
  readonly store: MpStore;
  close(): Promise<void>;
}

export interface AttachOptions {
  /** shortened phase lengths (tests) */
  readonly config?: Partial<MatchConfig>;
  /** the auth settings to use; the caller may own them so guest tokens stay verifiable */
  readonly auth?: AuthConfig;
}

export function attachMultiplayer(httpServer: HttpServer, env: NodeJS.ProcessEnv = process.env, options: AttachOptions = {}): MpHandle {
  const cfg = options.auth ?? authConfigFromEnv(env);
  const store = createStore(env);
  const io = new SocketServer(httpServer, {
    path: '/mp-socket',
    serveClient: false,
    /* same origin only: the page is served by this same process */
    cors: { origin: false },
    pingInterval: 20_000,
    pingTimeout: 25_000,
    maxHttpBufferSize: 1e5,
    perMessageDeflate: { threshold: 1024, zlibDeflateOptions: { level: 1 } },
  });
  const match = new MatchServer(io, store, cfg, (message, extra) => {
    if (env['MP_QUIET'] === '1') return;
    process.stderr.write(`[mp] ${message}${extra ? ` ${extra instanceof Error ? extra.message : String(extra)}` : ''}\n`);
  }, options.config);
  match.attach();
  const stopRoyale = attachRoyale(io, store, cfg);
  return {
    io,
    match,
    store,
    async close() {
      stopRoyale();
      match.close();
      await io.close();
      await store.close();
    },
  };
}

const guestHits = new Map<string, { count: number; resetAt: number }>();

/**
 * The address to rate-limit on. Behind a hosting proxy (Render, Fly, nginx) every request arrives
 * from the proxy, so the forwarding header is what actually identifies a visitor. Set
 * MP_TRUST_PROXY=0 if the server is exposed directly and that header could be spoofed.
 */
function clientIp(req: IncomingMessage, env: NodeJS.ProcessEnv): string {
  if (env['MP_TRUST_PROXY'] !== '0') {
    const header = req.headers['x-forwarded-for'];
    const first = Array.isArray(header) ? header[0] : header;
    const candidate = first?.split(',')[0]?.trim();
    if (candidate) return candidate.replace(/^::ffff:/, '');
  }
  return (req.socket.remoteAddress ?? 'unknown').replace(/^::ffff:/, '');
}

function guestAllowedFrom(ip: string): boolean {
  const now = Date.now();
  const entry = guestHits.get(ip);
  if (!entry || now > entry.resetAt) {
    guestHits.set(ip, { count: 1, resetAt: now + 60_000 });
    if (guestHits.size > 5000) guestHits.clear();
    return true;
  }
  entry.count += 1;
  return entry.count <= 30;
}

function json(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(text),
    'x-content-type-options': 'nosniff',
  });
  res.end(text);
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = chunk as Buffer;
    size += buf.length;
    if (size > 4096) throw new Error('too large');
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

let readiness: { url: string; expires: number; result: Promise<boolean> } | undefined;
export async function googleReady(cfg: AuthConfig) {
  if (!cfg.sharedProject) return !!cfg.supabaseUrl && !!cfg.supabaseAnonKey;
  const url = cfg.supabaseUrl;
  if (!url || !cfg.supabaseAnonKey) return false;
  if (readiness && readiness.url === url && readiness.expires > Date.now()) return readiness.result;
  // The shared project's provider can be enabled later without a Render restart.
  const result = fetch(url + '/auth/v1/settings', {
    headers: { apikey: cfg.supabaseAnonKey },
    redirect: 'error',
    signal: AbortSignal.timeout(3500),
  })
    .then(async (res) => res.ok && (await res.json()).external?.google === true)
    .catch(() => false);
  readiness = { url, expires: Date.now() + 60000, result };
  return result;
}

export async function mpConfig(cfg: AuthConfig, res: ServerResponse): Promise<void> {
  const ready = await googleReady(cfg);
  res.setHeader('Cache-Control', 'no-store');
  json(res, 200, {
    multiplayer: true,
    protocol: PROTOCOL_VERSION,
    worldVersion: WORLD_VERSION,
    guestAllowed: cfg.allowGuests,
    supabaseUrl: ready ? cfg.supabaseUrl : null,
    supabaseAnonKey: ready ? cfg.supabaseAnonKey : null,
  });
}

/** POST /api/mp/guest */
export async function mpGuest(cfg: AuthConfig, req: IncomingMessage, res: ServerResponse, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  if (!cfg.allowGuests) return json(res, 403, { error: 'Guest play is turned off on this server.' });
  const ip = clientIp(req, env);
  if (!guestAllowedFrom(ip)) return json(res, 429, { error: 'Too many guest sessions from this address. Try again in a minute.' });
  const body = await readJson(req);
  const name = typeof body['name'] === 'string' ? body['name'] : undefined;
  try {
    const { token, identity } = mintGuestToken(cfg, name);
    json(res, 200, { token, id: identity.id, name: identity.name });
  } catch {
    json(res, 503, { error: 'Guest sign-in is not available.' });
  }
}

export function envAuthConfig(env: NodeJS.ProcessEnv = process.env): AuthConfig {
  return authConfigFromEnv(env);
}
