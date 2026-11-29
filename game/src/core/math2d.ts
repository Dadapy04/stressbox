namespace SB {
  /** A 2D vector in world space (meters, y-up). Plain object, no class: cheap to allocate. */
  export interface Vec2 { x: number; y: number; }
  export function v(x: number, y: number): Vec2 { return { x, y }; }
  export function vadd(a: Vec2, b: Vec2): Vec2 { return { x: a.x + b.x, y: a.y + b.y }; }
  export function vsub(a: Vec2, b: Vec2): Vec2 { return { x: a.x - b.x, y: a.y - b.y }; }
  export function vscale(a: Vec2, s: number): Vec2 { return { x: a.x * s, y: a.y * s }; }
  export function vdot(a: Vec2, b: Vec2): number { return a.x * b.x + a.y * b.y; }
  /** Scalar 2D cross product a x b. */
  export function vcross(a: Vec2, b: Vec2): number { return a.x * b.y - a.y * b.x; }
  /** Vector x scalar: perpendicular of a scaled by s. */
  export function vcrossVS(a: Vec2, s: number): Vec2 { return { x: s * a.y, y: -s * a.x }; }
  /** Scalar x vector. */
  export function vcrossSV(s: number, a: Vec2): Vec2 { return { x: -s * a.y, y: s * a.x }; }
  export function vlen2(a: Vec2): number { return a.x * a.x + a.y * a.y; }
  export function vlen(a: Vec2): number { return Math.sqrt(vlen2(a)); }
  export function vnorm(a: Vec2): Vec2 {
    const l = vlen(a);
    return l < 1e-12 ? { x: 0, y: 0 } : { x: a.x / l, y: a.y / l };
  }
  export function vperp(a: Vec2): Vec2 { return { x: -a.y, y: a.x }; }
  /** Rotate vector a by angle t (radians). */
  export function vrot(a: Vec2, t: number): Vec2 {
    const c = Math.cos(t), s = Math.sin(t);
    return { x: c * a.x - s * a.y, y: s * a.x + c * a.y };
  }
  export function clamp(x: number, lo: number, hi: number): number {
    return x < lo ? lo : x > hi ? hi : x;
  }
  export function lerp(a: number, b: number, t: number): number { return a + (b - a) * t; }

  /** Axis-aligned bounding box in world space. */
  export interface AABB { minX: number; minY: number; maxX: number; maxY: number; }
  export function aabbOverlap(a: AABB, b: AABB): boolean {
    return a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY;
  }
  export function aabbOfCircle(c: Vec2, r: number): AABB {
    return { minX: c.x - r, minY: c.y - r, maxX: c.x + r, maxY: c.y + r };
  }
}
