import * as T from 'three';
import { createRng } from '../core/rng';
import { stalls } from '../../shared/royale';

// Warm pools of reflected lantern light share a world-space projection with the
// lamp strings. No extra reflection camera or screen-sized render targets.
export function nightMarket(
  scene: T.Scene,
  ground: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>,
  paving: T.Texture,
  sun: T.DirectionalLight,
  solo = false,
) {
  const rng = createRng('lantern market');
  scene.background = new T.Color(0x273b5b);
  scene.fog = new T.FogExp2(0x354260, 0.026);
  sun.color.set(0xffd6a8);
  sun.intensity = 2.05;
  sun.position.set(-12, 11, -16);
  const sky = new T.Mesh(
    new T.SphereGeometry(170, 20, 12),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 dir;
    void main(){vec3 d=normalize(dir);float y=max(0.,d.y);
      float horizon=pow(max(0.,dot(d,normalize(vec3(-.45,.09,-1.)))),6.);
      vec3 color=mix(vec3(.14,.19,.32)+vec3(.56,.12,.035)*horizon,vec3(.008,.017,.058),smoothstep(.0,.65,y));
      float moon=distance(d,normalize(vec3(.33,.365,-1.)));
      color+=vec3(.96,.85,.60)*(.018/(moon+.015)+1.85*(1.-smoothstep(.029,.031,moon)));
      gl_FragColor=vec4(color,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  );
  sky.frustumCulled = false;
  scene.add(sky);
  scene.add(new T.DirectionalLight(0x93bfff, 1.35).translateX(5).translateY(6).translateZ(8));
  const mat = ground.material;
  mat.color.set(0xa9aebc);
  mat.bumpMap = paving;
  mat.bumpScale = 0.043;
  mat.roughness = 0.77;
  mat.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 plazaPos;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nplazaPos=(modelMatrix*vec4(position,1.)).xyz;',
      );
    s.fragmentShader =
      'varying vec3 plazaPos;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec2 pos=plazaPos.xz;
      float stone=clamp(diffuseColor.g*6.,0.,1.);
      vec3 wetNormal=inverseTransformDirection(normal,viewMatrix);
      vec3 lampRay=reflect(normalize(plazaPos-cameraPosition),normalize(mix(vec3(0.,1.,0.),wetNormal,.098)));
      vec2 hit=pos+lampRay.xz*4.72/max(.045,lampRay.y);
      vec2 delta=mod(hit+vec2(1.08,3.),vec2(2.16,6.))-vec2(1.08,3.);
      float mask=1.-smoothstep(12.,17.,abs(hit.x));
      mask*=1.-smoothstep(17.,23.,abs(hit.y));
      float puddle=smoothstep(.17,.86,.50+.21*sin(pos.x*2.9+sin(pos.y*2.))+.28*cos(pos.y*1.45+sin(pos.x)+stone*3.));
      float spec=exp(-dot(delta,delta)*5.)*mask*(.065+.88*puddle);
      vec2 cell=vec2(abs(pos.x)-9.,mod(pos.y,6.)-3.);
      float ao=smoothstep(.04,1.,length(max(abs(cell)-vec2(1.53,1.82),0.)));
      float lane=exp(-.22*pow(abs(abs(pos.x)-6.9),2.))*exp(-cell.y*cell.y*.27);
      float center=1.-smoothstep(17.,23.,abs(pos.y));
      outgoingLight*=mix(1.,.46+.25*ao,center);
      outgoingLight+=center*vec3(.86,.29,.048)*lane*(.09+.21*stone);
      outgoingLight+=vec3(1.,.395,.076)*spec*stone*.62;
      float grazing=1.-clamp(lampRay.y,0.,1.);
      float streak=exp(-17.*delta.x*delta.x-1.1*delta.y*delta.y)*mask*grazing;
      outgoingLight+=vec3(.019,.06,.126)*puddle*grazing;
      outgoingLight+=vec3(.54,.178,.029)*streak*puddle*stone;
      #include <opaque_fragment>`,
      );
  };
  // Combine trim, shutters, balconies and market furniture into a few draws.
  const batches = new Map<T.BufferGeometry, { m: T.Matrix4; c: number }[]>();
  const cube = new T.BoxGeometry(),
    bead = new T.SphereGeometry(0.5, 5, 3),
    column = new T.CylinderGeometry(0.5, 0.5, 1, 6),
    peak = new T.ConeGeometry(0.71, 1, 4).rotateY(Math.PI / 4);
  function part(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    g: T.BufferGeometry = cube,
    rot = 0,
  ) {
    if (!batches.has(g)) batches.set(g, []);
    batches.get(g)!.push({
      m: new T.Matrix4()
        .makeRotationZ(rot)
        .scale(new T.Vector3(w, h, d))
        .setPosition(x, y, z),
      c,
    });
  }
  const brass = 0xcb8b42,
    timber = 0x412733,
    iron = 0x192335,
    canvas = 0xd2ab75;
  for (const side of [-1, 1]) {
    for (let j = -2; j <= 2; j++) {
      if (!j) continue;
      const z = j * 6,
        x = side * 12.82;
      for (let k = 0; k < 2; k++) {
        const y = 3.65 + k * 3;
        part(x, y, z, 1.34, 0.17, 5.62, timber);
        part(x - side * 0.65, y + 0.76, z, 0.095, 0.09, 5.6, brass);
        for (let i = -8; i <= 8; i++) part(x - side * 0.65, y + 0.4, z + i * 0.332, 0.043, 0.72, 0.043, iron);
        for (let i = -1; i <= 1; i++)
          part(x - side * 0.55, y - 0.32, z + i * 2.51, 0.12, 1.19, 0.13, timber, cube, side * 0.66);
      }
      for (let i = -2; i <= 2; i++) part(x + side * 0.14, 2, z + i * 1.18, 0.15, 3.4, 0.15, iron, column);
    }
    for (let j = 0; j < 56; j++) {
      const x = rng.range(-82, 82),
        z = side * rng.range(34, 76),
        h = rng.range(5, 18);
      part(x, h / 2, z, 6, h, 6, rng.pick([0x32304c, 0x2c4357, 0x483244]));
      part(x, h + 1.1, z, 7, 2.4, 7, iron, peak);
      for (let k = 0; k < 4; k++)
        part(x + rng.range(-2, 2), h - rng.range(1.2, 4.7), z - side * 3.02, 0.48, 1, 0.08, brass);
    }
  }
  for (const { x, z } of stalls) {
    if (solo && z === -3) continue;
    const sign = Math.sign(x),
      fx = x - 1.68 * sign;
    for (let j = 0; j < 11; j++) {
      part(fx, 0.5, z - 1.8 + j * 0.36, 0.08, 0.92, 0.348, rng.pick([0x572d28, 0x794131, 0x8c533c]));
      part(fx - 0.11 * sign, 2.16, z - 1.8 + j * 0.36, 0.07, 0.26, 0.35, j % 2 ? brass : canvas, bead);
    }
    for (const y of [0.12, 0.86]) part(fx - 0.045 * sign, y, z, 0.07, 0.085, 4, brass);
    for (const end of [-1, 1]) {
      part(fx, 1.94, z + end * 1.65, 0.25, 0.44, 0.25, brass, column);
      part(fx, 1.93, z + end * 1.65, 0.28, 0.32, 0.28, 0xff764a, bead);
      for (let k = 0; k < 3; k++)
        part(
          fx + sign * 0.29,
          1.31 + k * 0.14,
          z + end * 1.31,
          0.37,
          0.11,
          0.48,
          k === 1 ? canvas : 0x28545a,
        );
    }
  }
  // Twin tiled towers frame the exit, with a high lintel clear of the route.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      part(5.7 * s, 2.1 + 3 * i, -23, 3.1 - i * 0.29, 3.3, 3.2, 0x713138);
      part(5.7 * s, 3.9 + 3 * i, -23, 5.4 - i * 0.45, 1.6, 5.4 - i * 0.45, iron, peak);
      part(5.7 * s, 3.18 + 3 * i, -23, 5.2 - i * 0.45, 0.16, 5.2 - i * 0.45, brass);
      for (let j = -1; j <= 1; j++) part(5.7 * s + j * 0.56, 2.42 + 3 * i, -21.36, 0.36, 1, 0.12, 0xffb254);
    }
    part(5.7 * s, 14, -23, 0.21, 2.6, 0.21, brass, column);
    for (const k of [-1, 1]) part(5.7 * s + k * 1.62, 4.9, -20.9, 0.17, 9.8, 0.18, brass, column);
  }
  part(0, 8.8, -22, 12.5, 0.45, 2, timber);
  part(0, 9.36, -22, 14, 1.1, 3, iron, peak);
  part(0, 9, -22, 14, 0.14, 3, brass);
  for (const [geo, b] of batches) {
    const m = new T.InstancedMesh(geo, new T.MeshLambertMaterial(), b.length);
    b.forEach(({ m: matrix, c }, i) => {
      m.setMatrixAt(i, matrix);
      m.setColorAt(i, new T.Color(c));
    });
    m.receiveShadow = true;
    scene.add(m);
  }
  // A floating, slowly drifting field of sparks. Geometry is immutable between frames.
  const dust = new T.BufferGeometry();
  const positions = new Float32Array(360 * 3);
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = rng.range(-12, 12);
    positions[i + 1] = rng.range(0.3, 7);
    positions[i + 2] = rng.range(-20, 20);
  }
  dust.setAttribute('position', new T.BufferAttribute(positions, 3));
  const sparks = new T.Points(
    dust,
    new T.PointsMaterial({
      color: 0xffc578,
      size: 0.026,
      transparent: true,
      opacity: 0.76,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  scene.add(sparks);
  return (t: number, rain = 0) => {
    (scene.fog as T.FogExp2).density = 0.024 + 0.013 * rain;
    sun.intensity = 2.05 - 0.85 * rain;
    mat.roughness = 0.76 - 0.32 * rain;
    sparks.material.opacity = 0.76 * (1 - rain);
    sky.position.copy(ground.position);
    sparks.position.set(0.72 * Math.sin(t * 0.34), 0.32 * Math.sin(t * 0.62), 0.28 * Math.cos(t * 0.34));
  };
}
