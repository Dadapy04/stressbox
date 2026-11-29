namespace SB {
  /**
   * Deterministic RNG (mulberry32). The ONLY source of randomness in the sim:
   * Math.random is never called inside the simulation, so a scenario replays
   * bit-identically from its seed. Reset per scenario.
   */
  export class Rng {
    private s: number;
    constructor(seed: number) { this.s = seed >>> 0; }
    reset(seed: number): void { this.s = seed >>> 0; }
    next(): number {
      this.s = (this.s + 0x6d2b79f5) >>> 0;
      let t = this.s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    range(lo: number, hi: number): number { return lo + (hi - lo) * this.next(); }
    int(lo: number, hi: number): number { return Math.floor(this.range(lo, hi + 1)); }
    pick<T>(arr: readonly T[]): T { return arr[Math.floor(this.next() * arr.length)]; }
  }
  /** The one shared RNG instance; seed 1337 at boot, reset per scenario. */
  export const rng = new Rng(1337);
}
