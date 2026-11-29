namespace SB {
  /**
   * Parts palette prefabs (tool 0): each spawns 3-8 bodies + joints at a
   * cursor position. All deterministic: sizes fixed, no randomness.
   */
  export interface PrefabResult { bodies: Body[]; joints: Joint[]; }

  function boxAt(world: World, x: number, y: number, hx: number, hy: number, mat: Material, tag = 'part'): Body {
    const b = makeBox(x, y, hx, hy, 'dynamic', mat, tag);
    world.addBody(b);
    return b;
  }

  export const Parts = {
    domino(world: World, x: number, y: number, mat: Material): PrefabResult {
      const bodies: Body[] = [];
      for (let i = 0; i < 6; i++) {
        bodies.push(boxAt(world, x + i * 0.9, 0.55, 0.06, 0.55, mat, 'part'));
      }
      return { bodies, joints: [] };
    },
    ramp(world: World, x: number, y: number, mat: Material): PrefabResult {
      const bodies: Body[] = [];
      const joints: Joint[] = [];
      const steel = materialByName('Steel');
      // 3 steel beams forming a ramp + 2 plates as supports.
      const b1 = makeBeam(v(x, 0.3), v(x + 3, 2.2), 0.22, steel);
      const b2 = makeBeam(v(x + 3, 2.2), v(x + 6, 2.2), 0.22, steel);
      const b3 = makeBeam(v(x + 6, 2.2), v(x + 8, 0.3), 0.22, steel);
      const p1 = boxAt(world, x + 1.5, 0.5, 0.3, 0.5, mat, 'plate');
      const p2 = boxAt(world, x + 6.5, 0.5, 0.3, 0.5, mat, 'plate');
      world.addBody(b1); world.addBody(b2); world.addBody(b3);
      bodies.push(b1, b2, b3, p1, p2);
      const ground = world.bodies.find((b) => b.tag === 'ground')!;
      joints.push(world.addJoint(weldAt(b1, ground, v(x, 0.3), steel)));
      joints.push(world.addJoint(weldAt(b1, b2, v(x + 3, 2.2), steel)));
      joints.push(world.addJoint(weldAt(b2, b3, v(x + 6, 2.2), steel)));
      joints.push(world.addJoint(weldAt(b3, ground, v(x + 8, 0.3), steel)));
      void y;
      return { bodies, joints };
    },
    seesaw(world: World, x: number, y: number, mat: Material): PrefabResult {
      const bodies: Body[] = [];
      const joints: Joint[] = [];
      const fulcrum = boxAt(world, x, 0.5, 0.4, 0.5, materialByName('Concrete'), 'plate');
      const plank = makeBeam(v(x - 3, 1.6), v(x + 3, 1.6), 0.22, mat);
      world.addBody(plank);
      bodies.push(fulcrum, plank);
      joints.push(world.addJoint(pinAt(plank, fulcrum, v(x, 1.2), mat)));
      void y;
      return { bodies, joints };
    },
    catapult(world: World, x: number, y: number, mat: Material): PrefabResult {
      const bodies: Body[] = [];
      const joints: Joint[] = [];
      const base = boxAt(world, x, 0.4, 1.0, 0.4, materialByName('Concrete'), 'plate');
      const arm = makeBeam(v(x - 1.2, 1.0), v(x + 2.2, 2.2), 0.18, mat);
      world.addBody(arm);
      bodies.push(base, arm);
      joints.push(world.addJoint(pinAt(arm, base, v(x, 1.0), mat)));
      const ground = world.bodies.find((b) => b.tag === 'ground')!;
      const spring = new SpringJoint(arm, ground, v(x + 2.2, 2.2), v(x + 2.2, 0.0), 2000, 15, breakForce(mat, 0.1));
      spring.mat = mat.name;
      world.addJoint(spring);
      joints.push(spring);
      void y;
      return { bodies, joints };
    },
    crates(world: World, x: number, y: number, mat: Material): PrefabResult {
      const bodies: Body[] = [];
      const s = 0.5;
      for (let row = 0; row < 3; row++) {
        for (let i = 0; i < 3 - row; i++) {
          const cx = x + (i - (2 - row) / 2) * (s * 2 + 0.04) + (row * 0.02);
          bodies.push(boxAt(world, cx, s + row * (s * 2 + 0.04), s, s, mat, 'crate'));
        }
      }
      void y;
      return { bodies, joints: [] };
    },
    plank(world: World, x: number, y: number, mat: Material): PrefabResult {
      const b = makeBeam(v(x - 2.5, y), v(x + 2.5, y), 0.22, mat);
      world.addBody(b);
      return { bodies: [b], joints: [] };
    },
  };

  export const PART_IDS = ['domino', 'ramp', 'seesaw', 'catapult', 'crates', 'plank'] as const;
  export type PartId = (typeof PART_IDS)[number];
  export function spawnPart(world: World, id: PartId, x: number, y: number, mat: Material): PrefabResult {
    switch (id) {
      case 'domino': return Parts.domino(world, x, y, mat);
      case 'ramp': return Parts.ramp(world, x, y, mat);
      case 'seesaw': return Parts.seesaw(world, x, y, mat);
      case 'catapult': return Parts.catapult(world, x, y, mat);
      case 'crates': return Parts.crates(world, x, y, mat);
      case 'plank': return Parts.plank(world, x, y, mat);
    }
  }
}
