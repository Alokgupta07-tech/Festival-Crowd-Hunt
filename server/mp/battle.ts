import { districts, outskirts, houses, inWater } from '../../shared/city.ts';
import { visitor, nearestGuest, openCity as free, type Look } from '../../shared/royale.ts';
import type { Vehicle } from '../../shared/battle.ts';
import { randomInt, randomUUID } from 'node:crypto';
import type { Socket } from 'socket.io';
import { createRng } from '../../src/core/rng.ts';
import { distance, hz, idle, spawn, step, type Body, type Input, type Frame } from '../../shared/royale.ts';
import {
  guns,
  isGesture,
  fittings,
  type Fitting,
  tools,
  zone,
  action,
  aim,
  type Point,
  type Gun,
  type Effect,
  type Loot,
  type Item,
  type Inventory,
  type Playlist,
  type Participant,
  type Action,
  type Tool,
} from '../../shared/battle.ts';
import type { MpStore } from './store.ts';

export function fighter(person: Participant, index: number, total: number) {
  const angle = (index * Math.PI * 2) / total;
  const body = spawn(index % 2, person.look);
  Object.assign(body, { x: 6 * Math.sin(angle), z: 13 * Math.cos(angle), yaw: angle + Math.PI });
  return {
    id: person.id,
    team: index,
    tasks: 0,
    deaths: 0,
    dealt: 0,
    respawn: 0,
    shield: 0,
    left: false,
    name: 'Guest ' + (index + 1),
    bleed: 0,
    rescue: 0,
    target: -1,
    knockedBy: -1,
    revives: 0,
    region: person.landing ?? index % 9,
    riding: true,
    ride: -1,
    mask: false,
    maskReady: 0,
    disguise: 0,
    original: person.look,
    mode: 0,
    burst: 0,
    trigger: false,
    headshot: false,
    spent: tools.map(() => 0),
    timers: tools.map(() => 0),
    index,
    body,
    keys: { ...idle },
    last: -1,
    ack: 0,
    command: null as Action | null,
    aim: { yaw: angle, slope: 0, zoom: false, fire: false, tick: 0 },
    hp: 100,
    armor: 0,
    ammo: 40,
    meds: 1,
    bandages: 1,
    drinks: 0,
    boost: 0,
    small: false,
    fittings: [] as Fitting[],
    grenades: 1,
    tokens: 0,
    bag: [{ gun: 'Pistol', mag: 10 }] as Inventory,
    slot: 0,
    charges: [1, 0, 0, 0, 1, 0, 0],
    tool: 0,
    cooldown: 0,
    scan: 0,
    lens: 0,
    heal: 0,
    heat: 0,
    ready: 0,
    reload: 0,
    shot: -100,
    hit: -100,
    report: '',
    messageUntil: 0,
    place: 0,
    kills: 0,
    view: 0,
    history: [] as Body[],
    absent: 0,
  };
}
export type Fighter = ReturnType<typeof fighter>;
function clear(a: Point & { floor?: number }, b: Point & { floor?: number }) {
  const n = Math.ceil(distance(a, b) * 5);
  for (let i = 1; i < n; i++)
    if (
      !free(
        a.x + ((b.x - a.x) * i) / n,
        a.z + ((b.z - a.z) * i) / n,
        0,
        (a.floor ?? 0) + (((b.floor ?? 0) - (a.floor ?? 0)) * i) / n,
      )
    )
      return false;
  return true;
}
function notice(p: Fighter, t: number, msg: string) {
  p.report = msg;
  p.messageUntil = t + 36;
}
function reveal(p: Fighter, t: number) {
  if (p.body.cover >= 0) {
    p.body.cover = -1;
    p.body.ready = t + 5 * hz;
  }
}
function direction(yaw: number) {
  return { x: -Math.sin(yaw), z: -Math.cos(yaw) };
}
function project(p: Fighter, range: number) {
  const d = direction(p.aim.yaw),
    pt = { x: p.body.x, z: p.body.z };
  for (let i = 0; i < range * 5; i++) {
    const x = pt.x + d.x * 0.2,
      z = pt.z + d.z * 0.2;
    if (!free(x, z, 0.05)) break;
    Object.assign(pt, { x, z });
  }
  return pt;
}
export class Battle {
  flight = 0;
  city = false;
  custom = false;
  squad = false;
  configureTeams(names: string[], size: number) {
    this.custom = true;
    this.squad = size > 1;
    this.players.forEach((p, i) => {
      p.team = Math.floor(i / size);
      p.name = names[i];
    });
  }
  playlist: Playlist = 'royale';
  round = 0;
  roundLimit = 0;
  standings: string[] = [];
  scores = [0, 0];
  shrines = [
    { x: 0, z: -15 },
    { x: 0, z: 15 },
    { x: 23, z: 0 },
  ];
  bells = [
    { x: 0, z: -9 },
    { x: 0, z: 9 },
    { x: -21, z: 0 },
    { x: 21, z: 0 },
    { x: 0, z: 0 },
  ];
  objectives(p: Fighter) {
    return this.playlist === 'hunt' ? (p.team ? this.bells : this.shrines) : [];
  }
  configurePlaylist(mode: Playlist) {
    this.playlist = mode;
    if (mode === 'royale') return;
    const hunt = mode === 'hunt';
    if (this.players.length !== (hunt ? 20 : 16)) throw Error('Incomplete playlist');
    const seats = this.players.slice();
    for (let i = seats.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [seats[i], seats[j]] = [seats[j], seats[i]];
    }
    for (const [i, p] of seats.entries()) {
      p.team = Number(i >= (hunt ? 4 : 8));
      p.region = 1;
      if (!hunt) {
        p.bag = [
          { gun: 'Carbine', mag: 30 },
          { gun: 'SMG', mag: 25 },
        ];
        p.ammo = 180;
      } else {
        p.mask = !p.team;
        p.charges.fill(0);
      }
    }
  }
  spawnClash(p: Fighter) {
    const pos = this.players.filter((q) => q.team === p.team).indexOf(p);
    const look = p.original;
    const b = spawn(0, look);
    Object.assign(b, {
      x: ((pos % 4) - 1.5) * 2.6,
      z: (p.team ? 1 : -1) * (13 + Math.floor(pos / 4) * 3),
      score: p.body.score,
    });
    p.body = b;
    p.hp = 100;
    p.shield = this.tick + 3 * hz;
    p.respawn = 0;
    p.heat = 0;
    p.reload = p.heal = p.burst = 0;
    p.bag = [
      { gun: 'Carbine', mag: 30 },
      { gun: 'SMG', mag: 25 },
    ];
    p.slot = 0;
    p.ammo = 180;
    p.history = [];
    p.aim.fire = false;
  }
  winnerTeam(): number | null {
    if (this.playlist === 'royale') return this.alive()[0]?.team ?? null;
    const exists = (n: number) => this.players.some((p) => p.team === n && !p.left && (p.hp || p.respawn));
    if (!exists(0) || !exists(1)) return exists(0) ? 0 : exists(1) ? 1 : null;
    if (this.playlist === 'hunt') return this.scores[0] >= 3 ? 0 : 1;
    return this.scores[0] === this.scores[1] ? null : Number(this.scores[1] > this.scores[0]);
  }
  done() {
    if (this.playlist !== 'royale') {
      const hunt = this.playlist === 'hunt';
      return (
        this.tick >= (hunt ? 480 : 360) * hz ||
        [0, 1].some((team) => !this.players.some((p) => p.team === team && !p.left && (p.hp || p.respawn))) ||
        (hunt && (this.scores[0] === 3 || this.scores[1] === 5))
      );
    }

    const live = this.alive();
    return (
      live.length <= 1 ||
      (this.squad && live.every((p) => p.team === live[0].team)) ||
      (this.training && !this.players[0].hp)
    );
  }
  wounded(p: Fighter) {
    if (!this.squad || !p.hp || p.bleed || p.ride >= 0 || p.body.swim || p.body.vault || p.body.y) return;
    return this.players.find(
      (q) =>
        q.team === p.team &&
        q.bleed &&
        q.hp &&
        distance(p.body, q.body) <= 2.5 &&
        Math.abs(p.body.floor - q.body.floor) < 0.6 &&
        clear(p.body, q.body),
    );
  }
  rescue(p: Fighter) {
    const q =
      p.keys.revive && !p.aim.fire && !p.keys.jump && Math.hypot(p.keys.x, p.keys.z) < 0.05
        ? this.wounded(p)
        : undefined;
    p.body.kneel = !!q;
    if (!q) {
      p.rescue = 0;
      p.target = -1;
      return;
    }
    reveal(p, this.tick);
    p.reload = p.heal = p.burst = 0;
    p.keys = { ...idle, stance: 'crouch', seq: p.keys.seq, revive: true };
    p.body.slide = 0;
    if (p.target !== q.index) {
      p.target = q.index;
      p.rescue = 0;
    }
    if (++p.rescue >= 6 * hz) {
      q.hp = 40;
      q.body.down = false;
      q.bleed = 0;
      q.knockedBy = -1;
      p.body.kneel = false;
      p.rescue = 0;
      p.revives++;
      p.target = -1;
      notice(p, this.tick, 'Revived ' + q.name);
      notice(q, this.tick, 'Back in play · 40 HP');
    }
  }
  feed: string[] = [];
  cars: Vehicle[] = [-52, 0, 52].flatMap((z) =>
    [-1, 1].map((d) => ({
      x: d * 25,
      z,
      truck: d > 0,
      hp: d > 0 ? 320 : 180,
      seats: [],
      yaw: 0,
      speed: 0,
      flat: false,
    })),
  );
  exit(p: Fighter) {
    const car = this.cars[p.ride];
    if (!car) return;
    car.seats = car.seats.filter((i) => i !== p.index);
    car.speed = 0;
    p.ride = -1;
    for (let i = 0; i < 8; i++) {
      const x = car.x + 2.8 * Math.cos((i * Math.PI) / 4),
        z = car.z + 2.8 * Math.sin((i * Math.PI) / 4);
      if (free(x, z)) {
        Object.assign(p.body, { x, z });
        break;
      }
    }
  }
  drive() {
    for (const c of this.cars) {
      if (!c.seats.length) continue;
      const driver = this.players[c.seats[0]],
        k = driver.keys;
      const len = this.tick - driver.last > 10 ? 0 : Math.hypot(k.x, k.z);
      if (len > 0.05) c.yaw = Math.atan2(k.x, k.z);
      c.speed += ((c.truck ? 9 : 12) * (c.flat ? 0.38 : 1) * Math.min(1, len) - c.speed) * 0.18;
      const x = c.x + (Math.sin(c.yaw) * c.speed) / hz,
        z = c.z + (Math.cos(c.yaw) * c.speed) / hz;
      if (free(x, z, 1.5) && !inWater(x, z)) {
        c.x = x;
        c.z = z;
      } else c.speed = 0;
      for (const id of c.seats)
        Object.assign(this.players[id].body, { x: c.x, z: c.z, yaw: c.yaw, speed: c.speed, cover: -1 });
    }
  }
  unmask(p: Fighter) {
    if (p.disguise) {
      Object.assign(p.body, {
        shirt: p.original.shirt,
        pants: p.original.pants,
        features: p.original.features,
      });
      p.disguise = 0;
    }
  }
  mimic(p: Fighter) {
    const n = nearestGuest(p.body, this.tick, this.seed, -1, zone(this.tick, this.city, this.playlist).crowd);
    if (n.id < 0 || n.metres > 8) {
      notice(p, this.tick, 'Move within 8 m of a guest');
      return false;
    }
    const { shirt, pants, features } = visitor(n.id, this.tick, this.seed);
    Object.assign(p.body, { shirt, pants, features });
    p.disguise = this.playlist === 'hunt' ? 481 * hz : this.tick + 20 * hz;
    p.heat = 0;
    return true;
  }
  // The combat clock is frozen until everyone has touched down.
  embark() {
    this.city = true;
    if (this.playlist !== 'royale') {
      this.cars = [];
      this.loot = [];
      for (const p of this.players) {
        if (this.playlist === 'clash') this.spawnClash(p);
        else Object.assign(p.body, { x: ((p.index % 5) - 2) * 2, z: (Math.floor(p.index / 5) - 1.5) * 3 });
      }
      return;
    }
    this.flight = 8 * hz;
    this.loot.push({ x: 0, z: 0, item: 'Masked Mask', rarity: 4, count: 1 });
    for (const d of outskirts) {
      const stock: Item[] = [
        'Carbine',
        'SMG',
        'Marksman',
        'Shotgun',
        'Ammo',
        'Armor',
        'Medkit',
        'Grenade',
        ...tools,
        'Festival token',
      ];
      for (let j = 0; j < 16; j++) {
        const item = stock[(j + this.seed) % 16];
        this.loot.push({
          x: d.x + (j % 2 ? 4 : -4),
          z: d.z + Math.floor(j / 2) * 5 - 17,
          item,
          count: item in guns ? guns[item as Gun].mag : item === 'Ammo' ? 30 : 1,
          rarity: item in guns ? 2 : 1,
        });
      }
    }
    houses.forEach((h, i) => {
      this.loot.push({ x: h.x + 1, z: h.z, floor: 3.6, count: 1, item: fittings[i % 4], rarity: 2 });
      this.loot.push({ x: h.x, z: h.z + 3, count: 1, item: i % 2 ? 'Bandage' : 'Energy drink', rarity: 1 });
    });
    for (const h of houses)
      this.loot.push({ x: h.x, z: h.z, count: 24, item: h.z > 27 ? 'Medkit' : 'Ammo', rarity: 0 });
    for (const p of this.players) {
      const d = districts[p.region];
      p.body.x = d.x + ((p.index % 6) - 2.5) * 2;
      p.body.z = d.z + (Math.floor(p.index / 6) - 3.5) * 2 + 4;
      p.body.y = 8;
    }
  }
  descend() {
    this.flight--;
    for (const p of this.alive()) {
      const b = p.body,
        k = p.keys;
      if (p.riding && (k.jump || this.flight <= 4 * hz)) p.riding = false;
      if (p.riding) b.z -= 1 / hz;
      else if (b.y > 0) {
        const scale = 4 / hz / Math.max(1, Math.hypot(k.x, k.z));
        if (free(b.x + k.x * scale, b.z)) b.x += k.x * scale;
        if (free(b.x, b.z + k.z * scale)) b.z += k.z * scale;
        b.y = this.flight ? Math.max(0, b.y - (k.run ? 4 : 2) / hz) : 0;
      }
      p.ack = k.seq ?? p.ack;
      k.jump = k.blend = false;
      p.command = null;
      p.aim.fire = false;
    }
    if (this.alive().every((p) => p.body.y === 0)) this.flight = 0;
  }
  tick = 0;
  players: Fighter[];
  loot: Loot[] = [];
  effects: Effect[] = [];
  seed: number;
  training: boolean;
  constructor(people: Participant[], training = false, seed = randomInt(100000)) {
    this.seed = seed;
    this.training = training;
    const rng = createRng(seed);
    this.players = people.map((p, i) => fighter(p, i, people.length));
    const pool: Item[] = [
      'Carbine',
      'SMG',
      'Shotgun',
      'Marksman',
      'Armor',
      'Ammo',
      'Medkit',
      'Grenade',
      'Festival token',
      ...tools,
    ];
    const items = rng.shuffle([...pool, ...pool, ...pool]);
    for (let z = -17; z <= 17; z += 3)
      for (const x of [-6, -2, 2, 6]) {
        const item = items.pop()!;
        this.loot.push({
          x: x + rng.range(-0.6, 0.6),
          z,
          item,
          count: item === 'Ammo' ? 24 : item in guns ? guns[item as Gun].mag : 1,
          rarity:
            item === 'Festival token'
              ? 4
              : item === 'Marksman'
                ? 3
                : item in guns
                  ? 2
                  : tools.includes(item as Tool)
                    ? 1
                    : 0,
        });
      }
  }
  alive() {
    return this.players.filter((p) => p.hp > 0);
  }
  effect(kind: Effect['kind'], p: Fighter, ticks: number, pt: Point = p.body) {
    this.effects.push({
      kind,
      look:
        kind === 'decoy'
          ? { shirt: p.body.shirt, pants: p.body.pants, features: p.body.features }
          : undefined,
      owner: p.index,
      x: pt.x,
      z: pt.z,
      end: this.tick + ticks,
    });
  }
  damage(p: Fighter, n: number, killer?: Fighter, final = false) {
    if (!final && p.shield > this.tick) return;
    if (killer && killer !== p && killer.team === p.team) return;
    p.rescue = 0;
    p.body.kneel = false;
    for (const medic of this.players) if (medic.target === p.index) medic.rescue = 0;
    if (!p.hp) return;
    this.unmask(p);
    p.body.hitAt = this.tick;
    if (isGesture(p.body.motion)) p.body.motion = '';
    p.body.hitFrom = killer ? Math.atan2(killer.body.x - p.body.x, killer.body.z - p.body.z) - p.body.yaw : 0;
    const absorbed = killer && !p.bleed ? Math.min(p.armor, Math.ceil(n * 0.3)) : 0;
    p.armor -= absorbed;
    if (killer && killer !== p) killer.dealt += Math.min(p.hp, n - absorbed);
    p.hp = Math.max(0, p.hp - n + absorbed);
    p.heal = 0;
    if (p.hp) return;
    this.exit(p);
    if (this.squad && !final && !p.bleed && this.players.some((q) => q.team === p.team && q.hp && !q.bleed)) {
      reveal(p, this.tick);
      p.hp = 20;
      p.bleed = this.tick + 12 * hz;
      p.knockedBy = killer?.index ?? -1;
      Object.assign(p.body, { down: true, stance: 'prone', stamina: 0, slide: 0, vault: 0 });
      p.reload = p.burst = 0;
      p.command = null;
      return;
    }
    if (!killer && p.bleed) killer = this.players[p.knockedBy];
    p.body.down = false;
    p.bleed = 0;
    if (this.squad && !this.players.some((q) => q.team === p.team && q.hp && !q.bleed)) {
      for (const q of this.players) if (q.hp && q.team === p.team) this.damage(q, 200, undefined, true);
    }
    this.feed.unshift((killer ? 'Guest ' + (killer.index + 1) : 'Lockdown') + ' → Guest ' + (p.index + 1));
    this.feed.length = Math.min(3, this.feed.length);
    if (p.mask && this.playlist === 'royale') {
      this.loot.push({
        item: 'Masked Mask',
        floor: p.body.floor,
        rarity: 4,
        count: 1,
        x: p.body.x,
        z: p.body.z,
      });
      p.mask = false;
    }
    p.deaths++;
    p.place = this.alive().length + 1;
    if (killer && killer !== p) {
      killer.kills++;
      if (this.playlist === 'clash') this.scores[killer.team]++;
      notice(killer, this.tick, 'Elimination · ' + killer.kills);
    }
    if (this.playlist === 'clash' && !final) p.respawn = this.tick + 4 * hz;
    if (this.playlist !== 'royale') return;
    const { x, z } = p.body;
    for (const w of p.bag)
      this.loot.push({ x, z, floor: p.body.floor, item: w.gun, count: w.mag, rarity: 2 });
    if (p.ammo)
      this.loot.push({ x: x + 0.2, z, floor: p.body.floor, item: 'Ammo', count: p.ammo, rarity: 0 });
  }
  pickup(p: Fighter) {
    const a = p.body;
    const l = this.loot
      .filter((q) => distance(q, a) < 2 && Math.abs(a.floor + a.y - (q.floor ?? 0)) < 1.8 && clear(a, q))
      .sort((u, v) => distance(u, a) - distance(v, a))[0];
    if (!l) return notice(p, this.tick, 'Move closer to a supply case');
    const item = l.item;
    if (item === 'Bandage') p.bandages++;
    else if (item === 'Energy drink') p.drinks++;
    else if (fittings.includes(item as Fitting)) {
      if (p.fittings.includes(item as Fitting)) return notice(p, this.tick, 'Already fitted');
      p.fittings.push(item as Fitting);
    } else if (item === 'Masked Mask') p.mask = true;
    else if (item in guns) {
      const weapon = { gun: item as Gun, mag: l.count };
      if (p.bag.length === 2) this.drop(p);
      p.slot = p.bag.push(weapon) - 1;
      p.reload = 0;
    } else if (item === 'Armor') p.armor = Math.min(50, p.armor + 50);
    else if (item === 'Ammo') p.ammo += l.count;
    else if (item === 'Medkit') p.meds++;
    else if (item === 'Grenade') p.grenades++;
    else if (item === 'Festival token') p.tokens++;
    else {
      p.tool = tools.indexOf(item as Tool);
      p.charges[p.tool]++;
    }
    this.loot.splice(this.loot.indexOf(l), 1);
    notice(p, this.tick, 'Collected ' + item);
  }
  drop(p: Fighter) {
    if (p.bag.length < 2) return notice(p, this.tick, 'Keep your last weapon');
    const w = p.bag.splice(p.slot, 1)[0];
    this.loot.push({ x: p.body.x, z: p.body.z, floor: p.body.floor, item: w.gun, rarity: 2, count: w.mag });
    p.slot = 0;
    p.reload = 0;
  }
  gadget(p: Fighter) {
    const t = this.tick;
    if (p.timers[p.tool] > t || !p.charges[p.tool] || p.spent[p.tool] >= [3, 99, 99, 2, 99, 99, 99][p.tool])
      return notice(p, t, 'Gadget unavailable');
    const kind = tools[p.tool];
    switch (kind) {
      case 'Echo scanner':
        p.scan = t + 50;
        break;
      case 'Trace lens':
        p.lens = t + 400;
        break;
      case 'Decoy projector':
        this.effect('decoy', p, 300, project(p, 6));
        break;
      case 'Noise maker':
        this.effect('noise', p, 120, project(p, 10));
        break;
      case 'Smoke device':
        this.effect('smoke', p, 240);
        break;
      case 'Motion sensor':
        this.effect('sensor', p, 400, project(p, 8));
        break;
      case 'Disguise kit':
        if (this.city && !this.mimic(p)) return;
        p.body.ready = 0;
        p.heat = 0;
        break;
    }
    p.charges[p.tool]--;
    p.spent[p.tool]++;
    p.cooldown = p.timers[p.tool] = t + hz * [35, 20, 45, 20, 30, 40, 60][p.tool];
    notice(p, t, kind + ' deployed');
  }
  use(p: Fighter, cmd: Action) {
    const t = this.tick,
      w = p.bag[p.slot],
      g = guns[w.gun];
    if (isGesture(cmd)) {
      if (
        !p.aim.zoom &&
        !p.aim.fire &&
        !p.reload &&
        !p.bleed &&
        !p.heal &&
        !p.body.y &&
        !p.keys.x &&
        !p.keys.z &&
        t >= p.ready
      ) {
        reveal(p, t);
        this.unmask(p);
        p.body.motion = cmd;
        p.body.motionAt = t;
      }
      return;
    }
    if (this.playlist === 'hunt') {
      if (cmd === 'pickup') {
        const list = this.objectives(p),
          i = list.findIndex((q) => distance(q, p.body) <= 2.5 && clear(p.body, q));
        if (i < 0 || p.body.floor || p.body.y) return notice(p, t, 'Stand by a marked lantern');
        list.splice(i, 1);
        p.tasks++;
        this.scores[p.team]++;
        reveal(p, t);
        p.body.motion = 'pickup';
        p.body.motionAt = t;
        return notice(p, t, p.team ? 'Witness recorded' : 'Relic stolen');
      }
      if (cmd === 'mask' && !p.team) {
        this.mimic(p);
        return;
      }
      if (!['emote', 'melee', 'reload'].includes(cmd)) return;
    }
    if (cmd === 'ride') {
      if (p.ride >= 0) return this.exit(p);
      const i = this.cars.findIndex(
        (c) => c.hp > 0 && distance(c, p.body) < 3 && c.seats.length < (c.truck ? 4 : 2) && clear(p.body, c),
      );
      if (i < 0 || p.body.floor || p.body.y) return notice(p, t, 'Stand beside a vehicle');
      reveal(p, t);
      p.ride = i;
      this.cars[i].seats.push(p.index);
      p.heal = p.reload = 0;
      return;
    }
    if (p.ride >= 0) return;
    if (cmd === 'firemode') {
      p.mode = (p.mode + 1) % 3;
      p.burst = 0;
      return;
    }
    if (cmd === 'mask') {
      if (!p.mask || t < p.maskReady) return notice(p, t, 'Mask unavailable');
      if (this.mimic(p)) p.maskReady = t + 60 * hz;
      return;
    }
    if (cmd === 'grenade' || cmd === 'pickup' || cmd === 'switch' || cmd === 'melee') {
      p.body.motion = cmd;
      p.body.motionAt = t;
    }
    if (cmd === 'cycle') {
      for (let i = 1; i <= tools.length; i++)
        if (p.charges[(p.tool + i) % tools.length]) {
          p.tool = (p.tool + i) % tools.length;
          break;
        }
      return;
    }
    if (cmd === 'switch') {
      p.slot = (p.slot + 1) % p.bag.length;
      p.reload = 0;
      return;
    }
    reveal(p, t);
    if (cmd === 'pickup') this.pickup(p);
    if (cmd === 'drop') this.drop(p);
    if (cmd === 'drink' && p.drinks && p.boost <= t) {
      p.drinks--;
      p.boost = t + hz * 25;
    }
    if (cmd === 'bandage' && p.bandages && p.hp < 100 && !p.heal) {
      p.small = true;
      p.heal = t + hz * 3;
      notice(p, t, 'Bandaging · stay still');
    }
    if (cmd === 'heal' && p.meds && p.hp < 100 && !p.heal) {
      p.small = false;
      p.heal = t + (this.city ? 6 * hz : 40);
      notice(p, t, 'Healing · stay still');
    }
    if (cmd === 'reload' && p.ammo && w.mag < g.mag + (p.fittings.includes('Magazine') ? 5 : 0) && !p.reload)
      p.reload = t + Math.ceil(g.reload * (w.mag ? 1 : 1.3));
    if (cmd === 'gadget') this.gadget(p);
    if (cmd === 'melee') this.fire(p, true);
    if (cmd === 'grenade' && p.grenades && t >= p.ready) {
      p.grenades--;
      p.ready = t + 20;
      this.effect('grenade', p, 32, project(p, 8));
      p.heat = 100;
    }
  }
  private rounds: { source: Fighter; origin: Body; dir: Point; slope: number; distance: number }[] = [];
  fire(p: Fighter, blade = false) {
    if (this.playlist === 'hunt' && p.team === 1) blade = true;

    const t = this.tick,
      w = p.bag[p.slot],
      g = guns[blade ? 'Blade' : w.gun];
    if (
      !p.hp ||
      p.bleed ||
      p.body.kneel ||
      p.body.vault ||
      p.ride >= 0 ||
      p.body.swim ||
      t < p.ready ||
      p.reload ||
      p.heal
    )
      return;
    if (!blade && !w.mag) {
      this.use(p, 'reload');
      return;
    }
    reveal(p, t);
    this.unmask(p);
    p.shield = 0;
    p.ready = t + g.interval;
    p.heat = 100;
    const kick =
      t - p.shot < 12
        ? (p.body.stance === 'stand' ? 1 : 0.48) *
          g.kick *
          (p.fittings.includes('Grip') ? 0.6 : 1) *
          (p.aim.zoom ? 0.2 : 0.7)
        : 0;
    const dir = direction(p.aim.yaw + (t % 2 ? kick : -kick));
    if (!blade) {
      w.mag--;
      if (!p.fittings.includes('Muzzle')) this.effect('shot', p, 5);
    }
    p.shot = t;
    if (blade) {
      p.body.motion = 'melee';
      p.body.motionAt = t;
    } else {
      p.body.firedAt = t;
      if (isGesture(p.body.motion)) p.body.motion = '';
    }
    if (!blade && w.gun === 'Marksman') {
      this.rounds.push({ source: p, origin: { ...p.body }, dir, slope: p.aim.slope, distance: 0 });
      return;
    }
    const lag = Math.min(3, Math.max(0, t - p.aim.tick));
    if (!blade && w.gun === 'Shotgun') {
      // One shell, eight rays. Use a fixed pattern so the server can replay each pellet.
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4,
          spread = (i % 2 ? 0.055 : 0.095) * (p.aim.zoom ? 0.72 : 1);
        const ray = direction(p.aim.yaw + (t % 2 ? kick : -kick) + Math.cos(a) * spread);
        this.trace(
          p,
          p.body,
          ray,
          p.aim.slope + Math.sin(a) * spread,
          'Shotgun',
          lag,
          0,
          g.range,
          g.damage / 8,
        );
      }
      return;
    }
    this.trace(p, p.body, dir, p.aim.slope, blade ? 'Blade' : w.gun, lag, 0, g.range, g.damage);
  }
  private trace(
    p: Fighter,
    origin: Body,
    dir: Point,
    slope: number,
    gun: Gun,
    lag: number,
    from: number,
    to: number,
    power: number,
  ) {
    const blade = gun === 'Blade',
      g = guns[gun];
    let multiplier = 1;
    let victim: Fighter | undefined,
      best = to + 0.001;
    for (const q of this.alive()) {
      if (q.team === p.team || q.body.cover >= 0) continue;
      const b = lag ? (q.history.at(-lag - 1) ?? q.body) : q.body;
      const x = b.x - origin.x,
        z = b.z - origin.z,
        d = Math.hypot(x, z);
      if (d < from || d >= best || b.cover >= 0 || x * dir.x + z * dir.z <= 0) continue;
      const width = blade ? 1.25 : 0.44;
      const top = b.swim ? 0.75 : b.stance === 'crouch' ? 1.16 : b.stance === 'prone' ? 0.55 : 1.86;
      const height = blade
        ? top * 0.5
        : (origin.stance === 'stand' ? 1.24 : origin.stance === 'crouch' ? 0.9 : 0.38) +
          origin.floor -
          b.floor +
          origin.y -
          b.y +
          (blade ? 0 : (slope ?? 0) * d);
      if (Math.abs(x * dir.z - z * dir.x) > width || height < 0 || height > top || !clear(origin, b))
        continue;
      if (height > top - 0.28 && !blade && Math.abs(x * dir.z - z * dir.x) > 0.23) continue;
      multiplier = blade ? 1 : height > top - 0.28 ? 2 : height < top * 0.4 ? 0.75 : 1;
      best = d;
      victim = q;
    }
    const inline = (q: Point, r: number) => {
      const x = q.x - origin.x,
        z = q.z - origin.z;
      return (
        distance(q, origin) >= from &&
        distance(q, origin) < best &&
        x * dir.x + z * dir.z > 0 &&
        Math.abs(x * dir.z - z * dir.x) < r &&
        clear(origin, q)
      );
    };
    const decoy = this.effects.find((e) => e.kind === 'decoy' && e.end > this.tick && inline(e, 0.5));
    if (decoy) {
      decoy.end = this.tick;
      return true;
    }
    const car = this.cars.find((c) => c.hp > 0 && inline(c, 1.15));
    if (car) {
      car.hp = Math.max(0, car.hp - power);
      if (slope < -0.1) car.flat = true;
      if (!car.hp) {
        for (const id of [...car.seats]) this.exit(this.players[id]);
        this.effect('blast', p, 9, car);
        for (const q of this.alive()) if (distance(q.body, car) < 5) this.damage(q, 65, p);
      }
      return true;
    }
    if (victim) {
      p.headshot = multiplier === 2;
      const damage =
        this.playlist === 'hunt' && p.team === 1
          ? 100
          : Math.round(power * multiplier * (best > g.range * 0.7 ? 0.8 : 1));

      this.damage(
        victim,
        this.training && p.index > 0 && victim.index === 0 ? Math.ceil(damage * 0.35) : damage,
        p,
      );
      p.hit = this.tick;
      return true;
    }
    return false;
  }
  bot(p: Fighter) {
    const target = this.alive()
      .filter((q) => q.team !== p.team && q.body.cover < 0 && q.shield <= this.tick)
      .filter(
        (q) =>
          this.playlist !== 'hunt' ||
          !p.team ||
          (clear(p.body, q.body) &&
            (this.tick - q.shot < 2 * hz ||
              (q.tasks > 0 && q.body.motion === 'pickup' && this.tick - q.body.motionAt < 2 * hz))),
      )
      .sort((a, b) => distance(p.body, a.body) - distance(p.body, b.body))[0];
    const goals = this.objectives(p),
      marker = goals[p.index % goals.length];
    const pursue = marker && (!target || distance(target.body, p.body) > 2.5);
    const goal = pursue
      ? marker
      : distance(p.body, { x: 0, z: 0 }) > zone(this.tick, this.city, this.playlist).next
        ? { x: 0, z: 0 }
        : (target?.body ?? { x: 0, z: 0 });
    const d = distance(p.body, goal),
      x = goal.x - p.body.x,
      z = goal.z - p.body.z;
    const move = d > (pursue || this.playlist === 'hunt' ? 1.6 : 5);
    p.keys = { ...idle, x: move ? x / d : 0, z: move ? z / d : 0 };
    if (
      pursue &&
      d < 2.4 &&
      this.tick >= hz * (24 + this.scores[p.team] * (p.team ? 14 : 24) + (p.index % 6))
    )
      p.command = 'pickup';
    p.last = this.tick;
    p.aim = {
      slope: 0,
      yaw: Math.atan2(-x, -z) + 0.08 * Math.sin(this.tick * 0.21 + p.index),
      fire: !pursue && !!target && d < 16 && (this.tick + p.index * 4) % 25 === 0,
      zoom: false,
      tick: this.tick,
    };
  }
  advance() {
    if (this.flight) return this.descend();
    const t = ++this.tick,
      area = zone(t, this.city, this.playlist);
    this.drive();
    this.rounds = this.rounds.filter((r) => {
      const g = guns.Marksman;
      const next = Math.min(g.range, r.distance + 200 / (1.5 * hz));
      const hit = this.trace(r.source, r.origin, r.dir, r.slope, 'Marksman', 0, r.distance, next, g.damage);
      r.distance = next;
      return !hit && next < g.range;
    });
    for (const e of this.effects)
      if (e.kind === 'grenade' && e.end === t) {
        const source = this.players[e.owner];
        for (const q of this.alive())
          if (distance(q.body, e) < 4 && clear(e, q.body))
            this.damage(q, Math.ceil(105 - 22 * distance(q.body, e)), source);
        this.effect('blast', source, 9, e);
      }
    this.effects = this.effects.filter((e) => e.end > t);
    for (const p of this.players) {
      if (p.absent && t >= p.absent) {
        if (p.hp || p.respawn || this.round || this.training) p.left = true;
        p.respawn = 0;
      }
      if (p.respawn && t >= p.respawn && !p.left) this.spawnClash(p);
      if (!p.hp) {
        if (p.command === 'next') p.view++;
        p.command = null;
        continue;
      }
      if (p.absent && t >= p.absent) {
        this.damage(p, 200, undefined, true);
        continue;
      }
      if (this.training && p.index && t > hz * 10) this.bot(p);
      if (t - p.last > 10) {
        p.burst = 0;
        p.keys = { ...idle };
        p.aim.fire = false;
      }
      if (p.bleed && t >= p.bleed) {
        this.damage(p, 200, undefined, true);
        continue;
      }
      if (p.bleed) {
        p.keys = { ...idle, seq: p.keys.seq, x: p.keys.x, z: p.keys.z, stance: 'prone' };
        p.aim.fire = p.aim.zoom = false;
        p.command = null;
      }
      if (this.squad) this.rescue(p);
      const b = p.body,
        k = p.keys;
      if (
        isGesture(b.motion) &&
        (k.x || k.z || k.jump || p.aim.zoom || p.aim.fire || p.reload || t - b.motionAt > 2.4 * hz)
      )
        b.motion = '';
      if (b.cover >= area.crowd) reveal(p, t);
      if (p.heat > 35 || p.aim.fire || p.aim.zoom) {
        k.blend = false;
        b.still = 0;
      }
      const occupied = new Set(this.alive().map((q) => q.body.cover));
      if (t < p.boost) {
        b.stamina = 180;
        b.rest = 0;
      }
      if (p.ride < 0) step(b, k, t, this.seed, occupied, area.crowd, this.city);
      if (p.disguise && (p.disguise <= t || (this.playlist !== 'hunt' && b.speed > 5))) this.unmask(p);
      if (b.speed > 5 || b.vault) p.reload = 0;
      if (b.dive >= 120 && t % hz === 0) this.damage(p, 10);
      if (k.seq !== undefined) p.ack = k.seq;
      if (!b.vault && b.cover < 0 && (p.aim.fire || p.aim.zoom)) b.yaw = p.aim.yaw + Math.PI;
      p.heat = Math.max(0, Math.min(100, p.heat + (k.run && b.speed > 3 ? 1.2 : k.jump ? 18 : -0.75)));
      k.jump = k.blend = k.tag = false;
      if (b.speed > 0.1) p.heal = 0;
      if (p.heal && t >= p.heal) {
        if (p.small) p.bandages--;
        else p.meds--;
        p.hp = Math.min(100, p.hp + (p.small ? 15 : this.city ? 60 : 50));
        p.heal = 0;
      }
      if (p.reload && t >= p.reload) {
        const w = p.bag[p.slot],
          add = Math.min(guns[w.gun].mag + (p.fittings.includes('Magazine') ? 5 : 0) - w.mag, p.ammo);
        w.mag += add;
        p.ammo -= add;
        p.reload = 0;
      }
      if (t % 10 === 0 && b.speed > 5 && b.cover < 0) this.effect('trace', p, 400);
      if (
        this.playlist === 'royale' &&
        t % hz === 0 &&
        (Math.hypot(b.x, b.z) > area.r || t >= (this.city ? 780 : 165) * hz)
      )
        this.damage(p, this.city ? 2 + area.stage : 6 + area.stage * 4);
      p.history.push({ ...b });
      if (p.history.length > 4) p.history.shift();
    }
    // Rotate the first acting seat each tick to avoid a fixed spawn advantage.
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[(i + t) % this.players.length];
      if (!p.hp) continue;
      if (p.bleed || p.body.kneel) {
        p.command = null;
        continue;
      }
      if (p.command && !p.body.vault) this.use(p, p.command);
      p.command = null;
      if (p.aim.fire && !p.trigger) p.burst = p.mode === 2 ? 3 : 1;
      if ((p.mode === 0 && p.aim.fire) || (p.mode !== 0 && p.burst > 0)) {
        this.fire(p);
        if (p.shot === t) p.burst--;
      }
      p.trigger = p.aim.fire;
    }
  }
  frame(owner: Fighter): Frame {
    const alive = this.alive(),
      t = this.tick;
    const visible = alive.filter((p) => p.body.cover < 0);
    const teamView =
      this.squad || this.playlist !== 'royale' ? visible.filter((q) => q.team === owner.team) : visible;
    const p = owner.hp ? owner : (teamView[owner.view % teamView.length] ?? owner);
    const smoke = this.effects.filter((e) => e.kind === 'smoke');
    const others = visible.filter(
      (q) =>
        q !== p &&
        distance(q.body, p.body) < (p.aim.zoom ? 105 : 65) &&
        !smoke.some((e) => {
          const x = q.body.x - p.body.x,
            z = q.body.z - p.body.z;
          const k = Math.max(
            0,
            Math.min(1, ((e.x - p.body.x) * x + (e.z - p.body.z) * z) / (x * x + z * z || 1)),
          );
          return Math.hypot(e.x - p.body.x - k * x, e.z - p.body.z - k * z) < 6;
        }),
    );
    const weapon = (q: Fighter) =>
      isGesture(q.body.motion) || (this.playlist === 'hunt' && q.team === 1)
        ? null
        : q.heat > 35 || q.aim.zoom || q.reload > 0
          ? q.bag[q.slot].gun
          : null;
    const contacts: Point[] = [];
    for (const q of others) {
      if (
        (p.scan > t && clear(p.body, q.body) && distance(q.body, p.body) < 25) ||
        this.effects.some(
          (e) => e.kind === 'sensor' && e.owner === p.index && q.body.speed > 1 && distance(q.body, e) < 15,
        )
      ) {
        contacts.push({ x: Math.round(q.body.x / 2) * 2, z: Math.round(q.body.z / 2) * 2 });
      }
    }
    if (this.playlist === 'royale' && t % 900 < 40 && t >= 900)
      for (const q of visible)
        if (q.mask && q !== p) contacts.push({ x: Math.round(q.body.x), z: Math.round(q.body.z) });
    const effects = this.effects.filter((e) =>
      e.kind === 'trace'
        ? p.lens > t && distance(p.body, e) < 10
        : e.kind === 'sensor'
          ? p.index === e.owner
          : true,
    );
    return {
      self: p.body,
      tick: t,
      seed: this.seed,
      practice: this.training,
      rival: null,
      battle: {
        flight: this.flight
          ? {
              seconds: Math.ceil(this.flight / hz),
              riding: p.riding,
              region: p.region,
              aboard: alive.filter((q) => q.riding).map((q) => q.index),
              self: p.index,
            }
          : undefined,
        playlist: this.playlist,
        round: this.round,
        roundLimit: this.roundLimit,
        standings: this.standings,
        scores: this.scores,
        goals: this.objectives(owner),
        role:
          this.playlist === 'hunt'
            ? owner.team
              ? 'Guest'
              : 'Criminal'
            : this.playlist === 'clash'
              ? owner.team
                ? 'Jade'
                : 'Coral'
              : '',
        respawn: Math.max(0, owner.respawn - t),
        shield: Math.max(0, owner.shield - t),
        city: this.city,
        custom: this.custom,
        team: this.squad ? owner.team + 1 : 0,
        bleed: Math.max(0, p.bleed - t),
        reviving: p.rescue,
        revivable: !!this.wounded(p),
        allies:
          this.squad || this.playlist === 'clash' || (this.playlist === 'hunt' && !owner.team)
            ? alive
                .filter((q) => q.team === owner.team && q !== p)
                .map((q) => ({ name: q.name, hp: q.hp, down: !!q.bleed, x: q.body.x, z: q.body.z }))
            : [],
        cars: this.cars,
        ride: p.ride,
        feed: this.feed,
        headshot: p.headshot,
        mode: ['Auto', 'Single', 'Burst'][p.mode],
        mask: p.mask,
        maskReady: Math.max(0, p.maskReady - t),
        disguise: Math.max(0, p.disguise - t),
        ack: owner.ack,
        training: this.training,
        alive: alive.length,
        total: this.players.length,
        watching: !owner.hp,
        place: owner.place,
        kills: owner.kills,
        hp: p.hp,
        armor: p.armor,
        ammo: p.ammo,
        meds: p.meds,
        bandages: p.bandages,
        drinks: p.drinks,
        boost: Math.max(0, p.boost - t),
        fittings: p.fittings,
        healing: Math.max(0, p.heal - t),
        grenades: p.grenades,
        tokens: p.tokens,
        bag: p.bag,
        slot: p.slot,
        gadget: tools[p.tool],
        charges: p.charges,
        cooldown: Math.max(0, p.timers[p.tool] - t),
        reloading: Math.max(0, p.reload - t),
        heat: Math.round(p.heat),
        report: p.messageUntil > t ? p.report : '',
        hit: p.hit,
        shot: p.shot,
        weapon: weapon(p),
        others: others.map((q) => ({
          index: q.index,
          body: q.body,
          weapon: weapon(q),
          ally: q.team === owner.team && (this.playlist !== 'hunt' || !owner.team),
          witness:
            this.playlist === 'hunt' &&
            owner.team === 1 &&
            q.team === 0 &&
            t - q.shot < 2 * hz &&
            clear(p.body, q.body),
        })),
        loot: this.loot.filter((l) => distance(l, p.body) < 19),
        effects,
        contacts,
      },
    };
  }
}

type Client = {
  username: string;
  level: number;
  rank: string;
  landing?: number;
  id: string;
  socket: Socket;
  body: Body;
};
type Series = { entrants: Client[]; points: number[]; round: number };
interface Match {
  series?: Series;
  game: Battle;
  clients: Map<string, Socket>;
  finishing: boolean;
}
export function battleManager(store: MpStore) {
  const queue = new Map<string, Client>(),
    games = new Set<Match>(),
    byPlayer = new Map<string, Match>();
  const queues = { clash: new Map<string, Client>(), hunt: new Map<string, Client>() };
  function updateQueue(mode: keyof typeof queues) {
    const roster = [...queues[mode].values()].map(({ username, level, rank }) => ({ username, level, rank }));
    for (const c of queues[mode].values())
      c.socket.emit('queued', { mode, count: roster.length, roster, required: mode === 'hunt' ? 20 : 16 });
  }
  type Room = { roundLimit: number; cup: boolean; code: string; size: number; clients: Client[] };
  const rooms = new Map<string, Room>(),
    lobbies = new Map<string, Room>();
  function roster(r: Room) {
    const roster = r.clients.map((c, i) => ({ username: c.username, team: 1 + Math.floor(i / r.size) }));
    r.clients.forEach((c, i) =>
      c.socket.emit('queued', {
        cup: r.cup,
        roundLimit: r.roundLimit,
        code: r.code,
        host: i === 0,
        count: roster.length,
        size: r.size,
        roster,
      }),
    );
  }
  let countdown = 0;
  function start(clients: Client[], training: boolean, room?: Room, playlist: Playlist = 'royale') {
    const people: Participant[] = clients.map((c) => ({
      id: c.id,
      landing: c.landing,
      look: { shirt: c.body.shirt, pants: c.body.pants, features: c.body.features },
    }));
    if (training)
      for (let i = 1; i < (playlist === 'hunt' ? 20 : playlist === 'clash' ? 16 : 6); i++)
        people.push({
          landing: clients[0].landing,
          id: 'training-' + i,
          look: { shirt: i % 2 ? 'blue' : 'coral', pants: 'ink' },
        });
    const match: Match = { game: new Battle(people, training), clients: new Map(), finishing: false };
    match.game.configurePlaylist(playlist);
    if (room?.cup) {
      match.series = { entrants: clients, points: clients.map(() => 0), round: 1 };
      match.game.round = 1;
      match.game.roundLimit = room.roundLimit;
    }
    if (room) {
      rooms.delete(room.code);
      match.game.configureTeams(
        clients.map((c) => c.username),
        room.size,
      );
      for (const c of clients) lobbies.delete(c.id);
    }
    match.game.embark();
    for (const c of clients) {
      queue.delete(c.id);
      match.clients.set(c.id, c.socket);
      byPlayer.set(c.id, match);
    }
    games.add(match);
  }
  function queueUpdate() {
    const roster = [...queue.values()].map(({ username, level, rank }) => ({ username, level, rank }));
    for (const c of queue.values())
      c.socket.emit('queued', { roster, count: queue.size, seconds: Math.ceil(countdown / hz) });
  }
  function join(c: Client, training: boolean, mode?: string, code?: string, size = 1, roundLimit = 3) {
    const variant = mode?.startsWith('hunt') ? 'hunt' : mode?.startsWith('clash') ? 'clash' : null;
    if (variant) {
      if (training) return start([c], true, undefined, variant);
      const q = queues[variant];
      q.set(c.id, c);
      if (q.size === (variant === 'hunt' ? 20 : 16)) {
        const clients = [...q.values()];
        q.clear();
        start(clients, false, undefined, variant);
      } else updateQueue(variant);
      return;
    }
    const cup = mode === 'cup';
    if (cup) mode = 'host';
    if (mode === 'host' || mode === 'invite') {
      if (mode === 'host') {
        do {
          code = randomInt(36 ** 5, 36 ** 6)
            .toString(36)
            .toUpperCase();
        } while (rooms.has(code));
        rooms.set(code, { code, cup, roundLimit, size: cup ? 1 : size, clients: [] });
      }
      const room = rooms.get(code ?? '');
      if (!room || room.clients.length >= 48)
        return c.socket.emit('notice', 'Room unavailable or full. Check your code.');
      room.clients.push(c);
      lobbies.set(c.id, room);
      roster(room);
      return;
    }
    if (training) return start([c], true);
    queue.set(c.id, c);
    if (queue.size === 2) countdown = 12 * hz;
    if (queue.size >= 48) {
      start([...queue.values()], false);
      countdown = 0;
    } else queueUpdate();
  }
  function player(id: string) {
    return byPlayer.get(id)?.game.players.find((p) => p.id === id);
  }
  function leave(id: string, disconnected: boolean) {
    for (const mode of ['hunt', 'clash'] as const)
      if (queues[mode].delete(id)) {
        updateQueue(mode);
        return true;
      }
    const lobby = lobbies.get(id);
    if (lobby) {
      lobbies.delete(id);
      lobby.clients = lobby.clients.filter((c) => c.id !== id);
      if (lobby.clients.length) roster(lobby);
      else rooms.delete(lobby.code);
      return true;
    }
    if (queue.delete(id)) {
      if (queue.size < 2) countdown = 0;
      queueUpdate();
      return true;
    }
    const m = byPlayer.get(id),
      p = player(id);
    if (!m || !p) return false;
    if (disconnected) {
      p.absent = m.game.tick + 15 * hz;
      p.keys = { ...idle };
      p.aim.fire = false;
      m.clients.delete(id);
    } else if (m.game.training) {
      games.delete(m);
      byPlayer.delete(id);
      m.clients.get(id)?.emit('result', {
        title: 'Training ended',
        reason: 'No ranked rewards.',
        score: p.body.score,
        saved: false,
      });
    } else if (!m.finishing) {
      if (p.hp || p.respawn || m.series) p.left = true;
      p.respawn = 0;
      m.game.damage(p, 200, undefined, true);
      m.clients.get(id)?.emit('result', {
        title: 'Withdrew',
        reason: 'Your placement will be recorded at match end.',
        score: p.body.score,
        saved: false,
      });
      m.clients.delete(id);
      byPlayer.delete(id);
    }
    return true;
  }
  function bind(id: string, socket: Socket) {
    const m = byPlayer.get(id),
      p = player(id);
    if (m && p) {
      m.clients.set(id, socket);
      p.absent = 0;
    }
    socket.on('launch', () => {
      const r = lobbies.get(id);
      if (!r || r.clients[0].id !== id) return;
      if (r.cup && r.clients.length < 12) return socket.emit('notice', 'Tournaments need 12 to 48 guests.');
      if (r.clients.length < 2 * r.size || r.clients.length % r.size)
        return socket.emit('notice', 'Fill at least two complete teams before launch.');
      start(r.clients, false, r);
    });
    socket.on('aim', (raw) => {
      const a = aim.safeParse(raw),
        q = player(id);
      if (q?.hp && a.success) q.aim = a.data;
    });
    socket.on('act', (raw) => {
      const a = action.safeParse(raw),
        q = player(id);
      if (q && a.success && !q.command) q.command = a.data;
    });
    return !!m;
  }
  function move(id: string, k: Input, raw?: unknown) {
    const p = player(id);
    if (!p) return false;
    if (raw !== undefined) {
      const value = aim.safeParse(raw);
      if (value.success) p.aim = value.data;
    }
    p.keys = { ...k, tag: false, blend: k.blend || p.keys.blend, jump: k.jump || p.keys.jump };
    p.last = byPlayer.get(id)!.game.tick;
    return true;
  }
  async function finish(m: Match) {
    const g = m.game;
    games.delete(m);
    m.finishing = true;
    let team = g.winnerTeam();
    let table: string[] = [];
    const series = m.series;
    if (series) {
      for (const p of g.players)
        if (!p.left)
          series.points[p.index] += Math.max(0, g.players.length + 1 - (p.place || 1)) + p.kills * 2;
      const leaders = g.players
        .filter((p) => !p.left)
        .sort((a, b) => series.points[b.index] - series.points[a.index] || a.index - b.index);
      table = leaders.slice(0, 5).map((p, i) => i + 1 + '. ' + p.name + ' · ' + series.points[p.index]);
      if (series.round < g.roundLimit && leaders.length > 1) {
        const next = new Battle(
          series.entrants.map((c) => ({
            id: c.id,
            landing: c.landing,
            look: { shirt: c.body.shirt, pants: c.body.pants, features: c.body.features },
          })),
        );
        next.configureTeams(
          series.entrants.map((c) => c.username),
          1,
        );
        next.round = ++series.round;
        next.roundLimit = g.roundLimit;
        next.standings = table;
        next.embark();
        for (const p of next.players) {
          if (g.players[p.index].left) {
            p.hp = 0;
            p.left = true;
          } else if (!m.clients.has(p.id)) p.absent = 15 * hz;
        }
        m.game = next;
        m.finishing = false;
        games.add(m);
        return;
      }
      team = leaders[0]?.team ?? null;
    }
    const winner = g.players.find((p) => p.team === team && !p.left);
    let saved = false;
    const rewards = new Map<string, { rating: number; xp: number; games: number; id: number }>();
    if (!g.custom && !g.training && g.players.length >= 12)
      try {
        const profiles = await store.finishDuel({
          id: randomUUID(),
          seed: g.playlist + '-' + g.seed,
          at: Date.now(),
          winnerId: winner?.id ?? null,
          players: g.players.map((p) => ({
            id: p.id,
            score: 100 * p.kills + p.tokens + 50 * p.tasks,
            findMs: [],
            season: {
              mode: g.playlist,
              win: team === p.team,
              draw: team === null,
              kills: p.kills,
              damage: p.dealt,
              tasks: p.tasks,
              revives: p.revives,
              place: g.playlist === 'royale' ? p.place || 1 : team === p.team ? 1 : 2,
              cover: Math.floor(p.body.score / hz),
              left: p.left,
              deaths: p.deaths,
            },
          })),
        });
        if (profiles)
          for (const profile of profiles) {
            if (profile.season) {
              const { rating, xp, total, id } = profile.season;
              rewards.set(profile.id, { rating, xp, games: total.games, id });
            }
          }
        saved = true;
      } catch {
        console.error('[battle] Result persistence failed');
      }
    for (const p of g.players) {
      if (byPlayer.get(p.id) === m) byPlayer.delete(p.id);
      m.clients.get(p.id)?.emit('result', {
        reward: rewards.get(p.id),
        damage: p.dealt,
        place: p.place || 1,
        title: team === p.team ? 'Victory' : team !== null ? 'Defeat' : 'Draw',
        unranked: g.training || g.custom || g.players.length < 12,
        reason: series
          ? 'Tournament final · ' + table.join(' / ') + ' · Your points ' + series.points[p.index]
          : g.playlist !== 'royale'
            ? (g.training ? 'Practice · ' : '') +
              (g.playlist === 'hunt' ? 'Relics and witnesses' : 'Coral and Jade') +
              ' · ' +
              g.scores.join(' – ') +
              ' · ' +
              p.kills +
              ' KOs · ' +
              p.deaths +
              ' deaths · ' +
              p.tasks +
              ' objectives'
            : (g.custom
                ? 'Private · ' + (g.squad ? 'Team ' + (p.team + 1) + ' · ' + p.revives + ' revives · ' : '')
                : g.training
                  ? 'Training · no ranked rewards. '
                  : g.players.length < 12
                    ? 'Unranked · '
                    : '') +
              'Place ' +
              (p.place || 1) +
              ' of ' +
              g.players.length +
              ' · ' +
              p.kills +
              (p.kills === 1 ? ' elimination · ' : ' eliminations · ') +
              p.tokens +
              ' tokens',
        score: p.body.score,
        saved,
        training: g.training,
      });
    }
  }
  function tick() {
    if (queue.size >= 2) {
      if (--countdown <= 0) start([...queue.values()], false);
      else if (countdown % hz === 0) queueUpdate();
    }
    for (const m of games) {
      const g = m.game;
      g.advance();
      if (g.done() || (g.training && g.players[0].left)) {
        void finish(m);
        continue;
      }
      if (g.players.length > 12 && (g.tick + g.flight) % 2) continue;
      for (const p of g.players) m.clients.get(p.id)?.volatile.emit('frame', g.frame(p));
    }
  }
  return {
    join,
    move,
    bind,
    tick,
    leave,
    has: (id: string) =>
      queues.hunt.has(id) || queues.clash.has(id) || lobbies.has(id) || queue.has(id) || byPlayer.has(id),
  };
}
