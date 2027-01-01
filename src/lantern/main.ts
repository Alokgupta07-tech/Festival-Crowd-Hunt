import {Course} from './benchmark';
import './lantern.css';
import { createScene } from '../royale/scene';
import { LanternRun, courier } from './run';
import { signals, foley } from './effects';
import { idle, hz, type Input } from '../../shared/royale';
const el = (s: string) => document.getElementById(s)!;
const btn = (s: string) => el(s) as HTMLButtonElement;
const field = (s: string) => el(s) as HTMLInputElement;
const store = (k: string, v?: string) => {
  try {
    if (v !== undefined) localStorage.setItem('lantern.' + k, v);
    return localStorage.getItem('lantern.' + k);
  } catch {
    return null;
  }
};
const clock = (s: number) =>
  [Math.floor(Math.ceil(s) / 60), Math.ceil(s) % 60].map((x) => String(x).padStart(2, '0')).join(':');
async function boot() {
  const scene = await createScene(true);
  const signal = signals(scene.world, scene.camera);
  const sound = foley();
  const panel = el('panel') as HTMLDialogElement;
  let r: LanternRun | undefined,
    hard = false,
    crouch = false,
    prone=false,
    peek=0,
    turn: number | undefined;
  let move: number | undefined,
    tx = 0,
    tz = 0,
    mx = 0,
    my = 0,
    jump = false,
    blend = false,
    steps = 0;
  let mount = false,
    fire = false,
    reload = false,
    aim = false;
  const keys = new Set<string>();
  let course:Course|undefined;
  field('helmet').checked=store('helmet')==='true';
  const graphics = el('quality') as HTMLSelectElement;
  graphics.selectedIndex = Math.max(
    0,
    Math.min(2, Number(store('quality') ?? (matchMedia('(pointer: coarse)').matches ? 0 : 1)) || 0),
  );
  field('comfort').checked =
    store('comfort') === null
      ? matchMedia('(prefers-reduced-motion: reduce)').matches
      : store('comfort') === 'true';
  field('sens').value = store('sens') || '1';
  field('fx').checked = store('fx') !== 'false';
  let currentQuality=-1;
  const apply = () => {
    if(currentQuality!==graphics.selectedIndex){currentQuality=graphics.selectedIndex;scene.setQuality(currentQuality)}
    scene.helmet(field('helmet').checked);
    scene.comfort(field('comfort').checked);
    sound.set(field('fx').checked);
    el('audio').setAttribute('aria-pressed', String(field('fx').checked));
  };
  apply();
  graphics.onchange = () => {
    store('quality', String(graphics.selectedIndex));
    apply();
  };
  for (const id of ['sens', 'fx', 'comfort','helmet'])
    field(id).onchange = () => {
      store(id, id === 'sens' ? field(id).value : String(field(id).checked));
      apply();
    };
  field('stats').checked = store('stats') === 'true';
  field('stats').onchange = () => store('stats', String(field('stats').checked));
  el('audio').onclick = () => {
    field('fx').click();
    sound.unlock();
    sound.hit(730, 0.1, 0.08, 0, true);
  };
  if (import.meta.env?.VITE_STATIC!=='1' && location.protocol.startsWith('http') && document.body.dataset.build !== 'portable')
    el('online').hidden = false;
  const bestKey = () => (hard ? 'best-hard' : 'best');
  function difficulty(expert: boolean) {
    hard = expert;
    el('normal').setAttribute('aria-pressed', String(!expert));
    el('expert').setAttribute('aria-pressed', String(expert));
    el('best').textContent = 'PERSONAL BEST  ' + (store(bestKey()) || '—');
  }
  el('normal').onclick = () => difficulty(false);
  el('expert').onclick = () => difficulty(true);
  const clear = () => {
    keys.clear();peek=0;
    mount = fire = reload = aim = false;
    tx = tz = 0;
    jump = blend = false;
    turn = move = undefined;
    el('stick').firstElementChild!.removeAttribute('style');
    el('sprint').classList.remove('on');
  };
  function menu() {
    r = undefined;
    scene.observe();course=undefined;
    el('course').hidden=true;el('hud').classList.remove('testing');
    clear();
    panel.close();
    scene.mission();
    scene.show('home');
    scene.dress(courier);
    document.body.className = '';
    el('hud').hidden = true;
    difficulty(hard);
    signal(undefined);
  }
  function modal(kind: 'settings' | 'help' | 'pause' | 'result') {
    clear();
    if(course){menu();return}
    const end = kind === 'result';
    el('lastBench').textContent=store('benchmark')||'4 s warm-up · 60 s automatic route · Tap stop to cancel';
    el('settings').hidden = kind !== 'settings';
    el('quit').hidden = !r;
    el('close').hidden = end;
    el('heading').textContent =
      kind === 'settings'
        ? 'Settings'
        : kind === 'help'
          ? 'The handoff'
          : end
            ? r?.escaped
              ? 'Gate reached'
              : r?.outcome === 'late'
                ? 'Last bell'
                : 'Spotted'
            : 'Paused';
    el('details').textContent =
      kind === 'help'
        ? 'Collect three gold seals in order. Follow the diamond or the gold dot on your map.\n\nAvoid red beams. Patrols search your last known position. Crouch to reduce detection range. If the red meter fills, the watch catches you.\n\nStop beside a guest and press Blend or B. Stay hidden for two seconds in total. Move to leave cover, then reach the north gate.\n\nFace a guard until the dot turns teal. Press F or Fire to stun. At close range you strike instead. Q or right click toggles aim. R or tap ARC to reload.\n\nShoot a glowing orange lantern by a stall to lure the watch away. The two teal rooms on the map offer shelter.\n\nUse E or Ride at the mint scooter. Move forward, steer left or right and brake with back. Dismount to blend or fire.\n\nUse Z to go prone. Tap Lean or hold X or V to peek. Swap or K changes your camera shoulder. Aim while moving to strafe. Sprint then crouch to slide. Move into a wooden chest and jump to vault.\n\nDrag to look. Use the stick or WASD to move. Escape pauses.'
        : end && r
          ? (r.escaped
              ? 'Seal delivered. Score ' + r.score + '   /   Best ' + store(bestKey())
              : 'Try ' +
                (r.outcome === 'late'
                  ? 'sprinting on open stretches.'
                  : 'hiding with a guest when patrols approach.')) +
            '\n\n' +
            r.seals +
            ' / 3 seals    ·    ' +
            (r.hero.score / hz).toFixed(1) +
            ' s hidden    ·    ' +
            clock(r.tick / hz) +
            ' elapsed'
          : kind === 'pause'
            ? 'The patrols and the clock are stopped.'
            : '';
    el('go').textContent = end ? 'Run again' : r ? 'Resume' : 'Done';
    el('go').onclick = end ? start : () => panel.close();
    if (!panel.open) panel.showModal();
  }
  panel.oncancel = (e) => {
    if (r?.outcome && r.outcome !== 'playing') e.preventDefault();
  };
  el('close').onclick = () => panel.close();
  el('quit').onclick = menu;
  el('options').onclick = () => modal('settings');
  el('how').onclick = () => modal('help');
  el('pause').onclick = () => modal('pause');
  let last = 0,
    bank = 0;
  function start() {
    clear();
    crouch = prone = false;
    steps = 0;
    bank = 0;
    last = performance.now();
    panel.close();
    sound.unlock();
    r = course?.game??new LanternRun(hard);
    scene.show('play');
    scene.mission(r);
    el('hud').hidden = false;
    document.body.className = 'playing';
    el('duck').classList.remove('on');
    el('hud').classList.toggle('testing',!!course);
    el('course').hidden=!course;
    el('pause').textContent=course?'■':'Ⅱ';
    el('pause').setAttribute('aria-label',course?'Stop benchmark':'Pause');
    paint(r);
    sound.hit(350, 0.28, 0.13, 0, true);
  }
  const active = () => r?.outcome === 'playing' && !panel.open;
  el('benchmark').onclick=()=>{
    course=new Course();
    start();
    scene.observe(time=>course?.sample(time));
  };
  function results(test:Course){
    const data=test.result(),canvas=el('world') as HTMLCanvasElement;
    const summary=graphics.value+' · '+data.fps.toFixed(1)+' FPS · P95 '+data.p95.toFixed(1)+' ms';
    const text=summary+'\nP99 '+data.p99.toFixed(1)+' ms · Worst '+data.worst.toFixed(1)+' ms\n'+
      data.misses+' of '+data.count+' intervals above 25 ms · '+canvas.width+' × '+canvas.height+' final pixels'+
      '\n60 s of WebGL frame submissions. Repeat after 15 minutes to check for heating.';
    store('benchmark',summary);
    menu();modal('help');
    el('heading').textContent=data.stable?'60 FPS target met':'Below 60 FPS target';
    el('details').textContent=text;
  }
  const crawl=()=>{
    prone=!prone;crouch=false;peek=0;
    keys.delete('sprint');el('sprint').classList.remove('on');
    el('duck').classList.remove('on');
  };
  el('prone').onclick=crawl;
  el('switchSide').onclick=()=>scene.swap();
  el('peekL').onclick=()=>{peek=peek===-1?0:-1};
  el('peekR').onclick=()=>{peek=peek===1?0:1};
  const toggle = () => {
    prone=false;
    crouch = !crouch;
    el('duck').classList.toggle('on', crouch);
  };
  el('ride').onclick = () => {
    mount = true;
  };
  el('fire').onpointerdown = () => {
    fire = true;
  };
  el('ammo').onclick = () => {
    reload = true;
  };
  el('aim').onclick = () => {
    aim = !aim;
  };
  el('duck').onclick = toggle;
  el('jump').onpointerdown = () => {
    jump = true;
  };
  el('blend').onpointerdown = () => {
    blend = true;
  };
  el('sprint').onclick = () => {
    const v = el('sprint').classList.toggle('on');
    v ? keys.add('sprint') : keys.delete('sprint');
  };
  document.addEventListener('keydown', (e) => {
    if (!active() || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    if (e.repeat) return;
    if(course){if(e.code==='Escape')menu();return}
    keys.add(e.code);
    switch (e.code) {
      case 'KeyE':
        mount = true;
        break;
      case 'KeyF':
        fire = true;
        break;
      case 'KeyR':
        reload = true;
        break;
      case 'KeyQ':
        aim = !aim;
        break;
      case 'Space':
        jump = true;
        break;
      case 'KeyB':
        blend = true;
        break;
      case 'KeyZ':crawl();break;
      case 'KeyC':
        toggle();
        break;
      case 'KeyK':
        scene.swap();
        break;
      case 'Escape':
      case 'KeyP':
        modal('pause');
        break;
    }
  });
  document.addEventListener('keyup', (e) => keys.delete(e.code));
  const interrupt = () => {
    if (active()) modal('pause');
    else clear();
  };
  window.addEventListener('blur', interrupt);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) interrupt();
  });
  const stick = el('stick');
  function stickMove(e: PointerEvent) {
    if (move !== e.pointerId) return;
    const box = stick.getBoundingClientRect();
    const x = e.clientX - box.x - box.width / 2,
      z = e.clientY - box.y - box.height / 2;
    const k = Math.max(38, Math.hypot(x, z));
    tx = x / k;
    tz = z / k;
    (stick.firstElementChild as HTMLElement).style.transform =
      'translate(' + tx * 32 + 'px,' + tz * 32 + 'px)';
  }
  stick.onpointerdown = (e) => {
    move = e.pointerId;
    stick.setPointerCapture(move);
    stickMove(e);
  };
  stick.onpointermove = stickMove;
  stick.onlostpointercapture = (e) => {
    if (move === e.pointerId) {
      move = undefined;
      tx = tz = 0;
      stick.firstElementChild!.removeAttribute('style');
    }
  };
  const canvas = el('world');
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.onpointerdown = (e) => {
    if (active()&&!course) {
      if (e.button === 2) {
        aim = !aim;
        return;
      }
      if (e.pointerType === 'mouse' && aim) fire = true;
      turn = e.pointerId;
      mx = e.clientX;
      my = e.clientY;
      canvas.setPointerCapture(turn);
    }
  };
  canvas.onpointermove = (e) => {
    if (active() && turn === e.pointerId) {
      scene.rotate((e.clientX - mx) * +field('sens').value, (e.clientY - my) * +field('sens').value);
      mx = e.clientX;
      my = e.clientY;
    }
  };
  canvas.onlostpointercapture = () => (turn = undefined);
  const axis = (a: string, b: string) => +keys.has(a) - +keys.has(b);
  function advance(g: LanternRun) {
    if(course){
      scene.follow(course.advance());
      return;
    }
    if(jump&&prone){prone=false;jump=false}
    if(jump&&crouch){crouch=false;el('duck').classList.remove('on')}
    scene.rotate(axis('ArrowRight', 'ArrowLeft') * 14, axis('ArrowDown', 'ArrowUp') * 8);
    const x = tx + axis('KeyD', 'KeyA'),
      z = tz + axis('KeyS', 'KeyW'),
      s = Math.sin(scene.yaw),
      c = Math.cos(scene.yaw),
      k = Math.max(1, Math.hypot(x, z));
    const input: Input = {
      ...idle,
      x: (x * c + z * s) / k,
      z: (z * c - x * s) / k,
      jump,
      blend,
      stance: prone?'prone':crouch ? 'crouch' : 'stand',
      lean:prone?0:axis('KeyV','KeyX')||peek,
      run: keys.has('sprint') || keys.has('ShiftLeft') || keys.has('ShiftRight'),
    };
    jump = blend = false;
    const p = g.hero,
      hidden = p.cover >= 0,
      seen = g.seen,
      pre = p.y;
    g.advance(input, { mount, steer: x / k, throttle: -z / k, fire, reload, aim, yaw: scene.yaw + Math.PI });
    mount = fire = reload = false;
    sound.environment(g, scene.yaw);
    if (g.scooter.mounted) {
      scene.follow(g.scooter.heading);
      aim = false;
      crouch = prone = false;peek=0;
      el('duck').classList.remove('on');
    }
    if (g.shot?.tick === g.tick) {
      sound.hit(2200, 0.19, 0.49);
      sound.hit(128, 0.09, 0.22, 0, true);
      if (g.shot.target >= 0) sound.hit(1260, 0.15, 0.13, 0, true);
    }
    if (g.reloadAt === g.tick + 26) sound.hit(3600, 0.25, 0.2);

    if (g.pulse === g.tick) sound.hit(975, 0.38, 0.115, 0, true);
    if (!hidden && p.cover >= 0) sound.hit(520, 0.24, 0.09, 0, true);
    if (!seen && g.seen) sound.hit(170, 0.35, 0.12, 0, true);
    if (!g.scooter.mounted && p.cover < 0 && !p.y) {
      steps += p.speed / hz;
      if (steps > (p.speed > 5 ? 1.5 : 1.02) || pre > 0.01) {
        steps = 0;
        sound.hit(510, 0.135, crouch ? 0.065 : 0.17);
      }
    }
    if (g.outcome !== 'playing') {
      if (g.escaped) store(bestKey(), String(Math.max(g.score, Number(store(bestKey()) || 0))));
      sound.hit(g.escaped ? 1120 : 105, 0.4, 0.19, 0, true);
      modal('result');
    }
  }
  function paint(g: LanternRun) {
    const p = g.hero;
    scene.update({ self: p, tick: g.tick, seed: g.seed, rival: null, practice: true },bank);
    signal(g, scene.yaw);
    const hidden = p.cover >= 0,
      near = g.ready;
    const locked = g.seals === 3 && p.score < 2 * hz;
    const v = g.scooter;
    el('ride').hidden = !v.mounted && (hidden || Math.hypot(p.x - v.x, p.z - v.z) >= 2);
    el('ride').textContent = v.mounted
      ? 'E · Dismount  ' + Math.round(Math.abs(v.speed) * 3.6) + ' km/h'
      : 'E · Ride';
    el('hud').classList.toggle('riding', v.mounted);
    const hasGuard = g.lock(scene.yaw + Math.PI) >= 0;
    el('reticle').className = hasGuard ? 'locked' : g.lampLock(scene.yaw + Math.PI) ? 'lamp' : '';
    el('reticle').hidden = hidden;
    el('reticle').textContent =
      g.shot && g.shot.target >= 0 && g.tick - g.shot.tick < 8 ? '×' : g.aiming ? '+' : '·';
    el('ammo').textContent = g.reloadAt
      ? 'RELOAD ' + ((g.reloadAt - g.tick) / hz).toFixed(1)
      : 'ARC   ' + g.magazine + ' / ' + g.spare;
    el('aim').classList.toggle('on', g.aiming);
    el('prone').classList.toggle('on',prone);
    el('peekL').classList.toggle('on',p.lean<0);
    el('peekR').classList.toggle('on',p.lean>0);
    el('jump').textContent=g.vaultReady?'Vault':prone?'Stand':'Jump';
    el('energy').hidden=p.stamina>=180&&!p.rest;
    (el('energy').firstElementChild as HTMLElement).style.transform='scaleX('+p.stamina/180+')';
    el('energy').classList.toggle('resting',!!p.rest);
    el('clock').textContent = clock(g.time);
    el('task').textContent = g.seals === 3 ? 'North gate' : 'Seal 0' + (g.seals + 1) + ' / 03';
    [...el('seals').children].forEach((e, i) => e.classList.toggle('done', i < g.seals));
    el('cover').textContent = p.score >= 2 * hz ? 'BLENDED' : 'HIDE ' + (p.score / hz).toFixed(1) + ' / 2 s';
    const angle = Math.atan2(g.target.x - p.x, p.z - g.target.z) + scene.yaw;
    const degrees = Math.round((Math.atan2(Math.sin(angle), Math.cos(angle)) * 180) / Math.PI);
    el('bearing').textContent =
      Math.abs(degrees) < 10 ? '↑ AHEAD' : (degrees > 0 ? '→ RIGHT ' : '← LEFT ') + Math.abs(degrees) + '°';
    el('threat').textContent = hidden
      ? 'HIDDEN'
      : g.seen
        ? 'SPOTTED  ' + Math.ceil(g.suspicion) + '%'
        : g.suspicion > 0
          ? 'LOSING THEM'
          : p.vault?'VAULTING':prone?'PRONE':p.slide?'SLIDING':p.lean?'PEEKING':crouch
            ? 'CROUCHED'
            : 'UNSEEN';
    el('alert').style.setProperty('--tone', g.seen ? '#ff836a' : hidden ? '#93f9da' : '#fcf0d7');
    el('hud').classList.toggle('pursued', g.seen);
    el('meter').style.width = g.suspicion + '%';
    el('blend').classList.toggle('ready', near);
    el('blend').textContent = hidden
      ? 'Hidden'
      : g.tick < p.ready
        ? 'Wait ' + Math.ceil((p.ready - g.tick) / hz)
        : 'Blend';
    el('prompt').textContent = g.vaultReady?'Move forward + jump to vault':v.mounted
      ? v.impact === g.tick
        ? 'Collision'
        : 'Steer left or right · Back to brake'
      : g.lamps.some((l) => l.broken >= 0 && g.tick - l.broken < 24)
        ? 'Lantern shattered · Patrol diverted'
        : hidden
          ? p.score < 2 * hz
            ? 'Stay still in cover'
            : 'Blended · Move to slip away'
          : g.pulse && g.tick - g.pulse < 24
            ? 'Seal secured'
            : near && p.score < 2 * hz
              ? 'Stop here and blend'
              : g.seen
                ? 'Break sight or blend now'
                : locked
                  ? 'Hide for 2 s before exiting'
                  : g.tick < 80
                    ? 'Follow the gold diamond'
                    : g.tick < 160 && p.score < 2 * hz
                      ? 'Stop beside a guest and blend'
                      : '';
  }
  let sampleStart = 0,
    sampleFrames = 0;
  function loop(now: number) {
    if (now - sampleStart > 1000) {
      const canvas = el('world') as HTMLCanvasElement;
      const info = el('statsReadout');
      info.hidden = !field('stats').checked;
      info.textContent =
        Math.round(((scene.rendered - sampleFrames) * 1000) / (now - sampleStart)) +
        ' FPS · ' +
        canvas.width +
        '×' +
        canvas.height+(active()?' · P95 '+scene.p95+' ms':'');
      sampleFrames = scene.rendered;
      sampleStart = now;
    }
    scene.suspend(panel.open || document.hidden);
    if(course){
      const ms=course.elapsed-course.warmup;
      el('course').textContent=ms<0?'WARMING UP':'BENCHMARK  ·  '+Math.max(0,Math.ceil((course.duration-ms)/1000))+' s';
      if(course.complete)results(course);
    }
    if (active() && r) {
      bank += Math.max(0, Math.min(0.2, (now - last) / 1000));
      let dirty = false;
      while (bank >= 1 / hz && active()) {
        advance(r);
        bank -= 1 / hz;
        dirty = true;
      }
      if (dirty) paint(r);
    }
    last = now;
    requestAnimationFrame(loop);
  }
  menu();
  btn('start').disabled = false;
  el('start').textContent = 'Start run';
  el('start').onclick = start;
  el('loading').hidden = true;
  requestAnimationFrame(loop);
}
boot().catch((e) => {
  el('progress').textContent =
    'Unable to load the 3D market. Open this file in Chrome or Edge with graphics acceleration enabled. ' +
    e.message;
  console.error(e);
});
