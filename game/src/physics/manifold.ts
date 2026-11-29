namespace SB {
  /** One contact point of a manifold. Impulses are accumulated across iterations. */
  export interface ContactPoint {
    px: number; py: number;   // world point
    nx: number; ny: number;   // contact normal (from A to B)
    penetration: number;
    normalImpulse: number;
    tangentImpulse: number;
    featureId: number;        // stable id for warm-start matching
    restitution: number;      // target bounce velocity (computed once per step)
  }
  export interface Manifold {
    a: Body; b: Body;
    points: ContactPoint[];
  }
  /** Warm-start cache: key "idA:idB:featureId" -> {np, tp}. Lookup only, never iterated. */
  export type WarmCache = Record<string, { np: number; tp: number }>;
  export function warmKey(a: number, b: number, f: number): string {
    return a + ':' + b + ':' + f;
  }
  export function newManifold(a: Body, b: Body): Manifold { return { a, b, points: [] }; }
}
