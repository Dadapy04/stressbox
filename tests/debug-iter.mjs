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
  console, performance, globalThis: null,
  requestAnimationFrame: () => 0, cancelAnimationFrame() {},
  setTimeout, clearTimeout, URLSearchParams,
  window: { innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, addEventListener() {}, location: { search: '' } },
  document: { getElementById: (id) => (id === 'game' ? fakeCanvas : fakeEl), createElement: () => ({ ...fakeEl, click() {}, getContext: () => ctxProxy }) },
};
sandbox.window.window = sandbox.window;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(readFileSync('/home/hatch/workspace/research/makefun/physics-sandbox-01-build/game/js/game.js', 'utf8'), sandbox);
sandbox.__dbg = true;
const SB = sandbox.window.SB;
const wood = SB.materialByName('Wood');
const w = new SB.World(-9.81);
w.addBody(SB.makeBox(0, -0.5, 30, 0.5, 'static', SB.materialByName('Concrete'), 'ground'));
for (let i = 0; i < 8; i++) w.addBody(SB.makeBox(0, 0.25 + i * 0.5, 0.25, 0.25, 'dynamic', wood, 'crate'));
for (let t = 0; t < 3; t++) { console.log('step ' + t); w.step(1 / 120); }
