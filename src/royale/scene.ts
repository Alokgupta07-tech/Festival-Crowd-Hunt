import { fitMask } from './mask';
import { playerMotion, turnTowards } from './motion';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createRng } from '../core/rng';
import { free, stalls, visitor, visitors, hz, type Frame, type Look } from '../../shared/royale';
import model from './human.glb?url';
import sky from './dusk.hdr?url';
import cobbles from './paving.jpg';

const textile = {
  coral: 0xab2634,
  blue: 0x265179,
  sage: 0x286457,
  ink: 0x27212c,
  ivory: 0xf6d6a8,
  butter: 0xcb8121,
};
function radial(glow: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!,
    g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, glow ? '#fff9cc' : '#120a14cc');
  g.addColorStop(0.22, glow ? '#ff8b3450' : '#14091877');
  g.addColorStop(1, glow ? '#ff662200' : '#00000000');
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(canvas);
}

function plaza(scene: T.Scene) {
  const rng = createRng('gala');
  const batches = new Map<T.BufferGeometry, { matrix: T.Matrix4; color: T.Color }[]>();
  const cube = new T.BoxGeometry(),
    ball = new T.SphereGeometry(0.5, 10, 8),
    roof = new T.ConeGeometry(0.71, 1, 4).rotateY(Math.PI / 4);
  const lamp = new T.SphereGeometry(0.5, 10, 8);
  function piece(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    geo: T.BufferGeometry = cube,
    angle = 0,
  ) {
    const obj = new T.Object3D();
    obj.position.set(x, y, z);
    obj.scale.set(w, h, d);
    obj.rotation.z = angle;
    obj.updateMatrix();
    if (!batches.has(geo)) batches.set(geo, []);
    batches.get(geo)!.push({ matrix: obj.matrix, color: new T.Color(color) });
  }
  const gold = 0xc78b46,
    dark = 0x35222a,
    stone = 0xd4ae83;
  for (const side of [-1, 1]) {
    for (let k = -3; k <= 3; k++) {
      const x = side * 16,
        z = k * 6,
        h = rng.int(8, 14);
      piece(x, h / 2, z, 5, h, 5.96, rng.pick([0xa26952, 0xa58772, 0x814c42, 0xab805e]));
      piece(x, h + 0.12, z, 5.8, 0.38, 6, dark);
      piece(x, h + 1.2, z, 6, 2.2, 6, 0x73362c, roof);
      for (let y = 1.8; y < h - 1; y += 3) {
        piece(side * 13.4, y - 1.38, z, 0.42, 0.18, 6, stone);
        for (const dz of [-1.8, 0, 1.8]) {
          piece(side * 13.43, y, z + dz, 0.18, 2, 1.18, dark);
          piece(side * 13.31, y, z + dz, 0.09, 1.8, 1, rng.chance(0.66) ? 0xffb862 : 0x233044);
          for (const off of [-0.62, 0.62, 0]) piece(side * 13.22, y, z + dz + off, 0.15, 2, 0.07, dark);
          piece(side * 13.2, y + 0.27, z + dz, 0.15, 0.07, 1.2, dark);
          piece(side * 13.15, y - 1, z + dz, 0.7, 0.2, 1.6, stone);
        }
      }
    }
    for (let i = -6; i <= 6; i++) {
      const x = i * 2;
      piece(x, 0.52, side * 19.4, 1.99, 1, 0.6, stone);
      piece(x, 1.1, side * 19.4, 2, 0.2, 0.8, dark);
      piece(x, 0.7, side * 19.05, 0.13, 1.5, 0.14, gold);
      if (side === 1 || Math.abs(i) >= 3) {
        piece(x, 2, side * 21, 0.42, 4, 0.42, dark);
        for (let j = 0; j < 9; j++)
          piece(
            x + rng.range(-1, 1),
            rng.range(3.6, 5.6),
            side * 21 + rng.range(-1, 1),
            2,
            2,
            2,
            rng.pick([0x223931, 0x374d2e, 0x4d5830]),
            ball,
          );
      }
    }
  }
  for (const [i, { x, z }] of stalls.entries()) {
    const fabric = [0x981930, 0x174747, 0xcc7724][i % 3];
    piece(x, 3.23, z, 3.7, 1.6, 4.6, fabric, roof);
    piece(x, 4.12, z, 0.24, 0.38, 0.24, gold, ball);
    piece(x, 0.49, z, 3.3, 0.98, 4, 0x633329);
    piece(x, 1, z, 3.4, 0.12, 4.1, stone);
    for (const s of [-1, 1])
      for (const t of [-1, 1]) piece(x + s * 1.52, 1.7, z + t * 1.91, 0.11, 2.4, 0.11, dark);
    for (let j = 0; j < 14; j++) {
      piece(x, 2.35, z - 2.12 + j * 0.326, 3.58, 0.24, 0.326, j % 2 ? fabric : stone);
      for (const k of [-1, 1])
        piece(
          x + k * 1.25,
          1.17,
          z - 1.76 + j * 0.27,
          0.25,
          rng.range(0.17, 0.39),
          0.27,
          rng.pick([gold, 0xbb4426, 0x713659, 0x6c8321]),
          ball,
        );
    }
  }
  const glow = new T.SpriteMaterial({
    map: radial(true),
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  for (let z = -18; z <= 18; z += 6) {
    for (let i = -18; i <= 18; i++) {
      const x = i * 0.72,
        y = 5.2 + 0.011 * x * x;
      piece(x, y, z, 0.77, 0.025, 0.025, dark, cube, Math.atan(0.022 * x));
      if (i % 3 === 0) {
        piece(x, y - 0.24, z, 0.04, 0.48, 0.04, dark);
        piece(x, y - 0.55, z, 0.38, 0.55, 0.38, i % 2 ? 0xff8035 : 0xffdda0, lamp);
        piece(x, y - 0.85, z, 0.15, 0.12, 0.15, gold);
        const halo = new T.Sprite(glow);
        halo.position.set(x, y - 0.55, z);
        halo.scale.setScalar(2.5);
        scene.add(halo);
      } else piece(x, y - 0.21, z, 0.4, 0.5, 0.025, i % 2 ? gold : 0xb91c35, roof, Math.PI);
    }
  }
  // Raised stage, fluted pillars and concentric gold hoops beyond the north rail.
  piece(0, 0.6, -22, 11, 1.2, 5, dark);
  for (let j = -3; j <= 3; j++) {
    const height = 8 - Math.abs(j);
    piece(j * 1.45, height / 2, -24, 1.4, height, 1, 0x5a1021);
    piece(j * 1.45, height, -24, 1.43, 0.14, 1, gold);
  }
  for (const r of [1.7, 2, 2.16]) {
    const ring = new T.Mesh(
      new T.TorusGeometry(r, 0.045, 8, 72),
      new T.MeshBasicMaterial({ color: 0xffbb58 }),
    );
    ring.position.set(0, 4.3, -21);
    scene.add(ring);
  }
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    piece(Math.cos(a) * 1.15, 4.3 + Math.sin(a) * 1.15, -21, 0.84, 0.12, 0.15, gold, cube, a);
  }
  for (const [geometry, list] of batches) {
    const batch = new T.InstancedMesh(
      geometry,
      geometry === lamp ? new T.MeshBasicMaterial() : new T.MeshStandardMaterial(),
      list.length,
    );
    list.forEach(({ matrix, color }, i) => {
      batch.setMatrixAt(i, matrix);
      batch.setColorAt(i, color);
    });
    batch.castShadow = batch.receiveShadow = geometry !== lamp;
    scene.add(batch);
  }
}

export async function createScene() {
  const renderer = new T.WebGLRenderer({ canvas: document.querySelector('canvas')!, antialias: false });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(53, 1, 0.05, 120);
  const [rig, env, paving] = await Promise.all([
    new GLTFLoader().loadAsync(model),
    new HDRLoader().loadAsync(sky),
    new T.TextureLoader().loadAsync(cobbles),
  ]);
  env.mapping = T.EquirectangularReflectionMapping;
  scene.background = env;
  scene.environmentIntensity = 0.55;
  scene.backgroundIntensity = 0.62;
  scene.fog = new T.FogExp2(0x9d7774, 0.023);
  const sun = new T.DirectionalLight(0xffcf8e, 2.3);
  sun.position.set(10, 18, -12);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24 });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0006;
  scene.add(sun, new T.HemisphereLight(0xffefef, 0x81627c, 1.95));
  paving.wrapS = paving.wrapT = T.RepeatWrapping;
  paving.repeat.set(14, 18);
  paving.colorSpace = T.SRGBColorSpace;
  paving.anisotropy = 4;
  const ground = new T.Mesh(
    new T.PlaneGeometry(42, 54),
    new T.MeshStandardMaterial({ map: paving, roughness: 0.53, color: 0x97888b }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  plaza(scene);
  const shadowMat = new T.MeshBasicMaterial({ map: radial(false), transparent: true, depthWrite: false });
  const suit = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.61 });
  // Use bind coordinates for crisp tailoring on the low-poly torso. Painting
  // these narrow seams at vertices smears gold across the whole jacket.
  suit.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 garment;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n garment = position;');
    shader.fragmentShader = 'varying vec3 garment;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      float h = garment.z;
      float side = abs(garment.y);
      if (h > 0.715 && h < 1.135 && side < 0.155) {
        float lapel = abs(side - (h - 0.91) * 0.38);
        bool front = garment.x > 0.045;
        if (h < 0.765 || (front && h > 0.91 && lapel < 0.018))
          diffuseColor.rgb = vec3(0.026, 0.015, 0.024);
        if (abs(h - 0.759) < 0.003 || (front && h > 0.91 && lapel < 0.003)
          || (front && h < 0.91 && h > 0.77 && length(vec2(side, mod(h, 0.04) - 0.02)) < 0.006))
          diffuseColor.rgb = vec3(0.95, 0.51, 0.13);
      }`);
  };
  const fabrics = new Map<string, T.BufferGeometry>();
  function dress(mesh: T.SkinnedMesh, look: Look) {
    const key = look.shirt + look.pants;
    if (!fabrics.has(key)) {
      const geometry = mesh.geometry.clone(),
        pos = geometry.getAttribute('position'),
        rgb = [];
      for (let i = 0; i < pos.count; i++) {
        const h = pos.getZ(i);
        const front = pos.getX(i),
          side = Math.abs(pos.getY(i));
        const dark = 0x201822,
          gold = 0xf3ac4a;
        const hair = h > 1.269 + front * 0.37 + side * 0.08 || (front < -0.006 && h > 1.195);
        const mask = Math.abs(h - 1.261) < 0.026 && front > 0.016;
        const eyes = Math.abs(h - 1.261) < 0.009 && Math.abs(side - 0.03) < 0.017;
        const head = hair ? dark : mask ? (eyes ? dark : gold) : 0xbd7958;
        const glove = side > 0.39;
        const c =
          h > 1.153
            ? head
            : h < 0.08 || h > 1.12
              ? dark
              : glove
                ? dark
                : h > 0.73
                  ? textile[look.shirt]
                  : textile[look.pants];
        rgb.push(...new T.Color(c).toArray());
      }
      geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
      fabrics.set(key, geometry);
    }
    mesh.geometry = fabrics.get(key)!;
    mesh.material = suit;
  }
  function actor(player = false) {
    const root = new T.Group(),
      body = clone(rig.scene),
      mix = new T.AnimationMixer(body);

    let mesh!: T.SkinnedMesh;
    body.traverse((o) => {
      if (o instanceof T.SkinnedMesh) {
        mesh = o;
        mesh.castShadow = true;
        mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 0, 0.75), 1.1);
      }
    });
    mesh.skeleton.pose();
    body.updateMatrixWorld(true);
    const mask = fitMask(mesh);
    const animate = player ? playerMotion(mesh) : null;
    if (!player) mix.clipAction(rig.animations[0]).play();
    body.scale.setScalar(1.27);
    body.rotation.y = 0;
    const shade = new T.Mesh(new T.PlaneGeometry(1.6, 1.1), shadowMat);
    shade.rotation.x = -Math.PI / 2;
    shade.position.y = 0.013;
    root.add(body, shade);
    scene.add(root);
    let first = true;
    return {
      root,
      reset() { first = true; },
      show(p: Look & { x: number; z: number; yaw: number }, time: number, y = 0, speed = 0, dt = 0) {
        dress(mesh, p);
        if (animate) {
          const alpha = first ? 1 : 1 - Math.exp(-dt * 24);
          root.position.x += (p.x - root.position.x) * alpha;
          root.position.z += (p.z - root.position.z) * alpha;
          root.rotation.y = first ? p.yaw : turnTowards(root.rotation.y, p.yaw, dt);
          body.position.y = y + animate(speed, y, dt, time);
          shade.scale.setScalar(1 / (1 + y * 0.5));
          first = false;
        } else {
          root.position.set(p.x, 0, p.z);
          root.rotation.y = p.yaw;
          mix.setTime(time);
        }
        mask.visible = player || root.position.distanceToSquared(camera.position) < 100;
      },
    };
  }
  const people = Array.from({ length: visitors }, () => actor()),
    hero = actor(true),
    other = actor(true);
  let quality = 0,
    frame: Frame | null = null,
    stamp = 0,
    mode = 'home',
    yaw = 0,
    pitch = 0.24,
    look: Look = { shirt: 'coral', pants: 'ink' };
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, [0.55, 1.15, 1.75][quality]));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.shadowMap.enabled = quality === 2;
    scene.environment = quality === 2 ? env : null;
  }
  resize();
  window.addEventListener('resize', resize);
  const target = new T.Vector3(),
    eye = new T.Vector3();
  let last = performance.now();
  const gl = renderer.getContext();
  if (!(gl instanceof WebGL2RenderingContext)) throw Error('WebGL 2 is required.');
  let fence: WebGLSync | null = null;
  renderer.setAnimationLoop((now) => {
    if (fence) {
      if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return;
      gl.deleteSync(fence);
      fence = null;
    }
    if (now - last < (quality === 0 ? 40 : 15)) return;
    const dt = Math.min(0.12, (now - last) / 1000);
    last = now;
    const t = now / 1000,
      f = frame;
    const tick = f ? f.tick + Math.min(1, ((now - stamp) * hz) / 1000) : t * hz;
    people.forEach((a, i) => {
      const p = visitor(i, tick, f?.seed ?? 42);
      a.root.visible =
        f?.self.cover === i ||
        (quality !== 0 || Math.hypot(p.x - (f?.self.x ?? 0), p.z - (f?.self.z ?? 4)) < 14);
      if (a.root.visible) a.show(p, tick / hz + i * 0.35);
    });
    if (!other.root.visible) other.reset();
    other.root.visible = !!f?.rival;
    hero.root.visible = !f || f.self.cover < 0;
    if (f) {
      const p = f.self,
        r = f.rival;
      target.lerp(new T.Vector3(p.x, p.y, p.z), 1 - Math.exp(-dt * 22));
      // Keep the original visitor and their exact gait visible during cover.
      if (hero.root.visible) hero.show(p, t, target.y, p.speed, dt);
      else hero.reset();
      if (r) other.show(r, t, r.y, r.speed, dt);
      const sx = Math.sin(yaw),
        sz = Math.cos(yaw);
      let arm = 0.22;
      while (arm < 3.65 && free(target.x + sx * (arm + 0.1), target.z + sz * (arm + 0.1), 0.12)) arm += 0.1;
      camera.position.set(target.x + sx * arm, target.y + 1.64 + pitch * arm, target.z + sz * arm);
      camera.lookAt(target.x - sx * 2, target.y + 1.42 - pitch * 2, target.z - sz * 2);
    } else {
      const edit = mode === 'studio',
        mobile = innerWidth < 740;
      hero.show({ ...look, x: 0, z: 4, yaw: edit ? yaw + Math.sin(t * 0.5) * 0.45 : Math.PI - 0.36 }, t, 0, 0, dt);
      if (edit) {
        camera.position.set(0, 1.28, 6.66);
        camera.lookAt(mobile ? 0 : -camera.aspect * 0.52, mobile ? 0.18 : 0.9, 4);
      } else {
        eye.set(1 + Math.sin(t * 0.16) * 0.55, 1.5, 6.95);
        camera.position.copy(eye);
        camera.lookAt(-camera.aspect * 0.98, 1.22, 3);
      }
    }
    renderer.render(scene, camera);
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
  });
  return {
    setQuality(i: number) {
      quality = i;
      resize();
    },
    dress(l: Look) {
      look = l;
    },
    show(m: string) {
      mode = m;
      frame = null;
      hero.reset();
      yaw = 0;
    },
    update(f: Frame) {
      if (!frame) {
        yaw = f.self.z < 0 ? Math.PI : 0;
        target.set(f.self.x, 0, f.self.z);
        hero.reset();
        other.reset();
      }
      frame = f;
      stamp = performance.now();
    },
    rotate(dx: number, dy: number) {
      yaw -= dx * 0.007;
      pitch = T.MathUtils.clamp(pitch + dy * 0.004, -0.14, 0.82);
    },
    get yaw() {
      return yaw;
    },
  };
}
