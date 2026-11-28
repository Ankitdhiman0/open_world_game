import { CameraMode, MountType } from './worldData';

export interface JetFlightState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  bank: number;
  speed: number;
  throttle: number; // 0..1
  airborne: boolean;
  barrelRollActive: boolean;
  barrelRollDir: -1 | 1;
  barrelRollProgress: number; // 0..1
  barrelRollCooldown: number;
  missileCooldown: number;
}

export interface JetInput {
  throttleUp: boolean;
  throttleDown: boolean;
  pitchUp: boolean;
  pitchDown: boolean;
  yawLeft: boolean;
  yawRight: boolean;
  rollLeft: boolean;
  rollRight: boolean;
  boost: boolean;
}

export const JET_MIN_SPEED = 0;
export const JET_TAKEOFF_SPEED = 20;
export const JET_MAX_SPEED = 92;
export const JET_BOOST_SPEED = 118;
export const BARREL_ROLL_DURATION = 0.65;
export const BARREL_ROLL_COOLDOWN = 0.45;
export const MISSILE_COOLDOWN = 0.35;

export function createInitialJetState(x: number, y: number, z: number, yaw = 0): JetFlightState {
  return {
    x,
    y,
    z,
    yaw,
    pitch: 0,
    bank: 0,
    speed: 0,
    throttle: 0,
    airborne: false,
    barrelRollActive: false,
    barrelRollDir: 1,
    barrelRollProgress: 0,
    barrelRollCooldown: 0,
    missileCooldown: 0,
  };
}

export function triggerBarrelRoll(state: JetFlightState, dir: -1 | 1): boolean {
  if (!state.airborne || state.barrelRollActive || state.barrelRollCooldown > 0) {
    return false;
  }
  state.barrelRollActive = true;
  state.barrelRollDir = dir;
  state.barrelRollProgress = 0;
  return true;
}

export function stepJetFlight(
  state: JetFlightState,
  input: JetInput,
  dt: number,
  groundHeightAt: (x: number, z: number) => number,
  worldRadius: number
): void {
  const clampedDt = Math.min(dt, 0.08);

  if (state.missileCooldown > 0) {
    state.missileCooldown = Math.max(0, state.missileCooldown - clampedDt);
  }
  if (state.barrelRollCooldown > 0) {
    state.barrelRollCooldown = Math.max(0, state.barrelRollCooldown - clampedDt);
  }

  // Throttle & speed
  if (input.throttleUp) {
    state.throttle = Math.min(1, state.throttle + clampedDt * 1.15);
  } else if (input.throttleDown) {
    state.throttle = Math.max(0, state.throttle - clampedDt * 1.05);
  } else if (state.airborne) {
    // Keep cruise throttle alive while airborne so flight feels smooth
    state.throttle = Math.max(0.45, state.throttle);
  }

  const topSpeed = input.boost && state.throttle > 0.5 ? JET_BOOST_SPEED : JET_MAX_SPEED;
  const targetSpeed = state.throttle * topSpeed;
  const accelRate = targetSpeed > state.speed ? 38 : 22;
  if (state.speed < targetSpeed) {
    state.speed = Math.min(targetSpeed, state.speed + accelRate * clampedDt);
  } else {
    state.speed = Math.max(targetSpeed, state.speed - accelRate * clampedDt);
  }

  // Yaw steering
  const turnInput = (input.yawLeft ? 1 : 0) - (input.yawRight ? 1 : 0);
  const turnAuthority = state.airborne ? 1.45 : Math.min(1, state.speed / 12) * 1.1;
  state.yaw += turnInput * turnAuthority * clampedDt;

  // Pitch control (climb / dive)
  const pitchInput = (input.pitchUp ? 1 : 0) - (input.pitchDown ? 1 : 0);
  if (state.airborne) {
    state.pitch = Math.max(-0.68, Math.min(0.68, state.pitch + pitchInput * 1.35 * clampedDt));
    if (pitchInput === 0) {
      // Gentle self-leveling
      state.pitch *= Math.exp(-1.5 * clampedDt);
    }
  } else {
    if (state.speed >= JET_TAKEOFF_SPEED && input.pitchUp) {
      state.airborne = true;
      state.pitch = 0.24;
    } else if (state.speed >= JET_TAKEOFF_SPEED + 6) {
      // Auto-lift smoothly at runway takeoff speed
      state.airborne = true;
      state.pitch = 0.16;
    } else {
      state.pitch = 0;
    }
  }

  // Bank & Barrel Roll
  if (state.barrelRollActive) {
    state.barrelRollProgress += clampedDt / BARREL_ROLL_DURATION;
    if (state.barrelRollProgress >= 1) {
      state.barrelRollActive = false;
      state.barrelRollProgress = 0;
      state.barrelRollCooldown = BARREL_ROLL_COOLDOWN;
      state.bank = 0;
    } else {
      state.bank = state.barrelRollDir * state.barrelRollProgress * Math.PI * 2;
    }
  } else {
    const targetBank = turnInput * (state.airborne ? 0.58 : 0.08);
    state.bank += (targetBank - state.bank) * (1 - Math.exp(-6.5 * clampedDt));
  }

  // Forward velocity vector (Three.js: yaw=0 faces -Z)
  const cosPitch = Math.cos(state.pitch);
  const forwardX = -Math.sin(state.yaw) * cosPitch;
  const forwardY = Math.sin(state.pitch);
  const forwardZ = -Math.cos(state.yaw) * cosPitch;

  state.x += forwardX * state.speed * clampedDt;
  state.y += forwardY * state.speed * clampedDt;
  state.z += forwardZ * state.speed * clampedDt;

  // World boundary soft turn-back
  const distFromCenter = Math.hypot(state.x, state.z);
  if (distFromCenter > worldRadius) {
    const scale = worldRadius / distFromCenter;
    state.x *= scale;
    state.z *= scale;
    // Gently steer inward
    const angleToCenter = Math.atan2(state.x, state.z);
    state.yaw = angleToCenter;
  }

  // Ground / lake surface contact
  const groundY = Math.max(2.1, groundHeightAt(state.x, state.z));
  const minClearance = groundY + 0.75;
  if (state.y <= minClearance) {
    state.y = minClearance;
    if (state.airborne && state.pitch < 0) {
      state.pitch = 0;
    }
    if (state.speed < JET_TAKEOFF_SPEED * 0.7) {
      state.airborne = false;
      state.barrelRollActive = false;
      state.bank = 0;
    }
  }
  state.y = Math.min(165, state.y);
}

export function getNextCameraMode(current: CameraMode, mount: MountType): CameraMode {
  if (mount === 'jet') {
    return current === '3pp' ? 'cockpit' : '3pp';
  }
  return current === '3pp' ? 'fpp' : '3pp';
}

export function normalizeCameraForMount(current: CameraMode, mount: MountType): CameraMode {
  if (mount === 'jet') {
    return current === 'fpp' ? 'cockpit' : current;
  }
  return current === 'cockpit' ? 'fpp' : current;
}

export function checkMissileHit(
  missilePos: { x: number; y: number; z: number },
  targetPos: { x: number; y: number; z: number },
  hitRadius = 4.2
): boolean {
  const dx = missilePos.x - targetPos.x;
  const dy = missilePos.y - targetPos.y;
  const dz = missilePos.z - targetPos.z;
  return dx * dx + dy * dy + dz * dz <= hitRadius * hitRadius;
}
