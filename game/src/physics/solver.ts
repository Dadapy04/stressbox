namespace SB {
  /**
   * Sequential-impulse contact solver: warm start, Baumgarte bias, friction cone.
   * Restitution is computed once per step (at manifold preparation) so a resting
   * stack never gains energy. Position correction is NGS pseudo-velocity style
   * applied directly to positions.
   */
  export const VEL_ITER = 8;
  export const POS_ITER = 6;
  export const BAUMGARTE = 0.2;
  export const POS_SLOP = 0.005;
  export const RESTITUTION_THRESHOLD = 1.0;

  interface PreparedPoint {
    cp: ContactPoint;
    a: Body; b: Body;
    rAx: number; rAy: number; rBx: number; rBy: number;
    massN: number; massT: number;
    bias: number;
  }

  /** Precompute effective masses, restitution bias and warm-start impulses. */
  export function prepareManifolds(manifolds: Manifold[], dt: number, warm: WarmCache): PreparedPoint[][] {
    const out: PreparedPoint[][] = [];
    for (const m of manifolds) {
      const pts: PreparedPoint[] = [];
      const invMassA = m.a.sleeping ? 0 : m.a.invMass;
      const invMassB = m.b.sleeping ? 0 : m.b.invMass;
      const invIA = m.a.sleeping ? 0 : m.a.invI;
      const invIB = m.b.sleeping ? 0 : m.b.invI;
      const mu = Math.sqrt(m.a.friction * m.b.friction);
      const e = Math.max(m.a.restitution, m.b.restitution);
      // Warm start: average the cached impulses across this manifold's
      // points before applying them. The two points of a resting contact
      // carry nearly-equal impulses; any small per-point asymmetry in the
      // stored values would otherwise inject a net torque (the lever arm
      // times the impulse difference) and topple tall stacks.
      let avgNp = 0, avgTp = 0, nCached = 0;
      for (const cp of m.points) {
        const c = warm[warmKey(m.a.id, m.b.id, cp.featureId)];
        if (c) { avgNp += c.np; avgTp += c.tp; nCached++; }
      }
      if (nCached > 0) { avgNp /= nCached; avgTp /= nCached; }
      for (const cp of m.points) {
        const rA = { x: cp.px - m.a.pos.x, y: cp.py - m.a.pos.y };
        const rB = { x: cp.px - m.b.pos.x, y: cp.py - m.b.pos.y };
        const rnA = rA.x * cp.ny - rA.y * cp.nx;
        const rnB = rB.x * cp.ny - rB.y * cp.nx;
        const rtA = rA.x * cp.nx + rA.y * cp.ny;
        const rtB = rB.x * cp.nx + rB.y * cp.ny;
        // Guard: a static body against a sleeping body has zero total inverse
        // mass; 1/0 is Infinity and (bias - vn) * Infinity is NaN when the
        // relative velocity is 0. Such a contact needs no impulse at all.
        const denN = invMassA + invMassB + invIA * rnA * rnA + invIB * rnB * rnB;
        const denT = invMassA + invMassB + invIA * rtA * rtA + invIB * rtB * rtB;
        const massN = denN > 1e-12 ? 1 / denN : 0;
        const massT = denT > 1e-12 ? 1 / denT : 0;
        // Relative velocity at the contact point.
        const vA = m.a.pointVel({ x: cp.px, y: cp.py });
        const vB = m.b.pointVel({ x: cp.px, y: cp.py });
        const vn = (vB.x - vA.x) * cp.nx + (vB.y - vA.y) * cp.ny;
        const bias = vn < -RESTITUTION_THRESHOLD ? -e * vn : 0;
        cp.restitution = bias;
        // Warm start: re-apply the manifold-averaged impulse from the
        // previous step (see above for why it is averaged).
        const key = warmKey(m.a.id, m.b.id, cp.featureId);
        const cached = warm[key];
        if (cached) {
          // Damped warm start (0.65): the stored impulse is the total from a
          // step whose solver did not fully converge, so re-applying 100%
          // of it overshoots and the stack oscillates. 0.65 keeps the
          // steady-state holding force while the solver makes up the rest.
          cp.normalImpulse = avgNp * 0.6;
          cp.tangentImpulse = avgTp * 0.6;
          // Impulse vector = n * np + t * tp, where t = (-ny, nx).
          const jvx = cp.nx * cp.normalImpulse + (-cp.ny) * cp.tangentImpulse;
          const jvy = cp.ny * cp.normalImpulse + cp.nx * cp.tangentImpulse;
          applyVel(m.a, { x: -jvx, y: -jvy }, rA, invMassA, invIA);
          applyVel(m.b, { x: jvx, y: jvy }, rB, invMassB, invIB);
        } else {
          cp.normalImpulse = 0;
          cp.tangentImpulse = 0;
        }
        pts.push({ cp, a: m.a, b: m.b, rAx: rA.x, rAy: rA.y, rBx: rB.x, rBy: rB.y, massN, massT, bias });
      }
      out.push(pts);
    }
    return out;
  }

  function applyVel(body: Body, j: Vec2, r: Vec2, invMass: number, invI: number): void {
    if (body.type === 'static' || body.sleeping) return;
    body.vel.x += j.x * invMass;
    body.vel.y += j.y * invMass;
    body.angVel += invI * (r.x * j.y - r.y * j.x);
  }

  /**
   * Block-solve the two normal impulses of one manifold as a coupled 2x2
   * system (Box2D's two-point solver). The two points of a resting contact
   * are strongly coupled through rotation: solving them one at a time swings
   * the body back and forth (point L applies a large angular kick, point R
   * cancels it), and the transient leaks into the warm-start cache, which is
   * what topples tall stacks. Solving both at once removes the oscillation.
   * K[i][j] = invMassA + invMassB + invIA * rnAi * rnAj + invIB * rnBi * rnBj
   * with rn = r x n. We solve K * lambda = bias - vn, then clamp the TOTAL
   * impulses to >= 0 (falling back to a single-point solve when one clamps).
   */
  function solveNormalBlock(pts: PreparedPoint[]): void {
    const p1 = pts[0], p2 = pts[1];
    const a = p1.a, b = p1.b;
    const invMassA = a.sleeping ? 0 : a.invMass;
    const invMassB = b.sleeping ? 0 : b.invMass;
    const invIA = a.sleeping ? 0 : a.invI;
    const invIB = b.sleeping ? 0 : b.invI;
    const n = { x: p1.cp.nx, y: p1.cp.ny };
    const rA1 = { x: p1.rAx, y: p1.rAy }, rB1 = { x: p1.rBx, y: p1.rBy };
    const rA2 = { x: p2.rAx, y: p2.rAy }, rB2 = { x: p2.rBx, y: p2.rBy };
    const rnA1 = rA1.x * n.y - rA1.y * n.x, rnB1 = rB1.x * n.y - rB1.y * n.x;
    const rnA2 = rA2.x * n.y - rA2.y * n.x, rnB2 = rB2.x * n.y - rB2.y * n.x;
    const k11 = invMassA + invMassB + invIA * rnA1 * rnA1 + invIB * rnB1 * rnB1;
    const k22 = invMassA + invMassB + invIA * rnA2 * rnA2 + invIB * rnB2 * rnB2;
    const k12 = invMassA + invMassB + invIA * rnA1 * rnA2 + invIB * rnB1 * rnB2;
    const vn = (p: PreparedPoint): number => {
      const vA = a.pointVel({ x: p.cp.px, y: p.cp.py });
      const vB = b.pointVel({ x: p.cp.px, y: p.cp.py });
      return (vB.x - vA.x) * n.x + (vB.y - vA.y) * n.y;
    };
    const apply = (p: PreparedPoint, lam: number): void => {
      const rA = { x: p.rAx, y: p.rAy }, rB = { x: p.rBx, y: p.rBy };
      applyVel(a, { x: -n.x * lam, y: -n.y * lam }, rA, invMassA, invIA);
      applyVel(b, { x: n.x * lam, y: n.y * lam }, rB, invMassB, invIB);
    };
    const b1 = p1.bias - vn(p1);
    const b2 = p2.bias - vn(p2);
    const det = k11 * k22 - k12 * k12;
    let lam1 = 0, lam2 = 0;
    if (Math.abs(det) > 1e-12) {
      lam1 = (k22 * b1 - k12 * b2) / det;
      lam2 = (k11 * b2 - k12 * b1) / det;
    }
    const acc1 = p1.cp.normalImpulse, acc2 = p2.cp.normalImpulse;
    let newAcc1 = acc1 + lam1;
    let newAcc2 = acc2 + lam2;
    if (newAcc1 < 0 || newAcc2 < 0) {
      // One point clamps to zero: resolve the other alone (Box2D cases).
      if (newAcc1 < 0) {
        lam1 = -acc1;
        // Recompute vn2 after removing point 1's accumulated impulse.
        const vn2b = vn(p2);
        lam2 = (p2.bias - vn2b - k12 * lam1) / Math.max(k22, 1e-12);
        newAcc2 = acc2 + lam2;
        if (newAcc2 < 0) { lam2 = -acc2; }
        newAcc1 = 0;
      } else {
        lam2 = -acc2;
        const vn1b = vn(p1);
        lam1 = (p1.bias - vn1b - k12 * lam2) / Math.max(k11, 1e-12);
        newAcc1 = acc1 + lam1;
        if (newAcc1 < 0) { lam1 = -acc1; }
        newAcc2 = 0;
      }
      // Apply the clamped increments (lam1/lam2 are deltas from the
      // accumulated totals, but the velocities still hold the old totals,
      // so apply the deltas as computed above).
      // Note: in the clamp branches lam1/lam2 were recomputed as deltas
      // against the current velocities, so apply them directly.
      apply(p1, lam1);
      apply(p2, lam2);
      p1.cp.normalImpulse = Math.max(0, acc1 + lam1);
      p2.cp.normalImpulse = Math.max(0, acc2 + lam2);
      return;
    }
    apply(p1, lam1);
    apply(p2, lam2);
    p1.cp.normalImpulse = newAcc1;
    p2.cp.normalImpulse = newAcc2;
  }

  /** One velocity iteration over all prepared contact points. */
  export function solveVelocity(prepared: PreparedPoint[][], dt: number): void {
    void dt;
    // Pass 1 — normal impulses for every point. The two points of one
    // manifold are strongly coupled through rotation: solving them one at a
    // time swings the body back and forth (point L applies a large angular
    // kick, point R cancels it), and the transient leaks into the
    // warm-start cache, which is what topples tall stacks. Two-point
    // manifolds use the coupled block solve; single points solve directly.
    for (const pts of prepared) {
      if (pts.length === 2) { solveNormalBlock(pts); continue; }
      for (const p of pts) {
        const { cp, a, b } = p;
        const invMassA = a.sleeping ? 0 : a.invMass;
        const invMassB = b.sleeping ? 0 : b.invMass;
        const invIA = a.sleeping ? 0 : a.invI;
        const invIB = b.sleeping ? 0 : b.invI;
        const rA = { x: p.rAx, y: p.rAy };
        const rB = { x: p.rBx, y: p.rBy };
        const vA = a.pointVel({ x: cp.px, y: cp.py });
        const vB = b.pointVel({ x: cp.px, y: cp.py });
        const rvx = vB.x - vA.x, rvy = vB.y - vA.y;
        const vn = rvx * cp.nx + rvy * cp.ny;
        let lambda = (p.bias - vn) * p.massN;
        const oldN = cp.normalImpulse;
        cp.normalImpulse = Math.max(0, oldN + lambda);
        lambda = cp.normalImpulse - oldN;
        const jnx = cp.nx * lambda, jny = cp.ny * lambda;
        applyVel(a, { x: -jnx, y: -jny }, rA, invMassA, invIA);
        applyVel(b, { x: jnx, y: jny }, rB, invMassB, invIB);
      }
    }
    // Pass 2 — friction impulses (tangent t = (-ny, nx)), clamped to the
    // Coulomb cone of the accumulated normal impulse.
    for (const pts of prepared) {
      for (const p of pts) {
        const { cp, a, b } = p;
        const invMassA = a.sleeping ? 0 : a.invMass;
        const invMassB = b.sleeping ? 0 : b.invMass;
        const invIA = a.sleeping ? 0 : a.invI;
        const invIB = b.sleeping ? 0 : b.invI;
        const mu = Math.sqrt(a.friction * b.friction);
        const rA = { x: p.rAx, y: p.rAy };
        const rB = { x: p.rBx, y: p.rBy };
        const tx = -cp.ny, ty = cp.nx;
        const vA2 = a.pointVel({ x: cp.px, y: cp.py });
        const vB2 = b.pointVel({ x: cp.px, y: cp.py });
        const vt = (vB2.x - vA2.x) * tx + (vB2.y - vA2.y) * ty;
        let lambdaT = -vt * p.massT;
        const maxF = mu * cp.normalImpulse;
        const oldT = cp.tangentImpulse;
        cp.tangentImpulse = clamp(oldT + lambdaT, -maxF, maxF);
        lambdaT = cp.tangentImpulse - oldT;
        const jtx = tx * lambdaT, jty = ty * lambdaT;
        applyVel(a, { x: -jtx, y: -jty }, rA, invMassA, invIA);
        applyVel(b, { x: jtx, y: jty }, rB, invMassB, invIB);
      }
    }
  }

  /** NGS position projection: push bodies apart along the contact normal. */
  export function solvePositions(prepared: PreparedPoint[][], dt: number): void {
    void dt;
    for (const pts of prepared) {
      for (const p of pts) {
        const { cp, a, b } = p;
        const invMassA = a.sleeping ? 0 : a.invMass;
        const invMassB = b.sleeping ? 0 : b.invMass;
        const invIA = a.sleeping ? 0 : a.invI;
        const invIB = b.sleeping ? 0 : b.invI;
        const rA = { x: p.rAx, y: p.rAy };
        const rB = { x: p.rBx, y: p.rBy };
        const rnA = rA.x * cp.ny - rA.y * cp.nx;
        const rnB = rB.x * cp.ny - rB.y * cp.nx;
        const denN = invMassA + invMassB + invIA * rnA * rnA + invIB * rnB * rnB;
        const massN = denN > 1e-12 ? 1 / denN : 0;
        const c = Math.max(cp.penetration - POS_SLOP, 0);
        const lambda = BAUMGARTE * c * massN;
        const jx = cp.nx * lambda, jy = cp.ny * lambda;
        if (a.type !== 'static' && !a.sleeping) {
          a.pos.x -= jx * invMassA;
          a.pos.y -= jy * invMassA;
          a.angle -= invIA * (rA.x * jy - rA.y * jx);
        }
        if (b.type !== 'static' && !b.sleeping) {
          b.pos.x += jx * invMassB;
          b.pos.y += jy * invMassB;
          b.angle += invIB * (rB.x * jy - rB.y * jx);
        }
      }
    }
  }

  /** Store this step's impulses into the warm-start cache. */
  export function storeWarm(prepared: PreparedPoint[][], warm: WarmCache): void {
    for (const pts of prepared) {
      for (const p of pts) {
        warm[warmKey(p.a.id, p.b.id, p.cp.featureId)] = { np: p.cp.normalImpulse, tp: p.cp.tangentImpulse };
      }
    }
  }
}
