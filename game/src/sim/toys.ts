namespace SB {
  /**
   * Test toys (right toolbar "TEST"): wrecking ball, boulder drop, cannon,
   * wind gust, quake, gravity slider. All deterministic: boulder/cannon
   * parameters come from the caller, never from Math.random.
   */
  export class Toys {
    gravity = 9.81;
    windT = 0;        // seconds of wind remaining
    quakeT = 0;       // seconds of quake remaining
    quakeBaseX = 0;
    private windFn: ((dt: number) => void) | null = null;

    constructor(private world: World) {}

    /** Wrecking ball: 400 kg ball on a rope from a gantry point, draggable by mouse. */
    spawnWreckingBall(x: number, y: number): { ball: Body; rope: RopeJoint } {
      const mat = materialByName('Steel');
      const anchorBody = this.world.bodies.find((b) => b.tag === 'ground') ?? this.world.bodies[0];
      const ball = makeCircle(x, y - 3.2, 0.55, 'dynamic', materialByName('Concrete'), 'ball');
      // 400 kg: override mass from density (concrete 10 kg/m2 * pi*0.55^2 = 9.5 kg) -> scale density.
      ball.density = 400 / (Math.PI * 0.55 * 0.55);
      ball.computeMass();
      this.world.addBody(ball);
      const rope = ropeBetween(anchorBody, ball, v(x, y), v(x, y - 3.2), materialByName('Cable'));
      this.world.addJoint(rope);
      return { ball, rope };
    }
    /** Boulder drop: 200 kg ball falls from the cursor. */
    spawnBoulder(x: number, y: number, kg = 200): Body {
      const r = 0.45;
      const b = makeCircle(x, y, r, 'dynamic', materialByName('Concrete'), 'ball');
      b.density = kg / (Math.PI * r * r);
      b.computeMass();
      this.world.addBody(b);
      return b;
    }
    /** Cannon: 60 kg ball fired at angle (deg) and speed 8-40 m/s. */
    fireCannon(x: number, y: number, angleDeg: number, speed: number): Body {
      const r = 0.35;
      const b = makeCircle(x, y, r, 'dynamic', materialByName('Steel'), 'ball');
      b.density = 60 / (Math.PI * r * r);
      b.computeMass();
      const a = (angleDeg * Math.PI) / 180;
      b.vel = v(Math.cos(a) * speed, Math.sin(a) * speed);
      this.world.addBody(b);
      Fx.smoke(x, y);
      return b;
    }
    /** Wind gust: horizontal push on all dynamic bodies for 0.4 s. */
    windGust(): void {
      if (this.windFn) return; // already blowing
      this.windT = 0.4;
      const fn = (dt: number) => {
        this.windT -= dt;
        if (this.windT <= 0) {
          const i = this.world.extForces.indexOf(fn);
          if (i >= 0) this.world.extForces.splice(i, 1);
          this.windFn = null;
          return;
        }
        for (const b of this.world.bodies) {
          if (b.type === 'static' || b.sleeping) continue;
          b.vel.x += 6 * dt; // ~6 m/s^2 horizontal push
        }
      };
      this.windFn = fn;
      this.world.extForces.push(fn);
    }
    /** Quake: ground slides horizontally (A = 0.12 m, f = 3 Hz) for 2 s. */
    quake(): void {
      if (this.quakeT > 0) return;
      const ground = this.world.bodies.find((b) => b.tag === 'ground');
      if (!ground) return;
      this.quakeBaseX = ground.pos.x;
      this.quakeT = 2;
      const fn = (dt: number) => {
        this.quakeT -= dt;
        if (this.quakeT <= 0) {
          ground.pos.x = this.quakeBaseX;
          ground.updateAABB();
          const i = this.world.extForces.indexOf(fn);
          if (i >= 0) this.world.extForces.splice(i, 1);
          return;
        }
        const t = 2 - this.quakeT;
        ground.pos.x = this.quakeBaseX + 0.12 * Math.sin(2 * Math.PI * 3 * t);
        ground.updateAABB();
      };
      this.world.extForces.push(fn);
    }
    setGravity(g: number): void {
      this.gravity = g;
      this.world.gravity = v(0, -g);
    }
  }
}
