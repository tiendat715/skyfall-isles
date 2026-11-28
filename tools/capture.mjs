// Local tooling, not part of the entry: drives the game in headless Chromium,
// runs the Round 2 behaviour checks, and writes screenshots/ from the staged
// scenes in shots.json.
//
//   node serve.ts --port 8080   (in another shell)
//   node tools/capture.mjs
//
// The Playwright build comes from the npx cache this machine already has.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const CACHE = 'C:/Users/Admin/AppData/Local/npm-cache/_npx/e41f203b7505f1fb/node_modules/playwright';
const { chromium } = require(CACHE);

const base = process.env.GAME_URL ?? 'http://localhost:8080';
const here = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));

const browser = await chromium.launch({
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });

const problems = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') problems.push(`console: ${msg.text()}`);
});
page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));

// --- behaviour checks -------------------------------------------------------
const url = `${base}/?debug=1&seed=7`;
await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => Boolean(window.__skyfall), null, { timeout: 20000 });

const checks = await page.evaluate(() => {
  const { world, player, game, camera } = window.__skyfall;
  const out = [];
  const check = (name, ok, detail = '') => out.push({ name, ok, detail });

  check('six shards generated', world.shards.length === 6, `count=${world.shards.length}`);
  check('three shards per island',
    world.shards.filter((s) => s.island === 'lower').length === 3
    && world.shards.filter((s) => s.island === 'upper').length === 3,
    JSON.stringify(world.shards.map((s) => s.island)));

  const centre = Math.floor(world.size / 2);
  let lowerTop = -1;
  let upperBottom = -1;
  for (let y = 0; y < world.height; y += 1) {
    if (world.get(centre, y, centre) !== 0) {
      if (lowerTop < 0) lowerTop = y;
      upperBottom = y;
    }
  }
  check('upper island sits above the lower one', lowerTop > 0 && upperBottom > 40,
    `lower=${lowerTop} upperTop=${upperBottom}`);
  check('upper spawn hangs above the lower one',
    world.spawnUpper.y > world.spawn.y, `${world.spawnUpper.y} > ${world.spawn.y}`);

  // Mine a shard by standing over it and aiming down.
  const shard = world.shards.find((s) => s.island === 'lower');
  player.state.x = shard.x + 0.5;
  player.state.y = shard.y + 2.2;
  player.state.z = shard.z + 2.5;
  player.state.vx = 0;
  player.state.vy = 0;
  player.state.vz = 0;
  player.state.yaw = 0;
  player.state.pitch = 0;
  camera.position.set(player.state.x, player.state.y + 1.62, player.state.z);
  camera.lookAt(shard.x + 0.5, shard.y + 0.5, shard.z + 0.5);
  const aimed = game.target();
  const before = game.state.shards;
  if (aimed) game.mine();
  check('aiming finds the shard', Boolean(aimed) && aimed.x === shard.x && aimed.y === shard.y
    && aimed.z === shard.z, JSON.stringify(aimed));
  check('mining a shard collects it', game.state.shards === before + 1,
    `${before} -> ${game.state.shards}`);
  check('shard block is gone', world.get(shard.x, shard.y, shard.z) === 0);

  // A full gravity cycle: 45 s down, then 45 s up again.
  game.restart();
  for (let i = 0; i < 60 * 50; i += 1) game.update(1 / 60, true);
  const flipped = player.state.gravityDir;
  const onUpper = player.state.island;
  const roll = player.state.roll;
  check('gravity flips after the interval', flipped === -1, `dir=${flipped}`);
  check('player lands on the upper island after the flip', onUpper === 'upper',
    `island=${onUpper} y=${player.state.y.toFixed(1)}`);
  check('camera rolled half a turn', Math.abs(roll - Math.PI) < 0.02, `roll=${roll.toFixed(3)}`);
  check('camera up is inverted on the ceiling',
    Math.abs(camera.rotation.z - Math.PI) < 0.02, `z=${camera.rotation.z.toFixed(3)}`);

  // The countdown calls out the last three seconds, once each.
  game.cycle.reset();
  let beeps = 0;
  const steps = Math.ceil(60 * game.cycle.interval);
  for (let i = 0; i < steps; i += 1) {
    if (game.cycle.update(1 / 60).beep) beeps += 1;
  }
  check('three warning beeps in the last seconds', beeps === 3, `beeps=${beeps}`);

  game.restart();
  // Upside down, D still moves toward the right of the screen: the strafe axis
  // mirrors with the roll so the keys keep meaning the same thing.
  player.state.yaw = 0;
  game.syncCamera();
  const camRight = new window.THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  player.update(1 / 60, { forward: 0, strafe: 1, jump: false });
  const moved = Math.hypot(player.state.vx, player.state.vz);
  const along = (camRight.x * player.state.vx + camRight.z * player.state.vz) / (moved || 1);
  check('strafe right is screen right when upside down', along > 0.99, `dot=${along.toFixed(3)}`);

  for (let i = 0; i < 60 * 45; i += 1) game.update(1 / 60, true);
  check('gravity flips back to the lower island', player.state.gravityDir === 1
    && player.state.island === 'lower', `dir=${player.state.gravityDir} island=${player.state.island}`);

  // The void takes a heart and puts the player back where they fell from.
  const hearts = game.state.hearts;
  player.state.island = 'lower';
  player.state.y = -60;
  game.update(1 / 60, true);
  check('void costs one heart', game.state.hearts === hearts - 1,
    `${hearts} -> ${game.state.hearts}`);
  check('respawn on the island fallen from',
    Math.abs(player.state.y - world.spawn.y) < 0.2, `y=${player.state.y.toFixed(2)}`);

  // Three falls is a loss, and the ending can be restarted.
  player.state.y = -60;
  game.update(1 / 60, true);
  player.state.y = -60;
  game.update(1 / 60, true);
  check('empty hearts is a loss', game.state.lost === true && game.state.hearts === 0,
    `lost=${game.state.lost} hearts=${game.state.hearts}`);
  game.restart();
  check('restart refills hearts, shards and the shard blocks',
    game.state.hearts === 3 && game.state.shards === 0 && world.shards.length === 6
    && game.state.lost === false,
    `hearts=${game.state.hearts} shards=${game.state.shards} blocks=${world.shards.length}`);

  return out;
});

// --- screenshots ------------------------------------------------------------
for (const shot of shots) {
  await page.goto(`${base}/${shot.query}&debug=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 20000 });
  await page.waitForTimeout(120);
  const file = join(here, 'screenshots', shot.name);
  const buffer = await page.screenshot({ type: 'jpeg', quality: 82 });
  writeFileSync(file, buffer);
  console.log(`shot ${shot.name} ${(buffer.length / 1024).toFixed(0)} KiB`);
}

await browser.close();

let failed = 0;
for (const check of checks) {
  if (!check.ok) failed += 1;
  console.log(`${check.ok ? 'ok  ' : 'FAIL'} ${check.name}${check.detail ? ` (${check.detail})` : ''}`);
}
for (const problem of problems) console.log(`ERR  ${problem}`);
console.log(`${checks.length - failed}/${checks.length} checks passed, ${problems.length} console problems`);
process.exit(failed || problems.length ? 1 : 0);
