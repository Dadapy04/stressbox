// Debug: single crate on ground, then 2 stacked. Prints state per 30 ticks.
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

const w = new SB.World();
w.addGround(60);
const c1 = SB.makeBox(0, 0.25, 0.25, 0.25, 'dynamic', wood, 'crate');
const c2 = SB.makeBox(0, 0.75, 0.25, 0.25, 'dynamic', wood, 'crate');
w.addBody(c1); w.addBody(c2);
for (let t = 0; t <= 120; t++) {
  w.step(1 / 120);
  if (t % 30 === 0) {
    console.log(`tick ${t}: c1 y=${c1.pos.y.toFixed(4)} vy=${c1.vel.y.toFixed(4)} ang=${c1.angle.toFixed(4)} | c2 y=${c2.pos.y.toFixed(4)} vy=${c2.vel.y.toFixed(4)} ang=${c2.angle.toFixed(4)} contacts=${w.contactCount}`);
  }
}
