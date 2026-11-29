namespace SB {
  /**
   * Rig save/load: serialize dynamic bodies + joints to JSON (shown in the
   * #savebar textarea on Ctrl+S, loaded with L). Indices reference bodies.
   * Static ground is not saved (scenarios rebuild it).
   */
  export interface SavedBody {
    type: BodyType;
    shape: 'circle' | 'poly';
    r?: number;
    verts?: [number, number][];
    pos: [number, number];
    angle: number;
    material: string;
    tag: string;
    density: number;
    beamLen: number;
    beamThick: number;
  }
  export interface SavedJoint {
    kind: JointKind;
    a: number; b: number;
    anchorA?: [number, number];
    anchorB?: [number, number];
    anchor?: [number, number];
    k?: number; c?: number;
    targetW?: number; maxTorque?: number;
    mat: string;
    maxForce: number;
  }
  export interface SavedRig { version: 1; bodies: SavedBody[]; joints: SavedJoint[]; }

  export function saveRig(world: World): string {
    const bodies: SavedBody[] = [];
    const index = new Map<Body, number>();
    const ground = world.bodies.find((b) => b.tag === 'ground');
    world.bodies.forEach((b) => {
      if (b.tag === 'ground') return; // ground is rebuilt by the scenario
      index.set(b, bodies.length);
      const s = b.shape;
      bodies.push({
        type: b.type,
        shape: s.kind === 'circle' ? 'circle' : 'poly',
        r: s.kind === 'circle' ? s.r : undefined,
        verts: s.kind === 'poly' ? s.verts.map((p) => [p.x, p.y] as [number, number]) : undefined,
        pos: [b.pos.x, b.pos.y],
        angle: b.angle,
        material: b.material,
        tag: b.tag,
        density: b.density,
        beamLen: b.beamLen,
        beamThick: b.beamThick,
      });
    });
    const joints: SavedJoint[] = [];
    for (const j of world.joints) {
      if (j.broken) continue;
      // Index -1 means "the ground body" (rebuilt by the scenario on load).
      const a = j.a === ground ? -1 : index.get(j.a);
      const b = j.b === ground ? -1 : index.get(j.b);
      if (a === undefined || b === undefined) continue;
      const base: SavedJoint = { kind: j.kind, a, b, mat: j.mat, maxForce: j.maxForce };
      if (j.kind === 'weld' || j.kind === 'pin') {
        const pc = (j as unknown as { pc: { localA: Vec2; localB: Vec2 } }).pc;
        base.anchorA = [j.a.pos.x + vrot(pc.localA, j.a.angle).x, j.a.pos.y + vrot(pc.localA, j.a.angle).y];
        base.anchorB = [j.b.pos.x + vrot(pc.localB, j.b.angle).x, j.b.pos.y + vrot(pc.localB, j.b.angle).y];
        base.anchor = base.anchorA;
      } else if (j.kind === 'rod' || j.kind === 'spring' || j.kind === 'rope') {
        const anyJ = j as unknown as { localA: Vec2; localB: Vec2 };
        base.anchorA = [j.a.pos.x + vrot(anyJ.localA, j.a.angle).x, j.a.pos.y + vrot(anyJ.localA, j.a.angle).y];
        base.anchorB = [j.b.pos.x + vrot(anyJ.localB, j.b.angle).x, j.b.pos.y + vrot(anyJ.localB, j.b.angle).y];
      }
      if (j.kind === 'spring') {
        const s = j as SpringJoint;
        base.k = s.k; base.c = s.c;
      }
      if (j.kind === 'motor') {
        const m = j as MotorJoint;
        base.targetW = m.targetW; base.maxTorque = m.maxTorque;
      }
      joints.push(base);
    }
    return JSON.stringify({ version: 1, bodies, joints } as SavedRig);
  }

  export function loadRig(world: World, json: string): boolean {
    let rig: SavedRig;
    try { rig = JSON.parse(json) as SavedRig; } catch { return false; }
    if (rig.version !== 1 || !Array.isArray(rig.bodies)) return false;
    world.clearDynamic();
    const bodies: Body[] = [];
    for (const sb of rig.bodies) {
      const mat = materialByName(sb.material);
      let b: Body;
      if (sb.shape === 'circle') {
        b = makeCircle(sb.pos[0], sb.pos[1], sb.r ?? 0.5, sb.type, mat, sb.tag);
      } else {
        const verts = (sb.verts ?? [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]).map((p) => v(p[0], p[1]));
        const normals: Vec2[] = [];
        for (let i = 0; i < verts.length; i++) {
          const e = vsub(verts[(i + 1) % verts.length], verts[i]);
          normals.push(vnorm(v(-e.y, e.x)));
        }
        b = new Body({ kind: 'poly', verts, normals }, sb.type, mat);
        b.pos = v(sb.pos[0], sb.pos[1]);
        b.tag = sb.tag;
      }
      b.angle = sb.angle;
      b.density = sb.density;
      b.beamLen = sb.beamLen;
      b.beamThick = sb.beamThick;
      b.computeMass();
      b.updateAABB();
      world.addBody(b);
      bodies.push(b);
    }
    for (const sj of rig.joints) {
      const ground = world.bodies.find((b) => b.tag === 'ground');
      const a = sj.a === -1 ? ground : bodies[sj.a];
      const b = sj.b === -1 ? ground : bodies[sj.b];
      if (!a || !b) continue;
      const mat = materialByName(sj.mat);
      let j: Joint | null = null;
      if (sj.kind === 'weld' && sj.anchor) j = new WeldJoint(a, b, v(sj.anchor[0], sj.anchor[1]), sj.maxForce);
      else if (sj.kind === 'pin' && sj.anchor) j = new PinJoint(a, b, v(sj.anchor[0], sj.anchor[1]), sj.maxForce);
      else if (sj.kind === 'rod' && sj.anchorA && sj.anchorB) j = new RodJoint(a, b, v(sj.anchorA[0], sj.anchorA[1]), v(sj.anchorB[0], sj.anchorB[1]), sj.maxForce);
      else if (sj.kind === 'spring' && sj.anchorA && sj.anchorB) j = new SpringJoint(a, b, v(sj.anchorA[0], sj.anchorA[1]), v(sj.anchorB[0], sj.anchorB[1]), sj.k ?? 1000, sj.c ?? 20, sj.maxForce);
      else if (sj.kind === 'rope' && sj.anchorA && sj.anchorB) j = new RopeJoint(a, b, v(sj.anchorA[0], sj.anchorA[1]), v(sj.anchorB[0], sj.anchorB[1]), sj.maxForce);
      else if (sj.kind === 'motor') j = new MotorJoint(a, b, sj.targetW ?? 3, sj.maxTorque ?? 400);
      if (j) { j.mat = mat.name; world.addJoint(j); }
    }
    return true;
  }
}
