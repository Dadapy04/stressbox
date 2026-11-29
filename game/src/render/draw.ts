namespace SB {
  /**
   * The world renderer: grid, ground, ghost trails, joints, bodies (with the
   * stress-color signature), wheels, thrusters, particles, fracture flashes
   * and the editor preview. Glow is layered strokes — never shadowBlur.
   */
  export interface DrawState {
    showGizmos: boolean;
    photoMode: boolean;
    time: number;
    preview: { a: Vec2; b: Vec2; snapped: Vec2[] } | null;
    grabBody: Body | null;
    grabPoint: Vec2 | null;
  }

  export const Draw = {
    drawGrid(ctx: CanvasRenderingContext2D, cam: Camera, cssW: number, cssH: number): void {
      const pxm = cam.pxm;
      const tl = cam.screenToWorld(v(0, 0));
      const br = cam.screenToWorld(v(cssW, cssH));
      const lw = 1 / pxm;
      ctx.lineWidth = lw;
      // Minor grid every 0.5 m.
      ctx.strokeStyle = Theme.gridMinor;
      ctx.beginPath();
      for (let x = Math.floor(tl.x * 2) / 2; x <= br.x; x += 0.5) {
        ctx.moveTo(x, tl.y); ctx.lineTo(x, br.y);
      }
      for (let y = Math.floor(br.y * 2) / 2; y <= tl.y; y += 0.5) {
        ctx.moveTo(tl.x, y); ctx.lineTo(br.x, y);
      }
      ctx.stroke();
      // Major grid every 2.5 m.
      ctx.strokeStyle = Theme.gridMajor;
      ctx.beginPath();
      for (let x = Math.floor(tl.x / 2.5) * 2.5; x <= br.x; x += 2.5) {
        ctx.moveTo(x, tl.y); ctx.lineTo(x, br.y);
      }
      for (let y = Math.floor(br.y / 2.5) * 2.5; y <= tl.y; y += 2.5) {
        ctx.moveTo(tl.x, y); ctx.lineTo(br.x, y);
      }
      ctx.stroke();
    },

    drawGround(ctx: CanvasRenderingContext2D, cam: Camera, cssW: number, cssH: number): void {
      const tl = cam.screenToWorld(v(0, 0));
      const br = cam.screenToWorld(v(cssW, cssH));
      const groundY = 0;
      if (groundY < br.y || groundY > tl.y + 2) {
        // Ground is off-screen vertically: still draw if the strip is visible.
        if (groundY < br.y) return;
      }
      ctx.fillStyle = Theme.groundFill;
      ctx.fillRect(tl.x, br.y, br.x - tl.x, groundY - br.y);
      ctx.strokeStyle = Theme.groundLine;
      ctx.lineWidth = 2 / cam.pxm;
      ctx.beginPath();
      ctx.moveTo(tl.x, groundY); ctx.lineTo(br.x, groundY);
      ctx.stroke();
      // Hatch ticks below the line.
      ctx.strokeStyle = Theme.groundHatch;
      ctx.lineWidth = 1 / cam.pxm;
      ctx.beginPath();
      for (let x = Math.floor(tl.x); x <= br.x; x += 1) {
        ctx.moveTo(x, groundY); ctx.lineTo(x + 0.4, groundY - 0.4);
      }
      ctx.stroke();
    },

    drawWorld(ctx: CanvasRenderingContext2D, world: World, cam: Camera, st: DrawState): void {
      const pxm = cam.pxm;
      // Ghost trails (fast bodies only).
      for (const b of world.bodies) {
        const trail = Fx.trailOf(b);
        if (trail.length < 2) continue;
        ctx.save();
        ctx.globalAlpha = 0.05;
        ctx.fillStyle = materialByName(b.material).color;
        for (const g of trail) {
          ctx.save();
          ctx.translate(g.x, g.y);
          ctx.rotate(g.angle);
          this.traceShape(ctx, b);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
      // Joints: ropes (sag), springs (zigzag), rods (thin line).
      for (const j of world.joints) {
        if (j.broken) continue;
        if (j.kind === 'rope') {
          const r = j as RopeJoint;
          const a = r.a.pos, b = r.b.pos;
          // Rope endpoints: use body centers for the visual (anchors are near centers in our builds).
          const mid = v((a.x + b.x) / 2, (a.y + b.y) / 2 - (r.slack ? 0.6 : 0.05));
          ctx.strokeStyle = '#e6d7a4';
          ctx.lineWidth = 2 / pxm;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.quadraticCurveTo(mid.x, mid.y, b.x, b.y);
          ctx.stroke();
        } else if (j.kind === 'spring') {
          const s = j as SpringJoint;
          const pA = vadd(s.a.pos, vrot(s.localA, s.a.angle));
          const pB = vadd(s.b.pos, vrot(s.localB, s.b.angle));
          const d = vsub(pB, pA);
          const len = Math.max(vlen(d), 1e-6);
          const n = vscale(d, 1 / len);
          const perp = vperp(n);
          ctx.strokeStyle = '#5ad2ff';
          ctx.lineWidth = 2 / pxm;
          ctx.beginPath();
          ctx.moveTo(pA.x, pA.y);
          const coils = 6;
          for (let i = 1; i < coils; i++) {
            const t = i / coils;
            const off = (i % 2 === 0 ? 1 : -1) * 0.12;
            const p = vadd(vadd(pA, vscale(d, t)), vscale(perp, off));
            ctx.lineTo(p.x, p.y);
          }
          ctx.lineTo(pB.x, pB.y);
          ctx.stroke();
        } else if (j.kind === 'rod') {
          const r = j as RodJoint;
          ctx.strokeStyle = 'rgba(232,238,248,0.5)';
          ctx.lineWidth = 1.5 / pxm;
          ctx.beginPath();
          ctx.moveTo(r.a.pos.x, r.a.pos.y);
          ctx.lineTo(r.b.pos.x, r.b.pos.y);
          ctx.stroke();
        }
      }
      // Bodies.
      for (const b of world.bodies) {
        if (b.tag === 'ground') continue;
        this.drawBody(ctx, b, pxm, st);
      }
      // Particles.
      for (const p of Fx.all) {
        if (!p.alive) continue;
        const a = clamp(p.life / p.maxLife, 0, 1);
        if (p.kind === 'spark') {
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = a;
          ctx.lineWidth = 1.5 / pxm;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
          ctx.stroke();
        } else if (p.kind === 'chip') {
          ctx.fillStyle = p.color;
          ctx.globalAlpha = a;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.fillRect(-p.size / 2 / pxm * 10, -p.size / 2 / pxm * 10, (p.size / pxm) * 10, (p.size / pxm) * 10);
          ctx.restore();
        } else {
          ctx.fillStyle = p.color;
          ctx.globalAlpha = a * 0.5;
          ctx.beginPath();
          ctx.arc(p.x, p.y, (p.size / pxm) * 2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      // Fracture flashes (magenta X, 1.2 s life).
      for (const f of Fx.flashList) {
        const a = 1 - f.age / 1.2;
        ctx.strokeStyle = `rgba(255,61,127,${a.toFixed(2)})`;
        ctx.lineWidth = 2.5 / pxm;
        const s = 0.35;
        ctx.beginPath();
        ctx.moveTo(f.x - s, f.y - s); ctx.lineTo(f.x + s, f.y + s);
        ctx.moveTo(f.x + s, f.y - s); ctx.lineTo(f.x - s, f.y + s);
        ctx.stroke();
      }
      // Editor preview: dashed beam + anchor dots.
      if (st.preview) {
        const pv = st.preview;
        ctx.strokeStyle = Theme.accentCyan;
        ctx.lineWidth = 2 / pxm;
        ctx.setLineDash([0.15, 0.12]);
        ctx.beginPath();
        ctx.moveTo(pv.a.x, pv.a.y);
        ctx.lineTo(pv.b.x, pv.b.y);
        ctx.stroke();
        ctx.setLineDash([]);
        for (const s of pv.snapped) {
          ctx.fillStyle = Theme.accentCyan;
          ctx.beginPath();
          ctx.arc(s.x, s.y, 0.12, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Grab spring line.
      if (st.grabBody && st.grabPoint) {
        ctx.strokeStyle = 'rgba(90,210,255,0.7)';
        ctx.lineWidth = 1.5 / pxm;
        ctx.beginPath();
        ctx.moveTo(st.grabBody.pos.x, st.grabBody.pos.y);
        ctx.lineTo(st.grabPoint.x, st.grabPoint.y);
        ctx.stroke();
      }
    },

    traceShape(ctx: CanvasRenderingContext2D, b: Body): void {
      const s = b.shape;
      ctx.beginPath();
      if (s.kind === 'circle') {
        ctx.arc(0, 0, s.r, 0, Math.PI * 2);
      } else {
        ctx.moveTo(s.verts[0].x, s.verts[0].y);
        for (let i = 1; i < s.verts.length; i++) ctx.lineTo(s.verts[i].x, s.verts[i].y);
        ctx.closePath();
      }
    },

    drawBody(ctx: CanvasRenderingContext2D, b: Body, pxm: number, st: DrawState): void {
      const mat = materialByName(b.material);
      ctx.save();
      ctx.translate(b.pos.x, b.pos.y);
      ctx.rotate(b.angle);
      const isBeam = b.tag === 'beam';
      // Stress-colored fill for beams; material color otherwise.
      const fill = isBeam ? stressColor(b.loadRatio) : mat.color;
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = fill;
      this.traceShape(ctx, b);
      ctx.fill();
      ctx.globalAlpha = 1;
      // Edge: 1.5 px lighter.
      ctx.strokeStyle = lighten(isBeam ? '#3ddc97' : mat.color, 0.35);
      ctx.lineWidth = 1.5 / pxm;
      this.traceShape(ctx, b);
      ctx.stroke();
      // Top bevel: 2 px white 0.12 (a short highlight along the top edge).
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2 / pxm;
      ctx.beginPath();
      if (b.shape.kind === 'poly') {
        const vs = b.shape.verts;
        ctx.moveTo(vs[0].x, vs[0].y);
        ctx.lineTo(vs[1].x, vs[1].y);
      }
      ctx.stroke();
      // Load lines on stressed beams: animated dashes along the beam.
      if (isBeam && b.loadRatio > 0.15) {
        const len = b.beamLen;
        const speed = 0.6 + 2.4 * b.loadRatio;
        const off = (st.time * speed) % 0.7;
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 1.5 / pxm;
        ctx.setLineDash([0.35, 0.35]);
        ctx.lineDashOffset = -off;
        ctx.beginPath();
        ctx.moveTo(-len / 2 + 0.1, 0);
        ctx.lineTo(len / 2 - 0.1, 0);
        ctx.stroke();
        ctx.setLineDash([]);
        // Glow: 8 px alpha 0.10 + 3 px alpha 0.35 + 1.5 px core.
        const glow = stressColor(b.loadRatio);
        ctx.strokeStyle = glow;
        ctx.globalAlpha = 0.10;
        ctx.lineWidth = 8 / pxm;
        this.traceShape(ctx, b);
        ctx.stroke();
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 3 / pxm;
        this.traceShape(ctx, b);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // Wheel spokes: hub + 6 spokes rotating with the body.
      if (b.tag === 'wheel' && b.shape.kind === 'circle') {
        const r = b.shape.r;
        ctx.strokeStyle = 'rgba(232,238,248,0.85)';
        ctx.lineWidth = 1.5 / pxm;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85);
          ctx.stroke();
        }
        ctx.strokeStyle = Theme.accentCyan;
        ctx.lineWidth = 1 / pxm;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.97, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = Theme.accentCyan;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },
  };
}
