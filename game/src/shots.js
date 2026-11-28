// The four staged scenes behind ?shot=start|play|flip|end&seed=N. Each one is the
// real game rendered from a fixed camera; the play scene edits the islands with
// the same block store a player would, and the HUD is set to the moment it shows.
import {
  AIR, BRICK, CANOPY, DECK, FLIP, GLAZE, GLOWSHARD, HEARTS, LOAM, ROCK, SAND, TIMBER, TURF, WORLD
} from './config.js';

// Staging works on the lower island only: everything this high is the upper one.
const LOWER_CEILING = WORLD.lowerSurface + 18;

/** Terrain height in one column, ignoring trunks and leaves so staging lands on the ground. */
function groundHeight(world, x, z, fromY = LOWER_CEILING) {
  for (let y = fromY; y >= 0; y -= 1) {
    const id = world.get(x, y, z);
    if (id !== AIR && id !== CANOPY && id !== TIMBER) return y;
  }
  return -1;
}

/** Strip everything above the terrain in a rectangle: trees included. */
function clearSky(world, x0, z0, width, depth, height) {
  for (let z = z0; z < z0 + depth; z += 1) {
    for (let x = x0; x < x0 + width; x += 1) {
      const ground = groundHeight(world, x, z);
      if (ground < 0) continue;
      for (let y = ground + 1; y < Math.min(LOWER_CEILING, ground + height); y += 1) {
        world.set(x, y, z, AIR);
      }
    }
  }
}

/** Flatten a yard to one level, filling hollows and shaving bumps, then clear the air above it. */
function levelArea(world, x0, z0, width, depth, level) {
  for (let z = z0; z < z0 + depth; z += 1) {
    for (let x = x0; x < x0 + width; x += 1) {
      if (groundHeight(world, x, z) < 0) continue;
      for (let y = level + 1; y <= groundHeight(world, x, z); y += 1) world.set(x, y, z, AIR);
      for (let y = Math.max(0, level - 4); y < level; y += 1) {
        if (world.get(x, y, z) === AIR) world.set(x, y, z, LOAM);
      }
      world.set(x, level, z, TURF);
      for (let y = level + 1; y < Math.min(LOWER_CEILING, level + 14); y += 1) world.set(x, y, z, AIR);
    }
  }
}

function clearBox(world, x0, y0, z0, width, height, depth) {
  for (let y = y0; y < y0 + height; y += 1) {
    for (let z = z0; z < z0 + depth; z += 1) {
      for (let x = x0; x < x0 + width; x += 1) {
        world.set(x, y, z, AIR);
      }
    }
  }
}

/** Cut a stepped quarry, lay a deck path and raise a brick wall with a window. */
function dressIsland(world) {
  const bx = Math.floor(world.spawn.x) - 2;
  const bz = Math.floor(world.spawn.z);
  const top = groundHeight(world, bx, bz);
  if (top < 2) return { bx, bz, top: Math.floor(world.spawn.y) };

  // A level yard around the dig, reaching past the camera.
  levelArea(world, bx - 9, bz - 6, 20, 24, top);
  clearSky(world, bx - 9, bz - 6, 20, 24, 14);

  // A quarry that steps down away from the camera: shallow lip first, deepest
  // rows at the back, with the stone layers and glowshard seams left showing.
  const depthFor = (dz) => (dz < 2 ? 3 : dz < 4 ? 2 : 1);
  for (let dz = 0; dz < 6; dz += 1) {
    const depth = depthFor(dz);
    clearBox(world, bx, top - depth + 1, bz + dz, 6, depth, 1);
  }
  world.set(bx + 1, top - 2, bz, GLOWSHARD);
  world.set(bx + 4, top - 2, bz, GLOWSHARD);
  world.set(bx + 2, top - 2, bz + 1, GLOWSHARD);
  world.set(bx + 3, top - 1, bz + 2, ROCK);

  // A deck path leading up to the quarry's near lip.
  for (let dx = 1; dx <= 4; dx += 1) {
    world.set(bx + dx, top, bz + 8, dx % 2 === 0 ? DECK : SAND);
  }

  // A brick wall with a frostglaze window, one block west of the quarry.
  for (let dz = 0; dz < 5; dz += 1) {
    for (let dy = 1; dy <= 3; dy += 1) {
      const window = dz >= 1 && dz <= 3 && dy === 2;
      world.set(bx - 2, top + dy, bz + dz, window ? GLAZE : BRICK);
    }
  }

  // Two brick posts on the far lip to frame the dig.
  for (let dy = 1; dy <= 2; dy += 1) {
    world.set(bx + 7, top + dy, bz - 1, BRICK);
    world.set(bx - 1, top + dy, bz + 6, BRICK);
  }

  return { bx, bz, top };
}

/** Put the shared HUD at the state this scene is meant to show. */
function paintHud(hud, { hearts = HEARTS, shards = 0, seconds = 27, warning = false, gravity = 1 }) {
  if (!hud) return;
  hud.setHearts(hearts);
  hud.setShards(shards);
  hud.setTimer(seconds, warning);
  hud.setGravity(gravity);
  hud.hideOverlay();
}

export function stageShot(name, { world, player, camera, terrain, hud }) {
  const scene = name === 'play' || name === 'flip' || name === 'end' ? name : 'start';
  const centre = world.size / 2;

  document.body.classList.toggle('shot-title', scene === 'start');
  document.body.classList.toggle('playing', scene !== 'start');

  if (scene === 'start') {
    paintHud(hud, { seconds: FLIP.interval });
    // Far enough back that both islands, and the calm between them, fit in frame.
    camera.fov = 52;
    camera.position.set(centre + 58, 44, centre + 68);
    camera.lookAt(centre, 37, centre);
    camera.updateProjectionMatrix();
    return;
  }

  if (scene === 'play') {
    const { bx, bz, top } = dressIsland(world);
    terrain.rebuildAll();
    paintHud(hud, { hearts: HEARTS, shards: 1, seconds: 24, gravity: 1 });

    const standX = bx + 3.5;
    const standZ = bz + 10.5;
    const standY = groundHeight(world, Math.floor(standX), Math.floor(standZ)) + 1;

    player.state.x = standX;
    player.state.y = standY;
    player.state.z = standZ;
    player.state.vx = 0;
    player.state.vy = 0;
    player.state.vz = 0;

    camera.fov = 76;
    camera.position.set(standX, standY + 2.2, standZ);
    camera.lookAt(bx + 2.5, top + 1.2, bz + 2);
    camera.updateProjectionMatrix();
    return;
  }

  if (scene === 'flip') {
    // The moment between islands: the ground has just let go, the camera is
    // halfway through its roll, and the upper island fills the view overhead.
    paintHud(hud, { hearts: 2, shards: 3, seconds: 2, warning: true, gravity: -1 });
    terrain.rebuildAll();

    const mid = (WORLD.lowerSurface + WORLD.upperSurface) / 2;
    player.state.gravityDir = -1;
    player.state.island = 'lower';
    player.state.y = mid + 4;

    camera.fov = 80;
    camera.position.set(centre + 32, mid - 4, centre + 36);
    camera.lookAt(centre, WORLD.upperSurface + 1, centre);
    camera.rotateZ(Math.PI * 0.5);
    camera.updateProjectionMatrix();
    return;
  }

  // end: down in the void, looking back up at both islands and the fall you did not take.
  terrain.rebuildAll();
  paintHud(hud, { hearts: 1, shards: 5, seconds: 9, gravity: 1 });
  camera.fov = 62;
  camera.position.set(centre - 40, -8, centre + 44);
  camera.lookAt(centre, 36, centre);
  camera.updateProjectionMatrix();
}
