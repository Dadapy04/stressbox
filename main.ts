// STRESSBOX — make.fun entry hand-in (Node 22, standard library only).
//
// This program is the entry's main.ts: it hands the game in. It copies the
// playable game (game/) and the screenshots (screenshots/) from beside this
// file into the output directory, then writes /output/dossier.json — the
// summary the judge reads — using buildDossier from the vendored make.fun
// library (vendor/makefun-game.ts, copied from the kit unchanged; the gate
// rebuilds the dossier with the same library and compares the two byte for
// byte, so the library must not be edited).
//
// The game itself is static files only: game/index.html opens in a desktop
// browser and plays with no network request. There is no build step here —
// the TypeScript sources under game/src/ are already compiled to the single
// classic script game/js/game.min.js, which index.html loads.
//
// Run it locally (outside the grader) with MAKEFUN_OUTPUT_DIR standing in
// for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Copy the game and the screenshots into the output directory.
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), {
    recursive: true,
  });
}

// The scorer's caps (from the kit's gate): the text cap shapes the dossier
// bytes; the rest refuse an entry the scorer would refuse outright.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; list every refusal (each path
  // with the cap it is over) so a local run shows what to fix before submit.
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line
 * each, where buildDossier itself stops at the first. A cap refusal names
 * the path and what was measured (a count or a byte size); any other
 * refusal names the rule the file breaks.
 */
function refusalReport(dir: string, caps: DossierCaps, first: DossierError): string[] {
  const lines: string[] = [first.message];
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');

  const countEntries = (path: string): number => {
    let n = 0;
    const walk = (p: string): void => {
      for (const e of readdirSync(p, { withFileTypes: true })) {
        n++;
        if (e.isDirectory()) walk(join(p, e.name));
      }
    };
    try {
      walk(path);
    } catch {
      // unreadable: buildDossier already reported it; nothing to add here.
    }
    return n;
  };

  const totalBytes = (path: string): number => {
    let bytes = 0;
    const walk = (p: string): void => {
      for (const e of readdirSync(p, { withFileTypes: true })) {
        const full = join(p, e.name);
        if (e.isDirectory()) walk(full);
        else {
          try {
            bytes += lstatSync(full).size;
          } catch {
            // unreadable: already reported by buildDossier.
          }
        }
      }
    };
    try {
      walk(path);
    } catch {
      // unreadable: already reported by buildDossier.
    }
    return bytes;
  };

  const n = (v: number): string => v.toLocaleString('en-US');
  const gameFiles = countEntries(gameDir);
  if (gameFiles > caps.game_max_files) {
    lines.push(
      `dossier cap: game/ has ${n(gameFiles)} files, over the ${n(caps.game_max_files)} cap`,
    );
  }
  const gameBytes = totalBytes(gameDir);
  if (gameBytes > caps.game_max_bytes) {
    lines.push(
      `dossier cap: game/ is ${n(gameBytes)} bytes, over the ${n(caps.game_max_bytes)} cap`,
    );
  }
  try {
    for (const e of readdirSync(shotsDir, { withFileTypes: true })) {
      if (e.isDirectory()) continue;
      const size = lstatSync(join(shotsDir, e.name)).size;
      if (size > caps.screenshots.max_bytes) {
        lines.push(
          `dossier cap: screenshots/${e.name} is ${n(size)} bytes, over the ${n(caps.screenshots.max_bytes)} cap`,
        );
      }
    }
  } catch {
    // unreadable: already reported by buildDossier.
  }
  return lines;
}
