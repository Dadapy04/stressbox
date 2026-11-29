// Debug: print manifold points for the first contacts at tick 0.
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
for (let i = 0; i < 3; i++) {
  const c = SB.makeBox(0, 0.25 + i * 0.5, 0.25, 0.25, 'dynamic', wood, 'crate');
  w.addBody(c);
  crates.push(c);
}
// Manually collide ground-crate0 and crate0-crate1.
const m1 = SB.newManifold(ground, crates[0]);
console.log('ground-c0 hit', SB.collidePolyPoly(ground, crates[0], m1));
m1.points.forEach((p, i) => console.log(`  pt${i}: px=${p.px.toFixed(4)} py=${p.py.toFixed(4)} n=(${p.nx},${p.ny}) pen=${p.penetration.toFixed(4)} fid=${p.featureId}`));
const m2 = SB.newManifold(crates[0], crates[1]);
console.log('c0-c1 hit', SB.collidePolyPoly(crates[0], crates[1], m2));
m2.points.forEach((p, i) => console.log(`  pt${i}: px=${p.px.toFixed(4)} py=${p.py.toFixed(4)} n=(${p.nx},${p.ny}) pen=${p.penetration.toFixed(4)} fid=${p.featureId}`));
const m3 = SB.newManifold(crates[1], crates[2]);
console.log('c1-c2 hit', SB.collidePolyPoly(crates[1], crates[2], m3));
m3.points.forEach((p, i) => console.log(`  pt${i}: px=${p.px.toFixed(4)} py=${p.py.toFixed(4)} n=(${p.nx},${p.ny}) pen=${p.penetration.toFixed(4)} fid=${p.featureId}`));
