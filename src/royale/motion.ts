import * as T from 'three';

export function turnTowards(from: number, to: number, dt: number) {
  const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + T.MathUtils.clamp(delta, -dt * 12, dt * 12);
}

// The source GLB is Z-up. Express each joint's bend in upright character
// coordinates, then convert it to the parent's bind space once at setup.
export function playerMotion(mesh: T.SkinnedMesh) {
  function joint(name: string) {
    const bone = mesh.skeleton.getBoneByName(name)!;
    const rest = bone.quaternion.clone();
    const basis = bone.parent!.getWorldQuaternion(new T.Quaternion());
    const inverse = basis.clone().invert();
    const angles = new T.Euler(0, 0, 0, 'YXZ');
    const q = new T.Quaternion();
    return (x: number, y = 0, z = 0) => {
      q.setFromEuler(angles.set(x, y, z));
      bone.quaternion.copy(inverse).multiply(q).multiply(basis).multiply(rest);
    };
  }
  const torso = joint('Skeleton_torso_joint_2');
  const head = joint('Skeleton_neck_joint_1');
  const limbs = ['L', 'R'].map((side, i) => ({
    sign: i ? -1 : 1,
    hip: joint('leg_joint_' + side + '_1'),
    knee: joint('leg_joint_' + side + '_2'),
    foot: joint('leg_joint_' + side + '_3'),
    shoulder: joint(i ? 'Skeleton_arm_joint_R' : 'Skeleton_arm_joint_L__4_'),
    elbow: joint(i ? 'Skeleton_arm_joint_R__2_' : 'Skeleton_arm_joint_L__3_'),
  }));
  // Probe the soles after skinning so the planted foot stays on the plaza
  // through changes in stride length, knee flexion and landing compression.
  const positions = mesh.geometry.getAttribute('position');
  const soles: number[] = [];
  for (let i = 0; i < positions.count; i++) {
    if (positions.getZ(i) < 0.025) soles.push(i);
  }
  const point = new T.Vector3();

  let phase = 0, pace = 0, flight = 0, impact = 0, airborne = false;
  return (speed: number, height: number, dt: number, time: number) => {
    pace = T.MathUtils.damp(pace, speed, 14, dt);
    const stride = Math.min(1, pace / 2.55);
    const run = T.MathUtils.smoothstep(pace, 2.55, 5.6);
    const up = height > 0.015;
    if (airborne && !up) impact = 1;
    else impact *= Math.exp(-11 * dt);
    airborne = up;
    flight = T.MathUtils.damp(flight, up ? 1 : 0, 18, dt);
    phase += dt * Math.PI * 2 * pace / (2.04 + run * 1.06) * (1 - flight);
    const gait = stride * (1 - flight);
    const breath = Math.sin(time * 2.1) * (1 - stride);
    const swing = Math.cos(phase) * gait;
    const lean = 0.025 + run * 0.24 + impact * 0.22 + flight * 0.1;
    torso(lean + breath * 0.018, -swing * 0.14, 0.028 * swing);
    head(-lean * 0.8, swing * 0.12 + breath * 0.05);
    for (const limb of limbs) {
      const s = limb.sign;
      const lift = Math.max(0, -s * Math.sin(phase)) * gait;
      const bend = lift * (0.66 + run * 0.67) + impact * 0.7 + flight * (s > 0 ? 0.85 : 0.55);
      const thigh = -s * swing * (0.49 + run * 0.23) - bend * 0.53 - s * flight * 0.36;
      limb.hip(thigh);
      limb.knee(bend);
      limb.foot(-0.76 * (thigh + bend) + 0.24 * lift);
      limb.shoulder(s * (swing * (0.38 + 0.28 * run) + flight * 0.43) - lean,
        0, -s * (0.98 - flight * 0.38 - breath * 0.012));
      limb.elbow(-0.1 - 0.74 * run - 0.23 * flight - 0.12 * stride);
    }
    mesh.skeleton.bones[0].updateWorldMatrix(true, true);
    mesh.updateWorldMatrix(true, false);
    mesh.updateMatrixWorld(true);
    let floor = Infinity;
    for (const i of soles) {
      mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
      floor = Math.min(floor, point.y);
    }
    const origin = mesh.getWorldPosition(point).y;
    const suspension = run * gait * 0.075 * Math.cos(phase) ** 2;
    return (origin - floor + suspension) * (1 - flight);
  };
}
