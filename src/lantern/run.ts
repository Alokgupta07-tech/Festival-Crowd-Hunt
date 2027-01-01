import { Scooter } from './ride';
import { walkable as free, onFoot, crossing } from './market';
import {
  hz,
  spawn,
  step,
  visitors,
  nearestGuest,
  distance,
  blendRange,
  type Body,
  type Input,
  type Look,
} from '../../shared/royale';
export type Point = { x: number; z: number };
export const courier: Look = {
  shirt: 'ink',
  pants: 'ink',
  features: { cut: 1, build: 2, hair: 0, tone: 2, face: 1 },
};
export const guardLook: Look = {
  shirt: 'coral',
  pants: 'ink',
  features: { cut: 1, build: 3, hair: 0, tone: 2, face: 1 },
};
export const north = { x: 0, z: -17.1 };
export function visible(a: Point, b: Point) {
  const samples = Math.ceil(distance(a, b) * 5);
  for (let i = 1; i < samples; i++) {
    const t = i / samples;
    if (!free(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, 0.03)) return false;
  }
  return true;
}
export const arc = 0.64;
export function inSight(g: Body, p: Body, range: number) {
  const d = distance(p, g);
  return (
    p.cover < 0 &&
    d < range &&
    (d < 1.25 || Math.cos(g.yaw - Math.atan2(p.x - g.x, p.z - g.z)) > Math.cos(arc)) &&
    visible(g, p)
  );
}
export type Outcome = 'playing' | 'escaped' | 'captured' | 'late';
export class LanternRun {
  tick = 0;
  seed: number;
  hero = Object.assign(spawn(0, courier), { z: 14.6 });
  guards: Body[] = [];
  targets: Point[];
  seals = 0;
  suspicion = 0;
  seen = false;
  outcome: Outcome = 'playing';
  private tracks: { until: number; goal: Point }[] = [];
  pulse = 0;
  seconds: number;
  scooter = new Scooter();
  lamps = [-1, 1].flatMap((s) => [9, -9].map((z) => ({ x: s * 6.88, z, broken: -1 })));
  get rain() {
    return 0.15 + 0.85 * (0.5 - 0.5 * Math.cos((this.tick / hz) * 0.36));
  }
  lampLock(yaw: number) {
    const p = this.hero;
    return this.lamps.find(
      (l) =>
        l.broken < 0 &&
        distance(l, p) < 17 &&
        Math.cos(Math.atan2(l.x - p.x, l.z - p.z) - yaw) > 0.989 &&
        visible(p, l),
    );
  }
  magazine = 4;
  spare = 8;
  reloadAt = 0;
  fireAt = 0;
  stunned = [0, 0, 0, 0];
  aiming = false;
  shot?: { tick: number; from: Point; to: Point; target: number };
  get recoil() {
    return this.shot ? Math.max(0, 1 - (this.tick - this.shot.tick) / 6) ** 2 : 0;
  }
  lock(yaw: number) {
    const p = this.shoulder(yaw);
    let best = -1,
      limit = 1e6;
    this.guards.forEach((g, i) => {
      const d = distance(p, g),
        err = Math.abs(
          Math.atan2(
            Math.sin(Math.atan2(g.x - p.x, g.z - p.z) - yaw),
            Math.cos(Math.atan2(g.x - p.x, g.z - p.z) - yaw),
          ),
        );
      const cost = d * 0.017 + err;
      if (
        this.tick >= this.stunned[i] &&
        d < 17 &&
        err < 0.17 + 0.5 / (1 + d) &&
        cost < limit &&
        visible(p, g)
      ) {
        limit = cost;
        best = i;
      }
    });
    return best;
  }
  reload() {
    if (this.hero.cover < 0 && !this.reloadAt && this.magazine < 4 && this.spare)
      this.reloadAt = this.tick + 26;
  }
  fire(yaw: number) {
    const p = this.hero;
    if (p.cover >= 0 || this.tick < this.fireAt || this.reloadAt || this.outcome !== 'playing') return;
    const target = this.lock(yaw);
    const g = target >= 0 ? this.guards[target] : undefined;
    const melee = g && distance(p, g) < 1.85;
    if (!melee && !this.magazine) {
      this.reload();
      return;
    }
    this.fireAt = this.tick + (melee ? 14 : 8);
    p.yaw = yaw;
    p.motion = melee ? 'melee' : 'fire';
    p.motionAt = p.firedAt = this.tick;
    if (!melee) this.magazine--;
    let to = { x: p.x, z: p.z };
    for (let d = 0.2; d < 17; d += 0.2) {
      const x = p.x + d * Math.sin(yaw),
        z = p.z + d * Math.cos(yaw);
      if (!free(x, z, 0.06)) break;
      to = { x, z };
    }
    const lamp = !g && this.lampLock(yaw);
    if (lamp) {
      lamp.broken = this.tick;
      to = { x: lamp.x, z: lamp.z };
      this.guards.forEach((guard, i) => {
        if (distance(guard, lamp) < 13) {
          this.tracks[i] = { until: this.tick + 4 * hz, goal: to };
          guard.yaw = Math.atan2(to.x - guard.x, to.z - guard.z);
        }
      });
    }
    if (g) {
      to = { x: g.x, z: g.z };
      this.stunned[target] = this.tick + (melee ? 92 : 64);
      g.hitAt = this.tick;
      g.speed = 0;
      this.tracks[target].until = 0;
      this.suspicion = Math.max(0, this.suspicion - 22);
    }
    const muzzle=this.shoulder(yaw);
    this.shot = { from: { x: muzzle.x, z: muzzle.z }, to, target, tick: this.tick };
    if (!this.magazine) this.reload();
  }
  private phase: number;
  private crossing?: {from:number;to:number;dir:number};
  // A lean moves the firing origin only if the path beside the shoulder clears.
  shoulder(yaw:number){
    const p=this.hero;
    const x=p.x-Math.cos(yaw)*p.lean*.29, z=p.z+Math.sin(yaw)*p.lean*.29;
    return onFoot(x,z,.1)?{x,z}:p;
  }
  get vaultReady(){
    const p=this.hero;
    return !this.scooter.mounted && !this.crossing && p.cover<0 && !p.y && p.stance==='stand'
      && !!crossing(p.x,p.z,Math.cos(p.yaw));
  }
  constructor(
    public hard = false,
    seed = Math.floor(Math.random() * 10000),
  ) {
    this.seed = seed;
    this.phase = seed % 17;
    this.seconds = hard ? 80 : 120;
    const side = seed % 2 ? 1 : -1;
    this.targets = [{ x: 0, z: 8 }, { x: 5.2 * side, z: 1.5 }, { x: -5.3 * side, z: -8 }, north];
    for (let i = 0; i < (hard ? 4 : 3); i++) this.guards.push(spawn(1, guardLook));
    this.tracks = this.guards.map(() => ({ until: 0, goal: { x: 0, z: 0 } }));
    this.patrol();
  }
  get time() {
    return Math.max(0, this.seconds - this.tick / hz);
  }
  get range() {
    return (this.hard ? 8 : 6.8) * (this.hero.stance === 'prone' ? .41 : this.hero.stance === 'crouch' ? 0.64 : 1);
  }
  get target() {
    return this.targets[this.seals];
  }
  get near() {
    return nearestGuest(this.hero, this.tick, this.seed);
  }
  get ready() {
    return (
      this.hero.ready <= this.tick && this.hero.cover < 0 && !this.hero.y && this.near.metres < blendRange
    );
  }
  get escaped() {
    return this.outcome === 'escaped';
  }
  get score() {
    return this.escaped
      ? Math.round(1000 + 10 * this.time + Math.min(200, this.hero.score / 2) - this.suspicion * 2)
      : 0;
  }
  private patrol() {
    this.guards.forEach((g, i) => {
      if (this.tick < this.stunned[i]) return;
      const a = (this.tick / hz) * (0.41 + 0.045 * i) * (this.hard ? 1.22 : 1) + i * 2.1 + this.phase;
      const sign = i % 2 ? 1 : -1;
      const z = [5, -3, -12, 0][i],
        rx = i === 3 ? 2.2 : 5.9,
        rz = i === 3 ? 12 : 2.65;
      // Look for the last place the courier was seen. Disguise breaks the track.
      // Keep the search in the central aisle, away from the stall collisions.
      const track = this.tracks[i];
      if (this.tick > 0 && inSight(g, this.hero, this.range)) {
        track.until = this.tick + Math.round(hz * 1.7);
        track.goal = { x: Math.min(6.85, Math.max(-6.85, this.hero.x)), z: this.hero.z };
      }
      const search = this.tick < track.until;
      const dest = search ? track.goal : { x: rx * Math.sin(a), z: z + rz * Math.cos(a) * sign };
      if (!this.tick) {
        Object.assign(g, dest);
        g.yaw = g.moveYaw = Math.atan2(rx * Math.cos(a), -sign * rz * Math.sin(a));
        return;
      }
      const dx = dest.x - g.x,
        dz = dest.z - g.z,
        d = Math.hypot(dx, dz);
      const rate = search ? (this.hard ? 4.15 : 3.35) : i === 3 ? 8 : 3.75;
      const move = Math.min(Math.max(0, d - (search ? 0.64 : 0)), rate / hz);
      g.speed = move * hz;
      if (d > 0.01) {
        const yaw = Math.atan2(dx, dz),
          turn = yaw - g.yaw;
        g.moveYaw = yaw;
        g.yaw += Math.max(-0.16, Math.min(0.16, Math.atan2(Math.sin(turn), Math.cos(turn))));
        g.x += (move * dx) / d;
        g.z += (move * dz) / d;
      }
    });
  }
  advance(
    input: Input,
    action: {
      mount?: boolean;
      steer?: number;
      throttle?: number;
      fire?: boolean;
      reload?: boolean;
      aim?: boolean;
      yaw?: number;
    } = {},
  ) {
    if (this.outcome !== 'playing') return;
    const p = this.hero;
    this.tick++;
    this.patrol();
    if (this.reloadAt && this.tick >= this.reloadAt) {
      const n = Math.min(4 - this.magazine, this.spare);
      this.spare -= n;
      this.magazine += n;
      this.reloadAt = 0;
    }
    // Manual disguise only. Preserve the city gait and fixed timestep in the small plaza.
    p.still = 0;
    const x = p.x,
      z = p.z;
    if (action.mount && !this.crossing) this.scooter.toggle(p);
    const stance=input.stance??'stand';
    if(!this.scooter.mounted && !p.y && !this.crossing && p.cover<0 && stance==='stand' && input.jump){
      this.crossing=crossing(p.x,p.z,input.z);
      if(this.crossing){
        p.motion='vault';p.motionAt=this.tick;p.vault=11;
        p.slide=p.buffer=p.grace=0;
      }
    }
    if (this.scooter.mounted) {
      this.aiming = false;
      this.scooter.drive(p, action.throttle ?? 0, action.steer ?? 0, this.rain, this.tick);
      if (this.scooter.impact === this.tick) this.suspicion += 9;
    } else if(this.crossing){
      const path=this.crossing;
      const t=1-(--p.vault)/11;
      p.z=path.from+(path.to-path.from)*(t*t*(3-2*t));
      p.y=p.vault?Math.sin(t*Math.PI)*1.03:0;
      p.vy=p.vx=p.vz=p.lean=0;
      p.speed=Math.abs(z-p.z)*hz;
      p.yaw=p.moveYaw=path.dir===1?0:Math.PI;
      this.aiming=false;
      if(!p.vault)this.crossing=undefined;
    } else {
      const lean=!p.y && stance!=='prone' && !p.slide ? input.lean??0 : 0;
      const precision=!!action.aim || !!lean;
      const slow=precision && stance==='stand'?.66:1;
      if(stance==='prone'||input.jump)p.slide=0;
      step(
        p,
        { ...input, tag:false, stance, lean, run:input.run&&!precision, x:input.x*slow,z:input.z*slow },
        this.tick,
        this.seed,
        -1,
        visitors,
        true,
        onFoot,
      );
      if (!free(p.x, z)) {
        p.x = x;
        p.vx = 0;
      }
      if (!free(p.x, p.z)) {
        p.z = z;
        p.vz = 0;
      }
      if (p.cover < 0) p.speed = Math.hypot(p.x - x, p.z - z) * hz;
      this.aiming = !!action.aim && p.cover < 0;
      const yaw = action.yaw ?? p.yaw;
      if ((this.aiming||p.lean) && p.cover<0) p.yaw=yaw;
      if (p.cover>=0 || (p.lean && this.shoulder(p.yaw)===p))p.lean=0;
      if (action.reload) this.reload();
      if (action.fire) this.fire(yaw);
    }
    this.seen = this.guards.some((g, i) => this.tick >= this.stunned[i] && inSight(g, p, this.range));
    const change = this.seen ? (this.hard ? 46 : 32) * (p.speed > 5 ? 1.42 : 1) : p.cover >= 0 ? -68 : -13;
    this.suspicion = Math.max(0, Math.min(100, this.suspicion + change / hz));
    if (this.suspicion >= 100) {
      this.outcome = 'captured';
      return;
    }
    if (!this.time) {
      this.outcome = 'late';
      return;
    }
    if (distance(p, this.target) < 1.38 && p.y < 0.4 && p.cover < 0) {
      if (this.seals < 3) {
        this.seals++;
        this.pulse = this.tick;
        if (!this.scooter.mounted) p.motion = 'pickup';
        p.motionAt = this.tick;
      } else if (p.score >= hz * 2) this.outcome = 'escaped';
    }
  }
}
