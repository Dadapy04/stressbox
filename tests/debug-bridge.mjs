// Debug: max joint ratio over time for the unloaded 24m bridge.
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
const steel = SB.materialByName('Steel');

const w = new SB.World();
w.addGround(60);
SB.truss(w, -12, 12, 4, 5.2, 2, steel);
console.log('bodies:', w.bodies.length, 'joints:', w.joints.length);
for (let t = 0; t <= 1200; t++) {
  w.step(1 / 120);
  if (t % 120 === 0 || t === 1200) {
    const sorted = [...w.joints].filter((j) => !j.broken).sort((a, b) => b.ratio - a.ratio).slice(0, 3);
    const broken = w.joints.filter((j) => j.broken).length;
    console.log(`t=${(t / 120).toFixed(0)}s maxRatio=${sorted[0] ? sorted[0].ratio.toFixed(3) : 'n/a'} top=[${sorted.map((j) => j.kind + ':' + j.ratio.toFixed(2)).join(', ')}] broken=${broken} impulseAvgTop=${sorted[0] ? sorted[0].impulseAvg.toFixed(4) : 'n/a'} lastImp=${sorted[0] ? sorted[0].lastImpulse.toFixed(4) : 'n/a'}`);
  }
}
