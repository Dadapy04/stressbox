namespace SB {
  /**
   * Scenario "sandbox" (shot 03, THE EDITOR): a half-built tower, two crates
   * and a wheel at t = 0, with a beam drag in progress — the toolbar, the
   * material strip and the parts palette are the subject here.
   */
  export function scenarioSandbox(world: World): ScenarioMeta {
    baseWorld(world);
    const steel = materialByName('Steel');
    const wood = materialByName('Wood');
    const ground = world.bodies.find((b) => b.tag === 'ground')!;
    // Half-built tower: 5 beams, welded, at x = 5..7.
    const t1 = makeBeam(v(5, 0), v(5, 2.5), 0.22, steel);
    const t2 = makeBeam(v(7, 0), v(7, 2.5), 0.22, steel);
    const t3 = makeBeam(v(5, 2.5), v(7, 2.5), 0.22, steel);
    const t4 = makeBeam(v(5, 2.5), v(6, 4.25), 0.22, steel);
    const t5 = makeBeam(v(7, 2.5), v(6, 4.25), 0.22, steel);
    for (const b of [t1, t2, t3, t4, t5]) world.addBody(b);
    world.addJoint(weldAt(t1, ground, v(5, 0), steel));
    world.addJoint(weldAt(t2, ground, v(7, 0), steel));
    world.addJoint(weldAt(t1, t3, v(5, 2.5), steel));
    world.addJoint(weldAt(t2, t3, v(7, 2.5), steel));
    world.addJoint(weldAt(t3, t4, v(6, 4.25), steel));
    world.addJoint(weldAt(t3, t5, v(6, 4.25), steel));
    // Two crates + one wheel on the ground.
    const c1 = makeBox(9.5, 0.5, 0.5, 0.5, 'dynamic', wood, 'crate');
    const c2 = makeBox(10.6, 0.5, 0.5, 0.5, 'dynamic', wood, 'crate');
    const w = makeCircle(12.5, 0.35, 0.35, 'dynamic', materialByName('Rubber'), 'wheel');
    world.addBody(c1); world.addBody(c2); world.addBody(w);
    // Beam drag in progress: from the tower apex (6, 4.25) horizontally to
    // (10.25, 4.25) — 4.25 m at 0 deg. Readout computed with the same formula
    // as the Beam tool (length, angle, mass, strength).
    const len = 4.25;
    const massKg = steel.density * len * 0.22;
    const massStr = massKg >= 1000 ? (massKg / 1000).toFixed(2) + ' t' : massKg.toFixed(1) + ' kg';
    const strength = Math.round(steel.strength * 0.22);
    return {
      name: 'sandbox',
      camX: 8.0, camY: 4.0, zoom: 1.0,
      captureT: 0,
      preview: { a: v(6, 4.25), b: v(10.25, 4.25) },
      readout: `${len.toFixed(2)} m · 0° · ${massStr} · ${strength} kN`,
    };
  }
}
