namespace SB {
  /**
   * Breakable joints. Every joint records the impulse it carried this step;
   * sim/stress.ts turns that into a load ratio and breaks the joint when the
   * ratio stays over the material limit.
   *
   * Break limit: maxForce = strength(kN) x 1000 x cross-section(m^2) x BREAK_SCALE.
   * Cross-section is the beam thickness x 1 m depth. BREAK_SCALE is calibrated
   * so a steel truss holds its own weight but fails under the doc's 3x200 kg
   * impact (see game/README.md, acceptance test 4).
   */
  export const BREAK_SCALE = 0.35;
  export function breakForce(mat: Material, section: number): number {
    return mat.strength * 1000 * section * BREAK_SCALE;
  }

  let nextJointId = 1;
  export type JointKind = 'weld' | 'pin' | 'rod' | 'spring' | 'rope' | 'motor';

  export abstract class Joint {
    id = nextJointId++;
    kind: JointKind;
    a: Body; b: Body;
    broken = false;
    maxForce: number;
    impulseAvg = 0;   // EMA of |impulse| per step (N*s)
    ratio = 0;        // (impulseAvg / dt) / maxForce
    overTime = 0;     // seconds ratio has been > limit
    lastImpulse = 0;  // |impulse| carried this step
    label = '';
    mat = 'Steel';    // material of the joint (drives the brittle fracture threshold)
    constructor(kind: JointKind, a: Body, b: Body, maxForce: number) {
      this.kind = kind; this.a = a; this.b = b; this.maxForce = maxForce;
    }
    abstract prepare(dt: number): void;
    abstract solveVelocity(dt: number): void;
    abstract solvePosition(dt: number): void;
    resetStep(): void { this.lastImpulse = 0; }
    /**
     * Called after the velocity iterations: set lastImpulse to the NET
     * constraint impulse for the step. Summing |per-iteration deltas| (the
     * old behaviour) overstates the force whenever the solver oscillates
     * (+10, -10, +10 sums to 30 while the joint only carries 10); the net
     * is the actual load and is what the fracture test must use.
     */
    endStep(): void { this.lastImpulse = 0; }
  }

  /** 2D point constraint shared by weld and pin joints. */
  class PointConstraint {
    localA: Vec2; localB: Vec2;
    accX = 0; accY = 0;
    warmX = 0; warmY = 0;
    k11 = 0; k12 = 0; k22 = 0;
    constructor(a: Body, b: Body, anchor: Vec2) {
      this.localA = a.toLocal(anchor);
      this.localB = b.toLocal(anchor);
    }
    prepare(a: Body, b: Body, dt: number): void {
      const rA = vrot(this.localA, a.angle);
      const rB = vrot(this.localB, b.angle);
      const imA = a.sleeping ? 0 : a.invMass, imB = b.sleeping ? 0 : b.invMass;
      const iA = a.sleeping ? 0 : a.invI, iB = b.sleeping ? 0 : b.invI;
      this.k11 = imA + imB + iA * rA.y * rA.y + iB * rB.y * rB.y;
      this.k12 = -(iA * rA.x * rA.y + iB * rB.x * rB.y);
      this.k22 = imA + imB + iA * rA.x * rA.x + iB * rB.x * rB.x;
      // Warm start: re-apply last step's accumulated impulse once, then
      // reset so this step's iterations rebuild it fresh. Without the reset
      // the accumulator grows without bound and the joint yanks the bodies.
      const jx = this.accX * 0.3, jy = this.accY * 0.3;
      applyPointImpulse(a, rA, -jx, -jy, imA, iA);
      applyPointImpulse(b, rB, jx, jy, imB, iB);
      this.warmX = jx; this.warmY = jy;
      this.accX = 0; this.accY = 0;
      void dt;
    }
    solve(a: Body, b: Body, dt: number): number {
      const rA = vrot(this.localA, a.angle);
      const rB = vrot(this.localB, b.angle);
      const imA = a.sleeping ? 0 : a.invMass, imB = b.sleeping ? 0 : b.invMass;
      const iA = a.sleeping ? 0 : a.invI, iB = b.sleeping ? 0 : b.invI;
      const pA = vadd(a.pos, rA);
      const pB = vadd(b.pos, rB);
      // Position error -> velocity bias (Baumgarte).
      const cx = pB.x - pA.x, cy = pB.y - pA.y;
      const biasX = -(BAUMGARTE / dt) * cx;
      const biasY = -(BAUMGARTE / dt) * cy;
      const vA = a.pointVel(pA);
      const vB = b.pointVel(pB);
      const rvx = vB.x - vA.x + biasX;
      const rvy = vB.y - vA.y + biasY;
      const det = this.k11 * this.k22 - this.k12 * this.k12;
      if (Math.abs(det) < 1e-12) return 0;
      const inv11 = this.k22 / det, inv12 = -this.k12 / det, inv22 = this.k11 / det;
      const lx = -(inv11 * rvx + inv12 * rvy);
      const ly = -(inv12 * rvx + inv22 * rvy);
      this.accX += lx; this.accY += ly;
      applyPointImpulse(a, rA, -lx, -ly, imA, iA);
      applyPointImpulse(b, rB, lx, ly, imB, iB);
      return Math.sqrt(lx * lx + ly * ly);
    }
    /** Net point impulse this step (warm start + signed deltas). */
    netImpulse(): number {
      return Math.hypot(this.warmX + this.accX, this.warmY + this.accY);
    }
    solvePosition(a: Body, b: Body): void {
      const rA = vrot(this.localA, a.angle);
      const rB = vrot(this.localB, b.angle);
      const imA = a.sleeping ? 0 : a.invMass, imB = b.sleeping ? 0 : b.invMass;
      const iA = a.sleeping ? 0 : a.invI, iB = b.sleeping ? 0 : b.invI;
      const pA = vadd(a.pos, rA);
      const pB = vadd(b.pos, rB);
      const cx = pB.x - pA.x, cy = pB.y - pA.y;
      const k = imA + imB;
      if (k < 1e-12) return;
      const corr = 0.2;
      const dx = cx * corr, dy = cy * corr;
      if (a.type !== 'static' && !a.sleeping) {
        a.pos.x += dx * (imA / k); a.pos.y += dy * (imA / k);
        a.angle += iA * (rA.x * dy - rA.y * dx) * 0.5;
      }
      if (b.type !== 'static' && !b.sleeping) {
        b.pos.x -= dx * (imB / k); b.pos.y -= dy * (imB / k);
        b.angle -= iB * (rB.x * dy - rB.y * dx) * 0.5;
      }
    }
  }
  function applyPointImpulse(body: Body, r: Vec2, jx: number, jy: number, invMass: number, invI: number): void {
    if (body.type === 'static' || body.sleeping) return;
    body.vel.x += jx * invMass;
    body.vel.y += jy * invMass;
    body.angVel += invI * (r.x * jy - r.y * jx);
  }

  export class WeldJoint extends Joint {
    private pc: PointConstraint;
    private refAngle: number;
    private accAngle = 0;
    private warmAngle = 0;
    constructor(a: Body, b: Body, anchor: Vec2, maxForce: number) {
      super('weld', a, b, maxForce);
      this.pc = new PointConstraint(a, b, anchor);
      this.refAngle = b.angle - a.angle;
      this.label = 'weld';
    }
    prepare(dt: number): void {
      this.pc.prepare(this.a, this.b, dt);
      const iA = this.a.sleeping ? 0 : this.a.invI, iB = this.b.sleeping ? 0 : this.b.invI;
      const lambda = this.accAngle * 0.3;
      if (this.a.type !== 'static' && !this.a.sleeping) this.a.angVel -= lambda * iA;
      if (this.b.type !== 'static' && !this.b.sleeping) this.b.angVel += lambda * iB;
      this.warmAngle = lambda;
      this.accAngle = 0;
    }
    solveVelocity(dt: number): void {
      this.pc.solve(this.a, this.b, dt);
      const iA = this.a.sleeping ? 0 : this.a.invI, iB = this.b.sleeping ? 0 : this.b.invI;
      const mass = iA + iB;
      if (mass < 1e-12) return;
      let c = (this.b.angle - this.a.angle - this.refAngle);
      while (c > Math.PI) c -= 2 * Math.PI;
      while (c < -Math.PI) c += 2 * Math.PI;
      const bias = -(BAUMGARTE / dt) * c;
      const dw = this.b.angVel - this.a.angVel;
      let lambda = (-(dw + bias)) / mass;
      this.accAngle += lambda;
      if (this.a.type !== 'static' && !this.a.sleeping) this.a.angVel -= lambda * iA;
      if (this.b.type !== 'static' && !this.b.sleeping) this.b.angVel += lambda * iB;
    }
    endStep(): void {
      this.lastImpulse = this.pc.netImpulse() + Math.abs(this.warmAngle + this.accAngle);
    }
    solvePosition(dt: number): void {
      void dt;
      this.pc.solvePosition(this.a, this.b);
      const iA = this.a.sleeping ? 0 : this.a.invI, iB = this.b.sleeping ? 0 : this.b.invI;
      const mass = iA + iB;
      if (mass < 1e-12) return;
      let c = this.b.angle - this.a.angle - this.refAngle;
      while (c > Math.PI) c -= 2 * Math.PI;
      while (c < -Math.PI) c += 2 * Math.PI;
      const corr = -0.2 * c / mass;
      if (this.a.type !== 'static' && !this.a.sleeping) this.a.angle -= corr * iA;
      if (this.b.type !== 'static' && !this.b.sleeping) this.b.angle += corr * iB;
    }
  }

  export class PinJoint extends Joint {
    private pc: PointConstraint;
    constructor(a: Body, b: Body, anchor: Vec2, maxForce: number) {
      super('pin', a, b, maxForce);
      this.pc = new PointConstraint(a, b, anchor);
      this.label = 'pin';
    }
    prepare(dt: number): void { this.pc.prepare(this.a, this.b, dt); }
    solveVelocity(dt: number): void { this.pc.solve(this.a, this.b, dt); }
    solvePosition(dt: number): void { void dt; this.pc.solvePosition(this.a, this.b); }
    endStep(): void { this.lastImpulse = this.pc.netImpulse(); }
  }

  /** Rigid distance constraint (truss member). */
  export class RodJoint extends Joint {
    private localA: Vec2; private localB: Vec2;
    private restLen: number;
    private acc = 0;
    private warmAcc = 0;
    constructor(a: Body, b: Body, anchorA: Vec2, anchorB: Vec2, maxForce: number) {
      super('rod', a, b, maxForce);
      this.localA = a.toLocal(anchorA);
      this.localB = b.toLocal(anchorB);
      this.restLen = vlen(vsub(anchorB, anchorA));
      this.label = 'rod';
    }
    private points(): [Vec2, Vec2, Vec2, Vec2] {
      const rA = vrot(this.localA, this.a.angle);
      const rB = vrot(this.localB, this.b.angle);
      return [vadd(this.a.pos, rA), vadd(this.b.pos, rB), rA, rB];
    }
    prepare(dt: number): void {
      void dt;
      const [pA, pB, rA, rB] = this.points();
      const n = vnorm(vsub(pB, pA));
      const imA = this.a.sleeping ? 0 : this.a.invMass, imB = this.b.sleeping ? 0 : this.b.invMass;
      const iA = this.a.sleeping ? 0 : this.a.invI, iB = this.b.sleeping ? 0 : this.b.invI;
      const lambda = this.acc * 0.3;
      applyPointImpulse(this.a, rA, -n.x * lambda, -n.y * lambda, imA, iA);
      applyPointImpulse(this.b, rB, n.x * lambda, n.y * lambda, imB, iB);
      this.warmAcc = lambda;
      this.acc = 0;
    }
    solveVelocity(dt: number): void {
      const [pA, pB, rA, rB] = this.points();
      const d = vsub(pB, pA);
      const dist = Math.max(vlen(d), 1e-9);
      const n = vscale(d, 1 / dist);
      const imA = this.a.sleeping ? 0 : this.a.invMass, imB = this.b.sleeping ? 0 : this.b.invMass;
      const iA = this.a.sleeping ? 0 : this.a.invI, iB = this.b.sleeping ? 0 : this.b.invI;
      const rnA = rA.x * n.y - rA.y * n.x;
      const rnB = rB.x * n.y - rB.y * n.x;
      const mass = 1 / (imA + imB + iA * rnA * rnA + iB * rnB * rnB);
      const vA = this.a.pointVel(pA);
      const vB = this.b.pointVel(pB);
      const vn = (vB.x - vA.x) * n.x + (vB.y - vA.y) * n.y;
      const c = dist - this.restLen;
      const lambda = (-(vn + (BAUMGARTE / dt) * c)) * mass;
      this.acc += lambda;
      applyPointImpulse(this.a, rA, -n.x * lambda, -n.y * lambda, imA, iA);
      applyPointImpulse(this.b, rB, n.x * lambda, n.y * lambda, imB, iB);
    }
    solvePosition(dt: number): void {
      void dt;
      const [pA, pB, rA, rB] = this.points();
      const d = vsub(pB, pA);
      const dist = Math.max(vlen(d), 1e-9);
      const n = vscale(d, 1 / dist);
      const c = dist - this.restLen;
      const imA = this.a.sleeping ? 0 : this.a.invMass, imB = this.b.sleeping ? 0 : this.b.invMass;
      const k = imA + imB;
      if (k < 1e-12) return;
      const corr = 0.2 * c;
      if (this.a.type !== 'static' && !this.a.sleeping) {
        this.a.pos.x += n.x * corr * (imA / k); this.a.pos.y += n.y * corr * (imA / k);
        void rA;
      }
      if (this.b.type !== 'static' && !this.b.sleeping) {
        this.b.pos.x -= n.x * corr * (imB / k); this.b.pos.y -= n.y * corr * (imB / k);
        void rB;
      }
    }
    endStep(): void { this.lastImpulse = Math.abs(this.warmAcc + this.acc); }
  }

  /** Soft distance constraint: force-based spring-damper, applied in the force pass. */
  export class SpringJoint extends Joint {
    localA: Vec2; localB: Vec2;
    restLen: number;
    k: number; c: number;
    constructor(a: Body, b: Body, anchorA: Vec2, anchorB: Vec2, k: number, c: number, maxForce: number) {
      super('spring', a, b, maxForce);
      this.localA = a.toLocal(anchorA);
      this.localB = b.toLocal(anchorB);
      this.restLen = vlen(vsub(anchorB, anchorA));
      this.k = k; this.c = c;
      this.label = 'spring';
    }
    prepare(_dt: number): void { /* force-based: nothing to prepare */ }
    solveVelocity(_dt: number): void { /* force applied in World.integrateForces */ }
    solvePosition(_dt: number): void { /* soft: no position pass */ }
    /** Spring force along the axis, called from the force pass. */
    springForce(): number {
      const pA = vadd(this.a.pos, vrot(this.localA, this.a.angle));
      const pB = vadd(this.b.pos, vrot(this.localB, this.b.angle));
      const d = vsub(pB, pA);
      const dist = Math.max(vlen(d), 1e-9);
      const n = vscale(d, 1 / dist);
      const vA = this.a.pointVel(pA);
      const vB = this.b.pointVel(pB);
      const vn = (vB.x - vA.x) * n.x + (vB.y - vA.y) * n.y;
      return -this.k * (dist - this.restLen) - this.c * vn;
    }
    axis(): Vec2 {
      const pA = vadd(this.a.pos, vrot(this.localA, this.a.angle));
      const pB = vadd(this.b.pos, vrot(this.localB, this.b.angle));
      return vnorm(vsub(pB, pA));
    }
  }

  /** Rope: distance constraint only when taut (tension only). */
  export class RopeJoint extends Joint {
    private localA: Vec2; private localB: Vec2;
    private maxLen: number;
    private acc = 0;
    private warmAcc = 0;
    constructor(a: Body, b: Body, anchorA: Vec2, anchorB: Vec2, maxForce: number) {
      super('rope', a, b, maxForce);
      this.localA = a.toLocal(anchorA);
      this.localB = b.toLocal(anchorB);
      this.maxLen = vlen(vsub(anchorB, anchorA));
      this.label = 'rope';
    }
    private points(): [Vec2, Vec2, Vec2, Vec2] {
      const rA = vrot(this.localA, this.a.angle);
      const rB = vrot(this.localB, this.b.angle);
      return [vadd(this.a.pos, rA), vadd(this.b.pos, rB), rA, rB];
    }
    get length(): number {
      const [pA, pB] = this.points();
      return vlen(vsub(pB, pA));
    }
    get slack(): boolean { return this.length < this.maxLen - 0.01; }
    prepare(dt: number): void {
      void dt;
      if (this.slack) { this.acc = 0; return; }
      const [pA, pB, rA, rB] = this.points();
      const n = vnorm(vsub(pB, pA));
      const imA = this.a.sleeping ? 0 : this.a.invMass, imB = this.b.sleeping ? 0 : this.b.invMass;
      const iA = this.a.sleeping ? 0 : this.a.invI, iB = this.b.sleeping ? 0 : this.b.invI;
      const lambda = this.acc * 0.3;
      applyPointImpulse(this.a, rA, -n.x * lambda, -n.y * lambda, imA, iA);
      applyPointImpulse(this.b, rB, n.x * lambda, n.y * lambda, imB, iB);
      this.warmAcc = lambda;
      this.acc = 0;
    }
    solveVelocity(dt: number): void {
      if (this.slack) return;
      const [pA, pB, rA, rB] = this.points();
      const d = vsub(pB, pA);
      const dist = Math.max(vlen(d), 1e-9);
      const n = vscale(d, 1 / dist);
      const imA = this.a.sleeping ? 0 : this.a.invMass, imB = this.b.sleeping ? 0 : this.b.invMass;
      const iA = this.a.sleeping ? 0 : this.a.invI, iB = this.b.sleeping ? 0 : this.b.invI;
      const rnA = rA.x * n.y - rA.y * n.x;
      const rnB = rB.x * n.y - rB.y * n.x;
      const mass = 1 / (imA + imB + iA * rnA * rnA + iB * rnB * rnB);
      const vA = this.a.pointVel(pA);
      const vB = this.b.pointVel(pB);
      const vn = (vB.x - vA.x) * n.x + (vB.y - vA.y) * n.y;
      const c = dist - this.maxLen;
      let lambda = (-(vn + (BAUMGARTE / dt) * c)) * mass;
      const old = this.acc;
      this.acc = Math.min(0, old + lambda); // tension only: accumulated impulse <= 0
      lambda = this.acc - old;
      applyPointImpulse(this.a, rA, -n.x * lambda, -n.y * lambda, imA, iA);
      applyPointImpulse(this.b, rB, n.x * lambda, n.y * lambda, imB, iB);
    }
    solvePosition(dt: number): void {
      void dt;
      if (this.slack) return;
      const [pA, pB] = this.points();
      const d = vsub(pB, pA);
      const dist = Math.max(vlen(d), 1e-9);
      const n = vscale(d, 1 / dist);
      const c = dist - this.maxLen;
      const imA = this.a.sleeping ? 0 : this.a.invMass, imB = this.b.sleeping ? 0 : this.b.invMass;
      const k = imA + imB;
      if (k < 1e-12) return;
      const corr = 0.2 * c;
      if (this.a.type !== 'static' && !this.a.sleeping) {
        this.a.pos.x += n.x * corr * (imA / k); this.a.pos.y += n.y * corr * (imA / k);
      }
      if (this.b.type !== 'static' && !this.b.sleeping) {
        this.b.pos.x -= n.x * corr * (imB / k); this.b.pos.y -= n.y * corr * (imB / k);
      }
    }
    endStep(): void { this.lastImpulse = Math.abs(this.warmAcc + this.acc); }
  }

  /** Motor: drives the relative angular velocity of b against a toward a target. */
  export class MotorJoint extends Joint {
    targetW: number;
    maxTorque: number;
    private acc = 0;
    constructor(a: Body, b: Body, targetW: number, maxTorque: number) {
      super('motor', a, b, Number.POSITIVE_INFINITY);
      this.targetW = targetW;
      this.maxTorque = maxTorque;
      this.label = 'motor';
    }
    prepare(dt: number): void {
      void dt;
      const iA = this.a.sleeping ? 0 : this.a.invI, iB = this.b.sleeping ? 0 : this.b.invI;
      if (this.a.type !== 'static' && !this.a.sleeping) this.a.angVel -= this.acc * 0.3 * iA;
      if (this.b.type !== 'static' && !this.b.sleeping) this.b.angVel += this.acc * 0.3 * iB;
      this.acc = 0;
    }
    solveVelocity(dt: number): void {
      const iA = this.a.sleeping ? 0 : this.a.invI, iB = this.b.sleeping ? 0 : this.b.invI;
      const mass = iA + iB;
      if (mass < 1e-12) return;
      const dw = (this.b.angVel - this.a.angVel) - this.targetW;
      let lambda = -dw / mass;
      const maxImp = this.maxTorque * dt;
      const old = this.acc;
      this.acc = clamp(old + lambda, -maxImp, maxImp);
      lambda = this.acc - old;
      this.lastImpulse += Math.abs(lambda);
      // Motor load ratio is torque-based, not force-based.
      this.ratio = Math.abs(this.acc) / Math.max(maxImp, 1e-9);
      if (this.a.type !== 'static' && !this.a.sleeping) this.a.angVel -= lambda * iA;
      if (this.b.type !== 'static' && !this.b.sleeping) this.b.angVel += lambda * iB;
    }
    solvePosition(_dt: number): void { /* angular only: no position pass */ }
    endStep(): void { /* lastImpulse already tracks the net torque impulse */ }
  }

  /** Convenience: weld two bodies at a world anchor with a material break limit. */
  export function weldAt(a: Body, b: Body, anchor: Vec2, mat: Material, section = 0.22): WeldJoint {
    const j = new WeldJoint(a, b, anchor, breakForce(mat, section));
    j.mat = mat.name;
    return j;
  }
  export function pinAt(a: Body, b: Body, anchor: Vec2, mat: Material, section = 0.22): PinJoint {
    const j = new PinJoint(a, b, anchor, breakForce(mat, section));
    j.mat = mat.name;
    return j;
  }
  export function rodBetween(a: Body, b: Body, anchorA: Vec2, anchorB: Vec2, mat: Material, section = 0.22): RodJoint {
    const j = new RodJoint(a, b, anchorA, anchorB, breakForce(mat, section));
    j.mat = mat.name;
    return j;
  }
  export function ropeBetween(a: Body, b: Body, anchorA: Vec2, anchorB: Vec2, mat: Material): RopeJoint {
    const j = new RopeJoint(a, b, anchorA, anchorB, breakForce(mat, 0.05));
    j.mat = mat.name;
    return j;
  }
}
