# The Last Guest • online development build

Run npm ci, npm run build:online and npm run start:online with Node 22.14 or compatible. The standalone server serves the new game at / and /royale.html, Classic at /index.html and Classic online at /mp.html. With npm run dev open /royale.html. Static Pages only supports Classic.

For automatic builds on pushes to `main`, keep `Alokgupta07-tech/Festival-Crowd-Hunt` selected in GitHub under Settings → Applications → Installed GitHub Apps → Render → Configure. If a push produces no deploy event, check this selection before retrying manually.

The Render blueprint targets main with autoDeployTrigger set to commit. Existing manually configured services must have the same repository, branch and auto-deploy setting in the dashboard. Check /healthz for HTTP 200 and compare x-game-commit with git rev-parse origin/main. Check the actual page and play a WebSocket duel after deploy. A matching SHA alone cannot validate authentication.

The default blueprint enables temporary guests. For account play follow GOOGLE_OAUTH_SETUP.md, override the guest setting and apply both migrations. Never store credentials in git. Refer to PRODUCTION_CHECKLIST.md for release gates. The older Classic deployment notes follow.

# Deployment

Two things get deployed, and they are different shapes:

| What | Where | Why |
| --- | --- | --- |
| **The offline game** (`index.html`) | **GitHub Pages** — free, no server, already live | A single static page; ten thousand people, one hidden. No backend needed. |
| **Online play** (`mp.html` + the match server) | **Render free web service** (or any Node host / the included Dockerfile) | Hide-and-seek against another person needs a process that owns the clock, the verdicts and the coins. Pages cannot run one. |

---

## 1. The offline game, on GitHub Pages (already deployed)

Live at **<https://alokgupta07-tech.github.io/Festival-Crowd-Hunt/>**.

```bash
npm run deploy:pages     # builds with VITE_STATIC=1 and pushes the result to gh-pages
```

`VITE_STATIC=1` is what makes this safe: the build contains **only** `index.html`, so nothing on the
site links to a page whose server does not exist. The opening card's "Or play online with a friend"
link appears only when `/api/mp/config` answers.

One-time setup (already done in this repository): *Settings → Pages → Build and deployment →
Source: Deploy from a branch → `gh-pages` / `(root)`*. No GitHub Actions minutes are used — that
matters, because Actions are restricted on this account and the workflow path fails silently.

---

## 2. Online play, on Render (free tier)

### The one-click path

<https://render.com/deploy?repo=https://github.com/Alokgupta07-tech/Festival-Crowd-Hunt>

That opens Render's Blueprint flow against `render.yaml`, which sets up:

- `buildCommand: npm ci && npm run build:online`
- `startCommand: npm run start:online` → `node dist-server/standalone.mjs`
- health check on `/healthz`, Node 22, `MP_SECRET` generated for you, guests allowed,
  `MP_TRUST_PROXY=1` so the guest rate limit sees the real visitor through Render's proxy.

Press **Apply** and wait for the first build (~2–3 minutes: the town bundle is 1.6 MB and the server
bundle is 65 kB). You get a real public hostname on HTTPS the moment it goes live:

```
https://festival-crowd-hunt.onrender.com/          ← Masquerade Royale
https://festival-crowd-hunt.onrender.com/index.html ← Classic
https://festival-crowd-hunt.onrender.com/mp.html   ← online play
```

`*.onrender.com` is a genuine, publicly resolvable domain with a valid certificate — nothing to buy.
If you pick a different service name in Render, that becomes your hostname.

### What "free" means here

- **Cold starts.** A free instance sleeps after 15 minutes without traffic; the next visit takes
  30–50 seconds to wake. The page shows its loading bar during that time and the socket retries on
  its own, so nothing breaks — it just feels slow once.
- **Ephemeral disk.** Profiles, coins and match history live in `data/multiplayer.json` and are lost
  when the instance restarts or redeploys. Two ways to keep them:
  1. **Supabase (free tier)** — set `SUPABASE_URL`, `SUPABASE_ANON_KEY` and
     `SUPABASE_SERVICE_ROLE_KEY` in the dashboard, run `supabase/migrations/0001_multiplayer.sql`,
     and progress becomes durable plus Google sign-in starts working. See
     [Accounts](../README.md#accounts-google-sign-in-through-supabase-optional).
  2. **A persistent disk** (paid) mounted at `/opt/render/project/src/data` and `MP_DATA_FILE`
     pointed into it.
- **One instance.** Rooms and the matchmaking queue are in memory. Two instances without a shared
  store would strand players in different queues, so stay at one until you add Redis.

### Your own domain

Render free includes TLS for its own hostname. A domain **you** own is attached in
*Settings → Custom Domain*:

1. Buy or use a domain you already have (a `.com` is roughly $10/year — there is no free way to
   register one; free options are hosted subdomains like `onrender.com`, `vercel.app`,
   `netlify.app`).
2. In Render, add `play.yourdomain.com`; it gives you a `CNAME` target.
3. At your DNS provider (Cloudflare's free plan works well), create
   `CNAME play → festival-crowd-hunt.onrender.com` (proxied or not; Render's own certificate is
   issued either way).
4. Wait for the certificate, then add the hostname to the Supabase redirect allow-list if you use
   Google sign-in: `https://play.yourdomain.com/**`.

If you also want the offline game on a custom domain, add a `CNAME` file containing your hostname to
the `gh-pages` branch and set it in *Settings → Pages → Custom domain*.

### Deploying without the Blueprint

```bash
# on any Node 22+ host with a persistent working directory
npm ci
npm run build:online          # dist/ (site) + dist-server/standalone.mjs (server)
PORT=8080 MP_SECRET=$(openssl rand -hex 32) npm run start:online
```

Or with Docker, which is what any container host (Fly.io, Koyeb, a VPS, your own machine) uses:

```bash
docker build -t festival-crowd-hunt .
docker run -p 8080:8080 -e MP_SECRET=$(openssl rand -hex 32) -v "$PWD/data:/app/data" festival-crowd-hunt
```

---

## 3. Checks after any deploy

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://YOUR-HOST/            # 200
curl -s -o /dev/null -w '%{http_code}\n' https://YOUR-HOST/mp.html     # 200
curl -s https://YOUR-HOST/healthz                                      # ok
curl -s https://YOUR-HOST/api/mp/config                                # {"multiplayer":true,...}
curl -sI https://YOUR-HOST/mp.html | grep -i content-security-policy   # present
```

Then open `/mp.html` in two browser windows, press **Quick match** in both, ready up, and hide.

## 3a. When a browser refuses to draw: WebGL

The town is 10,700 instanced people, so it needs WebGL. Two failures are worth knowing about because
players will report them as "the game is broken":

| Console line | What it means | What the page now does |
| --- | --- | --- |
| `THREE.WebGLRenderer: A WebGL context could not be created` | hardware acceleration off, GPU blocklisted, or the tab has hit the browser's limit on lost contexts | replaces the page with a card naming the setting to change, plus **Try again with lighter graphics** (`?quality=low`) |
| `A WebGL context could not be created. Reason: Web page caused context loss and was blocked` | Chrome stopped handing out contexts to *this tab* after repeated losses — usually GPU memory pressure on a phone | same card; a fresh tab or closing other 3D tabs clears it, and the light tier is what stops it recurring |

A context lost *while playing* is different: the browser usually gives it back. The game stops drawing,
shows a one-line banner with **Reload**, and resumes by itself on `webglcontextrestored`.

Devices start on the light tier (1× pixel ratio, 1024² shadow map) when they look small or weak —
`(pointer: coarse)`, a window under 700 px, `deviceMemory ≤ 4` or `hardwareConcurrency ≤ 4`. Force a
tier with `?quality=low|medium|high`; the adaptive controller still adjusts the pixel ratio at runtime.
`Engine.dispose()` also calls `forceContextLoss()`, so a page that mounts several engines cannot run
into the per-page context limit.

## 4. Environment variables

Every switch is documented in [`.env.example`](../.env.example). The ones that matter in production:

| Variable | Production value | Why |
| --- | --- | --- |
| `PORT` / `HOST` | set by the host / `0.0.0.0` | the container must listen on every interface |
| `MP_SECRET` | 32+ random bytes | signs guest sessions; without it a restart logs guests out |
| `MP_ALLOW_GUESTS` | `1` (or `0` to require Google) | whether an account is needed |
| `MP_TRUST_PROXY` | `1` behind a proxy | makes the guest rate limit see the real address |
| `MP_DATA_FILE` | path on a persistent disk | where profiles live without Supabase |
| `SUPABASE_*` | optional | durable profiles + Google sign-in; **service-role key never in the browser** |

## 5. Known limits worth stating on a public deploy

- **Rooms are in memory.** A restart ends matches in progress (players are told, and the results
  screen simply does not arrive). Profiles survive if Supabase or a disk is configured.
- **The seeker's browser knows the answer.** It has to draw that person. A modified client can read
  the slot out of its own memory; everything it *submits* is validated server-side.
- **No moderation queue.** Reports are stored (`reports` table) for the operator; nothing is actioned
  automatically. Chat is rate-limited and length-capped, not filtered.
- **One process.** For horizontal scaling, move the queue and rooms to Redis and the presence to a
  socket.io adapter.
