namespace SB {
  /**
   * Polygon-polygon narrowphase. Reference face = the face with the largest
   * per-face separation (Box2D's FindAxisLeastPenetration): for each face,
   * separation = min over the other polygon's vertices of dot(n, v - vFace).
   * The interval-gap formulation cannot tell touching faces apart (both read
   * 0); the per-face measure can. Then reference/incident clipping gives up
   * to 2 contact points.
   */
  function faceSeparation(refVerts: Vec2[], refNormals: Vec2[], refBody: Body, incVerts: Vec2[]): { sep: number; idx: number } {
    let bestSep = -Infinity;
    let bestIdx = 0;
    for (let i = 0; i < refVerts.length; i++) {
      const n = vrot(refNormals[i], refBody.angle);
      const v0 = refVerts[i];
      let mn = Infinity;
      for (const p of incVerts) {
        const d = (p.x - v0.x) * n.x + (p.y - v0.y) * n.y;
        if (d < mn) mn = d;
      }
      if (mn > bestSep) { bestSep = mn; bestIdx = i; }
    }
    return { sep: bestSep, idx: bestIdx };
  }

  /** Clip a segment to the half-plane dot(n, p) <= c. Returns 0-2 points. */
  function clipSegment(p0: Vec2, p1: Vec2, n: Vec2, c: number): Vec2[] {
    const d0 = vdot(n, p0) - c;
    const d1 = vdot(n, p1) - c;
    const out: Vec2[] = [];
    if (d0 <= 0) out.push(p0);
    if (d1 <= 0) out.push(p1);
    if (d0 * d1 < 0) {
      const t = d0 / (d0 - d1);
      out.push(vadd(p0, vscale(vsub(p1, p0), t)));
    }
    return out;
  }

  export function collidePolyPoly(a: Body, b: Body, m: Manifold): boolean {
    const pa = a.shape as { kind: 'poly'; verts: Vec2[]; normals: Vec2[] };
    const pb = b.shape as { kind: 'poly'; verts: Vec2[]; normals: Vec2[] };
    // World-space vertices.
    const wa = pa.verts.map((p) => a.toWorld(p));
    const wb = pb.verts.map((p) => b.toWorld(p));
    // Least-penetration face over both polygons' faces (per-face separation).
    const sepA = faceSeparation(wa, pa.normals, a, wb);
    const sepB = faceSeparation(wb, pb.normals, b, wa);
    if (sepA.sep > 0 || sepB.sep > 0) return false; // separated
    const bestIsA = sepA.sep >= sepB.sep;
    const bestIdx = bestIsA ? sepA.idx : sepB.idx;
    const bestSep = bestIsA ? sepA.sep : sepB.sep;
    void bestSep;
    // Reference face = the face on the least-penetration axis; incident = the other polygon.
    const refBody = bestIsA ? a : b;
    const incBody = bestIsA ? b : a;
    const refVerts = bestIsA ? wa : wb;
    const incVerts = bestIsA ? wb : wa;
    const refNorms = bestIsA ? pa.normals : pb.normals;
    const refIdx = bestIdx;
    const refN = vrot(refNorms[refIdx], refBody.angle);
    const refV0 = refVerts[refIdx];
    const refV1 = refVerts[(refIdx + 1) % refVerts.length];
    const refTangent = vnorm(vsub(refV1, refV0));
    // Incident face: the face of the incident polygon most anti-parallel to refN.
    const incShape = (bestIsA ? pb : pa);
    let incIdx = 0;
    let minDot = Infinity;
    for (let i = 0; i < incShape.normals.length; i++) {
      const n = vrot(incShape.normals[i], incBody.angle);
      const d = vdot(n, refN);
      if (d < minDot) { minDot = d; incIdx = i; }
    }
    const incV0 = incVerts[incIdx];
    const incV1 = incVerts[(incIdx + 1) % incVerts.length];
    // Clip the incident face against the reference face's side planes.
    const refC = vdot(refN, refV0);
    let clipped = clipSegment(incV0, incV1, vscale(refTangent, -1), -vdot(refTangent, refV0));
    if (clipped.length === 0) return false;
    clipped = clipSegment(clipped[0], clipped[clipped.length - 1], refTangent, vdot(refTangent, refV1));
    if (clipped.length === 0) return false;
    // Keep points below the reference face plane; penetration = distance under it.
    let added = 0;
    for (const p of clipped) {
      const sep = vdot(refN, p) - refC;
      if (sep <= 0.005) {
        const n = bestIsA ? refN : vscale(refN, -1);
        m.points.push({
          px: p.x, py: p.y, nx: n.x, ny: n.y, penetration: -sep,
          normalImpulse: 0, tangentImpulse: 0, featureId: added + 1, restitution: 0,
        });
        added++;
        if (added >= 2) break;
      }
    }
    return added > 0;
  }
}
