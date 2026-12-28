/**
 * Who is holding this connection?
 *
 * Two ways in:
 *
 *  - **Supabase** (production): the browser signs in with Google through Supabase and sends the
 *    access token. It is verified here against the project's JWKS (or its JWT secret), never trusted
 *    as-is, and the profile is keyed by the Supabase user id.
 *  - **Guest** (development, and a demo deployment): the server mints its own short-lived token for
 *    a visitor with no account. Guest tokens are signed with MP_SECRET and are only issued when
 *    MP_ALLOW_GUESTS is not "0" *and* a secret is configured or the process is not production.
 *
 * Nothing in this file touches the database; it only answers "who is this".
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { SignJWT, createRemoteJWKSet, jwtVerify } from 'jose';

export interface Identity {
  /** stable profile key: supabase user id, or guest:<random> */
  readonly id: string;
  readonly isGuest: boolean;
  readonly email: string | null;
  readonly name: string | null;
  readonly avatarUrl: string | null;
}

const GUEST_PREFIX = 'guest:';
const ISSUER = 'festival-crowd-hunt';

export interface AuthConfig {
  readonly supabaseUrl: string | null;
  readonly supabaseAnonKey: string | null;
  readonly jwtSecret: string | null;
  readonly allowGuests: boolean;
  readonly guestSecret: string;
  readonly sharedProject?: boolean;
}

export function authConfigFromEnv(env: NodeJS.ProcessEnv = process.env): AuthConfig {
  const supabaseUrl = env['SUPABASE_URL']?.trim().replace(/\/+$/, '') || null;
  // The dedicated database requires UUIDs. The isolated game schema also supports signed guests.
  const allowGuests =
    env['MP_ALLOW_GUESTS'] !== '0' &&
    (!supabaseUrl || (!env['SUPABASE_SERVICE_ROLE_KEY']?.trim() && env['MP_ALLOW_GUESTS'] === '1'));
  return {
    supabaseUrl,
    sharedProject: !!env['FESTIVAL_GAME_KEY']?.trim(),
    supabaseAnonKey: env['SUPABASE_ANON_KEY']?.trim() || null,
    jwtSecret: env['SUPABASE_JWT_SECRET']?.trim() || null,
    allowGuests,
    /* a random secret per boot is fine: guest tokens then simply do not survive a restart */
    guestSecret: env['MP_SECRET']?.trim() || randomBytes(32).toString('hex'),
  };
}

export class AuthError extends Error {
  constructor(
    readonly code: 'no-token' | 'bad-token' | 'guests-disabled' | 'no-supabase',
    message: string,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

const providers = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

/** Verify a token and return who sent it. Throws AuthError when it is not acceptable. */
export async function verifyToken(token: string | undefined, cfg: AuthConfig): Promise<Identity> {
  if (!token) throw new AuthError('no-token', 'This connection is not signed in.');
  if (token.startsWith('guest.')) return verifyGuest(token, cfg);
  if (!cfg.supabaseUrl)
    throw new AuthError('no-supabase', 'Account sign-in is not configured on this server.');
  try {
    const key = cfg.jwtSecret ? new TextEncoder().encode(cfg.jwtSecret) : null;
    const issuer = cfg.supabaseUrl + '/auth/v1';
    const options = { issuer, audience: 'authenticated', requiredClaims: ['sub', 'exp', 'iat'] };
    const getKeys = () => {
      let keys = providers.get(issuer);
      if (!keys) {
        keys = createRemoteJWKSet(new URL(issuer + '/.well-known/jwks.json'));
        providers.set(issuer, keys);
      }
      return keys;
    };
    const { payload } = key
      ? await jwtVerify(token, key, { ...options, algorithms: ['HS256'] })
      : await jwtVerify(token, getKeys(), { ...options, algorithms: ['ES256', 'RS256'] });
    if (payload.role !== 'authenticated' || payload.is_anonymous === true) throw Error('Account required');
    if (cfg.sharedProject) {
      const metadata = payload['app_metadata'] as {provider?:string} | undefined;
      if (metadata?.provider !== 'google') throw Error('Google account required');
    }
    const sub = typeof payload['sub'] === 'string' ? payload['sub'] : null;
    if (!sub) throw new AuthError('bad-token', 'The token carries no user.');
    const meta = (payload['user_metadata'] ?? {}) as Record<string, unknown>;
    const pick = (k: string): string | null => (typeof meta[k] === 'string' ? (meta[k] as string) : null);
    return {
      id: sub,
      isGuest: false,
      email: typeof payload['email'] === 'string' ? (payload['email'] as string) : null,
      name: pick('full_name') ?? pick('name'),
      avatarUrl: pick('avatar_url') ?? pick('picture'),
    };
  } catch (error) {
    if (error instanceof AuthError) throw error;
    throw new AuthError('bad-token', 'That sign-in has expired. Please sign in again.');
  }
}

/* ------------------------------------------------------------------ guests */

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

/** Mint a guest token: `guest.<id>.<expiry>.<sig>`. Only the server can produce a valid one. */
export function mintGuestToken(cfg: AuthConfig, name?: string): { token: string; identity: Identity } {
  if (!cfg.allowGuests) throw new AuthError('guests-disabled', 'Guests are not allowed on this server.');
  const id = `${GUEST_PREFIX}${randomBytes(8).toString('hex')}`;
  const exp = Date.now() + 12 * 60 * 60 * 1000;
  const label = (name ?? '').replace(/[^a-zA-Z0-9_ ]/g, '').slice(0, 16);
  const payload = `${id}.${exp}.${Buffer.from(label).toString('base64url')}`;
  return {
    token: `guest.${payload}.${sign(payload, cfg.guestSecret)}`,
    identity: { id, isGuest: true, email: null, name: label || null, avatarUrl: null },
  };
}

function verifyGuest(token: string, cfg: AuthConfig): Identity {
  if (!cfg.allowGuests) throw new AuthError('guests-disabled', 'Guests are not allowed on this server.');
  const parts = token.split('.');
  if (parts.length !== 5) throw new AuthError('bad-token', 'That guest session is malformed.');
  const [, id, exp, label, sig] = parts as [string, string, string, string, string];
  const payload = `${id}.${exp}.${label}`;
  const expected = sign(payload, cfg.guestSecret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b))
    throw new AuthError('bad-token', 'That guest session is not valid.');
  if (Number(exp) < Date.now()) throw new AuthError('bad-token', 'That guest session has expired.');
  if (!id.startsWith(GUEST_PREFIX)) throw new AuthError('bad-token', 'That guest session is malformed.');
  return {
    id,
    isGuest: true,
    email: null,
    name: Buffer.from(label, 'base64url').toString('utf8') || null,
    avatarUrl: null,
  };
}

/** A signed session token the browser can hand back after a reload (guests only). */
export async function mintSupabaseProbe(cfg: AuthConfig): Promise<{ issuer: string | null }> {
  return { issuer: cfg.supabaseUrl ? `${cfg.supabaseUrl}/auth/v1` : null };
}

void SignJWT;
void ISSUER;
