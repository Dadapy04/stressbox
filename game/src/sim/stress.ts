namespace SB {
  /**
   * Load model: every joint's carried impulse becomes a load ratio, and the
   * ratio drives both the stress coloring (via Body.loadRatio) and fracture.
   *
   * ratio = (impulseAvg / dt) / maxForce, impulseAvg an EMA with alpha = 0.2.
   * Fracture: ratio > limit for 0.06 s, where limit = 1.0, or the material's
   * brittle factor for brittle materials (wood 0.90, cable 0.85, concrete 0.60).
   * A break deletes the joint and fires a flashCross + spark/chip burst.
   */
  export const Stress = {
    update(world: World, dt: number): void {
      // Reset per-body load.
      for (const b of world.bodies) b.loadRatio = 0;
      for (const j of world.joints) {
        if (j.broken) continue;
        if (j.kind !== 'motor') {
          j.impulseAvg = j.impulseAvg * 0.8 + j.lastImpulse * 0.2;
          j.ratio = (j.impulseAvg / dt) / Math.max(j.maxForce, 1);
        }
        // Run-maximum peak load (HUD PEAK LOAD): remember the highest ratio
        // any joint has carried, even after it breaks and its ratio freezes.
        if (j.ratio > world.peakLoadRun) world.peakLoadRun = j.ratio;
        // Per-body peak load for coloring.
        if (j.ratio > j.a.loadRatio) j.a.loadRatio = j.ratio;
        if (j.ratio > j.b.loadRatio) j.b.loadRatio = j.ratio;
        // Fracture test.
        const mat = materialByName(j.mat);
        const limit = mat.brittle > 0 ? mat.brittle : 1.0;
        if (j.ratio > limit) {
          j.overTime += dt;
          if (j.overTime >= 0.06) {
            j.broken = true;
            const mx = (j.a.pos.x + j.b.pos.x) / 2;
            const my = (j.a.pos.y + j.b.pos.y) / 2;
            const col = stressColor(Math.min(j.ratio, 1.4));
            world.fractureEvents.push({ x: mx, y: my, joint: j });
            // Keep the break site for the capture frame: flashes and chips
            // fired here expire long before a late capture time, so the
            // still re-fires fresh FX at these sites (see boot.ts).
            world.breakSites.push({ x: mx, y: my, color: col });
            Fx.flash(mx, my);
            Fx.burst(mx, my, 8, col);
          }
        } else {
          j.overTime = 0;
        }
      }
      // Remove broken joints from the world (kept in the list as broken for HUD counts).
      world.joints = world.joints.filter((j) => !j.broken || j.overTime < 10);
    },
  };
}
