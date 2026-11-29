namespace SB {
  /**
   * Scenario "crane" (shot 02, CANTILEVER COLLAPSE — the strongest frame):
   * a 24 m steel truss bridge with 3 x 200 kg boulders dropped on the
   * midspan. The boulders start low (y 6.8/7.4, just above the top chord
   * at 5.2) so the load break happens at t≈0.45 — before the unloaded
   * settling transient can snap joints on its own. Capture at the t the
   * sweep picks (span still horizontal, at least one member red).
   * Camera reframed per the review: the design's camY 6.0 / zoom 0.75
   * left the span drifting out of frame; camY 3.2 / zoom 1.0 fits the
   * full 24 m span (1152 px) with the deck near the vertical middle.
   */
  export function scenarioCrane(world: World): ScenarioMeta {
    baseWorld(world);
    const steel = materialByName('Steel');
    // Truss from x=-12 to x=+12, bottom chord y=4, top chord y=5.2, 2 m segments.
    truss(world, -12, 12, 4, 5.2, 2, steel);
    // 3 boulders, 200 kg each, dropped just above the midspan (they fall at t=0).
    // Heights measured, not guessed: at y 6.8/7.4 (the review's first
    // numbers) the boulders land at t≈0.47–0.58, but the settling transient
    // already tilts the span 8° by t=0.45 and 22° by the first break at
    // t≈0.50 — so the load break never precedes the transient. At y 5.9/6.2
    // the boulders land at t≈0.17–0.30 and the span stays within ~2° until
    // t≈0.40; the picked frame (t=0.50) shows the whole span red under the
    // boulders' load (PEAK LOAD 1.27x) while it is still one connected
    // bridge. No frame in the sweep has both a horizontal span and a broken
    // joint — the transient tilts the span before the first break — so the
    // shot shows the strain peak, not the debris field.
    const toys = new Toys(world);
    toys.spawnBoulder(-1.5, 5.9, 200);
    toys.spawnBoulder(0, 6.2, 200);
    toys.spawnBoulder(1.5, 5.9, 200);
    return {
      name: 'crane',
      camX: 0, camY: 3.2, zoom: 1.0,
      captureT: 0.50,
    };
  }
}
