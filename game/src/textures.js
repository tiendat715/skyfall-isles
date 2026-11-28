// Paints every block face into one canvas atlas at boot: no image files, no
// network, and a look that belongs to this island rather than any other game.
// Each painter receives a pixel coordinate inside its 16x16 tile and returns
// [r, g, b, a?].
import { ATLAS_COLS, ATLAS_ROWS, TILE_PX } from './config.js';

const THREE = window.THREE;

const ATLAS_W = ATLAS_COLS * TILE_PX;
const ATLAS_H = ATLAS_ROWS * TILE_PX;

const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

/** Deterministic per-pixel hash, so a tile looks identical on every load. */
function hash(x, y, salt) {
  let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 1, 1442695040);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Shift a colour by `d` on every channel. */
const lift = (c, d) => [clamp(c[0] + d), clamp(c[1] + d), clamp(c[2] + d)];

const TURF_GREENS = [
  [92, 158, 82],
  [78, 144, 72],
  [104, 170, 90],
  [70, 132, 66]
];

const LOAM_BASE = [122, 88, 58];
const ROCK_BASE = [126, 131, 137];
const BARK_BASE = [96, 70, 46];
const SAND_BASE = [226, 209, 152];
const DECK_BASE = [186, 141, 92];
const BRICK_BASE = [164, 78, 66];

const PAINTERS = {
  turf_top(x, y) {
    const n = hash(x, y, 11);
    const c = TURF_GREENS[Math.floor(n * TURF_GREENS.length)];
    if (hash(x, y, 12) > 0.93) return lift(c, 26);
    return lift(c, (hash(x, y, 13) - 0.5) * 18);
  },

  turf_side(x, y) {
    // A green cap with a ragged fringe spilling over the loam below it.
    if (y < 3 || (y === 3 && hash(x, 0, 21) > 0.45) || (y === 4 && hash(x, 1, 22) > 0.82)) {
      const c = TURF_GREENS[Math.floor(hash(x, y, 14) * TURF_GREENS.length)];
      return lift(c, (hash(x, y, 15) - 0.5) * 16);
    }
    return PAINTERS.loam(x, y);
  },

  loam(x, y) {
    const n = hash(x, y, 31);
    if (n > 0.92) return lift(LOAM_BASE, 26);
    if (n < 0.09) return lift(LOAM_BASE, -28);
    return lift(LOAM_BASE, (hash(x, y, 32) - 0.5) * 22);
  },

  rock(x, y) {
    const n = hash(x, y, 41);
    if (n > 0.93) return lift(ROCK_BASE, 24);
    if (n < 0.1) return lift(ROCK_BASE, -24);
    if (hash(x, y, 42) > 0.7) return lift(ROCK_BASE, -10);
    return lift(ROCK_BASE, (hash(x, y, 43) - 0.5) * 14);
  },

  timber(x, y) {
    // Bark: vertical grooves running the height of the trunk.
    if (x % 4 === 0) return lift(BARK_BASE, -22);
    if (hash(x, y, 51) > 0.86) return lift(BARK_BASE, 22);
    return lift(BARK_BASE, (hash(x, y, 52) - 0.5) * 16 + (y % 6 === 0 ? -8 : 0));
  },

  timber_top(x, y) {
    const dx = x - 7.5;
    const dy = y - 7.5;
    const ring = Math.floor(Math.hypot(dx, dy) / 2.2);
    const base = ring % 2 === 0 ? [152, 116, 76] : [112, 84, 54];
    if (x === 0 || y === 0 || x === TILE_PX - 1 || y === TILE_PX - 1) return [82, 60, 38];
    return lift(base, (hash(x, y, 53) - 0.5) * 12);
  },

  canopy(x, y) {
    const n = hash(x, y, 61);
    if (n < 0.16) return null; // a hole straight through the leaves
    if (n < 0.36) return [52, 112, 60];
    if (n > 0.88) return [112, 188, 112];
    return lift([74, 148, 82], (hash(x, y, 62) - 0.5) * 20);
  },

  sand(x, y) {
    const n = hash(x, y, 71);
    if (n > 0.94) return lift(SAND_BASE, 16);
    if (n < 0.08) return lift(SAND_BASE, -26);
    return lift(SAND_BASE, (hash(x, y, 72) - 0.5) * 14);
  },

  glaze(x, y) {
    // Frosted panes: a bright frame, a faint body and one diagonal highlight.
    const edge = x === 0 || y === 0 || x === TILE_PX - 1 || y === TILE_PX - 1;
    if (edge) return [142, 202, 228, 210];
    if ((x + y) % 9 === 0) return [255, 255, 255, 120];
    if (hash(x, y, 81) > 0.9) return [214, 244, 255, 70];
    return [180, 226, 246, 58];
  },

  deck(x, y) {
    // Sunbleached boards: seams every five rows, grain running lengthwise.
    if (y % 5 === 4) return [128, 92, 56];
    const grain = (hash(x, y, 91) - 0.5) * 20;
    const seam = (x + Math.floor(y / 5) * 3) % 13 === 0 ? -18 : 0;
    return lift(DECK_BASE, grain + seam);
  },

  brick(x, y) {
    // Staggered courses with pale mortar between them.
    const course = Math.floor(y / 4);
    const offset = course % 2 === 0 ? 0 : 4;
    const mortar = y % 4 === 3 || (x + offset) % 8 === 7;
    if (mortar) return [204, 196, 186];
    return lift(BRICK_BASE, (hash(x, y, 101) - 0.5) * 22 + (course % 2 === 0 ? 6 : -6));
  },

  glowshard(x, y) {
    // Crystal seams glowing out of greyrock.
    const n = hash(x, y, 111);
    const vein = hash(x, y, 112) > 0.42 && hash(Math.floor(x / 3), Math.floor(y / 3), 113) > 0.45;
    if (vein && n > 0.62) return [198, 255, 246];
    if (vein) return [116, 240, 222];
    return lift([96, 102, 108], (hash(x, y, 114) - 0.5) * 16);
  },

  skyshard(x, y) {
    // A cut crystal set in a pale socket: six facets around a bright core, with
    // a highlight running down one of them.
    const dx = x - 7.5;
    const dy = y - 7.5;
    const d = Math.hypot(dx, dy);
    if (d > 7.4) return [58, 88, 108];
    if (d > 6.4) return [96, 138, 164];
    const facet = Math.floor(((Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2)) * 6) % 6;
    const facets = [
      [206, 255, 255],
      [150, 232, 250],
      [182, 251, 255],
      [118, 206, 238],
      [226, 255, 253],
      [132, 218, 244]
    ];
    let color = facets[facet];
    if (d < 2.2) color = [255, 255, 255];
    else if (x - y > 4 && x - y < 7) color = lift(color, 26);
    return lift(color, (hash(x, y, 121) - 0.5) * 12);
  }
};

/**
 * Draw the atlas and wrap it as a THREE texture, returning the texture plus the
 * UV rectangle of each named tile.
 */
export function createAtlas() {
  if (!THREE) throw new Error('three.js failed to load from ./vendor/three.min.js');

  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_W;
  canvas.height = ATLAS_H;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(ATLAS_W, ATLAS_H);
  const data = image.data;

  const tiles = new Map();
  const names = Object.keys(PAINTERS);

  names.forEach((name, index) => {
    const col = index % ATLAS_COLS;
    const row = Math.floor(index / ATLAS_COLS);
    const ox = col * TILE_PX;
    const oy = row * TILE_PX;
    const paint = PAINTERS[name];

    for (let y = 0; y < TILE_PX; y += 1) {
      for (let x = 0; x < TILE_PX; x += 1) {
        const color = paint(x, y);
        if (!color) continue;
        const i = ((oy + y) * ATLAS_W + ox + x) * 4;
        data[i] = clamp(color[0]);
        data[i + 1] = clamp(color[1]);
        data[i + 2] = clamp(color[2]);
        data[i + 3] = color.length > 3 ? clamp(color[3]) : 255;
      }
    }

    // Half-texel inset keeps neighbouring tiles from bleeding at the seams.
    tiles.set(name, {
      u0: (ox + 0.5) / ATLAS_W,
      u1: (ox + TILE_PX - 0.5) / ATLAS_W,
      v0: 1 - (oy + TILE_PX - 0.5) / ATLAS_H,
      v1: 1 - (oy + 0.5) / ATLAS_H
    });
  });

  ctx.putImageData(image, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  return { texture, tiles };
}
