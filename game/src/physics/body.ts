namespace SB {
  /** Shape kinds the engine supports. A beam is a polygon with chamfered corners. */
  export type Shape =
    | { kind: 'circle'; r: number }
    | { kind: 'poly'; verts: Vec2[]; normals: Vec2[] };

  export type BodyType = 'static' | 'dynamic';

  let nextBodyId = 1;

  export class Body {
    id = nextBodyId++;
    type: BodyType = 'dynamic';
    shape: Shape;
    pos: Vec2 = v(0, 0);
    angle = 0;
    vel: Vec2 = v(0, 0);
    angVel = 0;
    prevPos: Vec2 = v(0, 0);
    prevAngle = 0;
    mass = 0; invMass = 0;
    inertia = 0; invI = 0;
    friction = 0.5;
    restitution = 0.1;
    material = 'Steel';
    density = 8;
    sleeping = false;
    sleepTime = 0;
    aabb: AABB = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
    /** Render/behavior tags: 'beam' | 'wheel' | 'plate' | 'crate' | 'ball' | 'ground' | 'part'. */
    tag = 'part';
    /** Beam length in meters (tag 'beam' only), for the readout. */
    beamLen = 0;
    beamThick = 0.22;
    /** Peak load ratio of any joint attached to this body (stress coloring). */
    loadRatio = 0;
    /** Wheel radius (tag 'wheel' only). */
    wheelR = 0;

    constructor(shape: Shape, type: BodyType, material: Material) {
      this.shape = shape;
      this.type = type;
      this.material = material.name;
      this.density = material.density;
      this.friction = material.friction;
      this.restitution = material.restitution;
      this.computeMass();
      if (type === 'static') { this.invMass = 0; this.invI = 0; }
      this.updateAABB();
    }

    /** Mass and inertia from density x area (never set by hand). */
    computeMass(): void {
      const s = this.shape;
      if (s.kind === 'circle') {
        const area = Math.PI * s.r * s.r;
        this.mass = this.density * area;
        this.inertia = 0.5 * this.mass * s.r * s.r;
      } else {
        const vs = s.verts;
        let area = 0, cx = 0, cy = 0, I = 0;
        for (let i = 0; i < vs.length; i++) {
          const a = vs[i], b = vs[(i + 1) % vs.length];
          const cross = a.x * b.y - b.x * a.y;
          area += cross;
          cx += (a.x + b.x) * cross;
          cy += (a.y + b.y) * cross;
          I += cross * (vdot(a, a) + vdot(a, b) + vdot(b, b));
        }
        area *= 0.5;
        this.mass = this.density * Math.abs(area);
        // Polygon inertia about centroid (verts are centroid-relative already).
        this.inertia = (this.density * Math.abs(I)) / 12;
      }
      if (this.mass > 0) { this.invMass = 1 / this.mass; this.invI = this.inertia > 0 ? 1 / this.inertia : 0; }
    }

    toWorld(local: Vec2): Vec2 { return vadd(this.pos, vrot(local, this.angle)); }
    toLocal(world: Vec2): Vec2 { return vrot(vsub(world, this.pos), -this.angle); }
    /** Velocity of a world point on this body (linear + angular). */
    pointVel(p: Vec2): Vec2 {
      const r = vsub(p, this.pos);
      return vadd(this.vel, vcrossSV(this.angVel, r));
    }
    /** Apply a linear+angular impulse at world point p. */
    applyImpulse(j: Vec2, p: Vec2): void {
      if (this.type === 'static' || this.sleeping) return;
      this.vel.x += j.x * this.invMass;
      this.vel.y += j.y * this.invMass;
      const r = vsub(p, this.pos);
      this.angVel += this.invI * vcross(r, j);
    }
    /** Furthest local vertex in direction d (support point, for SAT). */
    support(d: Vec2): Vec2 {
      const s = this.shape;
      if (s.kind === 'circle') return vscale(vnorm(d), s.r);
      let best = s.verts[0];
      let bd = vdot(best, d);
      for (let i = 1; i < s.verts.length; i++) {
        const dd = vdot(s.verts[i], d);
        if (dd > bd) { bd = dd; best = s.verts[i]; }
      }
      return best;
    }
    updateAABB(): void {
      const s = this.shape;
      if (s.kind === 'circle') {
        this.aabb = aabbOfCircle(this.pos, s.r);
        return;
      }
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const lv of s.verts) {
        const w = this.toWorld(lv);
        if (w.x < minX) minX = w.x;
        if (w.y < minY) minY = w.y;
        if (w.x > maxX) maxX = w.x;
        if (w.y > maxY) maxY = w.y;
      }
      this.aabb = { minX, minY, maxX, maxY };
    }
    wake(): void { this.sleeping = false; this.sleepTime = 0; }
  }

  /** Axis-aligned box centered at (cx, cy), half extents hx, hy. */
  export function makeBox(cx: number, cy: number, hx: number, hy: number, type: BodyType, mat: Material, tag = 'part'): Body {
    const verts = [v(-hx, -hy), v(hx, -hy), v(hx, hy), v(-hx, hy)];
    const normals = [v(0, -1), v(1, 0), v(0, 1), v(-1, 0)];
    const b = new Body({ kind: 'poly', verts, normals }, type, mat);
    b.pos = v(cx, cy);
    b.tag = tag;
    b.updateAABB();
    return b;
  }
  export function makeCircle(cx: number, cy: number, r: number, type: BodyType, mat: Material, tag = 'part'): Body {
    const b = new Body({ kind: 'circle', r }, type, mat);
    b.pos = v(cx, cy);
    b.tag = tag;
    b.wheelR = r;
    b.updateAABB();
    return b;
  }
  /**
   * Beam: rounded-rect bar from A to B, thickness t. Represented as an 8-vertex
   * polygon with 0.06 m chamfered corners (not a capsule, so SAT stays simple).
   * The beam's center, angle and length come from the drag.
   */
  export function makeBeam(a: Vec2, b: Vec2, thick: number, mat: Material): Body {
    const d = vsub(b, a);
    const len = Math.max(vlen(d), 0.25);
    const ang = Math.atan2(d.y, d.x);
    const hl = len / 2, ht = thick / 2, c = 0.06;
    const verts = [
      v(-hl + c, -ht), v(hl - c, -ht), v(hl, -ht + c), v(hl, ht - c),
      v(hl - c, ht), v(-hl + c, ht), v(-hl, ht - c), v(-hl, -ht + c),
    ];
    // Outward normal of each edge i -> i+1 (chamfered corners get diagonal normals).
    const s = Math.SQRT1_2;
    const normals = [
      v(0, -1), v(s, -s), v(1, 0), v(s, s),
      v(0, 1), v(-s, s), v(-1, 0), v(-s, -s),
    ];
    const body = new Body({ kind: 'poly', verts, normals }, 'dynamic', mat);
    body.pos = v((a.x + b.x) / 2, (a.y + b.y) / 2);
    body.angle = ang;
    body.tag = 'beam';
    body.beamLen = len;
    body.beamThick = thick;
    body.updateAABB();
    return body;
  }
}
