import { tools, zone, guns, type Action } from '../../shared/battle';
import { hz, distance, type Frame } from '../../shared/royale';

const el = (id: string) => document.getElementById(id)!;
const commands: Record<string, Action> = {
  KeyF: 'pickup',
  KeyR: 'reload',
  KeyQ: 'switch',
  KeyH: 'heal',
  KeyG: 'grenade',
  KeyX: 'drop',
  KeyV: 'melee',
  KeyE: 'gadget',
  KeyT: 'cycle',
  KeyN: 'next',
};
const labels: Record<Action, string> = {
  pickup: 'Take',
  reload: 'Reload',
  switch: 'Switch',
  heal: 'Heal',
  grenade: 'Throw',
  drop: 'Drop',
  melee: 'Melee',
  gadget: 'Use',
  cycle: 'Cycle',
  next: 'Spectate',
};
export function battleHUD(send: (a: Action) => void) {
  const map = el('radar') as HTMLCanvasElement,
    ctx = map.getContext('2d')!;
  const meter = el('vitals'),
    panel = el('pack'),
    reticle = el('cross');
  let active = false,
    firing = false,
    zoom = false,
    tick = 0,
    previous = 0,
    hit = -1,
    damage = 0,
    lastStage = -1;
  let audio: AudioContext | undefined;
  function sound(freq: number, duration: number, noise = false) {
    if (!audio || audio.state !== 'running' || (el('mute') as HTMLInputElement).checked) return;
    const t = audio.currentTime,
      g = audio.createGain();
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    g.connect(audio.destination);
    if (noise) {
      const src = audio.createBufferSource(),
        buf = audio.createBuffer(1, Math.floor(audio.sampleRate * duration), audio.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const filter = audio.createBiquadFilter();
      filter.frequency.value = freq;
      src.buffer = buf;
      src.connect(filter);
      filter.connect(g);
      src.start();
    } else {
      const src = audio.createOscillator();
      src.frequency.setValueAtTime(freq, t);
      src.frequency.exponentialRampToValueAtTime(freq * 0.5, t + duration);
      src.connect(g);
      src.start();
      src.stop(t + duration);
    }
  }
  function stop() {
    firing = false;
    zoom = false;
  }
  function reset() {
    active = false;
    stop();
    previous = 0;
    hit = -1;
    damage = 0;
    lastStage = -1;
    document.body.classList.remove('combat', 'out', 'hurt');
    panel.hidden = true;
  }
  for (const [code, action] of Object.entries(commands)) {
    const b = document.createElement('button');
    b.textContent = code.slice(-1) + ' · ' + labels[action];
    b.onclick = () => send(action);
    b.dataset.action = action;
    el('commands').append(b);
  }
  const fire = el('shoot');
  fire.onpointerdown = (e) => {
    fire.setPointerCapture(e.pointerId);
    firing = true;
  };
  fire.onlostpointercapture = () => (firing = false);
  el('ads').onclick = () => (zoom = !zoom);
  el('bag').onclick = () => (panel.hidden = !panel.hidden);
  el('spectate').onclick = () => send('next');
  el('take').onclick = () => send('pickup');
  window.addEventListener('keydown', (e) => {
    if (!active || e.repeat) return;
    if (e.code === 'KeyI' || e.code === 'Tab') {
      e.preventDefault();
      panel.hidden = !panel.hidden;
    }
    if (commands[e.code]) send(commands[e.code]);
  });
  const canvas = document.querySelector('canvas')!;
  canvas.addEventListener('pointerdown', (e) => {
    if (active && e.pointerType === 'mouse') {
      if (e.button === 0) firing = true;
      if (e.button === 2) zoom = true;
    }
  });
  window.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') {
      if (e.button === 0) firing = false;
      if (e.button === 2) zoom = false;
    }
  });
  canvas.oncontextmenu = (e) => e.preventDefault();
  function render(f: Frame, yaw: number) {
    const b = f.battle!;
    active = true;
    tick = f.tick;
    document.body.classList.add('combat');
    document.body.classList.toggle('out', b.watching);
    const a = zone(tick),
      p = f.self,
      w = b.bag[b.slot];
    if (
      b.effects.some(
        (e) => e.kind === 'shot' && e.end - 5 > previous && distance(p, e) > 1 && distance(p, e) < 18,
      )
    )
      sound(660, 0.12, true);
    if (b.effects.some((e) => e.kind === 'blast' && e.end - 9 > previous && distance(p, e) < 20))
      sound(260, 0.38, true);
    if (b.shot > previous) sound(w.gun === 'Shotgun' ? 650 : 1800, 0.18, true);
    if (b.hit > hit && b.hit > 0) sound(1100, 0.09);
    if (damage > b.hp) sound(120, 0.25);
    if (lastStage !== a.stage && a.stage > 0) sound(390, 0.7);
    if (b.reloading === 1) sound(2800, 0.08, true);
    if (p.speed > 0 && p.y === 0 && Math.floor(tick / 9) !== Math.floor(previous / 9)) sound(210, 0.09, true);
    document.body.classList.toggle('hurt', damage > b.hp || Math.hypot(p.x, p.z) > a.r);
    damage = b.hp;
    previous = tick;
    lastStage = a.stage;
    hit = b.hit;
    el('clock').textContent =
      (b.training ? 'TRAINING · ' : '') + b.alive + ' alive  /  ' + a.title + '  /  ' + a.seconds + 's';
    const close = b.loot.filter((l) => distance(l, p) < 2).sort((u, v) => distance(p, u) - distance(p, v))[0];
    el('hint').textContent = b.watching
      ? 'Eliminated · Place ' + b.place + ' · Spectating'
      : Math.hypot(p.x, p.z) > a.r
        ? 'Outside lockdown · return to the gold circle'
        : b.report ||
          (b.training && tick < 10 * hz
            ? 'Bots activate in ' + Math.ceil(10 - tick / hz) + 's · search cases with F'
            : '') ||
          (p.cover >= 0
            ? 'Blended · ' + Math.ceil((p.until - tick) / hz) + 's'
            : a.warning
              ? 'Lockdown imminent · move inside the dashed perimeter'
              : b.heat > 35
                ? 'Exposed · walk to cool down'
                : 'Last guest standing wins');
    el('take').hidden = !!b.flight || !close;
    (el('shoot') as HTMLButtonElement).disabled = !!b.flight;
    (el('ads') as HTMLButtonElement).disabled = !!b.flight;
    reticle.hidden = !!b.flight;
    el('take').textContent = close
      ? 'F · ' + ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'][close.rarity] + ' ' + close.item
      : '';
    meter.textContent =
      'HP ' + b.hp + '   ◆ ' + b.armor + '   /   ' + b.kills + ' KOs   /   Heat ' + b.heat + '%';
    el('health').style.width = b.hp + '%';
    el('gun').textContent =
      w.gun + '  ' + w.mag + ' / ' + b.ammo + (b.reloading ? ' · Reloading' : !w.mag ? ' · R to reload' : '');
    el('tool').textContent =
      b.gadget +
      ' ×' +
      b.charges[tools.indexOf(b.gadget)] +
      (b.cooldown ? ' · ' + Math.ceil(b.cooldown / hz) + 's' : '');
    el('inventory').textContent =
      b.bag
        .map((g, i) => (i === b.slot ? '◆ ' : '') + g.gun + ' ' + g.mag + '/' + guns[g.gun].mag)
        .join('   /   ') +
      '\nMedkits ' +
      b.meds +
      '  •  Grenades ' +
      b.grenades +
      '  •  Tokens ' +
      b.tokens +
      '\n' +
      tools.map((name, i) => name + ' ×' + b.charges[i]).join('   ');
    reticle.textContent = tick - b.hit < 5 ? '×' : tick - b.shot < 3 ? '✳' : '+';
    reticle.style.color = tick - b.hit < 5 ? '#ff754d' : 'white';
    if (b.flight) {
      const district = ['North market', 'Promenade', 'Gardens'][b.flight.region];
      el('clock').textContent = district + ' · Deployment · ' + b.flight.seconds + 's';
      el('hint').textContent = b.flight.riding
        ? 'Sky ferry · Jump to glide'
        : p.y > 0
          ? 'Steer with movement · Sprint to dive'
          : 'Landed · Waiting for the field';
    }
    const k = 3.35;
    ctx.clearRect(0, 0, 144, 144);
    ctx.save();
    ctx.translate(72, 72);
    ctx.scale(k, k);
    ctx.fillStyle = '#fff2';
    ctx.fillRect(-13, -19, 26, 38);
    ctx.lineWidth = 0.46;
    for (const r of [a.r, a.next]) {
      ctx.strokeStyle = r === a.r ? '#ffc66e' : '#fff9';
      ctx.setLineDash(r === a.r ? [] : [1, 1]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffe5ab';
    for (const l of b.loot) ctx.fillRect(l.x - 0.22, l.z - 0.22, 0.44, 0.44);
    ctx.fillStyle = '#ff6959';
    for (const e of [
      ...b.contacts,
      ...b.effects.filter((e) => ['noise', 'shot', 'blast', 'grenade'].includes(e.kind)),
    ])
      ctx.fillRect(e.x - 0.7, e.z - 0.7, 1.4, 1.4);
    ctx.translate(p.x, p.z);
    ctx.rotate(-yaw);
    ctx.fillStyle = '#68ffed';
    ctx.beginPath();
    ctx.moveTo(0, -2);
    ctx.lineTo(-1.2, 1.3);
    ctx.lineTo(1.2, 1.3);
    ctx.fill();
    ctx.restore();
  }
  return {
    render,
    reset,
    stop,
    unlock() {
      if (window.AudioContext) {
        audio ??= new AudioContext();
        void audio.resume();
      }
    },
    get active() {
      return active;
    },
    get zoom() {
      return zoom;
    },
    aim(yaw: number, slope: number) {
      return { yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), slope, zoom, fire: firing, tick };
    },
  };
}
