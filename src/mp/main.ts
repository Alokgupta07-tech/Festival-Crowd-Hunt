/**
 * Online entry point (mp.html).
 *
 * Order of business: find out whether a multiplayer server is even answering, get a session, open
 * the socket, build the town, then hand everything to the dashboard. The town build is the slow part
 * (it is the same 10,700-person town the offline game builds) and it happens behind a progress bar.
 */
import type { ChatLine, MatchEnd, PlayerProfile, RoomState, RoundEnd, RoundStart, RoundTarget, SessionOk } from '../../shared/mp';
import { isGraphicsError, reloadUrl } from '../render/gpu';
import { graphicsBanner, graphicsCard } from '../ui/graphics';
import { type AppState, mountApp } from './app';
import { type MpConfigResponse, acquireSession, googleAvailable, signInWithGoogle, loadConfig, rememberName, signOut, watchToken } from './session';
import { MpSocket, ServerClock } from './net';
import { type MpScene, createScene } from './scene';
import './mp.css';

const ui = document.getElementById('ui') as HTMLElement;
const plates = document.getElementById('plates') as HTMLElement;
const boot = document.getElementById('boot') as HTMLElement;
const bootText = document.getElementById('boot-text') as HTMLElement;
const bootBar = document.getElementById('boot-bar') as HTMLElement;

function fail(title: string, detail: string, action?: { label: string; run: () => void }): void {
  boot.hidden = false;
  bootText.textContent = title;
  bootBar.style.width = '0%';
  const existing = boot.querySelector('.fch-mp-boot-detail');
  existing?.remove();
  const p = document.createElement('p');
  p.className = 'fch-mp-boot-detail';
  p.textContent = detail;
  boot.append(p);
  if (action) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fch-mp-btn';
    btn.textContent = action.label;
    btn.addEventListener('click', action.run);
    boot.append(btn);
  }
}

function progress(value: number, text?: string): void {
  bootBar.style.width = `${Math.round(value * 100)}%`;
  if (text) bootText.textContent = text;
}

async function start(): Promise<void> {
  const cfg: MpConfigResponse | null = await loadConfig();
  if (!cfg) {
    fail('No multiplayer server here', 'This page needs the Festival Crowd Hunt server (npm run dev, or the deployed Node host). The offline game still works.', {
      label: 'Play the offline game',
      run: () => location.assign('./index.html'),
    });
    return;
  }

  const params = new URLSearchParams(location.search);
  const wanted = (params.get('name') ?? '').slice(0, 16);
  if (wanted) rememberName(wanted);

  const returning = params.has('code') || params.has('error') || location.hash.includes('error=');
  const acquired = await acquireSession(cfg, wanted);
  if (googleAvailable(cfg) && (!acquired.ok || acquired.session.guest)) {
    if (returning) history.replaceState({}, '', location.pathname);
    fail(
      'Join the festival',
      returning
        ? 'Google sign-in did not finish. Please try again.'
        : 'Use a Google account to keep your progress across devices.',
      {
        label: 'Continue with Google',
        run: () => {
          void signInWithGoogle(cfg).catch(() => {
            bootText.textContent = 'Google sign-in failed. Please retry.';
          });
        },
      },
    );
    if (!acquired.ok) return;
    const play = document.createElement('button');
    play.className = 'fch-mp-btn';
    play.textContent = 'Continue as guest';
    boot.append(play);
    await new Promise<void>((resolve) => {
      play.onclick = () => resolve();
    });
    boot.querySelectorAll('.fch-mp-boot-detail, button').forEach((el) => el.remove());
  }
  if (!acquired.ok) {
    fail('Sign-in unavailable', 'Please retry in a moment.', {
      label: 'Retry',
      run: () => location.reload(),
    });
    return;
  }

  const socket = new MpSocket();
  const clock = new ServerClock();
  const state: AppState = {
    profile: null,
    room: null,
    queue: null,
    chat: [],
    round: null,
    target: null,
    roundEnd: null,
    matchEnd: null,
    online: 'connecting',
    board: null,
    recent: null,
    notice: null,
    phaseEndsAt: null,
  };

  let app: ReturnType<typeof mountApp> | null = null;
  let scene: MpScene | null = null;
  let selfId = '';

  progress(0.05, 'Connecting…');
  let rejectSession: ((error: Error) => void) | null = null;
  const session = new Promise<SessionOk>((resolve, reject) => {
    rejectSession = reject;
    const timer = window.setTimeout(() => reject(new Error('The server did not answer.')), 15_000);
    socket.on('session:ok', (payload) => {
      window.clearTimeout(timer);
      resolve(payload);
    });
  });
  socket.onStatus = (status) => {
    state.online = status;
    app?.render();
  };
  socket.onError = (error) => {
    state.notice = { kind: 'error', text: error.message };
    app?.render();
    rejectSession?.(new Error(error.message));
  };
  socket.connect(acquired.session.token);

  let ok: SessionOk;
  try {
    ok = await session;
  } catch (error) {
    fail('Could not reach the match server', error instanceof Error ? error.message : 'Unknown error', { label: 'Try again', run: () => location.reload() });
    return;
  }

  clock.observe(ok.serverTime);
  state.profile = ok.profile;
  selfId = ok.profile.id;
  void watchToken(cfg, (token) => socket.connect(token));

  /* ------------------------------------------------------------- the town */

  bootText.textContent = 'Building the festival…';
  try {
    scene = await createScene({
      host: document.getElementById('app') as HTMLElement,
      plateLayer: plates,
      onProgress: (p) => progress(0.1 + p * 0.8, p < 0.95 ? 'Building the festival…' : 'Opening the gates…'),
      avatar: ok.profile.avatar,
      card: { id: ok.profile.id, username: ok.profile.username, level: ok.profile.level, rank: ok.profile.rank, avatar: ok.profile.avatar, nameplate: ok.profile.nameplate },
    });
  } catch (error) {
    /* the one failure the player can actually do something about: no WebGL, or a browser that has
     * blocked new contexts for this page. Say what to change instead of showing a stack trace. */
    if (isGraphicsError(error)) {
      boot.hidden = true;
      graphicsCard({
        title: 'This browser will not draw the festival',
        detail: 'Online play needs the 3D town, and this browser refused to create a WebGL context for this page.',
        advice: error instanceof Error && 'advice' in error ? String((error as { advice: unknown }).advice) : undefined,
        primary: { label: 'Try again with lighter graphics', run: () => location.assign(reloadUrl('low')) },
        secondaryHref: { label: 'Play the offline game instead', href: './index.html' },
      });
      return;
    }
    fail('The town could not be built', error instanceof Error ? error.message : 'Unknown error', { label: 'Try again', run: () => location.reload() });
    return;
  }
  const activeScene = scene;
  progress(1, 'Ready');
  boot.hidden = true;

  /* the server checks that both players built the same town before a match may start */
  const people = activeScene.town.personCount;
  socket.emit('world:info', { people, version: ok.worldVersion });
  /* diagnostic hook: how big this build's town is (used by the end-to-end test) */
  document.documentElement.dataset['fchPeople'] = String(people);

  app = mountApp(ui, {
    socket,
    scene: activeScene,
    clock,
    state,
    guest: ok.profile.isGuest,
    onChange: () => app?.render(),
    onSignOut: () => {
      void signOut(cfg).then(() => location.reload());
    },
  });

  /* GPU trouble is not fatal here: a lost context comes back on its own, so tell the player and let
   * the match carry on rather than dropping them out of the room. */
  const banner = graphicsBanner(() => location.assign(reloadUrl(null)));
  activeScene.onContextEvent = (event) => {
    if (event === 'lost') banner.lost('The graphics context was reset — the town will redraw if the browser gives it back.');
    else banner.restored();
  };

  activeScene.onLocalPose = (pose) => socket.emit('hub:pose', pose);
  activeScene.onOnlineClaim = (person) => socket.emit('find:claim', { person });

  /* ------------------------------------------------------------- server events */

  const syncRemotes = (room: RoomState): void => {
    const others = room.players.filter((p) => p.id !== selfId);
    for (const player of others) activeScene.upsertRemote({ id: player.id, username: player.username, level: player.level, rank: player.rank, avatar: player.avatar, nameplate: player.nameplate });
    const keep = new Set(others.map((p) => p.id));
    for (const player of room.players) if (!keep.has(player.id) && player.id !== selfId) activeScene.removeRemote(player.id);
  };

  socket.on('session:ok', (payload) => clock.observe(payload.serverTime));

  socket.on('profile:update', (profile: PlayerProfile) => {
    const previous = state.profile;
    state.profile = profile;
    activeScene.setLocalCard({ id: profile.id, username: profile.username, level: profile.level, rank: profile.rank, avatar: profile.avatar, nameplate: profile.nameplate });
    if (previous && JSON.stringify(previous.avatar) !== JSON.stringify(profile.avatar)) activeScene.setLocalAvatar(profile.avatar);
    app?.render();
  });

  socket.on('queue:status', (status) => {
    state.queue = { state: status.state, waiting: status.waiting };
    app?.render();
  });

  socket.on('room:state', (room) => {
    const before = state.room;
    state.room = room;
    if (room.players.length > 0) syncRemotes(room);
    /* leaving the hunt when the match is over puts the avatar back in the hub */
    if (before && (before.phase === 'hiding' || before.phase === 'searching') && room.phase !== 'hiding' && room.phase !== 'searching' && room.phase !== 'roundEnd') {
      activeScene.endSearch();
    }
    if (room.phase === 'waiting') {
      state.round = null;
      state.target = null;
      state.roundEnd = null;
    }
    app?.render();
  });

  socket.on('round:start', (round: RoundStart) => {
    state.round = round;
    state.roundEnd = null;
    state.matchEnd = null;
    state.target = null;
    if (round.role === 'hider') activeScene.endSearch();
    app?.render();
  });

  socket.on('round:target', (target: RoundTarget) => {
    state.target = target;
    activeScene.beginSearch({ person: target.person, avatar: target.avatar, seed: target.username });
    app?.render();
  });

  socket.on('find:miss', (miss) => {
    document.body.classList.add('fch-mp-shake');
    window.setTimeout(() => document.body.classList.remove('fch-mp-shake'), 380);
    state.notice = { kind: 'error', text: `Not them. ${miss.wrong} wrong ${miss.wrong === 1 ? 'tap' : 'taps'} — that cost you time.` };
    app?.render();
  });

  socket.on('round:end', (result: RoundEnd) => {
    state.roundEnd = result;
    if (result.person !== null) activeScene.focusPerson(result.person);
    app?.render();
  });

  socket.on('match:end', (end: MatchEnd) => {
    state.matchEnd = end;
    state.roundEnd = null;
    activeScene.endSearch();
    app?.render();
  });

  socket.on('chat:line', (line: ChatLine) => {
    state.chat.push(line);
    if (state.chat.length > 200) state.chat.shift();
    if (!line.system && line.fromId) activeScene.showBubble(line.fromId, line.text);
    app?.render();
  });

  socket.on('emote:play', (payload) => activeScene.playEmote(payload.playerId, payload.id));
  socket.on('hub:pose', (pose) => activeScene.setRemotePose(pose.playerId, { x: pose.x, z: pose.z, heading: pose.heading, move: pose.move }));
  socket.on('peer:presence', (payload) => {
    const name = state.room?.players.find((p) => p.id === payload.playerId)?.username ?? 'Your opponent';
    state.notice = { kind: payload.connected ? 'info' : 'error', text: payload.connected ? `${name} is back.` : `${name} lost connection — they have a moment to return.` };
    app?.render();
  });
  socket.on('social:recent', (payload) => {
    state.recent = { players: [...payload.players], online: [...payload.online] };
    app?.render();
  });
  socket.on('board:top', (payload) => {
    state.board = { rows: [...payload.rows], you: payload.you };
    app?.render();
  });
  socket.on('error', (payload) => {
    state.notice = { kind: 'error', text: payload.message };
    app?.render();
  });

  /* ------------------------------------------------------------- clocks */

  /* the clock offset comes from the server's own timestamps (session:ok); this loop only paints */
  window.setInterval(() => app?.tick(), 250);

  /* a reload lands you back in the room you were in */
  socket.onReconnect(() => socket.emit('match:resume'));
  socket.emit('match:resume');
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => void start());
else void start();
