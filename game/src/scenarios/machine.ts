namespace SB {
  /**
   * Scenario "machine" (shot 04, THE MACHINE — the hero frame): a 3-stage
   * Rube-Goldberg rig — gantry tower + rope + hook holding a wrecking ball,
   * a catapult, a field of 18 dominoes, a buggy on a ramp and an 8-level
   * crate tower. Capture at t = 0.15 s: everything intact, loads green /
   * amber-green, the pendulum just released with ghost trails.
   */
  export function scenarioMachine(world: World): ScenarioMeta {
    baseWorld(world);
    const steel = materialByName('Steel');
    const wood = materialByName('Wood');
    const ground = world.bodies.find((b) => b.tag === 'ground')!;
    // Stage 1: gantry tower (left) + rope + wrecking ball held at the top.
    const g1 = makeBeam(v(-16, 0), v(-16, 9), 0.3, steel);
    const g2 = makeBeam(v(-12, 0), v(-12, 9), 0.3, steel);
    const g3 = makeBeam(v(-16, 9), v(-12, 9), 0.3, steel);
    for (const b of [g1, g2, g3]) world.addBody(b);
    world.addJoint(weldAt(g1, ground, v(-16, 0), steel));
    world.addJoint(weldAt(g2, ground, v(-12, 0), steel));
    world.addJoint(weldAt(g1, g3, v(-16, 9), steel));
    world.addJoint(weldAt(g2, g3, v(-12, 9), steel));
    // Wrecking ball hanging from the gantry top by a rope (released at t=0).
    // Ball 120 kg (cut from 400 per the review): at 400 kg the rope joint
    // carried enough tension to break within the first 0.15 s (FAILED 1 in
    // the old shot); at 120 kg it holds and the shot reads FAILED 0.
    const ball = makeCircle(-13.5, 5.5, 0.55, 'dynamic', materialByName('Concrete'), 'ball');
    ball.density = 120 / (Math.PI * 0.55 * 0.55);
    ball.computeMass();
    world.addBody(ball);
    world.addJoint(ropeBetween(g3, ball, v(-13.5, 9), v(-13.5, 5.5), materialByName('Cable')));
    // Stage 2: catapult (middle-left) aimed at the domino field.
    const base = makeBox(-8, 0.4, 1.0, 0.4, 'dynamic', materialByName('Concrete'), 'plate');
    const arm = makeBeam(v(-9.2, 1.0), v(-5.8, 2.4), 0.18, wood);
    world.addBody(base); world.addBody(arm);
    world.addJoint(pinAt(arm, base, v(-8, 1.0), wood));
    // Catapult spring 600 N/m (cut from 2000 per the review): at 2000 the
    // spring joint carried enough force to break within the first 0.15 s
    // (FAILED 1 in the old shot); at 600 it holds and the shot reads FAILED 0.
    const spring = new SpringJoint(arm, ground, v(-5.8, 2.4), v(-5.8, 0), 600, 15, breakForce(wood, 0.1));
    spring.mat = 'Wood';
    world.addJoint(spring);
    // Stage 3: 18 dominoes in a row, then a buggy on a small ramp, then an
    // 8-level crate tower (right).
    for (let i = 0; i < 18; i++) {
      const d = makeBox(-4 + i * 0.9, 0.55, 0.06, 0.55, 'dynamic', wood, 'part');
      world.addBody(d);
    }
    const r1 = makeBeam(v(13, 0.2), v(16, 1.4), 0.22, steel);
    const r2 = makeBeam(v(16, 1.4), v(18, 1.4), 0.22, steel);
    world.addBody(r1); world.addBody(r2);
    world.addJoint(weldAt(r1, ground, v(13, 0.2), steel));
    world.addJoint(weldAt(r1, r2, v(16, 1.4), steel));
    const ch = makeBeam(v(13.6, 2.2), v(15.4, 2.9), 0.2, steel);
    world.addBody(ch);
    motorWheel(world, 14.0, 1.9, 0.35, ch, 1, 500);
    motorWheel(world, 15.0, 2.3, 0.35, ch, 1, 500);
    // Crate tower: 8 levels, 1 crate each (narrow tower).
    for (let level = 0; level < 8; level++) {
      const c = makeBox(21, 0.5 + level * 1.04, 0.5, 0.5, 'dynamic', wood, 'crate');
      world.addBody(c);
    }
    return {
      name: 'machine',
      // Camera reframed per the review (was camX 2 / camY 5.0 / zoom 0.55):
      // the 8-level crate tower at x=21 was clipped at the right edge and
      // ~47% of the frame was empty sky. camX 2.5 / camY 3.6 / zoom 0.50
      // keeps the whole rig in frame with the tower inside the right edge.
      camX: 2.5, camY: 3.6, zoom: 0.50,
      captureT: 0.15,
    };
  }
}
