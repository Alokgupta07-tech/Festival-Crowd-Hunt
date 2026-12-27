import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { SkinnedMesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { playerMotion, turnTowards } from '../../src/royale/motion';
import { fitMask } from '../../src/royale/mask';

it('takes the short turn across the angle seam and limits facing speed', () => {
  expect(turnTowards(Math.PI - 0.1, -Math.PI + 0.1, 0.05)).toBeCloseTo(Math.PI + 0.1);
  expect(turnTowards(0, Math.PI, 0.05)).toBeCloseTo(0.6);
});

it('grounds the shipped rig through walking, sprinting and jump recovery', async () => {
  const bytes = readFileSync('src/royale/human.glb');
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '');
  const mesh = scene.getObjectByName('Cesium_Man') as SkinnedMesh;
  mesh.skeleton.pose();
  scene.updateMatrixWorld(true);
  expect(fitMask(mesh).parent?.name).toBe('Skeleton_neck_joint_2');
  const pose = playerMotion(mesh);
  scene.scale.setScalar(1.27);
  scene.rotation.y = 1.2;
  const positions = mesh.geometry.getAttribute('position');
  const point = new Vector3();
  let tick = 0;
  function sample(speed: number, height = 0) {
    scene.position.x += speed / 60;
    scene.position.y = height + pose(speed, height, 1 / 60, ++tick / 60);
    scene.updateMatrixWorld(true);
    let min = Infinity;
    for (let i = 0; i < positions.count; i++) {
      if (positions.getZ(i) < 0.09)
        min = Math.min(min, mesh.localToWorld(mesh.getVertexPosition(i, point)).y);
    }
    return min;
  }
  for (let i = 0; i < 60; i++) expect(Math.abs(sample(2.55))).toBeLessThan(0.01);
  const sprint = Array.from({ length: 60 }, () => sample(5.6));
  expect(Math.min(...sprint)).toBeLessThan(0.01);
  expect(Math.max(...sprint)).toBeLessThan(0.09);
  for (let i = 0; i < 12; i++) expect(sample(3, 0.6)).toBeGreaterThan(0.5);
  for (let i = 0; i < 40; i++) sample(0);
  expect(Math.abs(sample(0))).toBeLessThan(0.01);
});
