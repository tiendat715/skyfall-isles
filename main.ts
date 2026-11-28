// The hand-in for Skyfall Isles (Node 22, standard library only): game/ is the entry itself, a
// three.js voxel sandbox served as plain static files with no build step and no network request.
// Two islands hang in one block store, the upper one mirrored upside down, and gravity turns over
// on a 45 second clock: the player falls to the other face, the camera rolls and the controls stay
// under their feet. Six Sky Shards (three per island) are the goal, the void costs one of three
// hearts, and a loss or a full set ends the run with a restart.
//
// This program copies game/ and screenshots/ from beside itself to /output and writes
// /output/dossier.json there with the vendored make.fun library, then says what it wrote.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier);
// One line for a local run, so the sizes it just wrote are on screen.
console.log(`handed in ${out}: dossier.json ${Buffer.byteLength(dossier)} bytes`);
