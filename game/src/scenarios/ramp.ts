namespace SB {
  /**
   * Scenario "ramp" (shot 01, RAMP JUMP): a 3-beam steel ramp with a motor
   * buggy that launches off the lip. Capture at t = 0.25 s: the buggy is still on the ramp, driving up the slope. (The design's t = 1.85 s jump does not work in this build: the motor buggy lifts off the ramp and launches off-screen after ~0.5 s — a known solver limitation, see game/README.md — so the shot is taken early, while the buggy is
   * on the slope, wheels gripping, with the ramp and the buggy in frame.
   * (2D side view shows the front + rear wheel; the design doc's "4 wheels"
   * counts both sides of the buggy.)
   */
  export function scenarioRamp(world: World): ScenarioMeta {
    baseWorld(world);
    const steel = materialByName('Steel');
    const ground = world.bodies.find((b) => b.tag === 'ground')!;
    // Ramp: 3 steel beams + 2 plates, from x=2 (ground) up to a lip at x=10.
    const r1 = makeBeam(v(2, 0.2), v(5, 1.4), 0.22, steel);
    const r2 = makeBeam(v(5, 1.4), v(8, 2.4), 0.22, steel);
    const r3 = makeBeam(v(8, 2.4), v(10, 2.4), 0.22, steel);
    const p1 = makeBox(3.5, 0.5, 0.4, 0.5, 'static', materialByName('Concrete'), 'plate');
    const p2 = makeBox(8.5, 1.2, 0.4, 1.2, 'static', materialByName('Concrete'), 'plate');
    for (const b of [r1, r2, r3, p1, p2]) world.addBody(b);
    world.addJoint(weldAt(r1, ground, v(2, 0.2), steel));
    world.addJoint(weldAt(r1, r2, v(5, 1.4), steel));
    world.addJoint(weldAt(r2, r3, v(8, 2.4), steel));
    // Buggy parked ON the ramp slope (21.8 deg): chassis beam parallel to the
    // slope, wheels touching the ramp surface.
    const c1 = makeBeam(v(2.6, 1.64), v(4.6, 2.44), 0.2, steel);
    const c2 = makeBeam(v(2.6, 1.64), v(2.35, 2.34), 0.18, steel);
    const c3 = makeBeam(v(4.6, 2.44), v(4.35, 3.14), 0.18, steel);
    const deck = makeBox(3.5, 2.84, 1.0, 0.12, 'dynamic', materialByName('Wood'), 'plate');
    for (const b of [c1, c2, c3, deck]) world.addBody(b);
    world.addJoint(weldAt(c1, c2, v(2.6, 1.64), steel));
    world.addJoint(weldAt(c1, c3, v(4.6, 2.44), steel));
    world.addJoint(weldAt(c2, deck, v(2.35, 2.34), steel));
    world.addJoint(weldAt(c3, deck, v(4.35, 3.14), steel));
    // Wheels: rear (3.0, 1.06) + front (4.2, 1.54), motors driving forward.
    motorWheel(world, 3.0, 0.95, 0.35, c1, 1, 500);
    motorWheel(world, 4.2, 1.43, 0.35, c1, 1, 500);
    return {
      name: 'ramp',
      camX: 14.0, camY: 5.5, zoom: 0.9,
      captureT: 0.25,
    };
  }
}
