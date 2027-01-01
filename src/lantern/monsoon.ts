import * as T from 'three';
import { createRng } from '../core/rng';
import { hz } from '../../shared/royale';
import { indoors } from './market';
import type { LanternRun } from './run';
export function monsoon(scene: T.Scene) {
  const rng = createRng('storm');
  const drops = Array.from({ length: 2450 }, () => [
    rng.range(-13, 13),
    rng.range(0, 9),
    rng.range(-19, 19),
    rng.range(6, 10),
  ]);
  const geom = new T.BufferGeometry(),
    points = new T.BufferAttribute(new Float32Array(6 * drops.length), 3);
  geom.setAttribute('position', points);
  // Constant seed buffers let the GPU animate each streak between game ticks.
  const motion=new T.Float32BufferAttribute(new Float32Array(6*drops.length),3);
  geom.setAttribute('rainfall',motion);
  drops.forEach(([x,y,z,speed],i)=>{
    for(let end=0;end<2;end++){
      points.setXYZ(2*i+end,x,y,z);
      motion.setXYZ(2*i+end,speed,end,Math.abs(Math.abs(x)-9)<1.8?3.5:0);
    }
  });
  const clock={value:0};
  const rainMaterial=new T.LineBasicMaterial({color:0xadd5f7,transparent:true,opacity:.23,depthWrite:false});
  rainMaterial.onBeforeCompile=shader=>{
    shader.uniforms.fallTime=clock;
    shader.vertexShader='attribute vec3 rainfall;uniform float fallTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      float h=9.-mod(position.y+fallTime*rainfall.x,9.);
      vec3 transformed=vec3(position.x+(.8-h)*.063+rainfall.y*.019,
        (h<rainfall.z?-1.:h)-rainfall.y*.29, position.z);`);
  };
  const rain = new T.LineSegments(geom,rainMaterial);
  rain.frustumCulled = false;
  scene.add(rain);
  const ripples = new T.InstancedMesh(
    new T.RingGeometry(0.88, 1, 12).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xc4e6fb, transparent: true, opacity: 0.29, depthWrite: false }),
    160,
  );
  ripples.frustumCulled = false;
  scene.add(ripples);
  const m = new T.Matrix4();
  return (r: LanternRun | undefined, reduced: boolean, quality: number, seconds=0) => {
    rain.visible = ripples.visible = !!r;
    if (!r) return;
    const intensity = r.rain,
      time = clock.value=seconds;
    const count = Math.floor((quality === 0 || reduced ? 950 : 2450) * intensity);
    rain.geometry.setDrawRange(0, 2 * count);
    ripples.count = 0;
    for (let i = 0; i < Math.min(count,720)&&ripples.count<160; i++) {
      const [a, b, z, v] = drops[i],
        y = 9 - ((b + time * v) % 9),
        x = a + (0.8 - y) * 0.063;
      const ceiling = indoors(x, z) || Math.abs(Math.abs(x) - 9) < 1.8 ? 3.5 : 0;
      const h = y < ceiling ? -1 : y;
      if (i < 720 && h >= 0 && h < 1.65 && ripples.count < 160) {
        const scale = 0.022 + (0.09 * h) / 1.65;
        ripples.setMatrixAt(ripples.count++, m.makeScale(scale, 1, scale).setPosition(x, 0.029, z));
      }
    }
    ripples.instanceMatrix.clearUpdateRanges();
    if(ripples.count)ripples.instanceMatrix.addUpdateRange(0,16*ripples.count);
    ripples.instanceMatrix.needsUpdate = true;
  };
}
export function lanterns(root: T.Group) {
  const props = Array.from({ length: 4 }, () => {
    const g = new T.Group();
    const glass = new T.Mesh(
      new T.CylinderGeometry(0.19, 0.185, 0.45, 12),
      new T.MeshBasicMaterial({ color: 0xff733b }),
    );
    glass.position.y = 1.36;
    g.add(glass);
    const brass = new T.MeshStandardMaterial({ color: 0xb37b2d, metalness: 0.35, roughness: 0.48 });
    for (const y of [1.09, 1.63]) {
      const collar = new T.Mesh(new T.CylinderGeometry(0.23, 0.23, 0.09, 12), brass);
      collar.position.y = y;
      g.add(collar);
    }
    const pole = new T.Mesh(new T.CylinderGeometry(0.042, 0.088, 1.09, 9), brass);
    pole.position.y = 0.54;
    g.add(pole);
    const parts = new T.InstancedMesh(
      new T.TetrahedronGeometry(0.071),
      new T.MeshBasicMaterial({ color: 0xffc673 }),
      20,
    );
    parts.frustumCulled = false;
    g.add(parts);
    root.add(g);
    return { g, parts, glass };
  });
  const dummy = new T.Object3D();
  return (r: LanternRun) => {
    props.forEach(({ g, parts, glass }, i) => {
      const lamp = r.lamps[i],
        age = (r.tick - lamp.broken) / hz;
      g.position.set(lamp.x, 0, lamp.z);
      glass.visible = lamp.broken < 0;
      parts.visible = !glass.visible && age < 1.3;
      g.children[2].visible = glass.visible;
      if (parts.visible)
        for (let j = 0; j < 20; j++) {
          const a = j * 2.4,
            speed = 1 + (j % 4) * 0.49;
          dummy.position.set(
            Math.cos(a) * age * speed,
            Math.max(0.04, 1.36 + age * (j % 5) - 7 * age * age),
            Math.sin(a) * age * speed,
          );
          dummy.rotation.set(age * j, a, age * 11);
          dummy.scale.setScalar(Math.min(1, 3 * (1.3 - age)));
          dummy.updateMatrix();
          parts.setMatrixAt(j, dummy.matrix);
        }
      parts.instanceMatrix.needsUpdate = true;
    });
  };
}
