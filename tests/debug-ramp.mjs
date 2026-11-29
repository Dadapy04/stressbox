// Debug: trace the ramp buggy (chassis + wheels) over time.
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

const w = new SB.World();
const meta = SB.loadScenario('ramp', w);
// The buggy chassis is the beam near (3.6, 2.15); wheels are circles.
const chassis = w.bodies.find((b) => b.tag === 'beam' && Math.abs(b.pos.x - 3.6) < 1 && Math.abs(b.pos.y - 2.15) < 0.6);
const wheels = w.bodies.filter((b) => b.tag === 'wheel');
console.log('chassis found:', !!chassis, 'wheels:', wheels.length);
for (let t = 0; t <= 240; t++) {
  w.step(1 / 120);
  if (t % 30 === 0) {
    const cx = chassis ? chassis.pos.x.toFixed(1) : 'n/a';
    const cy = chassis ? chassis.pos.y.toFixed(1) : 'n/a';
    const wpos = wheels.map((wh) => `(${wh.pos.x.toFixed(1)},${wh.pos.y.toFixed(1)})`).join(' ');
    const broken = w.joints.filter((j) => j.broken).length;
    console.log(`t=${(t / 120).toFixed(2)}s chassis=(${cx},${cy}) wheels=${wpos} broken=${broken}`);
  }
}
