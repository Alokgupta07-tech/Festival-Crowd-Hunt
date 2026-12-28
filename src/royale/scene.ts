import { cityScene } from './city';
import { openCity, type Body } from '../../shared/royale';
import freckles from './freckles.jpg';
import { captureMap } from './appearance';
import { complexion, expression, proportions, skinTexture } from './appearance';
import { hairFor } from './hair';
import { fitMask } from './mask';
import { playerMotion, turnTowards } from './motion';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createRng } from '../core/rng';
import { armament, surroundings } from './arena';
import { zone } from '../../shared/battle';
import {
  free,
  stalls,
  visitor,
  visitors,
  hz,
  step,
  type Input,
  type Frame,
  type Look,
} from '../../shared/royale';
import model from './guest.glb?url';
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
      if (!k || Math.abs(k) === 3) continue;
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
      if (Math.abs(i) < 4) continue;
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
    camera = new T.PerspectiveCamera(53, 1, 0.05, 220);
  const [rig, env, paving, faceMap] = await Promise.all([
    new GLTFLoader().loadAsync(model),
    new HDRLoader().loadAsync(sky),
    new T.TextureLoader().loadAsync(cobbles),
    new T.TextureLoader().loadAsync(freckles),
  ]);
  faceMap.flipY = false;
  faceMap.colorSpace = T.SRGBColorSpace;
  env.mapping = T.EquirectangularReflectionMapping;
  scene.background = env;
  scene.environmentIntensity = 0.55;
  scene.backgroundIntensity = 0.62;
  scene.fog = new T.FogExp2(0x9d7774, 0.016);
  const sun = new T.DirectionalLight(0xffcf8e, 2.3);
  sun.position.set(10, 18, -12);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24 });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0006;
  scene.add(sun, new T.HemisphereLight(0xffefef, 0x81627c, 1.95));
  paving.wrapS = paving.wrapT = T.RepeatWrapping;
  paving.repeat.set(54, 54);
  paving.colorSpace = T.SRGBColorSpace;
  paving.anisotropy = 4;
  const ground = new T.Mesh(
    new T.PlaneGeometry(160, 160),
    new T.MeshStandardMaterial({ map: paving, roughness: 0.53, color: 0x97888b }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const city = cityScene(scene);
  plaza(scene);
  const shadowMat = new T.MeshBasicMaterial({ map: radial(false), transparent: true, depthWrite: false });
  const suit = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 });
  const capture = { value: captureMap() };
  const elapsed = { value: 0 };
  const skinMap = { value: skinTexture() };
  suit.onBeforeCompile = (shader) => {
    shader.uniforms.elapsed = elapsed;
    shader.uniforms.capture = capture;
    shader.uniforms.faceMap = { value: faceMap };
    shader.uniforms.skinMap = skinMap;
    shader.vertexShader =
      'attribute vec2 headUV; varying vec2 faceUV; uniform sampler2D capture; uniform float elapsed; varying vec4 garment;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + expression);
    shader.fragmentShader =
      'varying vec2 faceUV; uniform sampler2D faceMap; uniform sampler2D skinMap; varying vec4 garment;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec2 skinUV=(garment.xy+vec2(garment.z*.26,garment.z*.08))*5.;
      vec3 detail = texture2D(skinMap,skinUV).rgb;
      vec3 albedo=texture2D(faceMap,faceUV).rgb;
      float h = garment.y;
      float side = abs(garment.x);
      bool front = garment.z > 0.04;
      vec3 trim = vec3(0.93,0.53,0.16);
      if (garment.w < 1.5) {
        float lapel = side - (h - 1.11) * 0.36;
        if (front && lapel < 0.) diffuseColor.rgb=vec3(0.89,0.81,0.69);
        if (front && abs(lapel) < 0.022) diffuseColor.rgb=vec3(0.022,0.013,0.016);
        if ((front && abs(lapel-0.017)<0.003) || (front && h<1.11 && h>0.89
          && length(vec2(side,mod(h,0.047)-0.0235))<0.007)) diffuseColor.rgb=trim;
        if (h<0.83 && sin(h*300.)>0.) diffuseColor.rgb=trim;
      } else if (garment.w > 6.5) {
        if (sin((h+side)*110.)*sin((h-side)*110.) > 0.77) diffuseColor.rgb=mix(diffuseColor.rgb,trim,0.45);
        if (h<0.816 || (front && side<0.007) || (front && h>1.02 && mod(h,0.066)<0.008 && side<0.093))
          diffuseColor.rgb=trim;
      } else if (garment.w > 5.5) {
        float r=length(vec2(side-0.0325,h-1.618));
        if (r<.007) diffuseColor.rgb=mix(vec3(.09,.046,.019),vec3(.006),1.-smoothstep(.002,.004,r));
        if(length(vec2(side-.0305,h-1.62))<.0012) diffuseColor.rgb=vec3(.94);
      } else if (garment.w > 4.5 && abs(h-0.81)<0.006) diffuseColor.rgb=trim;
      else if (garment.w > 3.5 && h<0.024) diffuseColor.rgb*=0.35;
      else if (garment.w > 2.5 && garment.w<3.5 && front) {
        ${complexion}
      }`,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      // Fade pore relief at grazing angles and as the texture minifies.
      vec2 slope=vec2(dFdx(detail.g),dFdy(detail.g));
      float facing=max(0.,normal.z);
      if(garment.w>2.5 && garment.w<3.5) {
        normal=normalize(normal-vec3(slope*.23*facing,0.));
      }
    `,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      if(garment.w>2.5 && garment.w<3.5) roughnessFactor=clamp(.54+(detail.g-.5)*.21+.08*detail.r,.4,.8);
      if(garment.w>5.5 && garment.w<6.5) roughnessFactor=.26;
    `,
    );
  };
  function tailor(mesh: T.SkinnedMesh, styleHair: (style: number) => void, phase: number) {
    const base = mesh.geometry;
    const pos = base.getAttribute('position');
    const geo = base.clone();
    geo.setAttribute('headUV', geo.getAttribute('uv1'));
    const out = geo.getAttribute('position');
    const rgb = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
    geo.setAttribute('color', rgb);
    mesh.geometry = geo;
    mesh.material = suit;
    let last = '';
    return (look: Look) => {
      const { face, hair, cut, tone } = look.features ?? { face: 0, hair: 0, cut: 0, tone: 1 };
      const build = look.features?.build ?? 0;
      const key = look.shirt + look.pants + face + hair + cut + tone + build;
      if (last === key) return;
      last = key;
      styleHair(hair);
      const colors = [
        0,
        textile[look.shirt],
        textile[look.pants],
        [0xf7c6a5, 0xd39468, 0xa66346, 0x673925][tone],
        0x241c22,
        cut === 2 ? 0xf5e4ca : textile[look.shirt],
        0xf3e6cf,
      ].map((c) => new T.Color(c));
      const uv = geo.getAttribute('uv');
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i),
          y = pos.getY(i),
          z = pos.getZ(i);
        const part = base.getAttribute('uv').getX(i);
        if (part === 3 && y > 1.49) {
          const jaw = 1 - T.MathUtils.smoothstep(y, 1.521, 1.606);
          const nose = Math.max(0, 1 - Math.abs(x) * 55) * Math.max(0, 1 - Math.abs(y - 1.577) * 26);
          x *= 1 + jaw * [0, 0.23, 0.13, -0.09][face];
          y += jaw * [0, -0.009, 0.008, -0.018][face];
          if (z > 0.08) z += nose * [0, 0.011, -0.006, 0.006][face];
          if (face === 2) x *= 1 + 0.095 * Math.exp(-((y - 1.576) ** 2) / 0.0007);
        }
        if (part === 1 && y < 0.95) {
          const hem = (0.95 - y) / 0.135;
          y += hem * [0.032, -0.012, 0.08][cut];
          x *= 1 + hem * [-0.025, 0.035, -0.058][cut];
          z *= 1 + hem * [0, 0.02, -0.03][cut];
        }
        const [width, depth] = proportions(part, x, y, build);
        x = width;
        z *= depth;
        uv.setY(i, phase);
        uv.setX(i, part === 1 && cut === 1 ? 7 : part);
        out.setXYZ(i, x, y, z);
        const c = colors[part];
        rgb.setXYZ(i, c.r, c.g, c.b);
      }
      out.needsUpdate = rgb.needsUpdate = uv.needsUpdate = true;
      geo.computeVertexNormals();
    };
  }
  let sequence = 0;
  function actor(player = false) {
    const root = new T.Group(),
      body = clone(rig.scene);

    let mesh!: T.SkinnedMesh;
    body.traverse((o) => {
      if (o instanceof T.SkinnedMesh) {
        mesh = o;
        mesh.castShadow = true;
        mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 0.9, 0), 1.2);
      }
    });
    mesh.skeleton.pose();
    body.updateMatrixWorld(true);
    const mask = fitMask(mesh);
    const animate = playerMotion(mesh, !player);
    const hair = hairFor(mesh, player);
    const dress = tailor(mesh, hair.style, sequence++ * 1.371);
    let prevHeight = 0;
    const shade = new T.Mesh(new T.PlaneGeometry(1.6, 1.1), shadowMat);
    shade.rotation.x = -Math.PI / 2;
    shade.position.y = 0.013;
    root.add(body, shade);
    scene.add(root);
    let tilt = 0;
    let armed = false,
      lowering = false;
    const equip = player ? armament(root) : undefined;
    let first = true;
    return {
      root,
      arm(...args: Parameters<ReturnType<typeof armament>>) {
        armed = !!args[0];
        lowering = !!args[4];
        equip?.(...args);
      },
      reset() {
        first = true;
      },
      show(
        p: Look & Partial<Body> & { x: number; z: number; yaw: number },
        time: number,
        y = 0,
        speed = 0,
        dt = 1 / 60,
      ) {
        dress(p);
        const prevYaw = root.rotation.y;
        const reset = first;
        if (player) {
          const alpha = first ? 1 : 1 - Math.exp(-dt * 24);
          root.position.x += (p.x - root.position.x) * alpha;
          root.position.z += (p.z - root.position.z) * alpha;
          root.rotation.y = first ? p.yaw : turnTowards(root.rotation.y, p.yaw, dt);
          const prone = p.stance === 'prone' || p.swim;
          tilt = T.MathUtils.damp(tilt, prone ? 1 : 0, 8, dt);
          const age = time - (p.motionAt ?? -100) / hz;
          const roll = p.motion === 'roll' && age >= 0 && age < 0.5 ? age * 4 * Math.PI : 0;
          body.rotation.x = tilt * 1.5 + roll;
          body.position.z = -0.82 * Math.sin(body.rotation.x);
          body.position.y =
            (p.floor ?? 0) +
            y +
            animate(speed, y, dt, time, armed, lowering, p) * (1 - tilt) +
            tilt * (p.swim ? (p.dive ? -0.54 : -0.06) : 0.19) +
            0.64 * (1 - Math.cos(roll));
          shade.position.y = (p.floor ?? 0) + 0.013;
          shade.scale.setScalar(1 / (1 + y * 0.5));
          first = false;
        } else {
          root.position.set(p.x, 0, p.z);
          root.rotation.y = p.yaw;
          body.position.y = animate(speed, 0, dt, time);
        }
        const delta = root.rotation.y - prevYaw;
        hair.update(
          dt,
          reset ? 0 : Math.atan2(Math.sin(delta), Math.cos(delta)) / dt,
          speed,
          reset ? 0 : (y - prevHeight) / dt,
          reset,
        );
        first = false;
        prevHeight = y;
        mask.visible = player || root.position.distanceToSquared(camera.position) < 100;
      },
    };
  }
  const people = Array.from({ length: visitors }, () => actor()),
    hero = actor(true),
    other = actor(true);
  const arena = surroundings(scene);
  const opponents: ReturnType<typeof actor>[] = [];
  const ghosts = Array.from({ length: 12 }, () => actor());
  let zoomed = false,
    side = 1,
    baseFov = 65,
    sensitivity = 1,
    invert = false,
    armLength = 2.4;
  let pending: Input[] = [];
  // Replay unacknowledged locomotion only. Combat and blending always wait for the server.
  function predict(f: Frame, k: Input) {
    if (!f.battle || f.battle.flight || f.battle.watching || f.self.cover >= 0) return;
    if (f.battle.ride >= 0 || f.self.down || f.self.kneel) return;
    step(f.self, { ...k, tag: false, blend: false }, f.tick, f.seed, -1, 0, f.battle.city);
  }

  const studioLight = new T.PointLight(0xffe6cc, 4.2, 3.6);
  studioLight.position.set(-0.65, 2.15, 5.4);
  studioLight.visible = false;
  scene.add(studioLight);
  let portrait = false;
  let quality = 0,
    frame: Frame | null = null,
    stamp = 0,
    mode = 'home',
    yaw = 0,
    pitch = 0.24,
    look: Look = { shirt: 'coral', pants: 'ink' };
  // Keep the interface at native resolution. Scale only the 3D drawing buffer,
  // and require a longer stable period before raising the detail again.
  let scaleFactor = 1,
    lateFrames = 0,
    stableFrames = 0;
  function adapt(ms: number) {
    if (document.hidden || mode !== 'play') return;
    lateFrames = ms > 55 ? lateFrames + 1 : 0;
    stableFrames = ms < 38 ? stableFrames + 1 : 0;
    const next =
      lateFrames >= 5
        ? Math.max(0.64, scaleFactor - 0.12)
        : stableFrames >= 120
          ? Math.min(1, scaleFactor + 0.12)
          : scaleFactor;
    if (next !== scaleFactor) {
      scaleFactor = next;
      lateFrames = stableFrames = 0;
      resize();
    }
  }
  function resize() {
    renderer.setPixelRatio(
      (mode === 'play' ? scaleFactor : 1) *
        Math.min(devicePixelRatio, [mode === 'studio' ? 1 : 0.55, 1.15, 1.75][quality]),
    );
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
    if (now - last < (quality === 0 ? 31 : 15)) return;
    adapt(now - last);
    const dt = Math.min(0.12, (now - last) / 1000);
    last = now;
    const t = now / 1000,
      f = frame;
    elapsed.value = t;
    const tick = f ? f.tick + Math.max(0, Math.min(1, ((now - stamp) * hz) / 1000)) : t * hz;
    arena(f);
    const b = f?.battle;
    const crowd = b ? zone(tick, b.city, b.playlist).crowd : visitors;
    const close = city(f, tick, Math.round([12, 28, 48][quality] * scaleFactor ** 2));
    const passable = b ? (x: number, z: number, r: number) => openCity(x, z, r, f?.self.floor) : free;
    const eyeHeight = (p: Body) =>
      p.swim ? 0.65 : p.stance === 'stand' ? 1.24 : p.stance === 'crouch' ? 0.9 : 0.38;
    const rise = (p: Body) => p.floor + eyeHeight(p) - 1.24;

    hero.arm?.(
      b?.weapon ?? null,
      b && tick - b.shot < 3 ? 0.22 : 0,
      f ? f.self.y + rise(f.self) : 0,
      -pitch,
      !!b?.reloading,
      b?.fittings,
    );
    const decoys = b?.effects.filter((e) => e.kind === 'decoy') ?? [];
    ghosts.forEach((g, i) => {
      const d = decoys[i];
      g.root.visible = !!d;
      if (d) g.show({ ...d, shirt: 'blue', pants: 'ink', ...d.look, yaw: 0 }, tick / hz);
    });
    for (const a of opponents) if (a) a.root.visible = false;
    for (const q of b?.others ?? []) {
      const a = (opponents[q.index] ??= actor(true)),
        p = q.body;
      const old = a.root.position;
      const k = old.distanceToSquared(new T.Vector3(p.x, 0, p.z)) > 2 ? 1 : 1 - Math.exp(-dt * 24);
      a.root.visible = true;
      a.arm(q.weapon, 0, p.y + rise(p));
      a.show(
        { ...p, x: old.x + (p.x - old.x) * k, z: old.z + (p.z - old.z) * k },
        tick / hz,
        p.y,
        p.speed,
        dt,
      );
    }
    const fov =
      zoomed && b
        ? b.bag[b.slot].gun === 'Marksman'
          ? 19
          : b.fittings.includes('Sight')
            ? 24
            : 34
        : b
          ? baseFov + (f!.self.speed > 5 ? 6 : 0)
          : 53;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    people.forEach((a, i) => {
      const id = close ? close[i] : i;
      if (id === undefined) {
        a.root.visible = false;
        return;
      }
      const p = visitor(id, tick, f?.seed ?? 42);
      a.root.visible =
        id < crowd &&
        (!!close ||
          f?.self.cover === id ||
          quality !== 0 ||
          Math.hypot(p.x - (f?.self.x ?? 0), p.z - (f?.self.z ?? 4)) < 14);
      if (a.root.visible) {
        const prev = visitor(id, tick - 1, f?.seed ?? 42);
        a.show(p, tick / hz + id * 0.35, 0, Math.hypot(p.x - prev.x, p.z - prev.z) * hz, dt);
      }
    });
    if (!other.root.visible) other.reset();
    other.root.visible = !!f?.rival;
    hero.root.visible = !f || f.self.cover < 0;
    if (f) {
      const p = f.self,
        r = f.rival;
      target.lerp(new T.Vector3(p.x, p.y, p.z), 1 - Math.exp(-dt * 22));
      // Keep the original visitor and their exact gait visible during cover.
      if (hero.root.visible) hero.show(p, b ? tick / hz : t, target.y, p.speed, dt);
      else hero.reset();
      if (r) other.show(r, t, r.y, r.speed, dt);
      const sx = Math.sin(yaw),
        sz = Math.cos(yaw);
      let arm = 0.22;
      while (
        arm < (zoomed ? 1.2 : b ? 2.6 : 3.65) &&
        passable(target.x + sx * (arm + 0.1), target.z + sz * (arm + 0.1), 0.12)
      )
        arm += 0.1;
      armLength = Math.min(arm, armLength + dt * 14);
      arm = armLength;
      camera.position.set(target.x + sx * arm, target.y + 1.64 + pitch * arm, target.z + sz * arm);
      camera.lookAt(target.x - sx * 2, target.y + 1.42 - pitch * 2, target.z - sz * 2);
      if (b?.flight && p.y > 0) {
        camera.position.set(target.x + sx * 6, target.y + 5.3, target.z + sz * 6);
        camera.lookAt(target.x, target.y + 0.6, target.z);
      } else if (b) {
        const shoulder = side * (zoomed ? 0.29 : 0.53) + p.lean * 0.24;
        if (passable(camera.position.x + sz * shoulder, camera.position.z - sx * shoulder, 0.06)) {
          camera.position.x += sz * shoulder;
          camera.position.z -= sx * shoulder;
        }
        camera.position.y = target.y + p.floor + eyeHeight(p) + pitch * arm;
        camera.lookAt(target.x - sx * 8, target.y + p.floor + eyeHeight(p) - pitch * 8, target.z - sz * 8);
      }
    } else {
      const edit = mode === 'studio',
        mobile = innerWidth < 740;
      hero.show(
        { ...look, x: 0, z: 4, yaw: edit ? yaw + Math.sin(t * 0.5) * 0.45 : Math.PI - 0.36 },
        t,
        0,
        0,
        dt,
      );
      if (edit) {
        if (portrait) {
          camera.position.set(0, 1.61, mobile ? 5.44 : 4.94);
          camera.lookAt(mobile ? 0 : -camera.aspect * 0.18, mobile ? 1.22 : 1.51, 4);
        } else {
          camera.position.set(0, 1.28, 6.66);
          camera.lookAt(mobile ? 0 : -camera.aspect * 0.52, mobile ? 0.18 : 0.9, 4);
        }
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
    swap() {
      side = -side;
    },
    preferences(fov: number, sens: number, rev: boolean) {
      baseFov = fov;
      sensitivity = sens;
      invert = rev;
    },
    zoom(value: boolean) {
      zoomed = value;
    },
    portrait(value: boolean) {
      portrait = value;
    },
    setQuality(i: number) {
      quality = i;
      scaleFactor = 1;
      stableFrames = lateFrames = 0;
      resize();
    },
    dress(l: Look) {
      look = l;
    },
    show(m: string) {
      const changedStudio = mode !== m;
      mode = m;
      studioLight.visible = m === 'studio';
      if (changedStudio) resize();
      frame = null;
      pending = [];
      zoomed = false;
      hero.reset();
      yaw = 0;
    },
    predict(k: Input) {
      if (!frame?.battle || frame.battle.flight || frame.battle.watching) return;
      pending.push(k);
      if (pending.length > 5) pending.shift();
      predict(frame, k);
    },
    update(f: Frame) {
      if (!frame || frame.battle?.round !== f.battle?.round) {
        pitch = f.battle ? 0 : 0.24;
        yaw = f.battle ? Math.atan2(f.self.x, f.self.z) : f.self.z < 0 ? Math.PI : 0;
        target.set(f.self.x, f.self.y, f.self.z);
        hero.reset();
        other.reset();
      }
      if (f.battle) {
        const ack = f.battle.ack;
        pending = pending.filter((k) => (k.seq ?? 0) > ack);
        f = { ...f, self: { ...f.self } };
        for (const k of pending) predict(f, k);
      }
      frame = f;
      stamp = performance.now();
    },
    rotate(dx: number, dy: number) {
      const scale = frame?.battle ? sensitivity * (zoomed ? 0.46 : 1) : 1;
      yaw -= dx * 0.007 * scale;
      dy *= scale * (invert ? -1 : 1);
      pitch = T.MathUtils.clamp(pitch + dy * 0.004, frame?.battle ? -0.6 : -0.14, 0.82);
    },
    get slope() {
      return -pitch;
    },
    get yaw() {
      return yaw;
    },
  };
}
