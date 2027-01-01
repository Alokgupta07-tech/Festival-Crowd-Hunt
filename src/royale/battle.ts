import { districts, district, houses } from '../../shared/city';
import { gestures, isGesture, tools, zone, guns, type Action } from '../../shared/battle';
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
  Key1: 'bandage',
  Key2: 'drink',
  KeyN: 'next',
  KeyM: 'mask',
  KeyU: 'ride',
  KeyY: 'emote',
  KeyL: 'firemode',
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
  bandage: 'Bandage',
  drink: 'Drink',
  next: 'Spectate',
  mask: 'Mask',
  ride: 'Ride / exit',
  emote: 'Wave',
  bow: 'Bow',
  clap: 'Clap',
  salute: 'Salute',
  point: 'Point',
  dance: 'Dance',
  cheer: 'Cheer',
  shrug: 'Shrug',
  firemode: 'Fire mode',
};
export function battleHUD(send: (a: Action) => void) {
  const map = el('radar') as HTMLCanvasElement,
    ctx = map.getContext('2d',{willReadFrequently:true})!;
  const pixelScale=matchMedia('(pointer: coarse)').matches?1.5:3;
  map.width=map.height=144*pixelScale;
  let radarAt=0;
  const meter = el('vitals'),
    panel = el('pack'),
    reticle = el('cross');
  let tap = false;
  let active = false,
    firing = false,
    zoom = false,
    tick = 0,
    previous = 0,
    hit = -1,
    damage = 0,
    lastStage = -1;
  map.onclick = () => map.classList.toggle('wide');
  let takeAt = 0;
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
    tap = false;
    zoom = false;
  }
  function reset() {
    active = false;
    map.classList.remove('wide');
    takeAt = 0;
    stop();
    previous = 0;
    hit = -1;
    damage = 0;
    lastStage = -1;
    document.body.classList.remove('combat', 'out', 'hurt');
    panel.hidden = true;
  }
  for (const action of gestures.slice(1)) {
    const button = document.createElement('button');
    button.dataset.action = action;
    button.textContent = labels[action];
    button.onclick = () => send(action);
    el('commands').append(button);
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
    if (e.code === 'Tab') {
      e.preventDefault();
      map.click();
      return;
    }
    if (e.code === 'KeyI') {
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
    el('shoot').textContent = 'Fire';
    for (const node of document.querySelectorAll<HTMLButtonElement>('#commands button'))
      node.hidden =
        b.playlist === 'hunt' &&
        !isGesture(node.dataset.action ?? '') &&
        !(b.role === 'Criminal' ? ['pickup', 'reload', 'mask', 'emote'] : ['pickup', 'emote']).includes(
          node.dataset.action ?? '',
        );
    tick = f.tick;
    document.body.classList.add('combat');
    document.body.classList.toggle('out', b.watching);
    const a = zone(tick, b.city, b.playlist),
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
    if (b.hit > hit && b.hit > 0) sound(b.headshot ? 1650 : 1100, 0.09);
    if (damage > b.hp) {
      sound(120, 0.25);
      if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(35);
    }
    if (lastStage !== a.stage && a.stage > 0) sound(390, 0.7);
    if (b.reloading === 1) sound(2800, 0.08, true);
    if (p.speed > 0 && p.y === 0 && Math.floor(tick / 9) !== Math.floor(previous / 9)) sound(210, 0.09, true);
    document.body.classList.toggle('hurt', damage > b.hp || Math.hypot(p.x, p.z) > a.r);
    damage = b.hp;
    previous = tick;
    lastStage = a.stage;
    hit = b.hit;
    el('clock').textContent =
      (b.team
        ? 'TEAM ' + b.team + ' · '
        : b.custom
          ? 'PRIVATE · '
          : b.training
            ? 'TRAINING · '
            : b.total < 12
              ? 'UNRANKED · '
              : '') +
      b.alive +
      ' alive  /  ' +
      district(p.x, p.z).name +
      ' · ' +
      a.title +
      '  /  ' +
      a.seconds +
      's';
    const close = b.loot
      .filter((l) => distance(l, p) < 2 && Math.abs(p.floor + p.y - (l.floor ?? 0)) < 1.8)
      .sort((u, v) => distance(p, u) - distance(p, v))[0];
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
    if (
      close &&
      !b.flight &&
      !b.watching &&
      tick >= takeAt &&
      ['Ammo', 'Medkit', 'Festival token', 'Bandage', 'Energy drink', 'Grenade', 'Armor'].includes(
        close.item,
      ) &&
      (el('autoLoot') as HTMLInputElement).checked
    ) {
      send('pickup');
      takeAt = tick + 10;
    }
    el('revive').hidden = !b.revivable || b.watching;
    el('allies').textContent = b.allies
      .map(
        (q) => q.name + ' · ' + (q.down ? 'DOWN' : q.hp + ' HP') + ' · ' + Math.round(distance(p, q)) + ' m',
      )
      .join('\n');
    if (!b.watching) {
      if (b.bleed) el('hint').textContent = 'Downed · Crawl to a teammate · ' + Math.ceil(b.bleed / hz) + 's';
      else if (b.reviving) el('hint').textContent = 'Reviving · ' + (6 - b.reviving / hz).toFixed(1) + 's';
      else if (b.revivable) el('hint').textContent = 'Stay still and hold P to revive';
    }
    const car = b.cars[b.ride] ?? b.cars.find((c) => c.hp > 0 && distance(c, p) < 3);
    el('feed').innerText = b.feed.slice(-3).join('\n');
    el('moveInfo').textContent = [
      b.healing
        ? 'Healing ' + Math.ceil(b.healing / hz) + 's'
        : b.boost
          ? 'Boost ' + Math.ceil(b.boost / hz) + 's'
          : p.swim
            ? 'Swimming'
            : p.slide
              ? 'Sliding'
              : p.stance,
      Math.round(p.stamina / 1.8) + '% stamina',
      car ? 'U · ' + (b.ride >= 0 ? 'Exit' : 'Ride') + ' ' + car.hp + ' HP' : '',
      b.mask
        ? b.disguise
          ? 'Disguise ' + Math.ceil(b.disguise / hz) + 's'
          : b.maskReady
            ? 'Mask ' + Math.ceil(b.maskReady / hz) + 's'
            : 'M · Mask'
        : '',
    ]
      .filter(Boolean)
      .join(' · ');
    el('take').hidden = !!b.flight || !close;
    (el('shoot') as HTMLButtonElement).disabled = !!b.flight;
    (el('ads') as HTMLButtonElement).disabled = !!b.flight;
    reticle.hidden = !!b.flight;
    el('take').textContent = close
      ? (matchMedia('(pointer: coarse)').matches?'Take ':'F · ') + ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'][close.rarity] + ' ' + close.item
      : '';
    meter.textContent =
      'HP ' + b.hp + '   ◆ ' + b.armor + '   /   ' + b.kills + ' KOs   /   Heat ' + b.heat + '%';
    el('health').style.width = b.hp + '%';
    el('gun').textContent =
      w.gun +
      ' · ' +
      b.mode +
      '  ' +
      w.mag +
      ' / ' +
      b.ammo +
      (b.reloading ? ' · Reloading' : !w.mag ? ' · R to reload' : '');
    el('tool').textContent =
      b.gadget +
      ' ×' +
      b.charges[tools.indexOf(b.gadget)] +
      (b.cooldown ? ' · ' + Math.ceil(b.cooldown / hz) + 's' : '');
    el('inventory').textContent =
      b.bag
        .map(
          (g, i) =>
            (i === b.slot ? '◆ ' : '') +
            g.gun +
            ' ' +
            g.mag +
            '/' +
            (guns[g.gun].mag + (b.fittings.includes('Magazine') ? 5 : 0)),
        )
        .join('   /   ') +
      '\nMedkits ' +
      b.meds +
      '  •  Grenades ' +
      b.grenades +
      '  •  Tokens ' +
      b.tokens +
      '\nBandages ' +
      b.bandages +
      '  •  Drinks ' +
      b.drinks +
      '  •  Melee blade\nFitted · ' +
      (b.fittings.join(' / ') || 'None') +
      '\n' +
      tools.map((name, i) => name + ' ×' + b.charges[i]).join('   ');
    reticle.textContent = tick - b.hit < 5 ? (b.headshot ? '✹' : '×') : tick - b.shot < 3 ? '✳' : '+';
    reticle.style.color = b.headshot && tick - b.hit < 5 ? '#ff754d' : 'white';
    if (b.flight) {
      const district = districts[b.flight.region].name;
      el('clock').textContent = district + ' · Deployment · ' + b.flight.seconds + 's';
      el('hint').textContent = b.flight.riding
        ? 'Sky ferry · Jump to glide'
        : p.y > 0
          ? 'Steer with movement · Sprint to dive'
          : 'Landed · Waiting for the field';
    }
    if (b.round) {
      el('clock').textContent = 'Cup ' + b.round + '/' + b.roundLimit + ' · ' + el('clock').textContent;
      if (b.flight) el('feed').innerText = b.standings.join('\n');
    }
    if (b.playlist !== 'royale') {
      const hunt = b.playlist === 'hunt',
        guest = b.role === 'Guest',
        near = b.goals.some((q) => distance(q, p) < 2.5);
      el('clock').textContent =
        (b.training ? 'PRACTICE · ' : '') +
        b.role +
        ' · ' +
        (hunt
          ? 'Relics ' + b.scores[0] + '/3 · Witnesses ' + b.scores[1] + '/5'
          : 'Coral ' + b.scores[0] + ' — ' + b.scores[1] + ' Jade') +
        ' · ' +
        a.seconds +
        's';
      el('hint').textContent = b.respawn
        ? 'Respawning in ' + Math.ceil(b.respawn / hz) + 's'
        : b.watching
          ? 'Spectating'
          : b.report ||
            (hunt
              ? guest
                ? 'Tag criminals up close or record five witnesses'
                : 'Steal three relics · M to copy a guest'
              : 'Most eliminations in six minutes wins');
      if (b.shield) el('hint').textContent = 'Spawn protection · ' + Math.ceil(b.shield / hz) + 's';
      if (hunt) {
        el('take').hidden = !near;
        el('take').textContent = guest ? 'F · Witness' : 'F · Steal';
        el('shoot').textContent = guest ? 'Tag' : 'Fire';
        if (guest) el('gun').textContent = 'Stun baton · 2.5 m';
        el('tool').textContent = guest
          ? 'Witness Bell · Watch for gold rings'
          : b.disguise
            ? 'Masked · Firing removes the mask'
            : 'M · Mask';
        el('inventory').textContent = guest
          ? 'Use Fire to tag a criminal. Follow the golden markers and press F to record witnesses.'
          : 'Use M near a walker. Press F at marked shrines to steal relics. A shot rings the Witness Bell for two seconds.';
      }
    }
    const wide = map.classList.contains('wide') || !!b.flight,
      k = wide ? 0.88 : 2.55;
    const now=performance.now();
    if(now<radarAt)return;
    radarAt=now+(wide?50:90);
    ctx.setTransform(pixelScale,0,0,pixelScale,0,0);
    ctx.clearRect(0, 0, 144, 144);
    ctx.save();
    ctx.translate(72, 72);
    ctx.scale(k, k);
    if (!wide) ctx.translate(-p.x, -p.z);
    for (const d of districts) {
      ctx.fillStyle = '#' + d.color.toString(16).padStart(6, '0') + '65';
      ctx.fillRect(d.x - 25.7, d.z - 25.7, 51.4, 51.4);
    }
    ctx.fillStyle = '#ffffff44';
    for (const h of houses) ctx.fillRect(h.x - 4, h.z - 5, 8, 10);
    ctx.fillStyle = '#5cf';
    for (const c of b.cars) if (c.hp > 0) ctx.fillRect(c.x - 1, c.z - 2, 2, 4);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = 'bold ' + (wide ? 6 : 3) + 'px sans-serif';
    for (const d of districts) ctx.fillText(d.name, d.x, d.z - 10);
    ctx.lineWidth = 1 / k;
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
    for (const goal of b.goals) {
      ctx.fillStyle = '#ffc761';
      ctx.beginPath();
      ctx.arc(goal.x, goal.z, 3 / k, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const ally of b.allies) {
      ctx.fillStyle = ally.down ? '#ffad55' : '#8cffb0';
      ctx.beginPath();
      ctx.arc(ally.x, ally.z, 2.6 / k, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.translate(p.x, p.z);
    ctx.rotate(-yaw);
    ctx.scale(2.6 / k, 2.6 / k);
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
    singleShot() {
      tap = true;
    },
    aim(yaw: number, slope: number) {
      const fire = firing || tap;
      tap = false;
      return { yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), slope, zoom, fire, tick };
    },
  };
}
