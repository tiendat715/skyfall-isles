// Keyboard, mouse and pointer lock. This module only records what the player is
// doing; the game loop decides what it means.

const MOVE_KEYS = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'jump'
};

export function createInput(canvas) {
  const held = new Set();
  let lookX = 0;
  let lookY = 0;
  let mineClicks = 0;
  let placeClicks = 0;
  let slotRequests = [];
  let wheelNotches = 0;
  let restartRequests = 0;
  let locked = false;
  const lockListeners = [];

  function setLocked(value) {
    locked = value;
    for (const listener of lockListeners) listener(value);
  }

  const onPointerLockChange = () => setLocked(document.pointerLockElement === canvas);

  const onMouseMove = (event) => {
    if (!locked) return;
    lookX += event.movementX || 0;
    lookY += event.movementY || 0;
  };

  const onMouseDown = (event) => {
    if (!locked) return;
    if (event.button === 0) mineClicks += 1;
    if (event.button === 2) placeClicks += 1;
  };

  const onContextMenu = (event) => event.preventDefault();

  const onWheel = (event) => {
    if (!locked) return;
    event.preventDefault();
    wheelNotches += Math.sign(event.deltaY);
  };

  const onKeyDown = (event) => {
    const code = event.code;
    if (code === 'Space') event.preventDefault();
    if (MOVE_KEYS[code]) held.add(code);
    const digit = /^Digit([1-9])$/.exec(code);
    if (digit) slotRequests.push(Number(digit[1]) - 1);
    if (code === 'KeyR') restartRequests += 1;
  };

  const onKeyUp = (event) => {
    held.delete(event.code);
  };

  const onBlur = () => held.clear();

  document.addEventListener('pointerlockchange', onPointerLockChange);
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mousedown', onMouseDown);
  document.addEventListener('contextmenu', onContextMenu);
  document.addEventListener('wheel', onWheel, { passive: false });
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  return {
    get locked() {
      return locked;
    },

    requestLock() {
      if (canvas.requestPointerLock) canvas.requestPointerLock();
    },

    exitLock() {
      if (document.exitPointerLock) document.exitPointerLock();
    },

    onLockChange(listener) {
      lockListeners.push(listener);
    },

    /** Movement intent in the player's own frame, plus held jump. */
    wish() {
      const forward = (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0);
      const strafe = (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
      return { forward, strafe, jump: held.has('Space') };
    },

    takeLook() {
      const delta = { x: lookX, y: lookY };
      lookX = 0;
      lookY = 0;
      return delta;
    },

    takeClicks() {
      const clicks = { mine: mineClicks, place: placeClicks };
      mineClicks = 0;
      placeClicks = 0;
      return clicks;
    },

    takeSlotRequest() {
      const request = slotRequests.length ? slotRequests[slotRequests.length - 1] : -1;
      slotRequests = [];
      return request;
    },

    takeWheel() {
      const notches = wheelNotches;
      wheelNotches = 0;
      return notches;
    },

    /** A restart is asked for and consumed in one go, like a click. */
    takeRestart() {
      const asked = restartRequests > 0;
      restartRequests = 0;
      return asked;
    },

    dispose() {
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('wheel', onWheel);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    }
  };
}
