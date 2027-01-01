import {onFoot as free} from './market';
import * as T from 'three';
import { hz, type Body } from '../../shared/royale';
export class Scooter {
  x = 1.55;
  z = 14.2;
  heading = Math.PI;
  speed = 0;
  turn = 0;
  spin = 0;
  mounted = false;
  impact = -100;
  toggle(p: Body) {
    if (this.mounted) {
      for (const side of [1, -1]) {
        const x = this.x + side * 0.74 * Math.cos(this.heading),
          z = this.z - side * 0.74 * Math.sin(this.heading);
        if (!free(x, z)) continue;
        Object.assign(p, { x, z, speed: 0, vx: 0, vz: 0, lean: 0, y: 0, motion: '' });
        this.speed = this.turn = 0;
        this.mounted = false;
        return;
      }
    } else if (p.cover < 0 && !p.y && Math.hypot(p.x - this.x, p.z - this.z) < 2) {
      this.mounted = true;
      Object.assign(p, { slide: 0, buffer: 0, vy: 0, stance: 'stand', motion: 'ride' });
    }
  }
  drive(p: Body, throttle: number, steer: number, wet: number, tick: number) {
    const clamp = T.MathUtils.clamp;
    const brake = throttle * this.speed < 0;
    const acceleration = brake ? 15 : throttle ? 8.9 : 4.6;
    this.speed += clamp(
      (throttle >= 0 ? 9 : 3.2) * throttle - this.speed,
      -acceleration / hz,
      acceleration / hz,
    );
    this.turn = T.MathUtils.damp(this.turn, -steer * 2.25 * (1 - 0.16 * wet), 8, 1 / hz);
    this.heading += (this.turn / hz) * (this.speed < 0 ? -1 : 1);
    const dx = Math.sin(this.heading),
      dz = Math.cos(this.heading);
    const nextX = this.x + (this.speed * dx) / hz,
      nextZ = this.z + (this.speed * dz) / hz;
    if ([-0.46, 0, 0.46].every((k) => free(nextX + k * dx, nextZ + k * dz, 0.36))) {
      this.x = nextX;
      this.z = nextZ;
      this.spin += this.speed / hz / 0.165;
    } else {
      if (Math.abs(this.speed) > 1.8) this.impact = tick;
      this.speed = 0;
    }
    Object.assign(p, {
      x: this.x,
      z: this.z,
      y: 0,
      vx: dx * this.speed,
      vz: dz * this.speed,
      yaw: this.heading,
      moveYaw: this.heading,
      speed: Math.abs(this.speed),
      lean: -this.turn * 0.21,
      stance: 'stand',
    });
  }
}
export function renderScooter(scene: T.Scene,camera:T.Camera) {
  const rig = new T.Group();
  scene.add(rig);
  const metal = new T.MeshStandardMaterial({ color: 0x243540, roughness: 0.43, metalness: 0.6 }),
    rubber = new T.MeshStandardMaterial({ color: 0x12121a }),
    light = new T.MeshBasicMaterial({ color: 0x6bffe2 }),
    red = new T.MeshBasicMaterial({ color: 0xff522a });
  function part(geo: T.BufferGeometry, x: number, y: number, z: number, mat: T.Material) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    rig.add(m);
    m.castShadow = true;
    return m;
  }
  part(new T.BoxGeometry(0.365, 0.088, 1.08), 0, 0.156, 0, metal);
  part(new T.BoxGeometry(0.374, 0.021, 0.94), 0, 0.147, 0, light);
  part(new T.CylinderGeometry(0.034, 0.061, 1.08, 12), 0, 0.705, 0.493, metal).rotation.x = -0.13;
  part(new T.BoxGeometry(0.63, 0.055, 0.073), 0, 1.227, 0.412, rubber);
  part(new T.BoxGeometry(0.22, 0.104, 0.1), 0, 1.225, 0.49, metal);
  part(new T.BoxGeometry(0.185, 0.06, 0.042), 0, 1.23, 0.55, light);
  part(new T.BoxGeometry(0.19, 0.05, 0.082), 0, 0.336, -0.563, red);
  const spokes: T.Mesh[] = [];
  for (const s of [-1, 1]) {
    part(new T.TorusGeometry(0.132, 0.037, 10, 24), 0, 0.168, s * 0.565, rubber).rotation.y = Math.PI / 2;
    part(new T.CylinderGeometry(0.089, 0.089, 0.08, 20), 0, 0.168, s * 0.565, metal).rotation.z = Math.PI / 2;
    spokes.push(part(new T.BoxGeometry(0.088, 0.029, 0.241), 0, 0.168, s * 0.565, light));
    part(new T.BoxGeometry(0.036, 0.255, 0.047), s * 0.062, 0.249, 0.563, metal);
  }
  return (v?: Scooter,rider?:Body,spin?:number) => {
    rig.visible = !!v;
    if (!v) return;
    if(!v.mounted&&Math.hypot(v.x-camera.position.x,v.z-camera.position.z)<1.65)rig.visible=false;
    rig.position.set(rider?.x??v.x, 0, rider?.z??v.z);
    rig.rotation.set(0, rider?.yaw??v.heading, -v.turn * 0.035, 'YXZ');
    for (const s of spokes) s.rotation.x = spin??v.spin;
  };
}
