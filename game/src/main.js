// Boot: read the seed, grow both islands, set up the renderer, sky and lights,
// then either run the loop or paint one staged screenshot scene.
import { CAMERA, DEFAULT_SEED, HEARTS, SKY } from './config.js';
import { World } from './world.js';
import { createAtlas } from './textures.js';
import { createMaterials, createTerrain } from './render.js';
import { createPlayer } from './player.js';
import { createInput } from './input.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';
import { createGame } from './game.js';
import { stageShot } from './shots.js';

const THREE = window.THREE;
if (!THREE) {
  document.body.innerHTML = '<p style="font:16px sans-serif;color:#fff;padding:24px">three.js did not load from ./vendor/three.min.js</p>';
  throw new Error('three.js is missing');
}

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : DEFAULT_SEED;
const shotName = params.get('shot');

/** A vertical gradient painted once, used as the sky behind everything. */
function createSkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, SKY.top);
  gradient.addColorStop(0.62, SKY.horizon);
  gradient.addColorStop(1, SKY.fog);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 4, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = createSkyTexture();
scene.fog = new THREE.Fog(SKY.fog, SKY.fogNear, SKY.fogFar);

const camera = new THREE.PerspectiveCamera(
  CAMERA.fov,
  window.innerWidth / window.innerHeight,
  CAMERA.near,
  CAMERA.far
);

scene.add(new THREE.AmbientLight(0xdcefff, 1.3));
const sun = new THREE.DirectionalLight(0xfff4dc, 1.9);
sun.position.set(52, 96, 30);
scene.add(sun);
// A softer light from below, so the upper island's hanging face is not a black slab.
const bounce = new THREE.DirectionalLight(0xc9f0ff, 0.55);
bounce.position.set(-40, -60, -20);
scene.add(bounce);

const world = new World(seed);
world.generate();

const atlas = createAtlas();
const terrain = createTerrain(scene, world, atlas, createMaterials(atlas));
terrain.rebuildAll();

const player = createPlayer(world);
player.state.yaw = Math.PI * 0.35;

const input = createInput(canvas);
const hud = createHud();
const audio = createAudio();
const game = createGame({ world, player, camera, input, terrain, scene, hud, audio });
game.buildHotbar();
hud.setHearts(HEARTS);
hud.setShards(0);
hud.setTimer(game.cycle.interval, false);
hud.setGravity(1);

window.addEventListener('resize', () => {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
});

function runLoop() {
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    game.update(dt, input.locked);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);
}

function runShot(name) {
  document.body.classList.add('shot');
  stageShot(name, { world, player, camera, terrain, hud });
  let painted = 0;
  function paint() {
    renderer.render(scene, camera);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

// A handle for local checks and the browser console: ?debug=1 only.
if (params.get('debug')) {
  window.__skyfall = { world, player, game, camera, renderer, scene, terrain, hud };
}

if (shotName) {
  runShot(shotName);
} else {
  game.syncCamera();
  document.addEventListener('click', () => {
    if (game.state.lost || game.state.won) game.restart();
    if (!input.locked) input.requestLock();
  });
  input.onLockChange((locked) => {
    document.body.classList.toggle('playing', locked);
    if (locked) audio.resume();
  });
  runLoop();
}
