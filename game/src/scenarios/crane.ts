namespace SB {
  /**
   * Scenario "crane" (shot 02, CANTILEVER COLLAPSE — the strongest frame):
   * a 24 m steel truss bridge with 3 x 200 kg boulders dropped on the
   * midspan. Capture at t = 2.40 s: the middle span has broken and is
   * falling, joints red/amber, flash crosses at the breaks, dust below.
   */
  export function scenarioCrane(world: World): ScenarioMeta {
    baseWorld(world);
    const steel = materialByName('Steel');
    // Truss from x=-12 to x=+12, bottom chord y=4, top chord y=5.2, 2 m segments.
    truss(world, -12, 12, 4, 5.2, 2, steel);
    // 3 boulders, 200 kg each, dropped above the midspan (they fall at t=0).
    const toys = new Toys(world);
    toys.spawnBoulder(-1.5, 11, 200);
    toys.spawnBoulder(0, 12, 200);
    toys.spawnBoulder(1.5, 11, 200);
    return {
      name: 'crane',
      camX: 0, camY: 6.0, zoom: 0.75,
      captureT: 2.40,
    };
  }
}
