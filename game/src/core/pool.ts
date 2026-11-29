namespace SB {
  /**
   * Fixed-size object pools: zero allocation inside the simulation loop.
   * A pool hands out slots from a free list and recycles them by index.
   */
  export class Pool<T> {
    private items: T[] = [];
    private free: number[] = [];
    constructor(private factory: () => T, prealloc: number) {
      for (let i = 0; i < prealloc; i++) { this.items.push(factory()); this.free.push(i); }
    }
    acquire(): T {
      if (this.free.length > 0) return this.items[this.free.pop()!];
      const it = this.factory();
      this.items.push(it);
      return it;
    }
    release(it: T): void {
      const idx = this.items.indexOf(it);
      if (idx >= 0) this.free.push(idx);
    }
    get size(): number { return this.items.length; }
    get used(): number { return this.items.length - this.free.length; }
  }
}
