import { population } from '../../shared/city';
import {procession} from './procession';
import {FrameBudget,FrameStats,interpolate} from './frame-budget';
import lod from './lod.json';
import { renderScooter } from '../lantern/ride';
import { monsoon } from '../lantern/monsoon';
import { quarter } from './quarter';
import { walkable } from '../lantern/market';
import { nightMarket } from './night';
import { outfit } from './costume';
import type { LanternRun } from '../lantern/run';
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

function plaza(scene: T.Scene, solo: boolean) {
  const rng = createRng('gala');
  const batches = new Map<T.BufferGeometry, { matrix: T.Matrix4; color: T.Color }[]>();
  const cube = new T.BoxGeometry(),
    ball = new T.IcosahedronGeometry(.54,0),
    roof = new T.ConeGeometry(0.71, 1, 4).rotateY(Math.PI / 4);
  const lamp = new T.SphereGeometry(.5,6,4);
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
    if (solo && z === -3) continue;
    const fabric = [0x852434, 0x144348, 0x8f5029][i % 3];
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
  const lights:number[]=[];
  for (let z = -18; z <= 18; z += 6) {
    for (let i = -18; i <= 18; i++) {
      const x = i * 0.72,
        y = 5.2 + 0.011 * x * x;
      piece(x, y, z, 0.77, 0.025, 0.025, dark, cube, Math.atan(0.022 * x));
      if (i % 3 === 0) {
        piece(x, y - 0.24, z, 0.04, 0.48, 0.04, dark);
        piece(x, y - 0.55, z, 0.38, 0.55, 0.38, i % 2 ? 0xff8035 : 0xffdda0, lamp);
        piece(x, y - 0.85, z, 0.15, 0.12, 0.15, gold);
        lights.push(x,y-.55,z);
      } else piece(x, y - 0.21, z, 0.4, 0.5, 0.025, i % 2 ? gold : 0xb91c35, roof, Math.PI);
    }
  }
  // A single billboard batch for all lamp halos.
  const halos=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1.89,1.89) as unknown as T.InstancedBufferGeometry);
  halos.setAttribute('centerWS',new T.InstancedBufferAttribute(new Float32Array(lights),3));
  halos.instanceCount=lights.length/3;
  const lanternGlow=new T.Mesh(halos,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`attribute vec3 centerWS;varying vec2 pos;
    void main(){pos=uv-.5;vec4 view=viewMatrix*vec4(centerWS,1.);view.xy+=position.xy;gl_Position=projectionMatrix*view;}`,
    fragmentShader:`varying vec2 pos;void main(){float t=max(0.,1.-dot(pos,pos)*4.);gl_FragColor=vec4(1.,.6,.24,.18*t*t*t*t);}`
  }));lanternGlow.frustumCulled=false;scene.add(lanternGlow);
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
      geometry === lamp ? new T.MeshBasicMaterial() : new T.MeshLambertMaterial(),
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

export async function createScene(solo = false) {
  const renderer = new T.WebGLRenderer({
    canvas: document.querySelector('canvas')!,
    antialias: !matchMedia('(pointer: coarse)').matches,
    powerPreference: 'high-performance',
  });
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
  scene.add(sun, new T.HemisphereLight(0xcfdeff, 0x885564, 1.48));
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
  const city = solo ? () => null : cityScene(scene);
  const vehicle = solo ? renderScooter(scene,camera) : undefined;
  const storm = solo ? monsoon(scene) : undefined;
  const night = nightMarket(scene, ground, paving, sun, solo);
  plaza(scene, solo);
  await quarter(scene, ground, solo);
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
        vec2 pupil=vec2(side-.0325,h-1.618);
        float r=length(pupil);
        diffuseColor.rgb*=.65+.35*smoothstep(.0,.006,1.625-h);
        if(r<.007){
          vec3 iris=vec3(.115,.059,.026)*(.86+.14*sin(atan(pupil.y,pupil.x)*26.));
          diffuseColor.rgb=mix(vec3(.004),iris,smoothstep(.002,.003,r)*(1.-smoothstep(.005,.007,r)));
        }
        if(length(vec2(side-.0305,h-1.62))<.0012) diffuseColor.rgb=vec3(.94);
      } else if (garment.w > 4.5 && abs(h-0.81)<0.006) diffuseColor.rgb=trim;
      else if (garment.w > 3.5 && h<0.024) diffuseColor.rgb*=0.35;
      else if (garment.w > 2.5 && garment.w<3.5 && front) {
        ${complexion}
      }
      if(garment.w<2.5 || garment.w>6.5 || (garment.w>4.5&&garment.w<5.5)){
        float fold=sin(h*103.+side*32.+sin(garment.z*53.))*cos(h*53.-side*29.);
        float seam=smoothstep(.74,.99,cos((side+garment.z*.08)*68.));
        diffuseColor.rgb*=.74+.27*detail.b+.26*detail.r+.10*fold-.095*seam;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.21,.72,.07))),.18);
      }`,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      // Fade pore relief at grazing angles and as the texture minifies.
      vec2 slope=vec2(dFdx(detail.g),dFdy(detail.g));
      float crease=sin(garment.y*93.+garment.x*18.+garment.z*37.);
      vec2 fabricSlope=vec2(dFdx(crease),dFdy(crease));
      if(garment.w<2.5 || garment.w>6.5 || (garment.w>4.5 && garment.w<5.5)){
        float joint=max(exp(-13.*abs(garment.y-.48)),exp(-12.*abs(garment.y-1.01)));
        normal=normalize(normal-vec3(fabricSlope*(.018+.065*joint),0.));
        diffuseColor.rgb*=.88+.12*smoothstep(.0,.12,abs(garment.y-.91));
      }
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
        if (part === 2 || part === 5 || part === 1) {
          const section = part === 2 ? 0.47 : part === 5 ? 1.09 : 1.04;
          const fold = 0.0045 * Math.sin(107 * y + 23 * x + z * 32) * Math.exp(-Math.abs(y - section) * 6);
          z += Math.sign(z) * fold;
          x += Math.sign(x) * fold * 0.42;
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
  // Each guest keeps the same deformed vertices, wardrobe and skeleton. Switch
  // only the shared triangle list and shading path as their screen size drops.
  const middleIndex=new T.Uint16BufferAttribute(lod.near,1);
  const farIndex=new T.Uint16BufferAttribute(lod.far,1);
  const distantSuit=new T.MeshLambertMaterial({vertexColors:true});
  let helmet=false;
  let sequence = 0;
  function actor(player = false, role = '') {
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
    if (role) mask.removeFromParent();
    const costume = role ? outfit(mesh, role === 'watch') : undefined;
    const animate = playerMotion(mesh, !player,player?0:sequence*2.4);
    const hair = hairFor(mesh, player && (!role||role==='courier'), !!role);
    const dress = tailor(mesh, hair.style, sequence++ * 1.371);
    const full=mesh.geometry.index!;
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
        mesh.geometry.setIndex(full);
        dress(p);
        if(!player){
          const d=(p.x-camera.position.x)**2+(p.z-camera.position.z)**2;
          const far=d>[19,46,90][quality];
          const near=d<[1.1,6,18][quality];
          mesh.geometry.setIndex(far?farIndex:near?full:middleIndex);
          mesh.material=far?distantSuit:suit;
          hair.detail(near||quality===2&&!far);
        }
        if(role==='courier'&&mode==='play'&&quality===0)mesh.geometry.setIndex(middleIndex);
        if(role==='courier'||role==='remote')hair.expose(!helmet,mode!=='play'||quality===2);
        if(role==='remote'){
          const d=(p.x-camera.position.x)**2+(p.z-camera.position.z)**2;
          mesh.geometry.setIndex(d>900?farIndex:d>100||quality===0?middleIndex:full);
          hair.detail(d<100 && quality!==0);
        }
        costume?.(time,speed,role==='watch'||helmet);
        const prevYaw = root.rotation.y;
        const reset = first;
        if (player) {
          const alpha = first||run ? 1 : 1 - Math.exp(-dt * 24);
          root.position.x += (p.x - root.position.x) * alpha;
          root.position.z += (p.z - root.position.z) * alpha;
          root.rotation.y = first ? p.yaw : turnTowards(root.rotation.y, p.yaw, dt);
          const prone = p.stance === 'prone' || p.swim;
          tilt = T.MathUtils.damp(tilt, prone ? 1 : 0, 8, dt);
          const age = time - (p.motionAt ?? -100) / hz;
          const roll = p.motion === 'roll' && age >= 0 && age < 0.5 ? age * 4 * Math.PI : 0;
          body.rotation.x = tilt * 1.52 + roll;
          body.position.z = -0.82 * Math.sin(body.rotation.x);
          body.position.y =
            (p.floor ?? 0) +
            y +
            animate(speed, y, dt, time, armed, lowering, p) * (1 - tilt) +
            tilt * (p.swim ? (p.dive ? -0.54 : -0.06) : 0.19) +
            0.64 * (1 - Math.cos(roll));
          shade.position.y = (p.floor ?? 0) + 0.013;
          const contact=1/(1+y*.5);
          shade.scale.set(contact*(1-.25*tilt),contact*(1+1.15*tilt),1);
          first = false;
        } else {
          root.position.set(p.x, 0, p.z);
          root.rotation.y = p.yaw;
          body.position.y = animate(speed, 0, dt, time,false,false,role?p:undefined);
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
  const distant=procession(scene,rig.scene,shadowMat,textile,solo?visitors:population);
  const frustum=new T.Frustum(),clip=new T.Matrix4(),volume=new T.Sphere(new T.Vector3(),1.21);
  const people = Array.from({ length: visitors }, () => actor()),
    guest = actor(true, solo ? 'courier' : ''),
    other = actor(true);
  const fighter = solo ? guest : actor(true,'courier');
  fighter.root.visible=false;
  let hero = guest;
  const prior = new Map<number,Body>();
  const arena = solo ? () => {} : surroundings(scene);
  const patrols = solo ? Array.from({ length: 4 }, () => actor(false, 'watch')) : [];
  let run: LanternRun | undefined;
  let steer = 0,
    bob = 0,
    shoulderNow = 0,
    crouchNow = 0;
  let reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const opponents: ReturnType<typeof actor>[] = [];
  const ghosts = Array.from({ length: solo ? 0 : 12 }, () => actor());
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

  const studioLight = new T.PointLight(0xffcb94, 5.1, 3.6);
  studioLight.position.set(-0.57, 2.08, 5.03);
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
  const pace=new FrameBudget(),stats=new FrameStats();
  let previous:Body|undefined;
  let oldGuards:Body[]=[],newGuards:Body[]=[];
  let lastSpin=0,spin=0;
  let paused=false;
  function adapt(ms:number){
    if(document.hidden||mode!=='play')return;
    const floor=quality===0 ? (solo ? .64 : .56) : .76;
    if(pace.sample(ms,floor))resize()
  }
  function resize() {
    const areaLimit=Math.sqrt([500000,940000,1800000][quality]/Math.max(1,innerWidth*innerHeight))
    renderer.setPixelRatio(
      (mode === 'play' ? pace.scale : 1) *
        Math.min(areaLimit,devicePixelRatio, [mode === 'studio'||(solo&&mode==='home') ? 1.12 : 0.86, 1.15, 1.65][quality]),
    );
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.shadowMap.enabled = quality === 2;
    for(const map of [paving,ground.material.normalMap]){
      if(!map)continue;
      const samples=[1,2,4][quality];
      if(map.anisotropy!==samples){map.anisotropy=samples;map.needsUpdate=true}
    }
    renderer.shadowMap.type = T.PCFShadowMap;
    scene.environment = quality === 2 ? env : null;
  }
  resize();
  window.addEventListener('resize', resize);
  const target = new T.Vector3(),
    eye = new T.Vector3();
  let last = performance.now();
  const gl = renderer.getContext();
  if (!(gl instanceof WebGL2RenderingContext)) throw Error('WebGL 2 is required.');
  let rendered = 0;
  let onFrame:((time:number)=>void)|undefined;
  let fence: WebGLSync | null = null;
  renderer.setAnimationLoop((now) => {
    if (fence) {
      if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return;
      gl.deleteSync(fence);
      fence = null;
    }
    if(document.hidden||paused)return;
    // No 60 Hz requirement for the idle title tableau.
    if(mode==='home'&&now-last<32)return;
    if(!pace.ready(now))return;
    if(mode==="play")stats.record(now-last);
    adapt(now - last);
    const dt = Math.max(.001, Math.min(0.12, (now - last) / 1000));
    last = now;
    const t=now/1000;
    const tween=Math.max(0,Math.min(1,(now-stamp)*hz/1000));
    const f=run&&frame&&previous&&frame.self.cover===previous.cover?
      {...frame,self:interpolate(previous,frame.self,tween)}:frame;
    const tick = f ? Math.max(0,f.tick + tween - (run?1:0)) : t*hz;
    elapsed.value = t;
    vehicle?.(run?.scooter,run?.scooter.mounted?f?.self:undefined,lastSpin+(spin-lastSpin)*tween);
    night(reduced ? 0 : t, run?.rain ?? 0);
    storm?.(run, reduced, quality,tick/hz);
    patrols.forEach((a, i) => {
      const g = run&&newGuards[i]?interpolate(oldGuards[i],newGuards[i],tween):undefined;
      a.root.visible = !!g;
      if (g) {
        const stunned = run!.tick < run!.stunned[i];
        a.root.rotation.x=T.MathUtils.damp(a.root.rotation.x,stunned?-.19:0,13,dt);
        a.show(g, tick / hz, 0, g.speed, dt);
      }
    });

    arena(f);
    const b = f?.battle;
    const crowd = b ? zone(tick, b.city, b.playlist).crowd : visitors;
    const detailed = Math.round([12,28,48][quality]*pace.scale**2);
    const nearRange=quality===0 ? 6+11*pace.scale**2 : 36+13*pace.scale;
    const close = city(f,tick,detailed);
    const nextHero = b ? fighter : guest;
    if (hero !== nextHero) {
      hero.root.visible=false;
      hero=nextHero;
      hero.reset();
    }
    const passable = b
      ? (x: number, z: number, r: number) => openCity(x, z, r, f?.self.floor)
      : run
        ? walkable
        : free;
    const eyeHeight = (p: Body) =>
      p.swim ? 0.65 : p.stance === 'stand' ? 1.24 : p.stance === 'crouch' ? 0.9 : 0.38;
    const rise = (p: Body) => p.floor + eyeHeight(p) - 1.24;

    hero.arm?.(
      b?.weapon ??
        (run &&
        !run.scooter.mounted &&
        (run.aiming || run.reloadAt || run.tick - run.hero.firedAt < 16) &&
        run.hero.motion !== 'melee'
          ? 'Pistol'
          : null),
      run?.recoil ? run.recoil * 0.2 : b && tick - b.shot < 3 ? 0.22 : 0,
      f ? f.self.y + rise(f.self) : 0,
      -pitch,
      !!b?.reloading || !!run?.reloadAt,
      b?.fittings,
      f?.self.lean ?? 0,
      f?.self.stance==="prone",
    );
    const decoys = b?.effects.filter((e) => e.kind === 'decoy') ?? [];
    ghosts.forEach((g, i) => {
      const d = decoys[i];
      g.root.visible = !!d;
      if (d) g.show({ ...d, shirt: 'blue', pants: 'ink', ...d.look, yaw: 0 }, tick / hz);
    });
    for (const a of opponents) if (a) a.root.visible = false;
    for (const q of b?.others ?? []) {
      const a = (opponents[q.index] ??= actor(true, 'remote')),
        p = interpolate(prior.get(q.index),q.body,tween);
      if ((a.root.position.x-p.x)**2+(a.root.position.z-p.z)**2 > 2) a.reset();
      a.root.visible = true;
      a.arm(q.weapon,0,p.y+rise(p),0,false,[],p.lean,p.stance==='prone');
      a.show(p, tick / hz, p.y, p.speed, dt);
    }
    const desiredFov =
      zoomed && b
        ? b.bag[b.slot].gun === 'Marksman'
          ? 19
          : b.fittings.includes('Sight')
            ? 24
            : 34
        : b
          ? baseFov + (!reduced && f!.self.speed > 5 ? 5 : 0)
          : run
            ? run.aiming
              ? 43
              : (innerWidth < innerHeight ? 71 : 61) + (!reduced && run.hero.speed > 5 ? 5 : 0)
            : solo
              ? 42
              : 53;
    const fov =
      Math.abs(camera.fov - desiredFov) < 0.025 || reduced
        ? desiredFov
        : T.MathUtils.damp(camera.fov, desiredFov, 16, dt);
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (!other.root.visible) other.reset();
    other.root.visible = !!f?.rival;
    hero.root.visible = !f || f.self.cover < 0;
    if (f) {
      const p = f.self,
        r = f.rival;
      let aimPose=p;
      if(b && zoomed && !b.flight && !b.watching && !p.vault && p.cover<0)
        aimPose={...p,yaw:yaw+Math.PI};
      if(run)target.set(p.x,p.y,p.z);else target.lerp(eye.set(p.x,p.y,p.z),1-Math.exp(-dt*22));
      // Keep the original visitor and their exact gait visible during cover.
      if (hero.root.visible)
        hero.show(
          aimPose,
          b || run ? tick / hz : t,
          target.y + (run?.scooter.mounted ? 0.2 : 0),
          run?.scooter.mounted ? 0 : p.speed,
          dt,
        );
      else hero.reset();
      if (r) other.show(r, t, r.y, r.speed, dt);
      const sx = Math.sin(yaw),
        sz = Math.cos(yaw);
      let arm = 0.22;
      while (
        arm < (zoomed ? 1.2 : b ? 2.6 : run?.aiming ? 1.9 : run ? 2.96 : 3.65) &&
        passable(target.x + sx * (arm + 0.1), target.z + sz * (arm + 0.1), 0.12)
      )
        arm += 0.1;
      // Keep a short collision stop but ease the zoom on a clear sight line.
      if(run?.aiming && arm>=1.9 && passable(target.x+sx*armLength,target.z+sz*armLength,.12))
        armLength=T.MathUtils.damp(armLength,arm,17,dt);
      else armLength = Math.min(arm, armLength + dt * 10);
      arm = armLength;
      camera.position.set(target.x + sx * arm, target.y + 1.64 + pitch * arm, target.z + sz * arm);
      camera.lookAt(target.x - sx * 2, target.y + 1.42 - pitch * 2, target.z - sz * 2);
      if (b?.flight && p.y > 0) {
        camera.position.set(target.x + sx * 6, target.y + 5.3, target.z + sz * 6);
        camera.lookAt(target.x, target.y + 0.6, target.z);
      } else if (run) {
        const crouched = p.stance === 'crouch';
        const low=p.stance==='prone';
        crouchNow = T.MathUtils.damp(crouchNow, low ? .96 : crouched ? 0.39 : 0, 13, dt);
        shoulderNow = T.MathUtils.damp(shoulderNow, (p.lean || side) * (innerWidth < innerHeight ? 0.28 : run.aiming?.39:.54)+p.lean*.28, 16, dt);
        steer += dt * p.speed * 5;
        bob = T.MathUtils.damp(
          bob,
          reduced || p.y > 0 || p.cover >= 0 ? 0 : 0.018 * Math.min(1, p.speed / 4) * Math.sin(steer),
          14,
          dt,
        );
        const shoulder = passable(
          camera.position.x + sz * shoulderNow,
          camera.position.z - sx * shoulderNow,
          0.16,
        )
          ? shoulderNow
          : 0;
        camera.position.x += sz * shoulder;
        camera.position.z -= sx * shoulder;
        camera.position.y = target.y + 1.57 - crouchNow + pitch * arm + bob;
        camera.lookAt(
          target.x - sx * 5 +sz*p.lean*.19,
          target.y + 1.24 - crouchNow - pitch * 5 + (reduced ? 0 : run.recoil * 0.38),
          target.z - sz * 5 -sx*p.lean*.19,
        );
      } else if (b) {
        const offset=(p.lean || side)*(zoomed ? .27 : .49)+p.lean*.24;
        shoulderNow = reduced ? offset : T.MathUtils.damp(shoulderNow,offset,16,dt);
        const shoulder=shoulderNow;
        const drop=1.24-eyeHeight(p);
        crouchNow=reduced ? drop : T.MathUtils.damp(crouchNow,drop,15,dt);
        if (passable(camera.position.x + sz * shoulder, camera.position.z - sx * shoulder, 0.06)) {
          camera.position.x += sz * shoulder;
          camera.position.z -= sx * shoulder;
        }
        camera.position.y = target.y + p.floor + 1.24 - crouchNow + pitch * arm;
        camera.lookAt(target.x - sx * 8, target.y + p.floor + 1.24 - crouchNow - pitch * 8, target.z - sz * 8);
      }
    } else {
      const edit = mode === 'studio',
        mobile = innerWidth < 740;
      hero.show(
        {
          ...look,
          x: 0,
          z: 4,
          yaw: edit ? yaw + Math.sin(t * 0.5) * 0.45 : -0.47 + (reduced ? 0 : Math.sin(t * 0.35) * 0.11),
        },
        t,
        0,
        0,
        dt,
      );
      if (solo) {
        const tall = innerWidth / innerHeight < 0.95;
        camera.position.set(0.04, 1.51, tall ? 5.75 : 5.19);
        camera.lookAt(tall ? -0.03 : -camera.aspect * 0.215, tall ? 1.16 : 1.376, 4);
      } else if (edit) {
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
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    distant?.start(run?.rain??0);
    people.forEach((a, i) => {
      const id = close ? close[i] : i;
      if (id === undefined) {
        a.root.visible = false;
        return;
      }
      const p = visitor(id, tick, f?.seed ?? 42);
      a.root.visible =
        id < crowd &&
        (!solo || !!run || i % 4 === 1) &&
        (!!close ||
          f?.self.cover === id ||
          quality !== 0 ||
          Math.hypot(p.x - (f?.self.x ?? 0), p.z - (f?.self.z ?? 4)) < 14);
      if(a.root.visible&&f?.self.cover!==id){
        volume.center.set(p.x,.91,p.z);
        a.root.visible=frustum.intersectsSphere(volume);
      }
      if (a.root.visible) {
        const prev = visitor(id, tick - 1, f?.seed ?? 42);
        const speed=Math.hypot(p.x-prev.x,p.z-prev.z)*hz;
        const d=(p.x-camera.position.x)**2+(p.z-camera.position.z)**2;
        if(id!==f?.self.cover && ((close && (i>=detailed || d>289)) || ((run||b)&&quality!==2&&d>nearRange))){
          distant.add(id,p,speed,dt);a.root.visible=false;
        }else a.show(p,tick/hz+id*.35,0,speed,dt);
      }
    });
    // The city can have 1,536 guests. Only evaluate visible distant poses.
    let remaining=Math.ceil([24,64,150][quality]*pace.scale);
    if(close && f)for(let i=people.length;i<close.length && remaining>0;i++){
      const id=close[i];
      if(id>=crowd)continue;
      const p=visitor(id,tick,f.seed);
      volume.center.set(p.x,.91,p.z);
      if(!frustum.intersectsSphere(volume))continue;
      const prev=visitor(id,tick-1,f.seed);
      remaining--;
      distant.add(id,p,Math.hypot(p.x-prev.x,p.z-prev.z)*hz,dt);
    }
    distant.finish();
    if ((run || (b && !b.flight)) && f) {
      // Leave a narrow corridor between the shoulder camera and our avatar.
      // Never hide the guest actually acting as our disguise.
      const x = camera.position.x,
        z = camera.position.z;
      const dx = target.x - x,
        dz = target.z - z,
        len = dx * dx + dz * dz;
      people.forEach(({ root }, id) => {
        if (!root.visible || f.self.cover === (close ? close[id] : id)) return;
        const u = root.position.x - x,
          v = root.position.z - z;
        const proj = (u * dx + v * dz) / Math.max(0.01, len);
        if (proj < -0.16 || proj > 1.12) return;
        if (Math.hypot(u - proj * dx, v - proj * dz) < 0.72 - 0.24 * proj) root.visible = false;
      });
    }
    renderer.render(scene, camera);
    rendered++;
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    onFrame?.(performance.now());
  });
  return {
    world: scene,
    observe(callback?:(time:number)=>void){onFrame=callback},
    helmet(value:boolean){helmet=value},
    camera,
    mission(m?: LanternRun) {
      run = m;previous=undefined;oldGuards=[];newGuards=[];lastSpin=spin=0;stats.reset();
      shoulderNow = 0;
      crouchNow = 0;
      armLength = 2.8;
      side = 1;
    },
    suspend(value:boolean){
      if(value!==paused){paused=value;last=performance.now();}
    },
    comfort(active: boolean) {
      reduced = active;
    },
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
      pace.reset();
      resize();
    },
    dress(l: Look) {
      look = l;
    },
    show(m: string) {
      const changedStudio = mode !== m;
      mode = m;if(changedStudio){pace.reset();last=performance.now()}
      studioLight.visible = m === 'studio' || (solo && m === 'home');
      if (changedStudio) resize();
      frame = null;
      prior.clear();
      stats.reset();
      crouchNow=shoulderNow=0;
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
    update(f: Frame,remainder=0) {
      if (!frame || frame.battle?.round !== f.battle?.round) {
        pitch = f.battle ? 0 : run?.hero ? 0.15 : 0.24;
        yaw = f.battle ? Math.atan2(f.self.x, f.self.z) : f.self.z < 0 ? Math.PI : 0;
        target.set(f.self.x, f.self.y, f.self.z);
        hero.reset();
        other.reset();
      }
      if (f.battle) {
        prior.clear();
        if(frame?.battle && frame.seed===f.seed && frame.battle.round===f.battle.round)
          for(const q of frame.battle.others)prior.set(q.index,q.body);
        const ack = f.battle.ack;
        pending = pending.filter((k) => (k.seq ?? 0) > ack);
        f = { ...f, self: { ...f.self } };
        for (const k of pending) predict(f, k);
      }
      if(run){
        previous=frame?.self;
        f={...f,self:{...f.self}};
        oldGuards=newGuards;newGuards=run.guards.map(g=>({...g}));
        lastSpin=spin;spin=run.scooter.spin;
      }
      frame = f;
      stamp = performance.now()-remainder*1000;
    },
    rotate(dx: number, dy: number) {
      const scale = frame?.battle ? sensitivity * (zoomed ? 0.46 : 1) : run?.aiming?.57:1;
      yaw -= dx * 0.007 * scale;
      dy *= scale * (invert ? -1 : 1);
      pitch = T.MathUtils.clamp(pitch + dy * 0.004, frame?.battle ? -0.6 : -0.14, 0.82);
    },
    follow(y: number) {
      const delta = y - Math.PI - yaw;
      yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * 0.31;
    },
    get p95(){return stats.p95()},
    get rendered() {
      return rendered;
    },
    get slope() {
      return -pitch;
    },
    get yaw() {
      return yaw;
    },
  };
}
