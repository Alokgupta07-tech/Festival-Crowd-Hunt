/**
 * Signing in.
 *
 * Two paths, decided by the server's own configuration:
 *
 *  - Google through Supabase, when the server was started with SUPABASE_URL and SUPABASE_ANON_KEY.
 *    The browser talks to Supabase directly (that is what the anon key is for) and hands the access
 *    token to our socket, where it is verified against the project's keys.
 *  - A guest session minted by our own server, when guests are allowed. Guests get a real profile
 *    with a real wardrobe; they just cannot carry it to another device.
 *
 * The token lives in localStorage so a reload keeps the same guest, and is refreshed on demand.
 */
import { staticBuild } from '../ui/env';

export interface MpConfigResponse {
  readonly multiplayer: boolean;
  readonly protocol: number;
  readonly worldVersion: number;
  readonly guestAllowed: boolean;
  readonly supabaseUrl: string | null;
  readonly supabaseAnonKey: string | null;
}

export interface Session {
  readonly token: string;
  readonly guest: boolean;
  readonly name: string | null;
}

const GUEST_KEY = 'fch.mp.guest';
const GUEST_NAME_KEY = 'fch.mp.name';

export async function loadConfig(): Promise<MpConfigResponse | null> {
  try {
    const response = await fetch('/api/mp/config', { headers: { accept: 'application/json' } });
    if (!response.ok) return null;
    const body = (await response.json()) as MpConfigResponse;
    return body && body.multiplayer ? body : null;
  } catch {
    return null;
  }
}

/**
 * Is this page being served by a multiplayer server at all? Used to hide the online entry point.
 *
 * A static build (GitHub Pages, a plain file host) has no server by construction, so ask nothing:
 * the probe would only fill the console with a 404 for a page that cannot work anyway.
 */
export async function multiplayerAvailable(): Promise<boolean> {
  if (staticBuild) return false;
  const cached = await loadConfig();
  return cached !== null;
}

export function storedName(): string {
  try {
    return localStorage.getItem(GUEST_NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function rememberName(name: string): void {
  try {
    localStorage.setItem(GUEST_NAME_KEY, name.slice(0, 16));
  } catch {
    /* private mode: nothing to remember */
  }
}

async function guestToken(cfg: MpConfigResponse, name: string): Promise<Session | null> {
  const saved = (() => {
    try {
      return localStorage.getItem(GUEST_KEY);
    } catch {
      return null;
    }
  })();
  if (saved) return { token: saved, guest: true, name: name || storedName() || null };
  if (!cfg.guestAllowed) return null;
  const response = await fetch('/api/mp/guest', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!response.ok) return null;
  const body = (await response.json()) as { token?: string };
  if (!body.token) return null;
  try {
    localStorage.setItem(GUEST_KEY, body.token);
  } catch {
    /* token still works for this page life */
  }
  return { token: body.token, guest: true, name: name || null };
}

export interface SignInState {
  readonly supabase: boolean;
  readonly signedIn: boolean;
  readonly email: string | null;
}

interface SupabaseAuthLike {
  getSession(): Promise<{ data: { session: { access_token: string; user: { email?: string } } | null } }>;
  signInWithOAuth(args: { provider: 'google'; options: { redirectTo: string } }): Promise<unknown>;
  signOut(): Promise<unknown>;
  onAuthStateChange(cb: (event: string, session: { access_token: string } | null) => void): { data: { subscription: { unsubscribe(): void } } };
}

let supabase: SupabaseAuthLike | null = null;

/** Lazily load the Supabase client, so the offline build never even downloads it. */
async function supabaseClient(cfg: MpConfigResponse): Promise<SupabaseAuthLike | null> {
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) return null;
  if (supabase) return supabase;
  const mod = (await import('@supabase/supabase-js')) as unknown as {
    createClient: (url: string, key: string, options?: Record<string, unknown>) => SupabaseAuthLike;
  };
  supabase = mod.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
  });
  return supabase;
}

export function googleAvailable(cfg: MpConfigResponse): boolean {
  return Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey);
}

/** Start the Google round-trip. The page comes back with a session in the URL. */
export async function signInWithGoogle(cfg: MpConfigResponse): Promise<boolean> {
  const client = await supabaseClient(cfg);
  if (!client) return false;
  const result = await client.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
  if (result && typeof result === 'object' && 'error' in result && result.error) throw result.error;
  return true;
}

export async function signOut(cfg: MpConfigResponse): Promise<void> {
  const client = await supabaseClient(cfg);
  await client?.signOut();
  try {
    localStorage.removeItem(GUEST_KEY);
  } catch {
    /* ignore */
  }
}

export type AcquireResult =
  | { readonly ok: true; readonly session: Session }
  | { readonly ok: false; readonly reason: 'needs-google' | 'no-guests' | 'server' };

/**
 * Get a token: an existing Supabase session if there is one, otherwise a guest session.
 * When the server only accepts Google accounts, say so instead of failing silently.
 */
export async function acquireSession(cfg: MpConfigResponse, name: string): Promise<AcquireResult> {
  const client = await supabaseClient(cfg);
  if (client) {
    try {
      const { data } = await client.getSession();
      if (data.session) return { ok: true, session: { token: data.session.access_token, guest: false, name: data.session.user.email ?? null } };
    } catch {
      /* fall through to guests */
    }
  }
  const guest = await guestToken(cfg, name);
  if (guest) return { ok: true, session: guest };
  return { ok: false, reason: client ? 'needs-google' : 'no-guests' };
}

/** Keep a Supabase access token fresh while the socket is open. */
export async function watchToken(cfg: MpConfigResponse, onChange: (token: string) => void): Promise<() => void> {
  const client = await supabaseClient(cfg);
  if (!client) return () => undefined;
  const { data } = await client.onAuthStateChange((_event, session) => {
    if (session?.access_token) onChange(session.access_token);
  });
  return () => data.subscription.unsubscribe();
}
