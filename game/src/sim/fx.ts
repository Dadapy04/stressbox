namespace SB {
  /**
   * Particles, ghost trails, fracture flashes and screen shake.
   * Pool: 800 particles, reused by index — zero allocation in the loop.
   * No shadowBlur anywhere (slow); glow is layered strokes in draw.ts.
   */
  export interface Particle {
    alive: boolean;
    kind: 'dust' | 'spark' | 'chip' | 'smoke';
    x: number; y: number; vx: number; vy: number;
    life: number; maxLife: number; size: number;
    angle: number; angVel: number; color: string;
  }
  export interface Flash { x: number; y: number; age: number; }
  export interface Ghost { x: number; y: number; angle: number; t: number; }

  const MAX_PARTICLES = 800;
  const particles: Particle[] = [];
  for (let i = 0; i < MAX_PARTICLES; i++) {
    particles.push({ alive: false, kind: 'dust', x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, angle: 0, angVel: 0, color: '#fff' });
  }
  let cursor = 0;
  const flashes: Flash[] = [];
  const trails = new Map<number, Ghost[]>();
  let shakeMag = 0;
  let shakeT = 0;

  function spawn(kind: Particle['kind'], x: number, y: number, vx: number, vy: number, life: number, size: number, color: string): void {
    const p = particles[cursor];
    cursor = (cursor + 1) % MAX_PARTICLES;
    p.alive = true; p.kind = kind;
    p.x = x; p.y = y; p.vx = vx; p.vy = vy;
    p.life = life; p.maxLife = life; p.size = size;
    p.angle = rng.range(0, Math.PI * 2); p.angVel = rng.range(-6, 6);
    p.color = color;
  }

  export const Fx = {
    get all(): Particle[] { return particles; },
    get flashList(): Flash[] { return flashes; },
    get shake(): number { return shakeT > 0 ? shakeMag * (shakeT / 0.25) : 0; },
    burst(x: number, y: number, n: number, color: string): void {
      for (let i = 0; i < n; i++) {
        const a = rng.range(0, Math.PI * 2);
        const sp = rng.range(1.5, 6);
        spawn(i % 3 === 0 ? 'chip' : 'spark', x, y, Math.cos(a) * sp, Math.sin(a) * sp + 1.5, rng.range(0.15, 0.5), rng.range(1.5, 3.5), color);
      }
      shakeMag = 4; shakeT = 0.25;
    },
    dust(x: number, y: number, n: number): void {
      for (let i = 0; i < n; i++) {
        spawn('dust', x + rng.range(-0.4, 0.4), y + rng.range(0, 0.3), rng.range(-0.8, 0.8), rng.range(0.2, 1.2), rng.range(0.4, 1.1), rng.range(2, 5), '#9a8a70');
      }
    },
    smoke(x: number, y: number): void {
      spawn('smoke', x, y, rng.range(-0.3, 0.3), rng.range(0.5, 1.0), rng.range(0.8, 1.6), rng.range(4, 8), 'rgba(200,205,215,0.5)');
    },
    flash(x: number, y: number): void {
      flashes.push({ x, y, age: 0 });
      if (flashes.length > 24) flashes.shift();
    },
    /** Record ghost transforms for fast bodies (called each frame, not each tick). */
    recordTrail(body: Body, now: number): void {
      if (vlen(body.vel) < 3) return;
      let list = trails.get(body.id);
      if (!list) { list = []; trails.set(body.id, list); }
      if (list.length > 0 && now - list[list.length - 1].t < 0.033) return;
      list.push({ x: body.pos.x, y: body.pos.y, angle: body.angle, t: now });
      if (list.length > 12) list.shift();
    },
    trailOf(body: Body): Ghost[] { return trails.get(body.id) ?? []; },
    update(dt: number): void {
      for (const p of particles) {
        if (!p.alive) continue;
        p.life -= dt;
        if (p.life <= 0) { p.alive = false; continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.angle += p.angVel * dt;
        if (p.kind === 'dust' || p.kind === 'smoke') { p.vx *= 0.98; p.vy *= 0.98; }
        else p.vy -= 9.81 * dt * 0.4;
      }
      for (let i = flashes.length - 1; i >= 0; i--) {
        flashes[i].age += dt;
        if (flashes[i].age > 1.2) flashes.splice(i, 1);
      }
      if (shakeT > 0) shakeT -= dt;
    },
    clear(): void {
      for (const p of particles) p.alive = false;
      flashes.length = 0;
      trails.clear();
      shakeMag = 0; shakeT = 0;
    },
  };
}
