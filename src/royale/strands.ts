import * as T from 'three';

const segments = 7;
const up = new T.Vector3(0, 1, 0);

// Verlet particles in head space. Every strand has a pinned root, a rest
// curve, a velocity history and an independent length per segment.
export class Strands {
  readonly lines: T.LineSegments;
  readonly rest: T.Vector3[] = [];
  readonly points: T.Vector3[] = [];
  private previous: T.Vector3[] = [];
  private lengths: number[] = [];
  private stiffness: number[] = [];
  private buffer: T.BufferAttribute;
  private style = -1;
  private age = 0;
  constructor(readonly count = 192) {
    const geo = new T.BufferGeometry();
    this.buffer = new T.BufferAttribute(new Float32Array(count * segments * 6), 3).setUsage(
      T.DynamicDrawUsage,
    );
    geo.setAttribute('position', this.buffer);
    this.lines = new T.LineSegments(
      geo,
      new T.LineBasicMaterial({ transparent: true, opacity: 0.49, depthWrite: false }),
    );
    this.lines.frustumCulled = false;
  }
  groom(style: number) {
    if (this.style === style) return;
    this.style = style;
    (this.lines.material as T.LineBasicMaterial).color.setHex(
      [0x44291d, 0x8d462c, 0x372432, 0x9f642d][style],
    );
    let seed = 519;
    const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < this.count; i++) {
      const azimuth = (random() - 0.5) * Math.PI * 2;
      const side = i % 2 ? 1 : -1;
      const phi = style === 3 ? side * (1.15 + random() * 1.85) : azimuth;
      const start = 0.18 + random() * 0.92;
      const span = 0.36 + random() * 0.66;
      const curl = random() * 6.28;
      const length = 0.15 + random() * 0.105;
      this.stiffness[i] = 0.8 + random() * 0.4;
      for (let j = 0; j <= segments; j++) {
        const k = i * (segments + 1) + j,
          t = j / segments;
        const theta = start + t * Math.min(span, 1.48 + 0.72 * (1 - Math.cos(phi)) - start);
        const a = phi + t * (style === 0 ? 0.7 : 0.12);
        const r = 1.005 + 0.06 * Math.sin(Math.PI * t);
        const p = new T.Vector3(
          0.104 * r * Math.sin(theta) * Math.sin(a),
          0.229 + 0.086 * r * Math.cos(theta),
          -0.016 + 0.127 * r * Math.sin(theta) * Math.cos(a),
        );
        if (style === 3) {
          p.set(
            0.112 * Math.sin(phi) * (1 + 0.1 * t),
            0.219 - length * t,
            0.127 * Math.cos(phi) - 0.021 - 0.018 * t,
          );
        } else if (style === 2) {
          p.multiplyScalar(1.09);
          p.x += 0.012 * Math.sin(curl + 9 * t);
          p.y += 0.014 * Math.cos(curl + 9 * t);
        } else if (style === 1 && i % 3 === 0) {
          p.set(
            0.068 * Math.sin(a + 2 * t),
            0.313 + 0.06 * Math.cos(a + 2 * t),
            -0.086 + 0.031 * Math.sin(curl + t),
          );
        }
        this.rest[k] = p;
        this.points[k] = p.clone();
        this.previous[k] = p.clone();
        this.lengths[k] = j ? p.distanceTo(this.rest[k - 1]) : 0;
      }
    }
  }
  update(dt: number, turn: number, speed: number, vertical: number, reset: boolean) {
    if (reset) {
      this.points.forEach((p, i) => {
        p.copy(this.rest[i]);
        this.previous[i].copy(p);
      });
    }
    const steps = Math.max(1, Math.ceil(dt * 90)),
      h = dt / steps;
    const delta = new T.Vector3(),
      offset = new T.Vector3();
    for (let step = 0; step < steps; step++) {
      this.age += h;
      for (let i = 0; i < this.count; i++) {
        const root = i * (segments + 1);
        const force = T.MathUtils.clamp(turn, -10, 10) * 0.6 + Math.sin(this.age * 3 + i) * 0.52;
        for (let j = 1; j <= segments; j++) {
          const k = root + j,
            p = this.points[k],
            v = this.previous[k];
          delta.subVectors(p, v).multiplyScalar(Math.exp(-8 * h));
          v.copy(p);
          const flex = j / segments;
          offset.subVectors(this.rest[k], p).multiplyScalar((480 - 330 * flex) * this.stiffness[i]);
          offset.x += force * flex;
          offset.y -= flex * (1.2 + T.MathUtils.clamp(vertical, -5, 5) * 0.8);
          offset.z -= speed * flex;
          p.add(delta).addScaledVector(offset, h * h);
        }
        for (let j = 1; j <= segments; j++) {
          const k = root + j,
            p = this.points[k],
            parent = this.points[k - 1];
          // Keep loose tips outside the head, then project onto the length constraint.
          offset.set(p.x / 0.092, (p.y - 0.161) / 0.141, (p.z + 0.012) / 0.105);
          if (offset.lengthSq() < 1 && offset.lengthSq() > 0.0001) {
            offset.normalize();
            p.set(offset.x * 0.092, 0.161 + offset.y * 0.141, offset.z * 0.105 - 0.012);
          }
          delta.subVectors(p, parent);
          if (delta.lengthSq() < 1e-12) delta.copy(up);
          p.copy(parent).addScaledVector(delta.normalize(), this.lengths[k]);
        }
      }
    }
    for (let i = 0; i < this.count; i++)
      for (let j = 0; j < segments; j++) {
        const k = i * (segments + 1) + j;
        const index = 2 * (i * segments + j);
        this.points[k].toArray(this.buffer.array, index * 3);
        this.points[k + 1].toArray(this.buffer.array, (index + 1) * 3);
      }
    this.buffer.needsUpdate = true;
  }
}
