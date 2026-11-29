// Debug: bridge midpoint sag + end positions over time.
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
const beams = SB.truss(w, -12, 12, 4, 5.2, 2, steel);
// Find the bottom-chord beam nearest x=0 and the posts.
const mid = beams.filter((b) => Math.abs(b.pos.x) < 1.1 && Math.abs(b.pos.y - 4) < 0.6);
const leftPost = beams.find((b) => b.pos.x < -11 && b.pos.y < 3);
const rightPost = beams.find((b) => b.pos.x > 11 && b.pos.y < 3);
console.log('mid beams:', mid.length, 'leftPost:', !!leftPost, 'rightPost:', !!rightPost);
for (let t = 0; t <= 600; t++) {
  w.step(1 / 120);
  if (t % 60 === 0) {
    const my = mid.length ? mid[0].pos.y.toFixed(3) : 'n/a';
    const ly = leftPost ? leftPost.pos.y.toFixed(3) : 'n/a';
    const ry = rightPost ? rightPost.pos.y.toFixed(3) : 'n/a';
    const broken = w.joints.filter((j) => j.broken).length;
    const maxVy = Math.max(...w.bodies.filter((b) => b.type !== 'static').map((b) => Math.abs(b.vel.y)));
    console.log(`t=${(t / 120).toFixed(0)}s midY=${my} (start 4.0) leftPostY=${ly} rightPostY=${ry} broken=${broken} maxVy=${maxVy.toFixed(2)}`);
  }
}
