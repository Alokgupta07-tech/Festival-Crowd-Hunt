/**
 * Vite glue: the same process serves the game and hosts the multiplayer server, in `npm run dev`
 * and in `npm run preview`. There is no separate port to configure and no CORS hole to open, which
 * is exactly what the Content-Security-Policy expects (`connect-src 'self'`).
 *
 * For a real deployment `node server/mp/standalone.ts` serves `dist/` plus the same endpoints.
 */
import type { Connect, Plugin, PreviewServer, ViteDevServer } from 'vite';
import { attachMultiplayer, envAuthConfig, mpConfig, mpGuest, type MpHandle } from './index.ts';

interface Mounted {
  handle: MpHandle | null;
  attached: boolean;
}

type AnyServer = Parameters<typeof attachMultiplayer>[0];

function mount(server: { readonly httpServer: unknown } | null, middlewares: Connect.Server, state: Mounted): void {
  const http = (server?.httpServer ?? null) as AnyServer | null;
  if (state.attached || !http) return;
  state.attached = true;
  /* one config object for the socket server *and* the guest endpoint: guest tokens are signed with
   * a secret generated per boot, so a second, separately-built config would reject them */
  const cfg = envAuthConfig();
  state.handle = attachMultiplayer(http, process.env, { auth: cfg });

  middlewares.use('/api/mp/config', (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    mpConfig(cfg, res);
  });
  middlewares.use('/api/mp/guest', (req, res, next) => {
    if (req.method !== 'POST') return next();
    void mpGuest(cfg, req, res).catch(() => {
      res.statusCode = 500;
      res.end();
    });
  });

  if (process.env['MP_QUIET'] !== '1') {
    const store = process.env['SUPABASE_URL'] ? 'supabase' : 'file';
    process.stderr.write(`[mp] multiplayer ready (store: ${store}, guests: ${cfg.allowGuests ? 'on' : 'off'})\n`);
  }
}

export function multiplayer(): Plugin {
  const state: Mounted = { handle: null, attached: false };
  return {
    name: 'festival-multiplayer',
    configureServer(server: ViteDevServer) {
      mount(server, server.middlewares, state);
    },
    configurePreviewServer(server: PreviewServer) {
      mount(server, server.middlewares, state);
    },
    async closeBundle() {
      /* the preview server outlives a dev restart; nothing to tear down on build */
      void state;
    },
  };
}
