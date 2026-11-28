// SKYFALL ISLES: every tunable number lives here, plus the block catalogue that the
// world generator, the mesher and the HUD all read from.

export const TITLE = 'Skyfall Isles';
export const TAGLINE = 'An island adrift in the calm above nothing. Dig it, build it, try not to fall off.';
export const DEFAULT_SEED = 7;

// --- texture atlas -----------------------------------------------------------
// One canvas holds every block face, 4x4 tiles of 16px, sampled with nearest
// filtering so the blocks keep a crisp, hand-made look.
export const TILE_PX = 16;
export const ATLAS_COLS = 4;
export const ATLAS_ROWS = 4;

// --- blocks ------------------------------------------------------------------
export const AIR = 0;
export const TURF = 1;
export const LOAM = 2;
export const ROCK = 3;
export const TIMBER = 4;
export const CANOPY = 5;
export const SAND = 6;
export const GLAZE = 7;
export const DECK = 8;
export const BRICK = 9;
export const GLOWSHARD = 10;
export const SKYSHARD = 11;
export const UNDERTURF = 12;

// `group` picks which of the three terrain materials a face is written into:
// opaque blocks, alpha-cut leaves, and see-through glass.
export const BLOCKS = {
  [TURF]: { name: 'Verdant Turf', group: 'opaque', swatch: '#5da353', tiles: { top: 'turf_top', side: 'turf_side', bottom: 'loam' } },
  [LOAM]: { name: 'Loam', group: 'opaque', swatch: '#7a5638', tiles: { side: 'loam' } },
  [ROCK]: { name: 'Greyrock', group: 'opaque', swatch: '#7f858b', tiles: { side: 'rock' } },
  [TIMBER]: { name: 'Timber', group: 'opaque', swatch: '#5c4229', tiles: { top: 'timber_top', side: 'timber', bottom: 'timber_top' } },
  [CANOPY]: { name: 'Canopy', group: 'cutout', swatch: '#3f8a4c', tiles: { side: 'canopy' } },
  [SAND]: { name: 'Dunesand', group: 'opaque', swatch: '#e0cf96', tiles: { side: 'sand' } },
  [GLAZE]: { name: 'Frostglaze', group: 'transparent', swatch: '#bfe9ff', tiles: { side: 'glaze' } },
  [DECK]: { name: 'Sunbleached Decking', group: 'opaque', swatch: '#b28452', tiles: { side: 'deck' } },
  [BRICK]: { name: 'Kilnwork Brick', group: 'opaque', swatch: '#a24a3c', tiles: { side: 'brick' } },
  [GLOWSHARD]: { name: 'Glowshard', group: 'opaque', swatch: '#7ff2dd', tiles: { side: 'glowshard' } },
  [SKYSHARD]: { name: 'Sky Shard', group: 'opaque', swatch: '#b6fbff', tiles: { side: 'skyshard' } },
  // The upper island's walkable face is its underside, so its turf hangs rather
  // than grows: loam above, green moss on the face the player stands against.
  [UNDERTURF]: { name: 'Hanging Turf', group: 'opaque', swatch: '#4f9a58', tiles: { top: 'loam', side: 'turf_top', bottom: 'turf_top' } }
};

// The nine blocks a player carries, one per hotbar slot.
export const HOTBAR = [TURF, LOAM, ROCK, SAND, DECK, BRICK, TIMBER, GLAZE, GLOWSHARD];

// --- world -------------------------------------------------------------------
// Two islands share one block store. Y grows upward for both; the lower island's
// walkable face is its top, the upper island's walkable face is its underside, so
// the upper island is the lower one mirrored about the midpoint between them.
export const WORLD = {
  size: 48,          // blocks across, and the same deep: 48x48
  height: 80,        // room for both islands and the air between them
  chunk: 16,         // meshing chunk size, so an edit only rebuilds a corner
  radius: 21,        // how far from the centre each island can reach
  maxThickness: 13,  // the deepest either island gets
  lowerSurface: 18,  // average height of the lower island's walkable face
  upperSurface: 56   // average height of the upper island's walkable face
};

// The twist: every `interval` seconds gravity reverses and the player is thrown
// to whichever island is now beneath them.
export const FLIP = { interval: 45, warnSeconds: 3, rollSeconds: 1.6 };

export const HEARTS = 3;
export const SHARD_TOTAL = 6;   // three on each island

export const VOID = { below: -30, above: WORLD.height + 30 };

// --- player ------------------------------------------------------------------
export const PLAYER = {
  halfWidth: 0.31,
  height: 1.8,
  eye: 1.62,
  speed: 4.6,
  gravity: 26,
  jump: 8.4,
  reach: 6
};

// --- camera and sky ----------------------------------------------------------
export const CAMERA = { fov: 72, near: 0.1, far: 260 };

export const SKY = {
  top: '#7cc0e8',
  horizon: '#daf0fc',
  fog: '#c9e4f5',
  fogNear: 66,
  fogFar: 190
};

export const LOOK_SENSITIVITY = 0.0023;
