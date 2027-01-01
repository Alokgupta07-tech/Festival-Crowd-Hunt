import { seasonPanel } from './season';
import { districts } from '../../shared/city';
import { battleHUD } from './battle';
import './style.css';
import { io, type Socket } from 'socket.io-client';
import {
  acquireSession,
  googleAvailable,
  loadConfig,
  signInWithGoogle,
  signOut,
  watchToken,
} from '../mp/session';
import {
  choices,
  colors,
  duration,
  hz,
  idle,
  nearestGuest,
  visitor,
  blendRange,
  type Look,
  type Frame,
} from '../../shared/royale';
import { createScene } from './scene';

const el = (id: string) => document.getElementById(id)!;
const button = (id: string) => el(id) as HTMLButtonElement;
const select = (id: string) => el(id) as HTMLSelectElement;
const status = (text: string) => (el('status').textContent = text);
const coat = select('coat'),
  legs = select('legs'),
  quality = select('quality'),
  name = el('name') as HTMLInputElement;
const queue = button('queue'),
  practice = button('practice'),
  google = button('google'),
  guest = button('guest');
guest.disabled = google.disabled = true;
async function start() {
  const [cfg, scene] = await Promise.all([loadConfig(), createScene()]);
  if (!cfg) throw Error('The match server is offline. Reload to reconnect.');
  let playing = false,
    waiting = false,
    socket: Socket | undefined;
  const zoneList = select('landing');
  zoneList.replaceChildren(...districts.map((d) => new Option(d.name)));
  zoneList.selectedIndex = 1;
  let stance: 'stand' | 'crouch' | 'prone' = 'stand';
  const setting = (id: string) => el(id) as HTMLInputElement;
  function apply() {
    scene.preferences(+setting('fov').value, +setting('sens').value, setting('invert').checked);
  }
  for (const id of ['fov', 'sens', 'invert', 'autoLoot', 'autoRun', 'tapFire']) {
    const field = setting(id),
      stored = localStorage.getItem('royale.' + id);
    if (stored !== null) {
      if (field.type === 'checkbox') field.checked = stored === 'true';
      else field.value = stored;
    }
    field.oninput = () => {
      apply();
      localStorage.setItem('royale.' + id, field.type === 'checkbox' ? String(field.checked) : field.value);
    };
  }
  apply();
  const meter=el('frameMeter');
  let startTime=0, samples=0, lastSample=0;
  const timings:number[]=[];
  scene.observe(now=>{
    if(!playing || !hud.active || document.hidden)return;
    if(!startTime){
      startTime=lastSample=now;
      meter.textContent='Measuring FPS…';
      return;
    }
    timings.push(now-lastSample);
    lastSample=now;
    samples++;
    const elapsed=now-startTime;
    if(elapsed<1000)return;
    timings.sort((a,b)=>a-b);
    meter.textContent=(1000*samples/elapsed).toFixed(1)+' FPS · p95 '+Math.round(timings[Math.ceil(.95*samples)-1])+' ms';
    samples=timings.length=0;
    startTime=now;
  });
  function resetMeter(){startTime=samples=timings.length=0;meter.textContent=''}
  document.addEventListener('visibilitychange',resetMeter);
  function setStance(next:typeof stance){
    stance=next;
    el('quickDuck').setAttribute('aria-pressed',String(stance==='crouch'));
    el('quickLow').setAttribute('aria-pressed',String(stance==='prone'));
  }
  el('quickLow').onclick=()=>el('low').click();
  el('quickDuck').onclick = () => el('duck').click();
  if(matchMedia('(pointer: coarse)').matches)el('bag').textContent='Pack';
  el('duck').onclick = () => setStance(stance === 'crouch' ? 'stand' : 'crouch');
  el('low').onclick = () => setStance(stance === 'prone' ? 'stand' : 'prone');
  el('side').onclick = () => scene.swap();
  const hud = battleHUD((cmd) => socket?.emit('act', cmd));
  let offer = 0;
  function resetOffer() {
    window.clearTimeout(offer);
    offer = 0;
    el('offer').hidden = true;
  }
  // Collapse bursts of stale HUD packets into one update per display frame.
  let pendingHUD:Frame|undefined;
  let hudRequest=0;
  function page(id: string) {
    cancelAnimationFrame(hudRequest);
    hudRequest=0;
    pendingHUD=undefined;
    resetOffer();
    hud.reset();
    setStance('stand');
    resetMeter();
    playing = id === 'play';
    document.body.className = playing ? 'play' : id === 'studio' ? 'edit' : '';
    document.querySelectorAll('section').forEach((s) => (s.hidden = s.id !== id));
    document.querySelector('aside')!.hidden = !playing;
    scene.show(id);
    status('');
  }
  function pending(busy: boolean) {
    for (const id of ['hunt', 'huntPractice', 'clash', 'clashPractice', 'cup', 'seasonOpen'])
      button(id).disabled = busy || waiting;
    select('landing').disabled = busy || waiting;
    if (!waiting) el('roomInfo').hidden = el('roster').hidden = true;
    el('private').hidden = waiting;
    button('host').disabled = button('invite').disabled = busy || waiting;
    queue.disabled = busy;
    button('battle').disabled = button('training').disabled = busy || waiting;
    practice.disabled = busy || waiting;
    queue.textContent = waiting ? 'Cancel search' : 'Find duel';
  }
  const look = () =>
    ({
      shirt: coat.value,
      pants: legs.value,
      features: {
        build: select('build').selectedIndex,
        face: select('face').selectedIndex,
        tone: select('tone').selectedIndex,
        cut: select('cut').selectedIndex,
        hair: select('hair').selectedIndex,
      },
    }) as Look;
  for (const [key, options] of Object.entries(choices)) {
    options.forEach((label) => select(key).add(new Option(label)));
    select(key).onchange = () => scene.dress(look());
  }
  for (const select of [coat, legs]) {
    colors.forEach((c) => select.add(new Option(c[0].toUpperCase() + c.slice(1), c)));
    select.onchange = () => scene.dress(look());
  }
  const portrait = button('portrait');
  portrait.onclick = () => {
    const on = portrait.getAttribute('aria-pressed') !== 'true';
    portrait.setAttribute('aria-pressed', String(on));
    portrait.textContent = on ? 'Full view' : 'Face view';
    scene.portrait(on);
  };
  quality.value = localStorage.getItem('gala.quality') || (matchMedia('(pointer: coarse)').matches?'Low':'Medium');
  quality.onchange = () => {
    scene.setQuality(quality.selectedIndex);
    localStorage.setItem('gala.quality', quality.value);
  };
  scene.setQuality(quality.selectedIndex);
  el('logout').onclick = async () => {
    socket?.disconnect();
    await signOut(cfg);
    location.replace('/royale.html');
  };
  google.hidden = !googleAvailable(cfg);
  google.disabled = false;
  guest.hidden = !cfg.guestAllowed;
  guest.disabled = false;
  google.onclick = async () => {
    try {
      if (!(await signInWithGoogle(cfg)))
        status('Google sign-in needs Supabase configuration on this server.');
    } catch {
      status('Google sign-in failed. Try again.');
    }
  };
  let rehearsing = false;
  const keys = new Set<string>(),
    actions = { blend: false, jump: false, tag: false };
  const held=new Set<string>();
  for(const [id,key] of [['peekLeft','KeyJ'],['peekRight','KeyO']]){
    const control=el(id);
    control.onpointerdown=e=>{
      control.setPointerCapture(e.pointerId);
      held.add(key);
      control.setAttribute('aria-pressed','true');
    };
    control.onlostpointercapture=()=>{
      held.delete(key);
      control.setAttribute('aria-pressed','false');
    };
  }
  const clear = () => {
    held.clear();
    for(const id of ['peekLeft','peekRight'])el(id).setAttribute('aria-pressed','false');
    hud.stop();
    keys.clear();
    Object.assign(actions, { blend: false, jump: false, tag: false });
    stickX = stickY = 0;
  };
  async function enter(auto = false) {
    if (!cfg) return;
    google.disabled = guest.disabled = true;
    status('Checking your session…');
    try {
      const auth = await acquireSession(cfg, '');
      if (!auth.ok) {
        if (auto) history.replaceState({}, '', location.pathname);
        throw Error('Session unavailable. Please sign in again.');
      }
      const { token, guest: isGuest } = auth.session;
      if (auto && isGuest) throw Error('Google sign-in did not complete. Please retry.');
      socket = io('/royale', {
        path: '/mp-socket',
        transports: ['websocket'],
        auth: { token },
        reconnection: true,
        reconnectionAttempts: 5,
        reconnectionDelay: 600,
        reconnectionDelayMax: 2000,
        autoConnect: false,
      });
      const client = socket;
      seasonPanel(client);
      const unwatch = isGuest
        ? () => {}
        : await watchToken(cfg, (t) => {
            client.auth = { token: t };
          });
      client.io.on('reconnect_failed', () => {
        unwatch();
        status('Connection lost. Sign in to retry.');
        guest.disabled = google.disabled = false;
      });
      client.on('connect_error', async (e) => {
        if (client.active) return;
        unwatch();
        if (isGuest && e.message.includes('Session invalid')) localStorage.removeItem('fch.mp.guest');
        status(e.message);
        guest.disabled = google.disabled = false;
      });
      client.on('disconnect', () => {
        page('home');
        if (!client.active) unwatch();
        status(client.active ? 'Reconnecting…' : 'Disconnected. Sign in to rejoin.');
        guest.disabled = google.disabled = client.active;
        waiting = false;
        clear();
      });
      client.on('profile', (p) => {
        page('studio');
        name.value = p.username;
        for (const key of Object.keys(choices)) select(key).selectedIndex = p.features?.[key] ?? 0;
        coat.value = colors.includes(p.shirt) ? p.shirt : 'coral';
        legs.value = colors.includes(p.pants) ? p.pants : 'ink';
        scene.dress(look());
        waiting = false;
        pending(false);
        el('stats').textContent =
          (isGuest ? 'GUEST' : 'ACCOUNT') +
          '  /  ' +
          p.wins +
          ' WINS  /  ' +
          p.matches +
          ' MATCHES  /  ' +
          p.xp +
          ' XP';
        const board = document.querySelector('ol')!;
        board.replaceChildren();
        for (const row of p.leaders) {
          const li = document.createElement('li');
          li.textContent = row.username + ' · ' + row.wins + ' wins';
          board.append(li);
        }
        if (!p.leaders.length) board.textContent = 'No matches recorded yet.';
        status('Drag or use arrow keys to rotate. Solo rehearsal teaches movement and cover.');
      });
      client.on('notice', (msg) => {
        pending(false);
        status(msg);
      });
      client.on('queued', (lobby) => {
        waiting = true;
        if (lobby?.code) {
          resetOffer();
          pending(false);
          el('roomInfo').hidden = el('roster').hidden = false;
          el('roomLabel').textContent =
            (lobby.cup ? 'Tournament ' : 'Room ') + lobby.code + ' · ' + lobby.count + '/48';
          el('launch').hidden = !lobby.host;
          button('launch').disabled =
            lobby.count < (lobby.cup ? 12 : lobby.size * 2) || lobby.count % lobby.size !== 0;
          el('roster').textContent = lobby.roster
            .map(
              (p: { team: number; username: string }) =>
                (lobby.size > 1 ? 'Team ' + p.team + ' · ' : '') + p.username,
            )
            .join('\n');
          queue.textContent = 'Leave room';
          status(
            lobby.cup
              ? lobby.roundLimit + ' rounds · At least 12 players · No ranked rewards'
              : lobby.host
                ? 'Share the code. Start with two or more full teams. Private matches are unranked.'
                : 'Waiting for the host · Unranked match',
          );
          return;
        }
        if (lobby?.mode) {
          pending(false);
          el('roster').hidden = false;
          el('roster').textContent = lobby.roster.map((p: { username: string }) => p.username).join(' · ');
          status(
            (lobby.mode === 'hunt' ? 'Criminal Hunt' : 'Squad Clash') +
              ' · ' +
              lobby.count +
              ' / ' +
              lobby.required +
              ' · Waiting for human players',
          );
          if (!offer)
            offer = window.setTimeout(() => {
              if (waiting) el('offer').hidden = false;
            }, 25000);
          return;
        }
        if (lobby?.roster) {
          if (lobby.count >= 12) resetOffer();
          else if (!offer)
            offer = window.setTimeout(() => {
              if (waiting) el('offer').hidden = false;
            }, 25000);
          el('roster').hidden = false;
          el('roster').textContent = lobby.roster
            .map(
              (p: { username: string; level: number; rank: string }) =>
                p.username + ' · Lv ' + p.level + ' · ' + p.rank + ' ✓ Ready',
            )
            .join('\n');
        }
        pending(false);
        status(
          lobby
            ? 'Battle Royale · ' +
                lobby.count +
                '/48 · ' +
                (lobby.count < 12 ? 'Unranked below 12 · ' : '') +
                (lobby.seconds ? 'Starts in ' + lobby.seconds + 's' : 'Waiting for another guest…')
            : 'Searching for a second guest…',
        );
      });
      client.on('frame', (f: Frame) => {
        if (f.battle && !playing) el('lesson').hidden = true;
        if (!playing) {
          page('play');
          clear();
          waiting = false;
        }
        scene.update(f);
        if (f.battle) {
          if(!hud.active)hud.render(f,scene.yaw);
          else {
            pendingHUD=f;
            if(!hudRequest)hudRequest=requestAnimationFrame(()=>{
              hudRequest=0;
              if(pendingHUD && playing)hud.render(pendingHUD,scene.yaw);
              pendingHUD=undefined;
            });
          }
          return;
        }
        const p = f.self;
        const location = p.z > 11 ? 'Gardens' : Math.abs(p.x) > 6 ? 'Market' : 'Promenade';
        el('clock').textContent =
          location +
          '  /  ' +
          Math.ceil((duration - f.tick) / hz) +
          's  /  Cover ' +
          (p.score / hz).toFixed(1) +
          's';
        button('tag').disabled = p.tagReady > f.tick || f.practice;
        button('tag').textContent = p.tagReady > f.tick ? 'Wait' : 'Tag';
        rehearsing = f.practice;
        el('lesson').hidden = !rehearsing;
        el('tag').hidden = rehearsing;
        el('tagHelp').hidden = rehearsing;
        const guest = nearestGuest(p, f.tick, f.seed);
        const close = guest.metres < blendRange;
        const covered = p.cover >= 0;
        if (rehearsing) {
          const seconds = p.score / hz;
          el('objective').textContent =
            seconds >= 10 ? 'Goal reached · keep practising' : 'Goal · earn 10s in cover';
          (el('progress') as HTMLProgressElement).value = Math.min(10, seconds);
          el('bearing').hidden = covered || close;
          if (!covered && !close) {
            const target = visitor(guest.id, f.tick, f.seed);
            const angle = Math.atan2(target.x - p.x, p.z - target.z) + scene.yaw;
            el('needle').style.transform = 'rotate(' + angle + 'rad)';
            el('metres').textContent = guest.metres.toFixed(1) + ' m to guest';
          }
        }
        el('hint').textContent = covered
          ? 'Blended · ' + Math.ceil((p.until - f.tick) / hz) + 's left · move to leave'
          : p.ready > f.tick
            ? 'Blend ready in ' + Math.ceil((p.ready - f.tick) / hz) + 's'
            : close
              ? 'Stop beside the guest and press B or Blend'
              : rehearsing
                ? 'Follow the arrow using WASD or the pad'
                : 'Tag a rival within 2.5 m or win on cover time';
      });
      client.on('result', (r) => {
        page('report');
        clear();
        el('result').textContent = r.title;
        el('reason').textContent =
          r.reason +
          ' · ' +
          (r.score / hz).toFixed(1) +
          's in cover. ' +
          (r.training || r.unranked
            ? ''
            : r.title === 'Rehearsal ended'
              ? r.score >= 10 * hz
                ? 'Goal reached!'
                : 'Try for 10s next time.'
              : r.saved
                ? 'Result saved.'
                : r.title === 'Victory' || r.title === 'Defeat' || r.title === 'Draw'
                  ? 'Result could not be saved.'
                  : '');
      });
      client.connect();
    } catch (e) {
      status(e instanceof Error ? e.message : 'Connection failed');
      guest.disabled = google.disabled = false;
    }
  }
  guest.onclick = () => void enter();
  let fallback: 'training' | 'huntPractice' | 'clashPractice' = 'training';
  function join(
    solo: boolean,
    mode?:
      | 'battle'
      | 'training'
      | 'host'
      | 'invite'
      | 'cup'
      | 'hunt'
      | 'clash'
      | 'huntPractice'
      | 'clashPractice',
  ) {
    if (mode) hud.unlock();
    if (waiting) {
      resetOffer();
      socket?.emit('leave');
      waiting = false;
      pending(false);
      status('Search cancelled.');
      return;
    }
    pending(true);
    fallback = mode === 'hunt' ? 'huntPractice' : mode === 'clash' ? 'clashPractice' : 'training';
    status('Saving outfit…');
    socket?.emit('join', {
      username: name.value.trim(),
      ...look(),
      practice: solo,
      mode,
      roundLimit: mode === 'cup' ? Number(select('roundLimit').value) : undefined,
      teamSize: mode === 'host' ? Number(select('teamSize').value) : undefined,
      roomCode: mode === 'invite' ? setting('code').value.trim().toUpperCase() : undefined,
      landing: mode ? select('landing').selectedIndex : undefined,
    });
  }
  el('offer').onclick = () => {
    if (waiting) {
      join(false);
      join(false, fallback);
    }
  };
  for (const mode of ['hunt', 'clash', 'huntPractice', 'clashPractice', 'cup'] as const)
    el(mode).onclick = () => join(false, mode);
  el('launch').onclick = () => socket?.emit('launch');
  el('host').onclick = () => join(false, 'host');
  el('invite').onclick = () => {
    if (!/^[0-9a-z]{6}$/i.test(setting('code').value.trim()))
      return status('Enter a six-character room code.');
    join(false, 'invite');
  };
  el('revive').onpointerdown = (e) => {
    el('revive').setPointerCapture(e.pointerId);
    keys.add('KeyP');
  };
  el('revive').onlostpointercapture = () => keys.delete('KeyP');
  el('battle').onclick = () => join(false, 'battle');
  el('training').onclick = () => join(false, 'training');
  queue.onclick = () => join(false);
  practice.onclick = () => join(true);
  el('leave').onclick = () => socket?.emit('leave');
  el('again').onclick = () => socket?.emit('refresh');
  let seq = 0;
  let stickX = 0,
    stickY = 0;
  const pad = el('pad');
  pad.onpointerdown = (e) => {
    pad.setPointerCapture(e.pointerId);
    move(e);
  };
  function move(e: PointerEvent) {
    if (!pad.hasPointerCapture(e.pointerId)) return;
    const box = pad.getBoundingClientRect();
    stickX = (e.clientX - box.left - 50) / 44;
    stickY = (e.clientY - box.top - 50) / 44;
  }
  pad.onpointermove = move;
  pad.onlostpointercapture = () => {
    stickX = stickY = 0;
  };
  const canvas = document.querySelector('canvas')!;
  let px = 0,
    py = 0;
  let thumb = -1,
    originX = 0,
    originY = 0;
  function centerPad() {
    thumb = -1;
    stickX = stickY = 0;
    pad.style.removeProperty('left');
    pad.style.removeProperty('bottom');
  }
  canvas.onlostpointercapture = (e) => {
    if (e.pointerId === thumb) centerPad();
  };
  let tap = -1,
    tappedAt = 0,
    startX = 0,
    startY = 0;
  canvas.onpointerup = (e) => {
    if (
      e.pointerId === tap &&
      performance.now() - tappedAt < 220 &&
      Math.hypot(e.clientX - startX, e.clientY - startY) < 10
    )
      hud.singleShot();
    tap = -1;
  };
  canvas.onpointerdown = (e) => {
    if (
      hud.active &&
      e.pointerType === 'touch' &&
      e.clientX < innerWidth * 0.42 &&
      e.clientY > innerHeight * 0.4 &&
      thumb < 0
    ) {
      thumb = e.pointerId;
      originX = e.clientX;
      originY = e.clientY;
      pad.style.left = originX - 50 + 'px';
      pad.style.bottom = innerHeight - originY - 50 + 'px';
      canvas.setPointerCapture(thumb);
      return;
    }
    canvas.setPointerCapture(e.pointerId);
    if (
      e.pointerType === 'touch' &&
      hud.active &&
      e.clientX > innerWidth * 0.45 &&
      setting('tapFire').checked
    ) {
      tap = e.pointerId;
      tappedAt = performance.now();
      startX = e.clientX;
      startY = e.clientY;
    }
    px = e.clientX;
    py = e.clientY;
  };
  canvas.onpointermove = (e) => {
    if (e.pointerId === thumb) {
      stickX = (e.clientX - originX) / 44;
      stickY = (e.clientY - originY) / 44;
      return;
    }
    if (hud.active && e.pointerType === 'mouse') {
      scene.rotate(e.movementX, e.movementY);
      return;
    }
    if (canvas.hasPointerCapture(e.pointerId)) {
      scene.rotate(e.clientX - px, e.clientY - py);
      px = e.clientX;
      py = e.clientY;
    }
  };
  for (const a of ['jump', 'tag', 'blend'] as const) el(a).onclick = () => (actions[a] = true);
  el('blend').onpointerdown = (e) => {
    el('blend').setPointerCapture(e.pointerId);
    keys.add('KeyB');
  };
  el('blend').onlostpointercapture = () => keys.delete('KeyB');
  el('run').onpointerdown = (e) => {
    el('run').setPointerCapture(e.pointerId);
    keys.add('ShiftLeft');
  };
  el('run').onlostpointercapture = () => keys.delete('ShiftLeft');
  window.onkeydown = (e) => {
    if (!playing) return;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (hud.active) {
      if (e.code === 'KeyC') el('duck').click();
      if (e.code === 'KeyZ') el('low').click();
      if (e.code === 'KeyK') scene.swap();
    }
    if (e.code === 'KeyB') actions.blend = true;
    if (e.code === 'Space') actions.jump = true;
    if (e.code === 'KeyF') actions.tag = true;
  };
  window.onkeyup = (e) => keys.delete(e.code);
  window.onblur = clear;
  let running = 0;
  setInterval(() => {
    if (!playing) {
      running = 0;
      return;
    }
    const axis = (plus: string, minus: string) => Number(keys.has(plus)) - Number(keys.has(minus));
    const turn = axis('ArrowRight', 'ArrowLeft');
    const tilt = axis('ArrowDown', 'ArrowUp');
    if (turn || tilt) scene.rotate((300 * turn) / hz, (200 * tilt) / hz);
    // Radial dead zone preserves direction and lets a light touch walk.
    const radius=Math.hypot(stickX,stickY);
    const gain=radius<=.09 ? 0 : Math.min(1,(radius-.09)/.91)/radius;
    const x = axis('KeyD', 'KeyA') + stickX*gain,
      z = axis('KeyS', 'KeyW') + stickY*gain;
    const k = Math.max(1, Math.hypot(x, z)),
      s = Math.sin(scene.yaw),
      c = Math.cos(scene.yaw);
    if (hud.active) {
      scene.zoom(hud.zoom);
    }
    running = hud.active && Math.hypot(x, z) > 0.96 ? running + 1 : 0;
    const controls = {
      seq: ++seq,
      ...idle,
      ...actions,
      stance,
      revive: keys.has('KeyP'),
      lean: Number(keys.has('KeyO')||held.has('KeyO'))-Number(keys.has('KeyJ')||held.has('KeyJ')),
      blend: actions.blend || (hud.active && keys.has('KeyB')),
      tag: actions.tag || keys.has('KeyF'),
      x: (x * c + z * s) / k,
      z: (z * c - x * s) / k,
      run: (running >= 24 && setting('autoRun').checked) || keys.has('ShiftLeft') || keys.has('ShiftRight'),
    };
    if (hud.active) scene.predict(controls);
    socket?.volatile.emit('move', controls, hud.active ? hud.aim(scene.yaw, scene.slope) : null);
    actions.blend = actions.jump = actions.tag = false;
  }, 1000 / hz);
  status(googleAvailable(cfg) ? '' : 'Google sign-in is unavailable. You can play as a temporary guest.');
  if (new URLSearchParams(location.search).has('error') || location.hash.includes('error=')) {
    history.replaceState({}, '', location.pathname);
    status('Google sign-in was cancelled or failed. Retry to continue.');
    return;
  }
  if (
    googleAvailable(cfg) &&
    (location.search.includes('code=') || localStorage.getItem('festival-game-auth-token'))
  )
    void enter(true);
  else if (!googleAvailable(cfg) && cfg.guestAllowed && localStorage.getItem('fch.mp.guest')) void enter();
}
start().catch((e) => {
  console.error(e);
  status('Unable to open the plaza. Check WebGL and your connection, then reload. ' + e.message);
});
