// STRESSBOX headless physics tests (Node). Loads game/js/game.js with
// browser stubs, then runs the design doc's acceptance gates P1/P2/P4/P3/P6.
// Usage: node tests/test-physics.mjs [name...]  (no args = all)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const buildDir = join(here, '..');

// ---- Browser stubs -------------------------------------------------------
const gradient = { addColorStop() {} };
const ctxProxy = new Proxy({}, {
  get(_t, prop) {
    if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => gradient;
    if (prop === 'measureText') return () => ({ width: 10 });
    if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
    return () => {};
  },
  set() { return true; },
});
const fakeCanvas = {
  width: 1280, height: 800, style: {},
  getContext: () => ctxProxy,
  addEventListener() {}, removeEventListener() {},
  toBlob() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 800 }),
};
const fakeEl = { hidden: true, value: '', style: {}, addEventListener() {}, };
const sandbox = {
  console,
  performance,
  requestAnimationFrame: () => 0,
  cancelAnimationFrame() {},
  setTimeout, clearTimeout,
  URLSearchParams,
  window: {
    innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
    addEventListener() {}, removeEventListener() {},
    location: { search: '' },
  },
  document: {
    getElementById: (id) => (id === 'game' ? fakeCanvas : fakeEl),
    createElement: () => ({ ...fakeEl, click() {}, getContext: () => ctxProxy }),
  },
};
sandbox.window.window = sandbox.window;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
const code = readFileSync(join(buildDir, 'game/js/game.js'), 'utf8');
vm.runInContext(code, sandbox, { filename: 'game.js' });
const SB = sandbox.window.SB;
if (!SB) { console.error('FATAL: window.SB not set'); process.exit(1); }

// ---- Helpers ---------------------------------------------------------------
let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
}
function stepWorld(world, ticks) {
  for (let i = 0; i < ticks; i++) world.step(1 / 120);
}
const steel = SB.materialByName('Steel');
const wood = SB.materialByName('Wood');

// ---- Test 1: crate stack stability (P1 gate) ------------------------------
function testCrateStack() {
  const w = new SB.World();
  w.addGround(60);
  const crates = [];
  for (let i = 0; i < 12; i++) {
    const c = SB.makeBox(0, 0.25 + i * 0.5, 0.25, 0.25, 'dynamic', wood, 'crate');
    w.addBody(c);
    crates.push(c);
  }
  stepWorld(w, 1200); // 10 s
  let maxDrift = 0, maxSpeed = 0, nan = false;
  crates.forEach((c, i) => {
    maxDrift = Math.max(maxDrift, Math.abs(c.pos.x), Math.abs(c.pos.y - (0.25 + i * 0.5)));
    const sp = Math.hypot(c.vel.x, c.vel.y);
    maxSpeed = Math.max(maxSpeed, sp);
    if (!Number.isFinite(c.pos.x) || !Number.isFinite(c.pos.y)) nan = true;
  });
  check('P1 crate stack: drift < 1 cm / 10 s', !nan && maxDrift < 0.01, `drift=${(maxDrift * 100).toFixed(2)} cm`);
  check('P1 crate stack: jitter < 0.05 m/s', maxSpeed < 0.05, `maxSpeed=${maxSpeed.toFixed(4)} m/s`);
}

// ---- Test 2: motor wheel speed (P2 gate) -----------------------------------
function testMotorWheel() {
  const w = new SB.World();
  const ground = w.addGround(60);
  const wheel = SB.makeCircle(0, 0.35, 0.35, 'dynamic', SB.materialByName('Rubber'), 'wheel');
  wheel.friction = 0.95;
  w.addBody(wheel);
  // Motor only (no pin): the wheel must be free to roll, the motor drives its
  // angular velocity toward -17 rad/s (clockwise in y-up = rolls +x) ->
  // 17 * 0.35 = 5.95 m/s rolling speed.
  const motor = new SB.MotorJoint(ground, wheel, -17, 500);
  w.addJoint(motor);
  stepWorld(w, 600); // 5 s
  const speed = wheel.vel.x;
  check('P2 motor wheel: 6 m/s ±5%', Math.abs(speed - 6) / 6 <= 0.05, `speed=${speed.toFixed(2)} m/s`);
  // Truss holds 200 kg without breaking.
  const w2 = new SB.World();
  w2.addGround(60);
  SB.truss(w2, -6, 6, 4, 5.2, 2, steel);
  const load = SB.makeCircle(0, 6.5, 0.45, 'dynamic', SB.materialByName('Concrete'), 'ball');
  load.density = 200 / (Math.PI * 0.45 * 0.45);
  load.computeMass();
  w2.addBody(load);
  stepWorld(w2, 600);
  const broken = w2.joints.filter((j) => j.broken).length;
  check('P2 truss holds 200 kg', broken === 0, `broken=${broken}`);
}

// ---- Test 3: determinism (P4/§2.9) -----------------------------------------
function testDeterminism() {
  const run = () => {
    const w = new SB.World();
    SB.scenarioCrane(w);
    stepWorld(w, 600);
    return w.hash();
  };
  const h1 = run();
  const h2 = run();
  check('determinism: crane hash tick 600 identical x2', h1 === h2, `h1=${h1} h2=${h2}`);
}

// ---- Test 4: bridge fracture (P4 gate) --------------------------------------
function testFracture() {
  const w = new SB.World();
  SB.scenarioCrane(w);
  stepWorld(w, 360); // 3 s
  const broken = w.joints.filter((j) => j.broken).length;
  check('P4 bridge + 3x200kg: >=3 joints broken by t=3.0s', broken >= 3, `broken=${broken}`);
  // Control: same truss, no load, 10 s -> 0 breaks.
  const w2 = new SB.World();
  w2.addGround(60);
  SB.truss(w2, -12, 12, 4, 5.2, 2, steel);
  stepWorld(w2, 1200);
  const broken2 = w2.joints.filter((j) => j.broken).length;
  check('P4 bridge unloaded: 0 breaks in 10 s', broken2 === 0, `broken=${broken2}`);
}

// ---- Test 5: undo/redo + save/load (P3 gate) --------------------------------
function testHistory() {
  const w = new SB.World();
  w.addGround(60);
  const stack = new SB.CommandStack();
  const items = [];
  for (let i = 0; i < 6; i++) {
    const b = SB.makeBeam({ x: i, y: 1 }, { x: i + 1, y: 1 }, 0.22, steel);
    items.push(b);
    stack.execute({
      label: 'beam',
      doIt: () => w.addBody(b),
      undoIt: () => w.removeBody(b),
    });
  }
  const afterAdd = w.bodyCount();
  for (let i = 0; i < 6; i++) stack.undo();
  const afterUndo = w.bodyCount();
  for (let i = 0; i < 6; i++) stack.redo();
  const afterRedo = w.bodyCount();
  check('P3 undo 6 / redo 6', afterAdd === 7 && afterUndo === 1 && afterRedo === 7, `add=${afterAdd} undo=${afterUndo} redo=${afterRedo}`);
  const json = SB.saveRig(w);
  const hashBefore = w.hash();
  const w2 = new SB.World();
  w2.addGround(60);
  const ok = SB.loadRig(w2, json);
  const hashAfter = w2.hash();
  check('P3 save/load identical', ok && hashBefore === hashAfter, `ok=${ok} h1=${hashBefore} h2=${hashAfter}`);
}

// ---- Test 6: perf (P6 gate) --------------------------------------------------
function testPerf() {
  const w = new SB.World();
  w.addGround(120);
  const mat = wood;
  // 200 bodies: 10x10 crate grid + 100 beams laid out in 10 spaced rows.
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      w.addBody(SB.makeBox(-20 + c * 1.1, 0.5 + r * 1.1, 0.5, 0.5, 'dynamic', mat, 'crate'));
    }
  }
  for (let i = 0; i < 100; i++) {
    const row = Math.floor(i / 10), col = i % 10;
    const b = SB.makeBeam({ x: -20 + col * 2.2, y: 12 + row * 1.2 }, { x: -18.4 + col * 2.2, y: 12 + row * 1.2 }, 0.2, steel);
    w.addBody(b);
  }
  // ~150 joints: weld neighboring crates in rows.
  const dyn = w.bodies.filter((b) => b.type === 'dynamic');
  let jn = 0;
  for (let i = 0; i < dyn.length - 1 && jn < 150; i += 2) {
    w.addJoint(SB.weldAt(dyn[i], dyn[i + 1], { x: (dyn[i].pos.x + dyn[i + 1].pos.x) / 2, y: dyn[i].pos.y }, steel));
    jn++;
  }
  console.log(`  perf scene: ${w.bodyCount()} bodies, ${w.jointCount()} joints`);
  stepWorld(w, 30); // warm up
  const t0 = performance.now();
  stepWorld(w, 120);
  const ms = (performance.now() - t0) / 120;
  check('P6 perf: sim <= 6 ms/step @ 200 bodies', ms <= 6, `sim=${ms.toFixed(2)} ms/step`);
}

// ---- Run ---------------------------------------------------------------------
const only = process.argv.slice(2);
const tests = { crate: testCrateStack, motor: testMotorWheel, determinism: testDeterminism, fracture: testFracture, history: testHistory, perf: testPerf };
const names = only.length ? only : Object.keys(tests);
for (const n of names) {
  console.log(`--- ${n} ---`);
  try { tests[n](); } catch (e) { console.error('ERROR', n, e); failures++; }
}
console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
