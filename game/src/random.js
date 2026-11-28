// A seeded random number generator and the value noise built on it, so a seed in
// the URL always grows the same island.

/** Mulberry32: a small, fast, well-mixed generator returning numbers in [0, 1). */
export function createRandom(seed) {
  let state = (Number(seed) >>> 0) || 0x9e3779b9;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fade = (t) => t * t * (3 - 2 * t);

/**
 * Value noise in 2D: a shuffled 256-entry table fixes one random height per grid
 * corner, and samples slide smoothly between them. Returns [0, 1].
 */
export function createNoise2D(random) {
  const table = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) table[i] = i;
  for (let i = 255; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const swap = table[i];
    table[i] = table[j];
    table[j] = swap;
  }

  const corner = (ix, iy) => table[(table[ix & 255] + (iy & 255)) & 255] / 255;

  return function noise(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = fade(x - ix);
    const fy = fade(y - iy);
    const a = corner(ix, iy) + (corner(ix + 1, iy) - corner(ix, iy)) * fx;
    const b = corner(ix, iy + 1) + (corner(ix + 1, iy + 1) - corner(ix, iy + 1)) * fx;
    return a + (b - a) * fy;
  };
}

/** Layered noise: each octave halves its reach and contributes half as much. */
export function fbm(noise, x, y, octaves = 4) {
  let total = 0;
  let amplitude = 1;
  let sum = 0;
  let fx = x;
  let fy = y;
  for (let i = 0; i < octaves; i += 1) {
    total += noise(fx, fy) * amplitude;
    sum += amplitude;
    amplitude *= 0.5;
    fx *= 2.03;
    fy *= 2.03;
  }
  return total / sum;
}
