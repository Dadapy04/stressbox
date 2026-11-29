namespace SB {
  /**
   * The world: bodies, joints, gravity, and the fixed step.
   *
   * step(dt):
   *   1. integrateForces (gravity + springs + external forces + damping)
   *   2. broadphase (spatial hash, 1 m cells) -> sorted, deduplicated pairs
   *   3. narrowphase -> manifolds, warm-start cache reused
   *   4. VEL_ITER rounds of contacts + joints
   *   5. integratePositions
   *   6. POS_ITER rounds of position projection
   *   7. sleep bookkeeping
   *   8. stress.update -> fracture events
   *   9. hash() every 60 ticks (determinism printout)
   */
  export const SLEEP_LIN = 0.06;
  export const SLEEP_ANG = 0.08;
  export const SLEEP_TIME = 0.5;
  export const CELL = 1.0;

  export class World {
    bodies: Body[] = [];
    joints: Joint[] = [];
    gravity: Vec2 = v(0, -9.81);
    tick = 0;
    time = 0;
    /** Time of the last structural edit (body/joint added or removed). */
    lastEditTime = 0;
    warm: WarmCache = {};
    lastHash = '';
    contactCount = 0;
    /** External force hooks (thrusters, wind): called in the force pass. */
    extForces: ((dt: number) => void)[] = [];
    /** Fracture events this step (consumed by fx). */
    fractureEvents: { x: number; y: number; joint: Joint }[] = [];
    /** Run-maximum joint load ratio (HUD PEAK LOAD): the highest ratio any
     * joint has carried since the world was (re)built, living or broken.
     * A broken joint keeps its frozen ratio, so the peak never drops when
     * the joint that peaked snaps — the HUD can never show a low PEAK LOAD
     * next to a high FAILED count. */
    peakLoadRun = 0;
    /** Break sites this run (fracture positions + stress colour), kept for
     * the capture frame: fracture FX is re-fired at these sites so the
     * still shows where the structure broke. Cosmetic only. */
    breakSites: { x: number; y: number; color: string }[] = [];
    private pairCache: [Body, Body][] = [];

    addBody(b: Body): Body { this.bodies.push(b); this.lastEditTime = this.time; return b; }
    addJoint(j: Joint): Joint { this.joints.push(j); this.lastEditTime = this.time; return j; }
    removeBody(b: Body): void {
      this.lastEditTime = this.time;
      this.joints = this.joints.filter((j) => j.a !== b && j.b !== b);
      const i = this.bodies.indexOf(b);
      if (i >= 0) this.bodies.splice(i, 1);
    }
    removeJoint(j: Joint): void {
      this.lastEditTime = this.time;
      const i = this.joints.indexOf(j);
      if (i >= 0) this.joints.splice(i, 1);
    }
    clearDynamic(): void {
      this.bodies = this.bodies.filter((b) => b.type === 'static');
      this.joints = this.joints.filter((j) => j.a.type === 'static' && j.b.type === 'static');
      this.warm = {};
      this.peakLoadRun = 0;
      this.breakSites.length = 0;
    }
    addGround(width: number): Body {
      const g = makeBox(0, -0.5, width / 2, 0.5, 'static', materialByName('Concrete'), 'ground');
      return this.addBody(g);
    }

    step(dt: number): void {
      this.fractureEvents.length = 0;
      // 1. Forces.
      for (const b of this.bodies) {
        if (b.type === 'static' || b.sleeping) continue;
        b.vel.x += this.gravity.x * dt;
        b.vel.y += this.gravity.y * dt;
        // Mild linear/angular damping for stability.
        const damp = 1 / (1 + dt * 0.01);
        b.vel.x *= damp; b.vel.y *= damp;
        b.angVel *= 1 / (1 + dt * 0.05);
      }
      for (const j of this.joints) {
        if (j.broken || j.kind !== 'spring') continue;
        const s = j as SpringJoint;
        const f = s.springForce();
        const axis = s.axis();
        const pA = vadd(s.a.pos, vrot(s.localA, s.a.angle));
        const pB = vadd(s.b.pos, vrot(s.localB, s.b.angle));
        const fa = vscale(axis, -f);
        const fb = vscale(axis, f);
        applyForce(s.a, fa, pA, dt);
        applyForce(s.b, fb, pB, dt);
        s.lastImpulse = Math.abs(f) * dt;
      }
      for (const fn of this.extForces) fn(dt);
      // 2+3. Broadphase + narrowphase.
      const manifolds = this.collideAll();
      this.contactCount = 0;
      for (const m of manifolds) this.contactCount += m.points.length;
      const prepared = prepareManifolds(manifolds, dt, this.warm);
      for (const j of this.joints) if (!j.broken) { j.resetStep(); j.prepare(dt); }
      // 4. Velocity iterations.
      for (let i = 0; i < VEL_ITER; i++) {
        solveVelocity(prepared, dt);
        for (const j of this.joints) if (!j.broken) j.solveVelocity(dt);
      }
      storeWarm(prepared, this.warm);
      // Net joint load for the stress test (see Joint.endStep): the net
      // impulse a joint carried this step, not the sum of |oscillating
      // per-iteration deltas.
      for (const j of this.joints) if (!j.broken) j.endStep();
      // 5. Integrate positions.
      for (const b of this.bodies) {
        if (b.type === 'static' || b.sleeping) continue;
        b.prevPos = { x: b.pos.x, y: b.pos.y };
        b.prevAngle = b.angle;
        b.pos.x += b.vel.x * dt;
        b.pos.y += b.vel.y * dt;
        b.angle += b.angVel * dt;
        b.updateAABB();
      }
      // 6. Position projection.
      for (let i = 0; i < POS_ITER; i++) {
        solvePositions(prepared, dt);
        for (const j of this.joints) if (!j.broken) j.solvePosition(dt);
      }
      for (const b of this.bodies) b.updateAABB();
      // 7. Sleep bookkeeping.
      for (const b of this.bodies) {
        if (b.type === 'static') continue;
        const sp = vlen(b.vel);
        if (!b.sleeping && sp < SLEEP_LIN && Math.abs(b.angVel) < SLEEP_ANG) {
          b.sleepTime += dt;
          if (b.sleepTime >= SLEEP_TIME) {
            b.sleeping = true;
            b.vel = v(0, 0);
            b.angVel = 0;
          }
        } else if (sp >= SLEEP_LIN || Math.abs(b.angVel) >= SLEEP_ANG) {
          b.sleepTime = 0;
        }
      }
      // Wake sleeping bodies touched by a moving one.
      for (const m of manifolds) {
        const moving = (m.a.sleeping && !m.b.sleeping) || (m.b.sleeping && !m.a.sleeping);
        if (!moving) continue;
        const other = m.a.sleeping ? m.b : m.a;
        if (vlen(other.vel) > 0.5 || Math.abs(other.angVel) > 0.5) {
          (m.a.sleeping ? m.a : m.b).wake();
        }
      }
      // 8. Stress + fracture.
      Stress.update(this, dt);
      // 9. Determinism hash.
      this.tick++;
      this.time += dt;
      if (this.tick % 60 === 0) {
        this.lastHash = this.hash();
        console.log(`[hash] tick=${this.tick} ${this.lastHash}`);
      }
    }

    /** Broadphase (spatial hash) + narrowphase. Pairs sorted by body id: deterministic order. */
    private collideAll(): Manifold[] {
      const hash = new Map<string, Body[]>();
      const cellKey = (cx: number, cy: number): string => cx + ',' + cy;
      for (const b of this.bodies) {
        const a = b.aabb;
        const x0 = Math.floor(a.minX / CELL), x1 = Math.floor(a.maxX / CELL);
        const y0 = Math.floor(a.minY / CELL), y1 = Math.floor(a.maxY / CELL);
        for (let cx = x0; cx <= x1; cx++) {
          for (let cy = y0; cy <= y1; cy++) {
            const k = cellKey(cx, cy);
            let list = hash.get(k);
            if (!list) { list = []; hash.set(k, list); }
            list.push(b);
          }
        }
      }
      const seen = new Set<string>();
      const pairs: [Body, Body][] = [];
      hash.forEach((list) => {
        for (let i = 0; i < list.length; i++) {
          for (let k = i + 1; k < list.length; k++) {
            const a = list[i], b = list[k];
            const key = a.id < b.id ? a.id + ':' + b.id : b.id + ':' + a.id;
            if (seen.has(key)) continue;
            seen.add(key);
            if (!aabbOverlap(a.aabb, b.aabb)) continue;
            pairs.push(a.id < b.id ? [a, b] : [b, a]);
          }
        }
      });
      pairs.sort((p, q) => (p[0].id - q[0].id) || (p[1].id - q[1].id));
      this.pairCache = pairs;
      // Bodies joined by an unbroken weld or pin do not collide with each
      // other: the joint already constrains their relative position, and a
      // contact manifold on top of it over-constrains the pair (the joint
      // and the contact fight, inflating joint impulses until the joint
      // breaks under its own weight). Rod/rope/spring/motor joints do NOT
      // filter: they leave the bodies free to touch (a motor wheel must
      // still roll on the ground it is motored against).
      const jointed = new Set<string>();
      for (const j of this.joints) {
        if (j.broken) continue;
        if (j.kind !== 'weld' && j.kind !== 'pin') continue;
        jointed.add(j.a.id < j.b.id ? j.a.id + ':' + j.b.id : j.b.id + ':' + j.a.id);
      }
      const out: Manifold[] = [];
      for (const [a, b] of pairs) {
        if (a.type === 'static' && b.type === 'static') continue;
        if (a.sleeping && b.sleeping) continue;
        if (jointed.has(a.id + ':' + b.id)) continue;
        const m = newManifold(a, b);
        let hit = false;
        const sa = a.shape, sb = b.shape;
        if (sa.kind === 'circle' && sb.kind === 'circle') hit = collideCircleCircle(a, b, m);
        else if (sa.kind === 'circle' && sb.kind === 'poly') hit = collideCirclePoly(a, b, m, false);
        else if (sa.kind === 'poly' && sb.kind === 'circle') hit = collideCirclePoly(b, a, m, true);
        else hit = collidePolyPoly(a, b, m);
        if (hit && m.points.length > 0) out.push(m);
      }
      return out;
    }

    /** FNV-1a over positions rounded to 1e-4 (determinism check). */
    hash(): string {
      let h = 0x811c9dc5;
      const mix = (n: number) => {
        const q = Math.round(n * 10000);
        h ^= (q & 0xff); h = Math.imul(h, 0x01000193) >>> 0;
        h ^= ((q >> 8) & 0xff); h = Math.imul(h, 0x01000193) >>> 0;
        h ^= ((q >> 16) & 0xff); h = Math.imul(h, 0x01000193) >>> 0;
      };
      for (const b of this.bodies) {
        mix(b.pos.x); mix(b.pos.y); mix(b.angle);
      }
      return ('0000000' + h.toString(16)).slice(-8);
    }

    /** Topmost body containing world point p (editor picking). */
    queryPoint(p: Vec2): Body | null {
      for (let i = this.bodies.length - 1; i >= 0; i--) {
        const b = this.bodies[i];
        if (b.tag === 'ground') continue;
        if (!aabbOverlap(b.aabb, { minX: p.x, minY: p.y, maxX: p.x, maxY: p.y })) continue;
        if (pointInBody(b, p)) return b;
      }
      return null;
    }
    bodyCount(): number { return this.bodies.length; }
    jointCount(): number { return this.joints.filter((j) => !j.broken).length; }
    failedCount(): number { return this.joints.filter((j) => j.broken).length; }
    peakLoad(): number {
      return this.peakLoadRun;
    }
  }

  function applyForce(b: Body, f: Vec2, p: Vec2, dt: number): void {
    if (b.type === 'static' || b.sleeping) return;
    b.vel.x += (f.x * b.invMass) * dt;
    b.vel.y += (f.y * b.invMass) * dt;
    const r = vsub(p, b.pos);
    b.angVel += b.invI * (r.x * f.y - r.y * f.x) * dt;
  }

  export function pointInBody(b: Body, p: Vec2): boolean {
    const s = b.shape;
    if (s.kind === 'circle') return vlen2(vsub(p, b.pos)) <= s.r * s.r;
    const local = b.toLocal(p);
    // Convex polygon: point is inside when it is behind every face.
    for (let i = 0; i < s.verts.length; i++) {
      const n = s.normals[i];
      const v0 = s.verts[i];
      if (vdot(n, vsub(local, v0)) > 0.01) return false;
    }
    return true;
  }
}
