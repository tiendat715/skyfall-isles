// The world: a sparse block store plus the seeded generation that grows two
// floating islands mirrored across the calm between them — the lower one right
// way up, the upper one hung upside down — and the voxel ray the player aims with.
import {
  AIR, CANOPY, GLOWSHARD, LOAM, PLAYER, ROCK, SAND, SKYSHARD, TIMBER, TURF, UNDERTURF, WORLD
} from './config.js';
import { createNoise2D, createRandom, fbm } from './random.js';

/**
 * A cell on the lower island mirrored across the plane halfway between the two
 * walkable faces: the lower island's top block lands on the upper island's face
 * block, and the upper island's body extends upward from it.
 */
export const mirrorY = (y) => WORLD.lowerSurface + WORLD.upperSurface - y;

export class World {
  constructor(seed) {
    this.seed = seed;
    this.size = WORLD.size;
    this.height = WORLD.height;
    this.blocks = new Uint8Array(this.size * this.size * this.height);
    this.spawn = { x: this.size / 2, y: WORLD.lowerSurface + 3, z: this.size / 2 };
    this.spawnUpper = { x: this.size / 2, y: WORLD.upperSurface - PLAYER.height - 0.02, z: this.size / 2 };
    this.trees = [];
    this.hangingTrees = [];
    this.shards = [];
  }

  index(x, y, z) {
    return (y * this.size + z) * this.size + x;
  }

  inside(x, y, z) {
    return x >= 0 && x < this.size && z >= 0 && z < this.size && y >= 0 && y < this.height;
  }

  get(x, y, z) {
    if (!this.inside(x, y, z)) return AIR;
    return this.blocks[this.index(x, y, z)];
  }

  set(x, y, z, id) {
    if (!this.inside(x, y, z)) return false;
    const i = this.index(x, y, z);
    if (this.blocks[i] === id) return false;
    this.blocks[i] = id;
    return true;
  }

  isSolid(x, y, z) {
    return this.get(x, y, z) !== AIR;
  }

  /** Highest solid block in a column, or -1 for open sky. */
  topAt(x, z) {
    for (let y = this.height - 1; y >= 0; y -= 1) {
      if (this.isSolid(x, y, z)) return y;
    }
    return -1;
  }

  /**
   * Grow both islands. Everything comes from one seeded RNG, drawn in a fixed
   * order, so ?seed=N reproduces the same pair of islands block for block.
   */
  generate() {
    this.blocks.fill(AIR);
    this.trees = [];
    this.hangingTrees = [];
    this.shards = [];

    const rand = createRandom(this.seed);
    const noise = createNoise2D(rand);
    const size = this.size;
    const centre = size / 2;
    const radius = WORLD.radius;
    const lower = WORLD.lowerSurface;
    const columns = [];

    for (let z = 0; z < size; z += 1) {
      for (let x = 0; x < size; x += 1) {
        const dx = x + 0.5 - centre;
        const dz = z + 0.5 - centre;
        // A warped radial falloff: the noise eats into the circle so the rim is
        // ragged rather than round. Both islands share this outline.
        const edge = Math.hypot(dx, dz) / radius
          + (noise(x * 0.085, z * 0.085) - 0.5) * 0.55
          + (noise(x * 0.23 + 31, z * 0.23 - 17) - 0.5) * 0.18;
        if (edge > 1) continue;

        const rim = Math.min(1, Math.max(0, edge));
        const top = Math.round(lower + (fbm(noise, x * 0.05, z * 0.05, 3) - 0.5) * 9 - rim * rim * 2);
        const thickness = Math.max(1, Math.round((1 - Math.pow(rim, 2.1)) * WORLD.maxThickness));
        const bottom = top - thickness + 1;

        for (let y = bottom; y <= top; y += 1) {
          let id = ROCK;
          if (y === top) id = top <= lower - 4 ? SAND : TURF;
          else if (y > top - 4) id = LOAM;
          else if (rand() < 0.02) id = GLOWSHARD;
          this.blocks[this.index(x, y, z)] = id;

          // The same column, mirrored: the face block becomes hanging turf and
          // the rock and ore run upward instead of down.
          const uy = mirrorY(y);
          if (uy < 0 || uy >= this.height) continue;
          this.blocks[this.index(x, uy, z)] = y === top ? UNDERTURF : id;
        }

        if (top < this.height - 8) {
          columns.push({ x, z, top, bottom, rim, upperFace: mirrorY(top) });
        }
      }
    }

    this.growTrees(rand, columns, noise, 1);
    this.growTrees(rand, columns, noise, -1);
    this.pickSpawn(columns);
    this.placeShards(rand, columns);
  }

  /**
   * Timber trunks with a loose ball of canopy. `dir` is 1 for a grove growing up
   * out of the lower island, -1 for the grove hanging down from the upper one.
   */
  growTrees(rand, columns, noise, dir) {
    const placed = [];
    for (const column of columns) {
      if (column.rim > 0.62) continue;
      const faceY = dir > 0 ? column.top : column.upperFace;
      const faceId = dir > 0 ? TURF : UNDERTURF;
      if (this.get(column.x, faceY, column.z) !== faceId) continue;
      if (rand() > 0.055) continue;
      if (placed.some((t) => Math.abs(t.x - column.x) < 5 && Math.abs(t.z - column.z) < 5)) continue;

      const height = 4 + Math.floor(rand() * 3);
      const baseY = faceY + dir;
      if (dir > 0 && baseY + height + 3 >= this.height) continue;
      if (dir < 0 && baseY - height - 3 < 0) continue;

      placed.push({ x: column.x, z: column.z, top: faceY, dir });
      for (let i = 0; i < height; i += 1) this.set(column.x, baseY + i * dir, column.z, TIMBER);

      const crownY = baseY + (height - 1) * dir;
      for (let step = -1; step <= 2; step += 1) {
        const spread = step === 2 ? 1 : 2;
        for (let dz = -spread; dz <= spread; dz += 1) {
          for (let dx = -spread; dx <= spread; dx += 1) {
            const reach = Math.abs(dx) + Math.abs(dz) + Math.abs(step);
            if (reach > spread + 2) continue;
            if (reach >= spread + 1 && noise(dx * 4 + column.x, dz * 4 + column.z) < 0.55) continue;
            const x = column.x + dx;
            const y = crownY + step * dir;
            const z = column.z + dz;
            if (!this.inside(x, y, z)) continue;
            if (this.get(x, y, z) === AIR) this.set(x, y, z, CANOPY);
          }
        }
      }
    }
    if (dir > 0) this.trees = placed;
    else this.hangingTrees = placed;
  }

  /** Stand the player on the turf nearest the middle, clear of the tree line. */
  pickSpawn(columns) {
    const centre = this.size / 2;
    let best = null;
    for (const column of columns) {
      if (this.get(column.x, column.top, column.z) !== TURF) continue;
      const headroom = [1, 2].every((dy) => this.get(column.x, column.top + dy, column.z) === AIR);
      const legroom = [1, 2].every((dy) => this.get(column.x, column.upperFace - dy, column.z) === AIR);
      if (!headroom || !legroom) continue;
      const d = Math.hypot(column.x + 0.5 - centre, column.z + 0.5 - centre);
      if (!best || d < best.d) best = { ...column, d };
    }
    if (!best) return;
    this.spawn = { x: best.x + 0.5, y: best.top + 1.02, z: best.z + 0.5 };
    this.spawnUpper = {
      x: best.x + 0.5,
      y: best.upperFace - PLAYER.height - 0.02,
      z: best.z + 0.5
    };
  }

  /**
   * Six Sky Shards: three set flush in each island's walkable face, spread far
   * enough apart that finding them all means walking both islands.
   */
  placeShards(rand, columns) {
    const pool = columns.filter((c) => c.rim < 0.55);
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1));
      const swap = pool[i];
      pool[i] = pool[j];
      pool[j] = swap;
    }

    const spawnX = Math.floor(this.spawn.x);
    const spawnZ = Math.floor(this.spawn.z);
    const used = [];

    for (const island of ['lower', 'upper']) {
      const dir = island === 'lower' ? 1 : -1;
      const faceId = island === 'lower' ? TURF : UNDERTURF;
      let placed = 0;
      // First choices are far apart; a second, tighter pass only runs if a small
      // island cannot fit three at that spacing, so there are always six.
      for (const spacing of [9, 5]) {
        for (const column of pool) {
          if (placed >= 3) break;
          const y = island === 'lower' ? column.top : column.upperFace;
          if (this.get(column.x, y, column.z) !== faceId) continue;
          if (Math.hypot(column.x - spawnX, column.z - spawnZ) < 7) continue;
          if (used.some((u) => Math.hypot(u.x - column.x, u.z - column.z) < spacing)) continue;

          // The face and the three cells around it must be clear, so nothing hides
          // the shard and no trunk grows out of the hole it leaves.
          let crowded = false;
          for (let dz = -1; dz <= 1 && !crowded; dz += 1) {
            for (let dx = -1; dx <= 1 && !crowded; dx += 1) {
              if (this.get(column.x + dx, y + dir, column.z + dz) !== AIR) crowded = true;
            }
          }
          if (crowded) continue;

          this.set(column.x, y, column.z, SKYSHARD);
          this.shards.push({ x: column.x, y, z: column.z, island });
          used.push(column);
          placed += 1;
        }
        if (placed >= 3) break;
      }
    }
  }

  /**
   * Walk the voxel grid along a ray (Amanatides & Woo) and return the first
   * solid block within `maxDistance`, with the face normal that was entered.
   */
  raycast(origin, direction, maxDistance = 6) {
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);

    const stepX = Math.sign(direction.x);
    const stepY = Math.sign(direction.y);
    const stepZ = Math.sign(direction.z);

    const deltaX = stepX === 0 ? Infinity : Math.abs(1 / direction.x);
    const deltaY = stepY === 0 ? Infinity : Math.abs(1 / direction.y);
    const deltaZ = stepZ === 0 ? Infinity : Math.abs(1 / direction.z);

    let maxX = stepX === 0 ? Infinity : (stepX > 0 ? x + 1 - origin.x : origin.x - x) * deltaX;
    let maxY = stepY === 0 ? Infinity : (stepY > 0 ? y + 1 - origin.y : origin.y - y) * deltaY;
    let maxZ = stepZ === 0 ? Infinity : (stepZ > 0 ? z + 1 - origin.z : origin.z - z) * deltaZ;

    let distance = 0;
    let normal = [0, 0, 0];

    while (distance <= maxDistance) {
      if (this.isSolid(x, y, z)) {
        return { x, y, z, id: this.get(x, y, z), normal, distance };
      }
      if (maxX < maxY && maxX < maxZ) {
        x += stepX;
        distance = maxX;
        maxX += deltaX;
        normal = [-stepX, 0, 0];
      } else if (maxY < maxZ) {
        y += stepY;
        distance = maxY;
        maxY += deltaY;
        normal = [0, -stepY, 0];
      } else {
        z += stepZ;
        distance = maxZ;
        maxZ += deltaZ;
        normal = [0, 0, -stepZ];
      }
    }
    return null;
  }
}
