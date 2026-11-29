// Debug: single post welded to the ground — does the weld hold?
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
const post = SB.makeBeam(SB.v(-12, 0), SB.v(-12, 4), 0.3, steel);
w.addBody(post);
const ground = w.bodies.find((b) => b.tag === 'ground');
const j = SB.weldAt(post, ground, SB.v(-12, 0), steel);
w.addJoint(j);
console.log('post start y:', post.pos.y.toFixed(3), 'angle:', post.angle.toFixed(3), 'joint maxForce:', j.maxForce);
for (let t = 0; t <= 240; t++) {
  w.step(1 / 120);
  if (t % 60 === 0) {
    console.log(`t=${(t / 120).toFixed(0)}s postY=${post.pos.y.toFixed(3)} angle=${post.angle.toFixed(3)} broken=${j.broken} ratio=${j.ratio.toFixed(3)} lastImp=${j.lastImpulse.toFixed(1)}`);
  }
}
