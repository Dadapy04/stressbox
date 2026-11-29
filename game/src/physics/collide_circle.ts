namespace SB {
  /** Circle-circle and circle-polygon narrowphase. Each returns a manifold with at most 1 point. */
  export function collideCircleCircle(a: Body, b: Body, m: Manifold): boolean {
    const ra = (a.shape as { r: number }).r;
    const rb = (b.shape as { r: number }).r;
    const d = vsub(b.pos, a.pos);
    const dist2 = vlen2(d);
    const rSum = ra + rb;
    if (dist2 >= rSum * rSum) return false;
    const dist = Math.sqrt(dist2);
    const n = dist > 1e-9 ? vscale(d, 1 / dist) : v(1, 0);
    m.points.push({
      px: a.pos.x + n.x * ra, py: a.pos.y + n.y * ra,
      nx: n.x, ny: n.y, penetration: rSum - dist,
      normalImpulse: 0, tangentImpulse: 0, featureId: 1, restitution: 0,
    });
    return true;
  }

  /** Closest point on segment ab to p. */
  function closestOnSeg(p: Vec2, a: Vec2, b: Vec2): Vec2 {
    const ab = vsub(b, a);
    const t = clamp(vdot(vsub(p, a), ab) / Math.max(vlen2(ab), 1e-12), 0, 1);
    return vadd(a, vscale(ab, t));
  }

  export function collideCirclePoly(circle: Body, poly: Body, m: Manifold, flip: boolean): boolean {
    const r = (circle.shape as { r: number }).r;
    const ps = poly.shape as { kind: 'poly'; verts: Vec2[]; normals: Vec2[] };
    // Find the closest point on the polygon (in poly local space) to the circle center.
    const cLocal = poly.toLocal(circle.pos);
    // Outside test: use SAT axes of the polygon.
    let maxSep = -Infinity;
    let bestAxis = -1;
    for (let i = 0; i < ps.verts.length; i++) {
      const n = ps.normals[i];
      const v0 = ps.verts[i];
      const sep = vdot(n, vsub(cLocal, v0));
      if (sep > maxSep) { maxSep = sep; bestAxis = i; }
    }
    if (maxSep > r) return false; // separated
    let px: number, py: number, pen: number;
    // d: unit direction from the polygon toward the circle.
    let dx: number, dy: number;
    if (maxSep > 0) {
      // Circle center outside the polygon: closest point is on the best edge.
      const i = bestAxis;
      const v0 = ps.verts[i];
      const v1 = ps.verts[(i + 1) % ps.verts.length];
      const cp = closestOnSeg(cLocal, v0, v1);
      const cpW = poly.toWorld(cp);
      const d = vsub(circle.pos, cpW);
      const dist = vlen(d);
      if (dist > r) return false;
      const n = dist > 1e-9 ? vscale(d, 1 / dist) : vrot(ps.normals[i], poly.angle);
      dx = n.x; dy = n.y;
      px = cpW.x; py = cpW.y;
      pen = r - dist;
    } else {
      // Circle center inside the polygon: push out along the least-penetration axis.
      const n = vrot(ps.normals[bestAxis], poly.angle);
      dx = -n.x; dy = -n.y;
      px = circle.pos.x + dx * r; py = circle.pos.y + dy * r;
      pen = r - maxSep;
    }
    // Manifold normal points from A to B. d points poly -> circle, so keep it
    // when the circle is B (flip), negate it when the circle is A.
    let nx = dx, ny = dy;
    if (!flip) { nx = -nx; ny = -ny; }
    m.points.push({
      px, py, nx, ny, penetration: pen,
      normalImpulse: 0, tangentImpulse: 0, featureId: 1, restitution: 0,
    });
    return true;
  }
}
