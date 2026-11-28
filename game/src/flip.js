// The twist's clock: counts the seconds down to the turn, calls out the last
// three, and reports the frame gravity actually flips on. Nothing here knows
// about the player or the camera; the game turns those over.
import { FLIP } from './config.js';

export function createGravityCycle() {
  let remaining = FLIP.interval;
  let lastBeep = -1;

  function reset() {
    remaining = FLIP.interval;
    lastBeep = -1;
  }

  function update(dt) {
    remaining -= dt;

    let flipped = false;
    if (remaining <= 0) {
      remaining = Math.max(0.01, FLIP.interval + remaining);
      lastBeep = -1;
      flipped = true;
    }

    const seconds = Math.max(0, Math.ceil(remaining));
    const warning = remaining <= FLIP.warnSeconds;
    let beep = false;
    if (!flipped && warning && seconds > 0 && seconds !== lastBeep) {
      lastBeep = seconds;
      beep = true;
    }

    return { flipped, beep, seconds, warning };
  }

  return {
    get remaining() {
      return remaining;
    },
    get warning() {
      return remaining <= FLIP.warnSeconds;
    },
    interval: FLIP.interval,
    reset,
    update
  };
}
