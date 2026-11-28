// Meshing. Walks the block store a chunk at a time and emits one BufferGeometry
// per block material group (opaque, cutout leaves, see-through glass), skipping
// any face that the neighbouring block already hides.
import { AIR, BLOCKS, WORLD } from './config.js';

const THREE = window.THREE;

// Each face: outward normal, its four corners in counter-clockwise order seen
// from outside, and which tile of the block it uses.
const FACES = [
  { normal: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], tile: 'side' },
  { normal: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], tile: 'side' },
  { normal: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], tile: 'top' },
  { normal: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], tile: 'bottom' },
  { normal: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], tile: 'side' },
  { normal: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], tile: 'side' }
];

const UV_CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]];
const GROUPS = ['opaque', 'cutout', 'transparent'];

/** True when a neighbouring block makes this face invisible. */
function hidesFace(neighbourId, ownId) {
  if (neighbourId === AIR) return false;
  const neighbour = BLOCKS[neighbourId];
  if (!neighbour) return false;
  // Anything opaque hides the face behind it; a see-through block only hides
  // faces of its own kind, so glass keeps its outline against leaves.
  if (neighbour.group === 'opaque') return true;
  return neighbourId === ownId;
}

/** The three terrain materials, all sharing the one procedural atlas. */
export function createMaterials(atlas) {
  const shared = { map: atlas.texture };
  return {
    opaque: new THREE.MeshLambertMaterial(shared),
    cutout: new THREE.MeshLambertMaterial({ ...shared, alphaTest: 0.5 }),
    transparent: new THREE.MeshLambertMaterial({
      ...shared,
      transparent: true,
      depthWrite: false
    })
  };
}

/**
 * Build and keep every chunk's meshes. Edit a block, call rebuildAt(), and only
 * the chunks touching it are re-meshed.
 */
export function createTerrain(scene, world, atlas, materials) {
  const group = new THREE.Group();
  group.name = 'island';
  scene.add(group);

  const chunkSize = WORLD.chunk;
  const chunksPerSide = Math.ceil(world.size / chunkSize);
  const meshes = new Map();

  function tileRect(blockId, faceTile) {
    const def = BLOCKS[blockId];
    const name = def.tiles[faceTile] ?? def.tiles.side ?? def.tiles.top;
    return atlas.tiles.get(name);
  }

  function emptyBuckets() {
    const buckets = {};
    for (const key of GROUPS) buckets[key] = { positions: [], normals: [], uvs: [], indices: [] };
    return buckets;
  }

  function buildChunk(chunkX, chunkZ) {
    const buckets = emptyBuckets();
    const x0 = chunkX * chunkSize;
    const z0 = chunkZ * chunkSize;
    const x1 = Math.min(world.size, x0 + chunkSize);
    const z1 = Math.min(world.size, z0 + chunkSize);

    for (let y = 0; y < world.height; y += 1) {
      for (let z = z0; z < z1; z += 1) {
        for (let x = x0; x < x1; x += 1) {
          const id = world.get(x, y, z);
          if (id === AIR) continue;
          const def = BLOCKS[id];
          const bucket = buckets[def.group];

          for (const face of FACES) {
            const neighbour = world.get(x + face.normal[0], y + face.normal[1], z + face.normal[2]);
            if (hidesFace(neighbour, id)) continue;

            const tile = tileRect(id, face.tile);
            const base = bucket.positions.length / 3;

            for (let i = 0; i < 4; i += 1) {
              const corner = face.corners[i];
              bucket.positions.push(x + corner[0], y + corner[1], z + corner[2]);
              bucket.normals.push(face.normal[0], face.normal[1], face.normal[2]);
              const uv = UV_CORNERS[i];
              bucket.uvs.push(
                tile.u0 + (tile.u1 - tile.u0) * uv[0],
                tile.v0 + (tile.v1 - tile.v0) * uv[1]
              );
            }
            bucket.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
          }
        }
      }
    }

    const key = `${chunkX},${chunkZ}`;
    const previous = meshes.get(key);
    if (previous) {
      for (const mesh of previous) {
        group.remove(mesh);
        mesh.geometry.dispose();
      }
    }

    const built = [];
    for (const name of GROUPS) {
      const bucket = buckets[name];
      if (bucket.positions.length === 0) continue;

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(bucket.positions, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(bucket.normals, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(bucket.uvs, 2));
      geometry.setIndex(bucket.indices);

      const mesh = new THREE.Mesh(geometry, materials[name]);
      mesh.name = `chunk-${key}-${name}`;
      mesh.frustumCulled = true;
      if (name === 'transparent') mesh.renderOrder = 1;
      group.add(mesh);
      built.push(mesh);
    }
    meshes.set(key, built);
  }

  function rebuildAt(x, z) {
    const chunkX = Math.floor(x / chunkSize);
    const chunkZ = Math.floor(z / chunkSize);
    buildChunk(chunkX, chunkZ);

    // A block on a chunk border changes the neighbour chunk's culling too.
    const localX = ((x % chunkSize) + chunkSize) % chunkSize;
    const localZ = ((z % chunkSize) + chunkSize) % chunkSize;
    if (localX === 0 && chunkX > 0) buildChunk(chunkX - 1, chunkZ);
    if (localX === chunkSize - 1 && chunkX + 1 < chunksPerSide) buildChunk(chunkX + 1, chunkZ);
    if (localZ === 0 && chunkZ > 0) buildChunk(chunkX, chunkZ - 1);
    if (localZ === chunkSize - 1 && chunkZ + 1 < chunksPerSide) buildChunk(chunkX, chunkZ + 1);
  }

  function rebuildAll() {
    for (let cz = 0; cz < chunksPerSide; cz += 1) {
      for (let cx = 0; cx < chunksPerSide; cx += 1) buildChunk(cx, cz);
    }
  }

  return { group, rebuildAll, rebuildAt };
}
