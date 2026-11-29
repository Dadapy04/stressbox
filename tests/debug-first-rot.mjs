// Debug: first tick where any crate's |angVel| exceeds 0.01, and the state then.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const gradient = { addColorStop() {} };
const ctxProxy = new Proxy({}, {
  get(_t, prop) {
    if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => gradient;
    if (prop === 'measureText') return () => ({ width: 10 });
    return () => {};
  },
  set() { return true; },
});
const fakeCanvas = { width: 1280, height: 800, style: {}, getContext: () => ctxProxy, addEventListener() {}, toBlob() {} };
const fakeEl = { hidden: true, value: '', style: {}, addEventListener() {} };
const sandbox = {
  console, performance,
  requestAnimationFrame: () => 0, cancelAnimationFrame() {},
  setTimeout, clearTimeout, URLSearchParams,
  window: { innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, addEventListener() {}, location: { search: '' } },
  document: { getElementById: (id) => (id === 'game' ? fakeCanvas : fakeEl), createElement: () => ({ ...fakeEl, click() {}, getContext: () => ctxProxy }) },
};
sandbox.window.window = sandbox.window;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(readFileSync('/home/hatch/workspace/research/makefun/physics-sandbox-01-build/game/js/game.js', 'utf8'), sandbox);
const SB = sandbox.window.SB;
const wood = SB.materialByName('Wood');

const N = 8;
const w = new SB.World(-9.81);
w.addBody(SB.makeBox(0, -0.5, 30, 0.5, 'static', SB.materialByName('Concrete'), 'ground'));
const crates = [];
for (let i = 0; i < N; i++) {
  const c = SB.makeBox(0, 0.25 + i * 0.5, 0.25, 0.25, 'dynamic', wood, 'crate');
  w.addBody(c);
  crates.push(c);
}
for (let t = 0; t < 120; t++) {
  w.step(1 / 120);
  const maxAngVel = Math.max(...crates.map((c) => Math.abs(c.angVel)));
  const maxAng = Math.max(...crates.map((c) => Math.abs(c.angle)));
  if (maxAngVel > 0.01) {
    console.log(`tick ${t}: maxAngVel=${maxAngVel.toFixed(4)} maxAng=${maxAng.toFixed(4)}`);
    crates.forEach((c, i) => console.log(`  c${i}: x=${c.pos.x.toFixed(4)} y=${c.pos.y.toFixed(4)} ang=${c.angle.toFixed(4)} angVel=${c.angVel.toFixed(4)} vy=${c.vel.y.toFixed(4)} vx=${c.vel.x.toFixed(4)} sleep=${c.sleeping}`));
    break;
  }
}
