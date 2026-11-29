namespace SB {
  /** Shared scenario helpers: world reset + the steel truss builder. */
  export interface ScenarioMeta {
    name: string;
    camX: number; camY: number; zoom: number;
    captureT: number;
    /** Beam drag shown in progress for the editor shot (sandbox). */
    preview?: { a: Vec2; b: Vec2 };
    readout?: string;
    /** Open the Parts palette when the scenario loads (editor shot). */
    paletteOpen?: boolean;
  }
  export function baseWorld(world: World): void {
    world.bodies.length = 0;
    world.joints.length = 0;
    world.warm = {};
    world.tick = 0;
    world.time = 0;
    world.peakLoadRun = 0;
    world.breakSites.length = 0;
    rng.reset(1337);
    Fx.clear();
    world.addGround(240);
  }
  /** Steel truss: bottom + top chords and alternating diagonals, all welded. */
  export function truss(world: World, x0: number, x1: number, yBottom: number, yTop: number, segLen: number, mat: Material): Body[] {
    const beams: Body[] = [];
    const ground = world.bodies.find((b) => b.tag === 'ground')!;
    const n = Math.round((x1 - x0) / segLen);
    const bottomPts: Vec2[] = [];
    const topPts: Vec2[] = [];
    for (let i = 0; i <= n; i++) {
      bottomPts.push(v(x0 + i * segLen, yBottom));
      topPts.push(v(x0 + i * segLen, yTop));
    }
    // Single-piece chords (not segmented): a segmented chord welds/pins every
    // segment to its neighbours, which over-constrains the truss — 50 rigid
    // joints fight each other and the solver injects energy until the whole
    // bridge explodes upward. One beam per chord keeps the truss statically
    // determinate and stable.
    const bot = makeBeam(bottomPts[0], bottomPts[n], 0.22, mat);
    const top = makeBeam(topPts[0], topPts[n], 0.22, mat);
    world.addBody(bot); world.addBody(top);
    beams.push(bot, top);
    for (let i = 0; i < n; i++) {
      const d = i % 2 === 0
        ? makeBeam(bottomPts[i], topPts[i + 1], 0.16, mat)
        : makeBeam(topPts[i], bottomPts[i + 1], 0.16, mat);
      world.addBody(d);
      beams.push(d);
      // Diagonals are two-force members: pin joints (position only, free
      // rotation) at both ends.
      if (i % 2 === 0) {
        world.addJoint(pinAt(d, bot, bottomPts[i], mat));
        world.addJoint(pinAt(d, top, topPts[i + 1], mat));
      } else {
        world.addJoint(pinAt(d, top, topPts[i], mat));
        world.addJoint(pinAt(d, bot, bottomPts[i + 1], mat));
      }
    }
    const left = makeBeam(v(x0, 0), v(x0, yBottom), 0.3, mat);
    const right = makeBeam(v(x1, 0), v(x1, yBottom), 0.3, mat);
    world.addBody(left); world.addBody(right);
    beams.push(left, right);
    world.addJoint(weldAt(left, ground, v(x0, 0), mat));
    world.addJoint(weldAt(right, ground, v(x1, 0), mat));
    world.addJoint(pinAt(left, bot, v(x0, yBottom), mat));
    world.addJoint(pinAt(right, bot, v(x1, yBottom), mat));
    return beams;
  }
  /** Four motor wheels on a chassis: returns the wheels (motors already attached). */
  export function motorWheel(world: World, x: number, y: number, r: number, chassis: Body, dir: number, torque: number): Body {
    const wheel = makeCircle(x, y, r, 'dynamic', materialByName('Rubber'), 'wheel');
    wheel.friction = 0.95;
    wheel.restitution = 0.4;
    world.addBody(wheel);
    const motor = new MotorJoint(chassis, wheel, -dir * 17, torque);
    motor.mat = 'Steel';
    world.addJoint(motor);
    world.addJoint(pinAt(wheel, chassis, v(x, y), materialByName('Steel')));
    return wheel;
  }
  /** Load a scenario by name into a world; returns its meta. */
  export function loadScenario(name: string, world: World): ScenarioMeta {
    switch (name) {
      case 'ramp': return scenarioRamp(world);
      case 'crane': return scenarioCrane(world);
      case 'machine': return scenarioMachine(world);
      case 'sandbox':
      default: return scenarioSandbox(world);
    }
  }
}
