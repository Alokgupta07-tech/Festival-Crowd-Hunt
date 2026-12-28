import { hz, type Body } from '../../shared/royale';
import * as T from 'three';

export function turnTowards(from: number, to: number, dt: number) {
  const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + T.MathUtils.clamp(delta, -dt * 12, dt * 12);
}

// The rig is Y-up. Express each joint's bend in upright character
// coordinates, then convert it to the parent's bind space once at setup.
export function playerMotion(mesh: T.SkinnedMesh, crowd = false) {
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
  const pelvis = joint('Pelvis');
  const torso = joint('Chest');
  const head = joint('Head');
  const limbs = ['L', 'R'].map((side, i) => ({
    sign: i ? -1 : 1,
    hip: joint('Hip' + side),
    knee: joint('Knee' + side),
    foot: joint('Ankle' + side),
    shoulder: joint('Shoulder' + side),
    elbow: joint('Elbow' + side),
  }));
  // Probe the soles after skinning so the planted foot stays on the plaza
  // through changes in stride length, knee flexion and landing compression.
  const positions = mesh.geometry.getAttribute('position');
  const soles: number[] = [];
  for (let i = 0; i < positions.count; i++) {
    if (positions.getY(i) < 0.025) soles.push(i);
  }
  const point = new T.Vector3();

  let heading: number | undefined,
    turn = 0,
    accel = 0;
  let crouch = 0,
    aim = 0,
    bank = 0,
    reloadBlend = 0,
    phase = 0,
    pace = 0,
    flight = 0,
    impact = 0,
    airborne = false;
  return (
    speed: number,
    height: number,
    dt: number,
    time: number,
    armed = false,
    reload = false,
    state: Partial<Body> = {},
  ) => {
    const age = time - (state.motionAt ?? -100) / hz;
    const hit = Math.max(0, 1 - Math.abs(time - (state.hitAt ?? -100) / hz) * 4);
    const event = (m: string, seconds: number) =>
      state.motion === m && age >= 0 && age < seconds ? Math.sin((Math.PI * age) / seconds) : 0;
    const pickup = state.kneel ? 0.68 + 0.1 * Math.sin(time * 6) : event('pickup', 0.64),
      attack = event('melee', 0.48),
      toss = event('grenade', 0.68),
      wave = event('emote', 2.4);
    const bow = event('bow', 2.4),
      clap = event('clap', 2.4),
      salute = event('salute', 2.4),
      pointing = event('point', 2.4),
      dance = event('dance', 2.4),
      cheer = event('cheer', 2.4),
      shrug = event('shrug', 2.4);
    const beat = Math.sin(age * 8) * dance,
      pulse = (clap * (1 + Math.cos(age * 17))) / 2;
    const kick = Math.max(0, 1 - Math.abs(time - (state.firedAt ?? -100) / hz) * 6) ** 2;
    const angle = state.yaw ?? 0,
      delta = angle - (heading ?? angle);
    heading = angle;
    turn = T.MathUtils.damp(
      turn,
      T.MathUtils.clamp(Math.atan2(Math.sin(delta), Math.cos(delta)) / Math.max(dt, 0.001), -5, 5),
      11,
      dt,
    );
    accel = T.MathUtils.damp(accel, T.MathUtils.clamp(speed - pace, -2, 2), 8, dt);
    const slide = (state.slide ?? 0) / 14;
    const yaw = (state.moveYaw ?? 0) - (state.yaw ?? 0);
    const strafe = Math.sin(yaw),
      walkDir = Math.cos(yaw);
    crouch = T.MathUtils.damp(crouch, state.stance === 'crouch' ? 1 : 0, 13, dt);
    aim = T.MathUtils.damp(aim, armed ? 1 : 0, 17, dt);
    bank = T.MathUtils.damp(bank, state.lean ?? 0, 13, dt);
    reloadBlend = T.MathUtils.damp(reloadBlend, reload ? 1 : 0, 12, dt);

    pace = T.MathUtils.damp(pace, speed, 14, dt);
    const stride = Math.min(1, pace / 2.55);
    const run = T.MathUtils.smoothstep(pace, 2.55, 5.6);
    const up = height > 0.015;
    if (airborne && !up) impact = 1;
    else impact *= Math.exp(-11 * dt);
    airborne = up;
    flight = T.MathUtils.damp(flight, up ? 1 : 0, 18, dt);
    phase += ((dt * Math.PI * 2 * pace) / (2.04 + run * 1.06)) * (1 - flight);
    if (crowd) phase = time * Math.PI * 1.7;
    const gait = stride * (1 - flight);
    const breath = Math.sin(time * 2.1) * (1 - stride);
    const swing = Math.cos(phase) * gait;
    const shift = Math.sin(phase) * gait * (1 - crouch * 0.6);
    pelvis(0, 0.09 * swing * walkDir + 0.18 * beat, 0.045 * shift + 0.085 * beat);
    const lean =
      bow * 0.78 +
      accel * 0.055 * walkDir -
      kick * 0.09 +
      0.6 * event('vault', 0.45) +
      0.55 * event('mantle', 0.9) +
      crouch * 0.37 -
      slide * 0.62 +
      pickup * 0.67 +
      attack * 0.25 -
      hit * 0.15 * Math.cos(state.hitFrom ?? 0) +
      0.025 +
      run * 0.24 +
      impact * 0.22 +
      flight * 0.1;
    torso(
      lean + breath * 0.018,
      -swing * 0.23 + turn * 0.035 + beat * 0.23 + attack * 0.7 - strafe * gait * 0.23,
      0.028 * swing +
        bank * 0.38 +
        hit * 0.24 * Math.sin(state.hitFrom ?? 0) -
        turn * 0.028 * gait -
        0.065 * shift,
    );
    head(
      -lean * 0.8 + bow * 0.54,
      turn * 0.085 + swing * 0.12 + breath * 0.05 + strafe * gait * 0.27,
      -bank * 0.22,
    );
    for (const limb of limbs) {
      const s = limb.sign;
      const climb = state.vault && state.motion === 'ladder' ? 1 : 0;
      const pull = event('mantle', 0.9) + event('vault', 0.45);
      const lift = climb
        ? 0.66 + s * 0.45 * Math.sin(time * 7)
        : pull * 0.86 + Math.max(0, -s * Math.sin(phase)) * gait;
      const bend =
        dance * 0.32 +
        beat * 0.23 +
        crouch * 1.55 +
        pickup * 0.65 +
        lift * (0.66 + run * 0.67) +
        impact * 0.7 +
        flight * (s > 0 ? 0.85 : 0.55);
      const thigh =
        -slide * 0.45 - s * walkDir * swing * (0.49 + run * 0.23) - bend * 0.53 - s * flight * 0.36;
      limb.hip(thigh, 0, -s * strafe * swing * 0.39);
      limb.knee(bend);
      limb.foot(-0.76 * (thigh + bend) + 0.24 * lift + 0.13 * lift * Math.sin(phase) * s);
      const drift = s * (swing * (0.38 + 0.28 * run) + flight * 0.43) - lean;
      const gesture = s > 0 ? wave : 0,
        action = s < 0 ? attack + toss : 0;
      const stroke = state.swim ? Math.sin(time * 5 + s * 1.57) * 1.35 : 0;
      const liftArm = climb
        ? 0.83 + s * 0.19 * Math.cos(time * 7)
        : pull
          ? 0.52 * pull
          : height > 2 && state.floor === 0
            ? 1
            : 0;
      limb.shoulder(
        T.MathUtils.lerp(drift, -0.78 - lean + reloadBlend * (0.4 + s * 0.25 * Math.sin(time * 9)), aim) -
          gesture * 2.35 -
          action * 1.05 +
          stroke -
          liftArm * 2.4 -
          kick * 0.15 -
          clap * 0.94 -
          cheer * 2.7 -
          dance * 1.2 -
          s * beat * 0.62 -
          (s > 0 ? salute * 1.32 + pointing * 1.55 : 0),
        -s * (aim * 0.22 + clap * 0.09 + pulse * 0.29),
        s * (flight * 0.38 - 0.04 - aim * 0.09) +
          gesture * Math.sin(time * 11) * 0.36 +
          s * (shrug * 0.7 + cheer * 0.45 + dance * 0.68 + salute * 0.23),
      );
      limb.elbow(
        -0.1 -
          (1 - aim) * (0.74 * run + 0.23 * flight + 0.12 * stride) -
          aim * (0.84 + 0.44 * reloadBlend) -
          gesture * 0.67 +
          action * 0.32 -
          (s > 0 ? salute * 1.48 : 0) -
          shrug * 1.32 -
          clap * 0.65 -
          dance * 0.7 -
          kick * 0.17,
      );
    }
    if (crowd) return -0.018 * swing * swing;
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
