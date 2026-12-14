// Ember Banner v3 — hand-in program (Node 22+, standard library only).
//
// The playable game is the static site in game/ (index.html plus ES modules,
// no build step, no network). This program is what the grader runs: it copies
// game/ and screenshots/ into the output directory and writes dossier.json
// there with the vendored make.fun library, so the judge reads exactly the
// files in this repository. The first screenshot by name is the cover.
//
// Play locally:  node serve.ts        then open the address it prints.
// Test the hand-in outside the grader:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Fail loudly rather than hand in an empty shell if the game tree is missing.
if (!existsSync(join(here, 'game', 'index.html'))) {
  console.error('Ember Banner: game/index.html not found next to main.ts — nothing handed in.');
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: at most 4 screenshots of 256 KiB each, a bounded game
// tree, and a dossier text budget. If the entry is over one, say so plainly
// and exit non-zero instead of handing in something the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`Ember Banner: game/, screenshots/ and dossier.json written to ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`Ember Banner: no dossier.json written — ${err.message}`);
  console.error('Fix the cap above (screenshot size/count or game tree) and run again.');
  process.exitCode = 1;
}
