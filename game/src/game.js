// The rules between the player and the isles: aim, mine, place, pick a block
// from the hotbar, run the gravity clock, collect the six Sky Shards and take a
// heart when the void catches you.
import {
  AIR, BLOCKS, FLIP, GLAZE, HEARTS, HOTBAR, LOOK_SENSITIVITY, PLAYER, SHARD_TOTAL, SKYSHARD
} from './config.js';
import { createGravityCycle } from './flip.js';

const THREE = window.THREE;

export function createGame({ world, player, camera, input, terrain, scene, hud, audio }) {
  const state = { slot: 0, hovered: null, hearts: HEARTS, shards: 0, lost: false, won: false };
  const cycle = createGravityCycle();

  // A thin wireframe box on whatever block the crosshair is over.
  const outlineGeometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004));
  const outline = new THREE.LineSegments(
    outlineGeometry,
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })
  );
  outline.visible = false;
  outline.renderOrder = 2;
  scene.add(outline);

  const forward = new THREE.Vector3();
  const origin = new THREE.Vector3();

  function target() {
    camera.getWorldDirection(forward);
    origin.copy(camera.position);
    const hit = world.raycast(origin, forward, PLAYER.reach);
    if (!hit) return null;
    if (!world.inside(hit.x, hit.y, hit.z)) return null;
    return hit;
  }

  /** Would a block at this cell overlap the player's body? */
  function wouldTrap(x, y, z) {
    const half = PLAYER.halfWidth;
    const p = player.state;
    const overlapX = x + 1 > p.x - half && x < p.x + half;
    const overlapZ = z + 1 > p.z - half && z < p.z + half;
    const overlapY = y + 1 > p.y && y < p.y + PLAYER.height;
    return overlapX && overlapY && overlapZ;
  }

  function finish(kind) {
    state.lost = kind === 'lose';
    state.won = kind === 'win';
    if (state.lost) {
      hud.showOverlay('The isles take you', 'Your last heart went into the void. The Sky Shards are still up there.');
      audio.lose();
    } else {
      hud.showOverlay('All six shards gleam', 'Both faces of Skyfall stripped of their shards. The isles are yours.');
      audio.win();
    }
    input.exitLock();
  }

  function loseHeart() {
    const from = player.state.island;
    state.hearts = Math.max(0, state.hearts - 1);
    hud.setHearts(state.hearts, true);
    hud.flash();
    audio.hurt();
    if (state.hearts <= 0) {
      finish('lose');
      return;
    }
    player.respawn(from);
  }

  function mine() {
    const hit = target();
    if (!hit) return;
    const wasShard = hit.id === SKYSHARD;
    if (!world.set(hit.x, hit.y, hit.z, AIR)) return;
    terrain.rebuildAt(hit.x, hit.z);
    if (!wasShard) return;
    state.shards += 1;
    hud.setShards(state.shards);
    audio.shard();
    if (state.shards >= SHARD_TOTAL) finish('win');
  }

  function place() {
    const hit = target();
    if (!hit) return;
    const x = hit.x + hit.normal[0];
    const y = hit.y + hit.normal[1];
    const z = hit.z + hit.normal[2];
    if (!world.inside(x, y, z)) return;
    if (world.get(x, y, z) !== AIR) return;
    if (wouldTrap(x, y, z)) return;
    const id = HOTBAR[state.slot];
    if (world.set(x, y, z, id)) {
      terrain.rebuildAt(x, z);
      if (id === GLAZE) terrain.rebuildAt(x, z);
    }
  }

  function paintSlot(index) {
    if (!hud.slots) return;
    const buttons = hud.slots.children;
    for (let i = 0; i < buttons.length; i += 1) {
      buttons[i].classList.toggle('active', i === index);
    }
  }

  function buildHotbar() {
    if (!hud.slots) return;
    hud.slots.innerHTML = '';
    HOTBAR.forEach((id, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'slot';
      button.title = BLOCKS[id].name;
      button.innerHTML = `<span class="swatch" style="background:${BLOCKS[id].swatch}"></span>`
        + `<span class="label">${BLOCKS[id].name}</span>`
        + `<span class="key">${index + 1}</span>`;
      hud.slots.appendChild(button);
    });
    paintSlot(state.slot);
  }

  function selectSlot(index) {
    if (index < 0 || index >= HOTBAR.length) return;
    state.slot = index;
    paintSlot(index);
    if (hud.blockName) hud.blockName.textContent = BLOCKS[HOTBAR[index]].name;
  }

  function updateHud(hit) {
    if (hud.blockName) {
      hud.blockName.textContent = hit ? BLOCKS[hit.id].name : BLOCKS[HOTBAR[state.slot]].name;
    }
    if (hud.targeted) hud.targeted.classList.toggle('empty', !hit);
    if (hud.targeted) hud.targeted.textContent = hit ? BLOCKS[hit.id].name : 'open sky';
  }

  /** Put the world, the player and the clock back to the top of a fresh run. */
  function restart() {
    world.generate();
    terrain.rebuildAll();
    player.reset('lower');
    cycle.reset();
    state.hearts = HEARTS;
    state.shards = 0;
    state.lost = false;
    state.won = false;
    hud.setHearts(state.hearts);
    hud.setShards(0);
    hud.setTimer(FLIP.interval, false);
    hud.setGravity(1);
    hud.hideOverlay();
    syncCamera();
  }

  /** The camera follows the body and the roll the gravity turn has reached. */
  function syncCamera() {
    const p = player.state;
    const v = player.view();
    camera.position.set(p.x, p.y + PLAYER.eye, p.z);
    camera.rotation.set(v.pitch, v.yaw, v.roll, 'YXZ');
  }

  function update(dt, active) {
    if (state.lost || state.won) {
      if (input.takeRestart()) restart();
      syncCamera();
      return;
    }
    if (!active) {
      syncCamera();
      return;
    }

    const look = input.takeLook();
    if (look.x || look.y) player.applyLook(look.x, look.y, LOOK_SENSITIVITY);

    const clock = cycle.update(dt);
    if (clock.flipped) {
      player.setGravity(-player.state.gravityDir);
      hud.setGravity(player.state.gravityDir);
      audio.flip();
    }
    if (clock.beep) audio.warn(clock.seconds);
    hud.setTimer(clock.seconds, clock.warning);

    const result = player.update(dt, input.wish());
    if (result.fell) loseHeart();

    syncCamera();

    const wheel = input.takeWheel();
    if (wheel) {
      const next = (state.slot + wheel + HOTBAR.length) % HOTBAR.length;
      selectSlot(next);
    }
    const requested = input.takeSlotRequest();
    if (requested >= 0) selectSlot(requested);

    const clicks = input.takeClicks();
    if (clicks.mine) mine();
    if (clicks.place) place();

    const hit = target();
    state.hovered = hit;
    if (hit) {
      outline.visible = true;
      outline.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    } else {
      outline.visible = false;
    }
    updateHud(hit);
  }

  return {
    state,
    cycle,
    buildHotbar,
    selectSlot,
    update,
    syncCamera,
    restart,
    outline,
    target,
    mine,
    place
  };
}
