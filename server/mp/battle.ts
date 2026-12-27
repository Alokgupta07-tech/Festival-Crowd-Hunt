import { randomInt, randomUUID } from 'node:crypto';
import type { Socket } from 'socket.io';
import { createRng } from '../../src/core/rng.ts';
import {
  distance,
  free,
  hz,
  idle,
  spawn,
  step,
  type Body,
  type Input,
  type Frame,
} from '../../shared/royale.ts';
import {
  guns,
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
    region: person.landing ?? index % 3,
    riding: true,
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
function clear(a: Point, b: Point) {
  const n = Math.ceil(distance(a, b) * 5);
  for (let i = 1; i < n; i++)
    if (!free(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, 0)) return false;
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
  // The combat clock is frozen until everyone has touched down.
  embark() {
    this.flight = 8 * hz;
    for (const p of this.players) {
      p.body.x = ((p.index % 6) - 2.5) * 2;
      p.body.z = (p.region - 1) * 11 + (p.index < 6 ? -1 : 1) + 4;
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
    this.effects.push({ kind, owner: p.index, x: pt.x, z: pt.z, end: this.tick + ticks });
  }
  damage(p: Fighter, n: number, killer?: Fighter) {
    if (!p.hp) return;
    const absorbed = killer ? Math.min(p.armor, Math.ceil(n * 0.65)) : 0;
    p.armor -= absorbed;
    p.hp = Math.max(0, p.hp - n + absorbed);
    p.heal = 0;
    if (p.hp) return;
    p.place = this.alive().length + 1;
    if (killer && killer !== p) {
      killer.kills++;
      notice(killer, this.tick, 'Elimination · ' + killer.kills);
    }
    const { x, z } = p.body;
    for (const w of p.bag) this.loot.push({ x, z, item: w.gun, count: w.mag, rarity: 2 });
    if (p.ammo) this.loot.push({ x: x + 0.2, z, item: 'Ammo', count: p.ammo, rarity: 0 });
  }
  pickup(p: Fighter) {
    const a = p.body;
    const l = this.loot
      .filter((q) => distance(q, a) < 2 && clear(a, q))
      .sort((u, v) => distance(u, a) - distance(v, a))[0];
    if (!l) return notice(p, this.tick, 'Move closer to a supply case');
    const item = l.item;
    if (item in guns) {
      const weapon = { gun: item as Gun, mag: l.count };
      if (p.bag.length === 2) this.drop(p);
      p.slot = p.bag.push(weapon) - 1;
      p.reload = 0;
    } else if (item === 'Armor') p.armor = Math.min(100, p.armor + 50);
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
    this.loot.push({ x: p.body.x, z: p.body.z, item: w.gun, rarity: 2, count: w.mag });
    p.slot = 0;
    p.reload = 0;
  }
  gadget(p: Fighter) {
    const t = this.tick;
    if (p.cooldown > t || !p.charges[p.tool]) return notice(p, t, 'Gadget unavailable');
    const kind = tools[p.tool];
    switch (kind) {
      case 'Echo scanner':
        p.scan = t + 60;
        break;
      case 'Trace lens':
        p.lens = t + 100;
        break;
      case 'Decoy projector':
        this.effect('decoy', p, 120, project(p, 6));
        break;
      case 'Noise maker':
        this.effect('noise', p, 90, project(p, 10));
        break;
      case 'Smoke device':
        this.effect('smoke', p, 105);
        break;
      case 'Motion sensor':
        this.effect('sensor', p, 240);
        break;
      case 'Disguise kit':
        p.body.shirt = p.body.shirt === 'ink' ? 'sage' : 'ink';
        p.body.ready = 0;
        p.heat = 0;
        break;
    }
    p.charges[p.tool]--;
    p.cooldown = t + hz * 6;
    notice(p, t, kind + ' deployed');
  }
  use(p: Fighter, cmd: Action) {
    const t = this.tick,
      w = p.bag[p.slot],
      g = guns[w.gun];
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
    if (cmd === 'heal' && p.meds && p.hp < 100 && !p.heal) {
      p.heal = t + 40;
      notice(p, t, 'Healing · stay still');
    }
    if (cmd === 'reload' && p.ammo && w.mag < g.mag && !p.reload) p.reload = t + g.reload;
    if (cmd === 'gadget') this.gadget(p);
    if (cmd === 'melee') this.fire(p, true);
    if (cmd === 'grenade' && p.grenades && t >= p.ready) {
      p.grenades--;
      p.ready = t + 20;
      this.effect('grenade', p, 32, project(p, 8));
      p.heat = 100;
    }
  }
  fire(p: Fighter, blade = false) {
    const t = this.tick,
      w = p.bag[p.slot],
      g = guns[blade ? 'Blade' : w.gun];
    if (t < p.ready || p.reload || p.heal) return;
    if (!blade && !w.mag) {
      this.use(p, 'reload');
      return;
    }
    reveal(p, t);
    p.ready = t + g.interval;
    p.heat = 100;
    const kick = t - p.shot < 12 ? g.kick * (p.aim.zoom ? 0.2 : 0.7) : 0;
    const dir = direction(p.aim.yaw + (t % 2 ? kick : -kick));
    if (!blade) {
      w.mag--;
      this.effect('shot', p, 5);
    }
    p.shot = t;
    // Rewind only target movement, for at most three simulation ticks.
    const lag = Math.min(3, Math.max(0, t - p.aim.tick));
    let victim: Fighter | undefined,
      best = g.range + 0.001;
    for (const q of this.alive()) {
      if (q === p || q.body.cover >= 0) continue;
      const b = q.history.at(-lag - 1) ?? q.body;
      const x = b.x - p.body.x,
        z = b.z - p.body.z,
        d = Math.hypot(x, z);
      if (d >= best || b.cover >= 0 || x * dir.x + z * dir.z <= 0 || !clear(p.body, b)) continue;
      const width = blade ? 1.25 : w.gun === 'Shotgun' ? 0.9 : 0.44;
      const height = 1.24 + p.body.y - b.y + (blade ? 0 : (p.aim.slope ?? 0) * d);
      if (Math.abs(x * dir.z - z * dir.x) > width || height < 0 || height > 1.86) continue;
      if (height > 1.55 && !blade && Math.abs(x * dir.z - z * dir.x) > 0.23) continue;
      best = d;
      victim = q;
    }
    if (victim) {
      this.damage(
        victim,
        this.training && p.index > 0 && victim.index === 0 ? Math.ceil(g.damage * 0.35) : g.damage,
        p,
      );
      p.hit = t;
    }
  }
  bot(p: Fighter) {
    const target = this.alive()
      .filter((q) => q !== p && q.body.cover < 0)
      .sort((a, b) => distance(p.body, a.body) - distance(p.body, b.body))[0];
    const goal =
      distance(p.body, { x: 0, z: 0 }) > zone(this.tick).next
        ? { x: 0, z: 0 }
        : (target?.body ?? { x: 0, z: 0 });
    const d = distance(p.body, goal),
      x = goal.x - p.body.x,
      z = goal.z - p.body.z;
    p.keys = { ...idle, x: d > 5 ? x / d : 0, z: d > 5 ? z / d : 0 };
    p.last = this.tick;
    p.aim = {
      slope: 0,
      yaw: Math.atan2(-x, -z) + 0.08 * Math.sin(this.tick * 0.21 + p.index),
      fire: !!target && d < 16 && (this.tick + p.index * 4) % 25 === 0,
      zoom: false,
      tick: this.tick,
    };
  }
  advance() {
    if (this.flight) return this.descend();
    const t = ++this.tick,
      area = zone(t);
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
      if (!p.hp) {
        if (p.command === 'next') p.view++;
        p.command = null;
        continue;
      }
      if (p.absent && t >= p.absent) {
        this.damage(p, 200);
        continue;
      }
      if (this.training && p.index && t > hz * 10) this.bot(p);
      if (t - p.last > 10) {
        p.keys = { ...idle };
        p.aim.fire = false;
      }
      const b = p.body,
        k = p.keys;
      if (b.cover >= area.crowd) reveal(p, t);
      if (p.heat > 35) k.blend = false;
      const occupied = new Set(this.alive().map((q) => q.body.cover));
      step(b, k, t, this.seed, occupied, area.crowd);
      if (k.seq !== undefined) p.ack = k.seq;
      if (b.cover < 0 && (p.aim.fire || p.aim.zoom)) b.yaw = p.aim.yaw + Math.PI;
      p.heat = Math.max(0, Math.min(100, p.heat + (k.run && b.speed > 3 ? 1.2 : k.jump ? 18 : -0.75)));
      k.jump = k.blend = k.tag = false;
      if (b.speed > 0.1) p.heal = 0;
      if (p.heal && t >= p.heal) {
        p.meds--;
        p.hp = Math.min(100, p.hp + 50);
        p.heal = 0;
      }
      if (p.reload && t >= p.reload) {
        const w = p.bag[p.slot],
          add = Math.min(guns[w.gun].mag - w.mag, p.ammo);
        w.mag += add;
        p.ammo -= add;
        p.reload = 0;
      }
      if (t % 10 === 0 && b.speed > 2 && b.cover < 0) this.effect('trace', p, 60);
      if (t % hz === 0 && (Math.hypot(b.x, b.z) > area.r || t >= 165 * hz))
        this.damage(p, 6 + area.stage * 4);
      p.history.push({ ...b });
      if (p.history.length > 4) p.history.shift();
    }
    // Rotate the first acting seat each tick to avoid a fixed spawn advantage.
    for (let i = 0; i < this.players.length; i++) {
      const p = this.players[(i + t) % this.players.length];
      if (!p.hp) continue;
      if (p.command) this.use(p, p.command);
      p.command = null;
      if (p.aim.fire) this.fire(p);
    }
  }
  frame(owner: Fighter): Frame {
    const alive = this.alive(),
      t = this.tick;
    const visible = alive.filter((p) => p.body.cover < 0);
    const p = owner.hp ? owner : (visible[owner.view % visible.length] ?? owner);
    const smoke = this.effects.filter((e) => e.kind === 'smoke');
    const others = visible.filter(
      (q) => q !== p && !smoke.some((e) => distance(q.body, e) < 3 && distance(p.body, q.body) > 2),
    );
    const weapon = (q: Fighter) => (q.heat > 35 || q.aim.zoom || q.reload > 0 ? q.bag[q.slot].gun : null);
    const contacts: Point[] = [];
    for (const q of others) {
      if (
        (p.scan > t && q.heat > 10 && distance(q.body, p.body) < 14) ||
        this.effects.some(
          (e) => e.kind === 'sensor' && e.owner === p.index && q.body.speed > 1 && distance(q.body, e) < 5,
        )
      ) {
        contacts.push({ x: Math.round(q.body.x / 2) * 2, z: Math.round(q.body.z / 2) * 2 });
      }
    }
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
        grenades: p.grenades,
        tokens: p.tokens,
        bag: p.bag,
        slot: p.slot,
        gadget: tools[p.tool],
        charges: p.charges,
        cooldown: Math.max(0, p.cooldown - t),
        reloading: Math.max(0, p.reload - t),
        heat: Math.round(p.heat),
        report: p.messageUntil > t ? p.report : '',
        hit: p.hit,
        shot: p.shot,
        weapon: weapon(p),
        others: others.map((q) => ({ index: q.index, body: q.body, weapon: weapon(q) })),
        loot: this.loot,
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
interface Match {
  game: Battle;
  clients: Map<string, Socket>;
  finishing: boolean;
}
export function battleManager(store: MpStore) {
  const queue = new Map<string, Client>(),
    games = new Set<Match>(),
    byPlayer = new Map<string, Match>();
  let countdown = 0;
  function start(clients: Client[], training: boolean) {
    const people: Participant[] = clients.map((c) => ({
      id: c.id,
      landing: c.landing,
      look: { shirt: c.body.shirt, pants: c.body.pants, features: c.body.features },
    }));
    if (training)
      for (let i = 1; i < 6; i++)
        people.push({ id: 'training-' + i, look: { shirt: i % 2 ? 'blue' : 'coral', pants: 'ink' } });
    const match: Match = { game: new Battle(people, training), clients: new Map(), finishing: false };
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
  function join(c: Client, training: boolean) {
    if (training) return start([c], true);
    queue.set(c.id, c);
    if (queue.size === 2) countdown = 12 * hz;
    if (queue.size >= 12) {
      start([...queue.values()], false);
      countdown = 0;
    } else queueUpdate();
  }
  function player(id: string) {
    return byPlayer.get(id)?.game.players.find((p) => p.id === id);
  }
  function leave(id: string, disconnected: boolean) {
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
      m.game.damage(p, 200);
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
    const winner = g.alive()[0];
    let saved = false;
    if (!g.training)
      try {
        await store.finishDuel({
          id: randomUUID(),
          seed: 'battle-' + g.seed,
          at: Date.now(),
          winnerId: winner?.id ?? null,
          players: g.players.map((p) => ({ id: p.id, score: 100 * p.kills + p.tokens, findMs: [] })),
        });
        saved = true;
      } catch {
        console.error('[battle] Result persistence failed');
      }
    for (const p of g.players) {
      if (byPlayer.get(p.id) === m) byPlayer.delete(p.id);
      m.clients.get(p.id)?.emit('result', {
        title: winner === p ? 'Victory' : winner ? 'Defeat' : 'Draw',
        reason:
          (g.training ? 'Training · no ranked rewards. ' : '') +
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
      if (g.alive().length <= 1 || (g.training && !g.players[0].hp)) {
        void finish(m);
        continue;
      }
      for (const p of g.players) m.clients.get(p.id)?.volatile.emit('frame', g.frame(p));
    }
  }
  return { join, move, bind, tick, leave, has: (id: string) => queue.has(id) || byPlayer.has(id) };
}
