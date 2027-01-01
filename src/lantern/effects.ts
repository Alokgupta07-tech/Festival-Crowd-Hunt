import { lanterns } from './monsoon';
import { beamLength, chests } from './market';
import * as T from 'three';
import { distance, hz } from '../../shared/royale';
import { arc, type LanternRun } from './run';

export function signals(scene: T.Scene, camera: T.Camera) {
  const root = new T.Group();
  scene.add(root);
  root.visible = false;
  const lamps = lanterns(root);
  const token = new T.Group();
  const metal = new T.MeshStandardMaterial({
    color: 0xffc971,
    emissive: 0xf18f21,
    emissiveIntensity: 1.2,
    metalness: 0.55,
    roughness: 0.25,
  });
  for (const r of [0.244, 0.29]) {
    const edge = new T.Mesh(new T.TorusGeometry(r, 0.012, 7, 32), metal);
    token.add(edge);
  }
  for (let j = 0; j < 8; j++) {
    const leaf = new T.Mesh(new T.OctahedronGeometry(0.11), metal);
    const a = (j * Math.PI) / 4;
    leaf.scale.set(0.38, 1, 0.38);
    leaf.rotation.z = -a;
    leaf.position.set(Math.sin(a) * 0.125, Math.cos(a) * 0.125, 0);
    token.add(leaf);
  }
  const halo = new T.Mesh(
    new T.RingGeometry(0.85, 0.89, 45),
    new T.MeshBasicMaterial({ color: 0xffce66, transparent: true, opacity: 0.93, side: T.DoubleSide }),
  );
  halo.rotation.x = -Math.PI / 2;
  const glow = new T.PointLight(0xffa238, 4, 3.8);
  root.add(token, halo, glow);
  const beams = Array.from({ length: 4 }, () => {
    const geo = new T.BufferGeometry(),
      data = new T.BufferAttribute(new Float32Array(35 * 3), 3);
    geo.setAttribute('position', data);
    geo.setIndex(Array.from({ length: 33 }, (_, i) => [0, i + 1, i + 2]).flat());
    const m = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({
        color: 0xff5030,
        transparent: true,
        opacity: 0.23,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    );
    m.frustumCulled = false;
    root.add(m);
    const pin = new T.Mesh(new T.OctahedronGeometry(0.108), new T.MeshBasicMaterial({ color: 0xff5837 }));
    root.add(pin);
    return { m, pin, data };
  });
  const trail = new T.Line(
    new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]),
    new T.LineBasicMaterial({ color: 0xb1fff2, transparent: true }),
  );
  trail.frustumCulled = false;
  const burst = new T.Mesh(
    new T.IcosahedronGeometry(0.19, 1),
    new T.MeshBasicMaterial({ wireframe: true, color: 0x63ffdb, transparent: true }),
  );
  root.add(trail, burst);
  const marker = document.querySelector<HTMLElement>('#marker')!;
  const map = document.querySelector<HTMLCanvasElement>('#map')!;
  const ctx = map.getContext('2d')!;
  const spot = new T.Vector3();
  return (r: LanternRun | undefined, yaw = 0) => {
    root.visible = !!r;
    if (!r) return;
    lamps(r);
    const shot = r.shot;
    burst.visible = trail.visible = !!shot && r.tick - shot.tick < 6;
    if (shot && trail.visible) {
      const age = (r.tick - shot.tick) / 6;
      const pos = trail.geometry.attributes.position;
      pos.setXYZ(0, shot.from.x, r.hero.stance==='prone'?.36:r.hero.stance==='crouch'?.87:1.19, shot.from.z);
      pos.setXYZ(1, shot.to.x, 1.22, shot.to.z);
      pos.needsUpdate = true;
      trail.material.opacity = 1 - age;
      burst.material.opacity = 1 - age;
      burst.position.set(shot.to.x, 1.22, shot.to.z);
      burst.scale.setScalar(0.35 + 2.4 * age);
    }
    let goal = r.target;
    const p = r.hero,
      d = distance(p, goal),
      t = r.tick / hz;
    const locked = r.seals === 3 && p.score < 2 * hz;
    const x = goal.x,
      z = goal.z;
    token.position.set(x, 1.1 + 0.08 * Math.sin(3 * t), z);
    token.rotation.y = t * 1.75;
    halo.position.set(x, 0.033, z);
    glow.position.copy(token.position);
    glow.intensity = 3 + 0.7 * Math.sin(t * 3);
    const color = locked ? 0x69f5d5 : 0xffb53b;
    metal.emissive.setHex(color);
    halo.material.color.setHex(color);
    camera.updateMatrixWorld();
    spot.set(x, 1.62, z).project(camera);
    const behind = spot.z > 1 || spot.z < -1;
    const dx = (x - p.x) * Math.cos(yaw) - (z - p.z) * Math.sin(yaw);
    const out = behind || Math.abs(spot.x) > 0.84;
    marker.style.left = (out ? (dx > 0 ? 92 : 8) : 50 + 50 * spot.x) + '%';
    marker.style.top = (out ? 53 : T.MathUtils.clamp(50 - 50 * spot.y, 32, 80)) + '%';
    marker.querySelector('b')!.textContent = out ? (dx > 0 ? '›' : '‹') : '◇';
    marker.querySelector('span')!.textContent = Math.ceil(d) + ' m';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#091521';
    ctx.fillRect(0, 0, 290, 360);
    ctx.setTransform(8.8, 0, 0, 8.8, 145, 180);
    ctx.fillStyle = '#243640';
    ctx.fillRect(-13, -19, 26, 38);
    ctx.fillStyle = '#0b1822';
    for (let i = -15; i <= 15; i += 6)
      for (const s of [-9, 9]) {
        ctx.fillRect(s - 1.65, i - 2, 3.3, 4);
        if (i === -3) {
          ctx.fillStyle = '#5f958a';
          ctx.fillRect(s - 1.26, i - 1.35, 2.52, 2.7);
          ctx.fillStyle = '#0b1822';
        }
      }
    ctx.fillStyle='#bd9054';
    for(const z of chests)ctx.fillRect(-.91,z-.255,1.82,.51);
    function circle(x: number, z: number, r: number, c: string) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, z, r, 0, Math.PI * 2);
      ctx.fill();
    }
    beams.forEach(({ m, pin, data }, i) => {
      const g = r.guards[i];
      m.visible = pin.visible = !!g;
      if (!g) return;
      if (r.tick < r.stunned[i]) {
        m.visible = pin.visible = false;
        circle(g.x, g.z, 0.6, '#6dffe4');
        return;
      }
      pin.position.set(g.x, 2.035, g.z);
      data.setXYZ(0, g.x, 0.026, g.z);
      ctx.beginPath();
      ctx.moveTo(g.x, g.z);
      for (let n = 0; n < 34; n++) {
        const theta = g.yaw + arc * ((2 * n) / 33 - 1),
          dx = Math.sin(theta),
          dz = Math.cos(theta);
        const l=beamLength(g.x,g.z,dx,dz,r.range);
        const ex = g.x + l * dx,
          ez = g.z + l * dz;
        data.setXYZ(n + 1, ex, 0.026, ez);
        ctx.lineTo(ex, ez);
      }
      ctx.fillStyle = '#ff563756';
      ctx.fill();
      data.needsUpdate = true;
      circle(g.x, g.z, 0.55, '#ff624a');
    });
    for (const l of r.lamps) if (l.broken < 0) circle(l.x, l.z, 0.43, '#ff8b44');
    if (!r.scooter.mounted) circle(r.scooter.x, r.scooter.z, 0.73, '#b3f7ff');
    circle(x, z, 0.96, '#ffc566');
    ctx.translate(p.x, p.z);
    ctx.rotate(-yaw);
    ctx.beginPath();
    ctx.moveTo(0, -1.45);
    ctx.lineTo(-0.87, 0.84);
    ctx.lineTo(0.87, 0.84);
    ctx.closePath();
    ctx.fillStyle = '#96ffe1';
    ctx.fill();
  };
}

// Short, synthesized non-musical contact and warning cues.
export function foley() {
  let ctx: AudioContext | undefined;
  let noise: AudioBuffer | undefined;
  let enabled = true;
  return {
    set(v: boolean) {
      enabled = v;
    },
    unlock() {
      if (!window.AudioContext || !enabled) return;
      ctx ??= new AudioContext();
      void ctx.resume().catch(() => {});
      if (!noise) {
        noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.4), ctx.sampleRate);
        const a = noise.getChannelData(0);
        for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
      }
    },
    environment(r: LanternRun, yaw: number) {
      if (!enabled || !ctx || !noise || ctx.state !== 'running') return;
      const c = ctx,
        t = c.currentTime;
      if (r.tick % 5 === 0) this.hit(3100, 0.39, 0.037 * r.rain, Math.sin(r.tick * 0.035));
      if (r.scooter.mounted && r.tick % 3 === 0)
        this.hit(107 + 18 * Math.abs(r.scooter.speed), 0.22, 0.032, 0, true);
      if (r.scooter.impact === r.tick) this.hit(140, 0.42, 0.44);
      const at = (x: number, z: number, level: number, cut: number) => {
        const dx = x - r.hero.x,
          dz = z - r.hero.z,
          dist = Math.hypot(dx, dz);
        if (dist > 14) return;
        const pos = c.createPanner(),
          gain = c.createGain(),
          filter = c.createBiquadFilter(),
          src = c.createBufferSource();
        pos.panningModel = 'HRTF';
        pos.distanceModel = 'inverse';
        pos.refDistance = 1.8;
        pos.positionX.value = dx * Math.cos(yaw) - dz * Math.sin(yaw);
        pos.positionZ.value = dx * Math.sin(yaw) + dz * Math.cos(yaw);
        filter.frequency.value = cut;
        src.buffer = noise!;
        src.connect(filter).connect(gain).connect(pos).connect(c.destination);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(level, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
        src.start(t);
        src.stop(t + 0.21);
        src.onended = () => {
          pos.disconnect();
          gain.disconnect();
          filter.disconnect();
        };
      };
      for (const [i, g] of r.guards.entries())
        if (g.speed > 0.4 && r.tick >= r.stunned[i] && (r.tick + i * 3) % 8 === 0) at(g.x, g.z, 0.22, 420);
      if (r.shot?.tick === r.tick) at(r.shot.to.x, r.shot.to.z, 0.44, 3500);
      for (const lamp of r.lamps) if (lamp.broken === r.tick) at(lamp.x, lamp.z, 0.54, 7600);
    },
    hit(hz: number, seconds: number, level: number, pan = 0, ring = false) {
      if (!enabled || !ctx || !noise || ctx.state !== 'running') return;
      const c = ctx,
        t = c.currentTime,
        env = c.createGain(),
        stereo = c.createStereoPanner();
      stereo.pan.value = T.MathUtils.clamp(pan, -1, 1);
      env.connect(stereo).connect(c.destination);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(level, t + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      if (ring) {
        const o = c.createOscillator();
        o.frequency.value = hz;
        o.type = 'triangle';
        o.connect(env);
        o.start(t);
        o.stop(t + seconds);
      } else {
        const src = c.createBufferSource(),
          lp = c.createBiquadFilter();
        src.buffer = noise;
        lp.frequency.value = hz;
        src.connect(lp).connect(env);
        src.start(t);
        src.stop(t + seconds);
      }
    },
  };
}
