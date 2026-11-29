namespace SB {
  /**
   * Fixed-step accumulator loop. The sim always advances in DT = 1/120 s steps,
   * at most 5 per frame (spiral-of-death guard); the leftover time is dropped,
   * never accumulated. Timescale scales how much real time feeds the accumulator
   * (slow-mo = 0.25x), pause freezes it, single-step advances exactly one tick.
   */
  export const DT = 1 / 120;
  export class Loop {
    time = 0;              // sim seconds elapsed
    tick = 0;              // sim ticks elapsed
    timescale = 1;
    paused = false;
    private acc = 0;
    private last = 0;
    private raf = 0;
    constructor(private stepFn: (dt: number) => void, private renderFn: (alpha: number) => void) {}
    start(): void {
      this.last = performance.now();
      const frame = (now: number) => {
        const realDt = Math.min((now - this.last) / 1000, 0.1);
        this.last = now;
        if (!this.paused) {
          this.acc += realDt * this.timescale;
          let n = 0;
          while (this.acc >= DT && n < 5) {
            this.stepFn(DT);
            this.acc -= DT;
            this.time += DT;
            this.tick++;
            n++;
          }
          if (n === 5) this.acc = 0; // spiral guard: drop the backlog
        }
        this.renderFn(this.paused ? 1 : this.acc / DT);
        this.raf = requestAnimationFrame(frame);
      };
      this.raf = requestAnimationFrame(frame);
    }
    stop(): void { cancelAnimationFrame(this.raf); }
    /** Advance exactly one fixed tick (used by the "." step key and capture mode). */
    stepOnce(): void {
      this.stepFn(DT);
      this.time += DT;
      this.tick++;
    }
    /** Run n ticks synchronously with no rendering (capture mode / tests). */
    runTicks(n: number): void {
      for (let i = 0; i < n; i++) this.stepOnce();
    }
  }
}
