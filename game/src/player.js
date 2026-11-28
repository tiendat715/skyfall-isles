// The player: a capsule-ish box that walks, jumps and falls, resolving each axis
// against the block grid so it slides along walls instead of sticking. Gravity
// has a direction, so when the isles turn over the body falls the other way and
// the camera rolls with it while the controls keep answering the same way.
import { FLIP, PLAYER, VOID } from './config.js';

const EPSILON = 1e-4;
const MAX_FALL = 40;

export function createPlayer(world) {
  const state = {
    x: world.spawn.x,
    y: world.spawn.y,
    z: world.spawn.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    rollFrom: 0,
    rollClock: FLIP.rollSeconds,
    gravityDir: 1,   // +1 falls down onto the lower island, -1 falls up onto the upper one
    onGround: false,
    island: 'lower'
  };

  /** Does the player's box overlap any solid block at this position? */
  function blockedAt(x, y, z) {
    const half = PLAYER.halfWidth;
    const x0 = Math.floor(x - half);
    const x1 = Math.floor(x + half - EPSILON);
    const y0 = Math.floor(y);
    const y1 = Math.floor(y + PLAYER.height - EPSILON);
    const z0 = Math.floor(z - half);
    const z1 = Math.floor(z + half - EPSILON);
    for (let by = y0; by <= y1; by += 1) {
      for (let bz = z0; bz <= z1; bz += 1) {
        for (let bx = x0; bx <= x1; bx += 1) {
          if (world.isSolid(bx, by, bz)) return true;
        }
      }
    }
    return false;
  }

  function spawnOn(island) {
    const spawn = island === 'upper' ? world.spawnUpper : world.spawn;
    state.x = spawn.x;
    state.y = spawn.y;
    state.z = spawn.z;
    state.vx = 0;
    state.vy = 0;
    state.vz = 0;
    state.onGround = false;
    state.island = island;
  }

  /** A fresh start: both feet on the lower island, gravity falling down. */
  function reset(island = 'lower') {
    state.yaw = 0;
    state.pitch = 0;
    state.roll = 0;
    state.rollFrom = 0;
    state.rollClock = FLIP.rollSeconds;
    state.gravityDir = 1;
    spawnOn(island);
  }

  /** Put the player back on the island they last stood on, still shaken. */
  function respawn(island) {
    spawnOn(island);
    state.pitch = 0;
  }

  /** Turn gravity over; the camera starts its roll from wherever it is now. */
  function setGravity(dir) {
    if (dir === state.gravityDir) return;
    state.gravityDir = dir;
    state.rollFrom = state.roll;
    state.rollClock = 0;
    state.vy = 0;
    state.onGround = false;
  }

  /** Slide along one axis, stopping at the first block in the way. */
  function moveAxis(axis, amount) {
    if (amount === 0) return;
    const g = state.gravityDir;
    let remaining = amount;
    while (Math.abs(remaining) > EPSILON) {
      const step = Math.sign(remaining) * Math.min(Math.abs(remaining), 0.15);
      state[axis] += step;
      if (blockedAt(state.x, state.y, state.z)) {
        state[axis] -= step;
        if (axis === 'y') {
          if (Math.sign(step) === -g) state.onGround = true;
          state.vy = 0;
        } else if (axis === 'x') {
          state.vx = 0;
        } else {
          state.vz = 0;
        }
        return;
      }
      remaining -= step;
    }
  }

  /**
   * Advance one step. `wish.forward` and `wish.strafe` are -1..1 in the player's
   * own frame, `wish.jump` is a held boolean. Returns { fell: true } once the body
   * has dropped out of the sky on either side.
   */
  function update(dt, wish) {
    const g = state.gravityDir;
    // Upside down, the camera is rolled half a turn, so "right" on the screen is
    // the world's left: mirror the strafe axis and the mouse turn to keep both
    // feet and controls agreeing with what the player sees.
    const turn = g < 0 ? -1 : 1;
    const sin = Math.sin(state.yaw);
    const cos = Math.cos(state.yaw);

    let dx = -sin * wish.forward + cos * wish.strafe * turn;
    let dz = -cos * wish.forward - sin * wish.strafe * turn;
    const length = Math.hypot(dx, dz);
    if (length > 1) {
      dx /= length;
      dz /= length;
    }

    state.vx = dx * PLAYER.speed;
    state.vz = dz * PLAYER.speed;

    // Probe one hair in the direction gravity pulls: the floor below the feet,
    // or the ceiling above the head once the world has turned over.
    state.onGround = blockedAt(state.x, state.y - g * 0.04, state.z) && state.vy * g <= 0;
    if (wish.jump && state.onGround) {
      state.vy = -g * PLAYER.jump;
      state.onGround = false;
    }

    state.vy -= PLAYER.gravity * g * dt;
    state.vy = Math.max(-MAX_FALL, Math.min(MAX_FALL, state.vy));

    moveAxis('x', state.vx * dt);
    moveAxis('z', state.vz * dt);
    moveAxis('y', state.vy * dt);

    if (state.onGround) state.island = g > 0 ? 'lower' : 'upper';

    const goal = g < 0 ? Math.PI : 0;
    state.rollClock = Math.min(FLIP.rollSeconds, state.rollClock + dt);
    const k = state.rollClock / FLIP.rollSeconds;
    const eased = k * k * (3 - 2 * k);
    state.roll = state.rollFrom + (goal - state.rollFrom) * eased;

    if (state.y < VOID.below || state.y > VOID.above) return { fell: true };
    return {};
  }

  function applyLook(deltaX, deltaY, sensitivity) {
    const turn = state.gravityDir < 0 ? -1 : 1;
    state.yaw -= deltaX * sensitivity * turn;
    state.pitch -= deltaY * sensitivity;
    const limit = Math.PI / 2 - 0.02;
    if (state.pitch > limit) state.pitch = limit;
    if (state.pitch < -limit) state.pitch = -limit;
  }

  /** The camera's own angles: pitch follows gravity, roll follows the turn. */
  function view() {
    const tilt = 1 - (2 * state.roll) / Math.PI;
    return { pitch: state.pitch * tilt, yaw: state.yaw, roll: state.roll };
  }

  return { state, update, reset, respawn, setGravity, applyLook, view, blockedAt };
}
