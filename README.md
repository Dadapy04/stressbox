[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Dadapy04/stressbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Dadapy04/stressbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

# STRESSBOX — a structural stress sandbox

A make.fun competition entry for **"Make the best physics sandbox game"**
($100, 50 paid places). Build structures from beams, wheels, cables,
springs and thrusters, watch them glow green → amber → red as the load
rises, and see them snap when a joint is overloaded.

Play it in a desktop browser — see below — or read about the entry on
[make.fun](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300).

## Play it

Open `game/index.html` in a desktop browser (Chrome). No network, no build
step, no install — the game is static files and runs from `file://` or any
static server. See `game/README.md` for the controls, the four scenarios,
the deterministic capture mode, the architecture, and the acceptance-test
results (6 of 10 gates pass; the 4 failures are documented honestly there).

## Layout

- `main.ts` — the entry hand-in (Node 22, standard library only): copies
  `game/` and `screenshots/` to `/output` and writes `dossier.json` with
  the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit's dossier library, copied unchanged.
- `game/` — the playable game: `index.html`, `css/style.css`,
  `js/game.min.js` (the minified build; `js/game.js` is the unminified
  build kept for reference), `src/` (the TypeScript sources), `README.md`.
- `screenshots/` — the four required screenshots (1280×800, taken from
  the game's deterministic capture mode).
- `tsconfig.json` — the build config (`tsc` produces `game/js/game.js`).
- `tests/` — the headless Node physics harness
  (`node tests/test-physics.mjs`) and the debug scripts used while tuning
  the solver.
- `LICENSE` — MIT.

## Build

```sh
# Compile the TypeScript sources to game/js/game.js (TypeScript 5.8).
npx tsc -p tsconfig.json
# Minify to the file the game actually loads.
npx esbuild game/js/game.js --minify --outfile=game/js/game.min.js
# Hand the entry in (writes out/dossier.json when MAKEFUN_OUTPUT_DIR is set).
MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How it was built

The design was written first (in `STRESSBOX-design.md`, in this repo's
root): a 2D rigid-body structural stress sandbox with a custom physics
engine from scratch — zero dependencies, no matter.js, no CDN. The game was then implemented fresh from that prose
design in a recorded agent session, with the physics tuned against a
headless Node test harness (crate-stack stability, motor-wheel speed,
determinism hash, bridge fracture, undo/redo + save/load, perf). The
acceptance-test results, including the four gates that do not pass, are in
`game/README.md`.

## Originality

STRESSBOX is an original game. The concept, the physics engine, the
renderer, the UI and the scenarios were written from scratch for this
entry. It copies no commercial game, no existing engine and no other
entry's code. The only third-party file is `vendor/makefun-game.ts`, the
kit's dossier library, copied unchanged as the competition requires.

---

<sub>Entered on [make.fun](https://make.fun/?ref=zj9w54nm&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
