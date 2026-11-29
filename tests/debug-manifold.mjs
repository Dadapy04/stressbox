// Debug: print the manifold between ground and one crate directly.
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

const ground = SB.makeBox(0, -0.5, 30, 0.5, 'static', SB.materialByName('Concrete'), 'ground');
const c1 = SB.makeBox(0, 0.25, 0.25, 0.25, 'dynamic', wood, 'crate');
console.log('ground aabb', JSON.stringify(ground.aabb));
console.log('c1 aabb', JSON.stringify(c1.aabb));
const m = SB.newManifold(ground, c1);
const hit = SB.collidePolyPoly(ground, c1, m);
console.log('hit', hit, 'points', JSON.stringify(m.points, null, 1));
