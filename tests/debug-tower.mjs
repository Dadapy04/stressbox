// Debug: crate tower state over time.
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

const w = new SB.World(-9.81);
const ground = SB.makeBox(0, -0.5, 30, 0.5, 'static', SB.materialByName('Concrete'), 'ground');
w.addBody(ground);
const crates = [];
for (let i = 0; i < 12; i++) {
  const c = SB.makeBox(0, 0.25 + i * 0.5, 0.25, 0.25, 'dynamic', wood, 'crate');
  w.addBody(c);
  crates.push(c);
}
for (let t = 0; t <= 1200; t++) {
  w.step(1 / 120);
  if (t % 120 === 0) {
    const maxX = Math.max(...crates.map((c) => Math.abs(c.pos.x)));
    const maxAng = Math.max(...crates.map((c) => Math.abs(c.angle)));
    const ys = crates.map((c) => c.pos.y.toFixed(2)).join(',');
    console.log(`t=${(t / 120).toFixed(0)}s maxX=${maxX.toFixed(3)} maxAng=${maxAng.toFixed(3)} ys=[${ys}]`);
  }
}
