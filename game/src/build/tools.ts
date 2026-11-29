namespace SB {
  /** The editor surface the tools operate on (implemented by Editor in editor.ts). */
  export interface EditorLike {
    world: World;
    history: CommandStack;
    material: Material;
    motorTorque: number;
    motorDir: number;
    wheelR: number;
    thrusterPower: number;
    ballastKg: number;
    springK: number;
    plateStatic: boolean;
    activePart: PartId;
    toys: Toys;
    setPreview(p: { a: Vec2; b: Vec2; snapped: Vec2[] } | null): void;
    setReadout(text: string | null, at: Vec2 | null): void;
    setGrab(body: Body | null, point: Vec2 | null): void;
    flash(msg: string): void;
    addThruster(t: Thruster): void;
  }
  export interface Thruster { body: Body; localPos: Vec2; localDir: Vec2; power: number; }

  /** Snap a world point to the 0.25 m grid, then to a body anchor within 0.30 m. */
  function snapPoint(ed: EditorLike, p: Vec2): { point: Vec2; body: Body | null } {
    const gx = Math.round(p.x / 0.25) * 0.25;
    const gy = Math.round(p.y / 0.25) * 0.25;
    const gp = v(gx, gy);
    let best: Vec2 | null = null;
    let bestBody: Body | null = null;
    let bestD = 0.30;
    for (const b of ed.world.bodies) {
      if (b.tag === 'ground') continue;
      const cands: Vec2[] = [b.pos];
      if (b.shape.kind === 'poly') for (const lv of b.shape.verts) cands.push(b.toWorld(lv));
      for (const c of cands) {
        const d = vlen(vsub(c, p));
        if (d < bestD) { bestD = d; best = c; bestBody = b; }
      }
    }
    return best ? { point: best, body: bestBody } : { point: gp, body: null };
  }

  /** A creation wrapped as one undoable command. */
  function makeCommand(ed: EditorLike, label: string, items: { bodies: Body[]; joints: Joint[] }): void {
    ed.history.execute({
      label,
      doIt(): void {
        for (const b of items.bodies) if (!ed.world.bodies.includes(b)) ed.world.addBody(b);
        for (const j of items.joints) if (!ed.world.joints.includes(j)) ed.world.addJoint(j);
      },
      undoIt(): void {
        for (const j of items.joints) ed.world.removeJoint(j);
        for (const b of items.bodies) ed.world.removeBody(b);
      },
    });
  }

  /** The 10 build tools: mouse handlers per tool, all undoable. */
  export class Tools {
    private dragStart: Vec2 | null = null;
    private dragStartBody: Body | null = null;
    private dragStartSnap: { point: Vec2; body: Body | null } | null = null;
    private grabJoint: SpringJoint | null = null;
    private grabBody: Body | null = null;
    private grabAnchor: Body | null = null;
    private moved = false;

    down(ed: EditorLike, tool: ToolId, p: Vec2): void {
      this.moved = false;
      this.dragStart = p;
      this.dragStartBody = ed.world.queryPoint(p);
      if (tool === 'beam' || tool === 'plate' || tool === 'rope' || tool === 'spring' || tool === 'thruster') {
        this.dragStartSnap = snapPoint(ed, p);
      }
      if (tool === 'wheel') {
        const mat = materialByName('Rubber');
        const wheel = makeCircle(p.x, p.y, ed.wheelR, 'dynamic', mat, 'wheel');
        wheel.friction = 0.95;
        wheel.restitution = 0.4;
        const under = ed.world.queryPoint(p);
        const ground = ed.world.bodies.find((b) => b.tag === 'ground')!;
        const anchorBody = under ?? ground;
        const motor = new MotorJoint(anchorBody, wheel, -ed.motorDir * 17, ed.motorTorque);
        motor.mat = 'Steel';
        makeCommand(ed, 'wheel', { bodies: [wheel], joints: [motor as Joint] });
      } else if (tool === 'ballast') {
        const r = 0.3;
        const ball = makeCircle(p.x, p.y, r, 'dynamic', materialByName('Steel'), 'ball');
        ball.density = ed.ballastKg / (Math.PI * r * r);
        ball.computeMass();
        const under = ed.world.queryPoint(p);
        const joints: Joint[] = [];
        if (under) joints.push(weldAt(ball, under, p, materialByName('Steel')));
        makeCommand(ed, 'ballast', { bodies: [ball], joints });
      } else if (tool === 'erase') {
        this.eraseAt(ed, p);
      } else if (tool === 'parts') {
        const res = spawnPart(ed.world, ed.activePart, p.x, p.y, ed.material);
        makeCommand(ed, 'part:' + ed.activePart, res);
      } else if (tool === 'weld') {
        // Grab: spring the body to the cursor until release.
        if (this.dragStartBody) {
          const ground = ed.world.bodies.find((b) => b.tag === 'ground')!;
          const g = new SpringJoint(ground, this.dragStartBody, p, p, 5000, 60, breakForce(materialByName('Steel'), 0.1));
          g.mat = 'Steel';
          ed.world.addJoint(g);
          this.grabJoint = g;
          this.grabBody = this.dragStartBody;
          this.grabAnchor = ground;
          ed.setGrab(this.dragStartBody, p);
        }
      }
    }

    drag(ed: EditorLike, tool: ToolId, p: Vec2, screen: Vec2): void {
      if (this.dragStart) {
        if (vlen(vsub(p, this.dragStart)) > 0.05) this.moved = true;
      }
      if (this.grabJoint && this.grabBody && this.grabAnchor) {
        // Mouse spring anchor follows the cursor.
        this.grabJoint.localA = this.grabAnchor.toLocal(p);
        ed.setGrab(this.grabBody, p);
        return;
      }
      if (tool === 'beam' && this.dragStartSnap) {
        const end = snapPoint(ed, p);
        const a = this.dragStartSnap.point;
        const b = end.point;
        ed.setPreview({ a, b, snapped: [a, b] });
        const len = vlen(vsub(b, a));
        const ang = Math.round((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI);
        const area = len * 0.22;
        const massKg = ed.material.density * area;
        const massStr = massKg >= 1000 ? (massKg / 1000).toFixed(2) + ' t' : massKg.toFixed(1) + ' kg';
        const strength = Math.round(ed.material.strength * 0.22);
        ed.setReadout(`${len.toFixed(2)} m · ${ang}° · ${massStr} · ${strength} kN`, screen);
      } else if (tool === 'plate' && this.dragStart) {
        const a = this.dragStart;
        ed.setPreview({ a, b: p, snapped: [] });
        const w = Math.abs(p.x - a.x).toFixed(2);
        const h = Math.abs(p.y - a.y).toFixed(2);
        ed.setReadout(`${w} m × ${h} m`, screen);
      } else if ((tool === 'rope' || tool === 'spring') && this.dragStartSnap) {
        const end = snapPoint(ed, p);
        ed.setPreview({ a: this.dragStartSnap.point, b: end.point, snapped: [this.dragStartSnap.point, end.point] });
      } else if (tool === 'erase') {
        this.eraseAt(ed, p);
      }
    }

    up(ed: EditorLike, tool: ToolId, p: Vec2): void {
      if (this.grabJoint) {
        ed.world.removeJoint(this.grabJoint);
        this.grabJoint = null;
        this.grabBody = null;
        this.grabAnchor = null;
        ed.setGrab(null, null);
      }
      if (tool === 'beam' && this.dragStartSnap) {
        const end = snapPoint(ed, p);
        const a = this.dragStartSnap.point;
        const b = end.point;
        const len = vlen(vsub(b, a));
        if (len >= 0.25) {
          const beam = makeBeam(a, b, 0.22, ed.material);
          const joints: Joint[] = [];
          if (this.dragStartSnap.body) joints.push(weldAt(beam, this.dragStartSnap.body, a, ed.material));
          if (end.body && end.body !== this.dragStartSnap.body) joints.push(weldAt(beam, end.body, b, ed.material));
          makeCommand(ed, 'beam', { bodies: [beam], joints });
        }
      } else if (tool === 'plate' && this.dragStart) {
        const a = this.dragStart;
        const w = Math.abs(p.x - a.x), h = Math.abs(p.y - a.y);
        if (w >= 0.25 && h >= 0.25) {
          const cx = (a.x + p.x) / 2, cy = (a.y + p.y) / 2;
          const plate = makeBox(cx, cy, w / 2, h / 2, ed.plateStatic ? 'static' : 'dynamic', ed.material, 'plate');
          makeCommand(ed, 'plate', { bodies: [plate], joints: [] });
        }
      } else if (tool === 'rope' && this.dragStartSnap) {
        const end = snapPoint(ed, p);
        const aBody = this.dragStartSnap.body, bBody = end.body;
        if (aBody && bBody && aBody !== bBody) {
          const rope = ropeBetween(aBody, bBody, this.dragStartSnap.point, end.point, materialByName('Cable'));
          makeCommand(ed, 'rope', { bodies: [], joints: [rope] });
        } else {
          ed.flash('Rope needs two bodies');
        }
      } else if (tool === 'spring' && this.dragStartSnap) {
        const end = snapPoint(ed, p);
        const aBody = this.dragStartSnap.body, bBody = end.body;
        if (aBody && bBody && aBody !== bBody) {
          const spring = new SpringJoint(aBody, bBody, this.dragStartSnap.point, end.point, ed.springK, 20, breakForce(ed.material, 0.1));
          spring.mat = ed.material.name;
          makeCommand(ed, 'spring', { bodies: [], joints: [spring] });
        } else {
          ed.flash('Spring needs two bodies');
        }
      } else if (tool === 'thruster' && this.dragStartSnap) {
        const body = this.dragStartSnap.body;
        if (body) {
          const dir = vnorm(vsub(p, this.dragStartSnap.point));
          const localDir = body.toLocal(vadd(body.pos, dir));
          const localPos = body.toLocal(this.dragStartSnap.point);
          ed.addThruster({ body, localPos, localDir: vnorm(vsub(localDir, body.toLocal(body.pos))), power: ed.thrusterPower });
        } else {
          ed.flash('Thruster needs a body');
        }
      } else if (tool === 'weld' && this.dragStartBody && this.moved) {
        const other = ed.world.queryPoint(p);
        if (other && other !== this.dragStartBody) {
          const joint = weldAt(this.dragStartBody, other, p, ed.material);
          makeCommand(ed, 'weld', { bodies: [], joints: [joint] });
        }
      }
      ed.setPreview(null);
      ed.setReadout(null, null);
      this.dragStart = null;
      this.dragStartBody = null;
      this.dragStartSnap = null;
      this.moved = false;
    }

    private eraseAt(ed: EditorLike, p: Vec2): void {
      const b = ed.world.queryPoint(p);
      if (!b || b.tag === 'ground') return;
      const joints = ed.world.joints.filter((j) => j.a === b || j.b === b);
      ed.history.execute({
        label: 'erase',
        doIt(): void { ed.world.removeBody(b); },
        undoIt(): void {
          ed.world.addBody(b);
          for (const j of joints) ed.world.addJoint(j);
        },
      });
    }
  }
}
