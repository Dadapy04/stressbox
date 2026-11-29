namespace SB {
  /**
   * The editor: tool state machine, keymap, camera control, thruster forces,
   * flash messages and the save/load bar. Implements EditorLike for tools.ts.
   */
  export class Editor implements EditorLike {
    world = new World();
    cam: Camera;
    hud = new Hud();
    history = new CommandStack();
    tools = new Tools();
    toys: Toys;
    material: Material = MATERIALS[0];
    activeTool: ToolId = 'beam';
    activePart: PartId = 'domino';
    motorTorque = 400;
    motorDir = 1;
    wheelR = 0.35;
    thrusterPower = 1500;
    ballastKg = 200;
    springK = 1000;
    plateStatic = false;
    photoMode = false;
    showGizmos = true;
    flashMsg = '';
    flashT = 0;
    private preview: { a: Vec2; b: Vec2; snapped: Vec2[] } | null = null;
    private readout: string | null = null;
    private readoutAt: Vec2 | null = null;
    private grabBody: Body | null = null;
    private grabPoint: Vec2 | null = null;
    private dragging = false;
    private panning = false;
    private lastMouse: Vec2 = v(0, 0);
    thrusters: Thruster[] = [];
    scenarioName = 'sandbox';
    /** Called by boot each frame for time-based editor state. */
    update(dt: number): void {
      if (this.flashT > 0) this.flashT -= dt;
    }
    constructor(cssW: number, cssH: number) {
      this.cam = new Camera(cssW, cssH);
      this.toys = new Toys(this.world);
      // Thruster forces: applied in the world's force pass.
      this.world.extForces.push((dt) => {
        for (const t of this.thrusters) {
          const dirW = vrot(t.localDir, t.body.angle);
          const posW = t.body.toWorld(t.localPos);
          const f = vscale(dirW, t.power);
          if (t.body.type === 'static' || t.body.sleeping) continue;
          t.body.vel.x += (f.x * t.body.invMass) * dt;
          t.body.vel.y += (f.y * t.body.invMass) * dt;
          const r = vsub(posW, t.body.pos);
          t.body.angVel += t.body.invI * (r.x * f.y - r.y * f.x) * dt;
          // Flame flicker particle.
          if (rng.next() < 0.4) {
            Fx.smoke(posW.x, posW.y);
          }
        }
      });
    }
    // ---- EditorLike ----
    setPreview(p: { a: Vec2; b: Vec2; snapped: Vec2[] } | null): void { this.preview = p; }
    setReadout(text: string | null, at: Vec2 | null): void { this.readout = text; this.readoutAt = at; }
    setGrab(body: Body | null, point: Vec2 | null): void { this.grabBody = body; this.grabPoint = point; }
    flash(msg: string): void { this.flashMsg = msg; this.flashT = 2; }
    addThruster(t: Thruster): void { this.thrusters.push(t); }
    get drawState(): DrawState {
      return {
        showGizmos: this.showGizmos,
        photoMode: this.photoMode,
        time: this.world.time,
        preview: this.preview,
        grabBody: this.grabBody,
        grabPoint: this.grabPoint,
      };
    }
    // ---- Mouse ----
    mouseDown(sx: number, sy: number, button: number, shift: boolean): boolean {
      this.lastMouse = v(sx, sy);
      // HUD hit-tests first (toolbar, materials, TEST buttons, palette, gravity).
      const hudHit = this.hudHit(sx, sy);
      if (hudHit) return true;
      if (button === 2 || button === 1) { this.panning = true; return true; }
      this.dragging = true;
      const w = this.cam.screenToWorld(v(sx, sy));
      this.tools.down(this, this.activeTool, w);
      return true;
    }
    mouseMove(sx: number, sy: number): void {
      const dx = sx - this.lastMouse.x, dy = sy - this.lastMouse.y;
      this.lastMouse = v(sx, sy);
      if (this.panning) {
        this.cam.pan(dx, dy);
        return;
      }
      if (!this.dragging) return;
      const w = this.cam.screenToWorld(v(sx, sy));
      this.tools.drag(this, this.activeTool, w, v(sx, sy));
    }
    mouseUp(sx: number, sy: number): void {
      this.panning = false;
      if (!this.dragging) return;
      this.dragging = false;
      const w = this.cam.screenToWorld(v(sx, sy));
      this.tools.up(this, this.activeTool, w);
    }
    wheel(sx: number, sy: number, deltaY: number, shift: boolean): void {
      if (this.activeTool === 'wheel' && !shift) {
        this.wheelR = clamp(this.wheelR - Math.sign(deltaY) * 0.05, 0.2, 0.8);
        this.flash(`Wheel r=${this.wheelR.toFixed(2)} m`);
        return;
      }
      if (this.activeTool === 'ballast' && !shift) {
        this.ballastKg = clamp(this.ballastKg - Math.sign(deltaY) * 100, 100, 400);
        this.flash(`Ballast ${this.ballastKg} kg`);
        return;
      }
      this.cam.zoomAt(v(sx, sy), deltaY < 0 ? 1.1 : 1 / 1.1);
    }
    private hudHit(sx: number, sy: number): boolean {
      for (const t of this.hud.toolRects) {
        if (inRect(t.rect, sx, sy)) {
          this.activeTool = t.tool;
          return true;
        }
      }
      for (const m of this.hud.matRects) {
        if (inRect(m.rect, sx, sy)) {
          this.material = materialByName(m.name);
          return true;
        }
      }
      for (const t of this.hud.testRects) {
        if (inRect(t.rect, sx, sy)) {
          this.runTest(t.id);
          return true;
        }
      }
      for (const p of this.hud.partRects) {
        if (inRect(p.rect, sx, sy)) {
          this.activePart = p.id as PartId;
          return true;
        }
      }
      if (inRect(this.hud.gravityRect, sx, sy)) {
        const gx0 = this.hud.gravityRect.x + 92, gx1 = this.hud.gravityRect.x + this.hud.gravityRect.w - 10;
        const g = clamp(((sx - gx0) / (gx1 - gx0)) * 25, 0, 25);
        this.toys.setGravity(g);
        return true;
      }
      return false;
    }
    private runTest(id: string): void {
      const cx = this.cam.cx, cy = Math.max(this.cam.cy, 6);
      if (id === 'ball') {
        this.toys.spawnWreckingBall(cx, cy + 4);
        this.flash('Wrecking ball dropped — drag it with the Weld tool');
      } else if (id === 'boulder') {
        this.toys.spawnBoulder(cx, cy + 6);
      } else if (id === 'cannon') {
        this.toys.fireCannon(cx - 8, 1, 35, 22);
      } else if (id === 'wind') {
        this.toys.windGust();
      } else if (id === 'quake') {
        this.toys.quake();
      }
    }
    // ---- Keyboard ----
    onKey(e: KeyboardEvent): boolean {
      const k = e.key;
      if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 's') {
        e.preventDefault();
        const bar = document.getElementById('savebar');
        const box = document.getElementById('savebox') as HTMLTextAreaElement | null;
        if (bar && box) {
          box.value = saveRig(this.world);
          bar.hidden = false;
        }
        return true;
      }
      if (k >= '1' && k <= '9') {
        const idx = parseInt(k, 10) - 1;
        this.activeTool = TOOL_ORDER[idx];
        return true;
      }
      if (k === '0') { this.activeTool = 'parts'; return true; }
      if (e.shiftKey && k >= '!' && k <= '%') {
        const idx = ['!', '@', '#', '$', '%'].indexOf(k);
        if (idx >= 0) { this.material = MATERIALS[idx]; return true; }
      }
      switch (k.toLowerCase()) {
        case 'm': {
          const i = MATERIALS.indexOf(this.material);
          this.material = MATERIALS[(i + 1) % MATERIALS.length];
          return true;
        }
        case 'z': this.history.undo(); return true;
        case 'y': this.history.redo(); return true;
        case 'x': {
          const n = this.world.bodies.length;
          this.world.clearDynamic();
          this.thrusters = [];
          this.history.clear();
          this.flash(`Cleared ${n} bodies`);
          return true;
        }
        case 'f': {
          let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
          for (const b of this.world.bodies) {
            minX = Math.min(minX, b.aabb.minX); minY = Math.min(minY, b.aabb.minY);
            maxX = Math.max(maxX, b.aabb.maxX); maxY = Math.max(maxY, b.aabb.maxY);
          }
          if (isFinite(minX)) this.cam.fit(minX, minY, maxX, maxY);
          return true;
        }
        case 'h': this.photoMode = !this.photoMode; return true;
        case 'r': this.motorDir *= -1; this.flash(`Motor ${this.motorDir > 0 ? 'forward' : 'reverse'}`); return true;
        case '[': this.springK = clamp(this.springK - 200, 200, 4000); this.flash(`Spring k=${this.springK}`); return true;
        case ']': this.springK = clamp(this.springK + 200, 200, 4000); this.flash(`Spring k=${this.springK}`); return true;
        case 'tab': e.preventDefault(); this.plateStatic = !this.plateStatic; this.flash(this.plateStatic ? 'Plate: static' : 'Plate: dynamic'); return true;
        case 'l': {
          const box = document.getElementById('savebox') as HTMLTextAreaElement | null;
          if (box && box.value) {
            const ok = loadRig(this.world, box.value);
            this.flash(ok ? 'Rig loaded' : 'Load failed: bad JSON');
          }
          return true;
        }
      }
      return false;
    }
    hudState(simMs: number, contacts: number): HudState {
      let airborne = false;
      let yielding = 0;
      for (const b of this.world.bodies) {
        if (b.type === 'dynamic' && vlen(b.vel) > 3 && b.pos.y > 1) airborne = true;
      }
      for (const j of this.world.joints) {
        if (!j.broken && j.ratio > 0.6) yielding++;
      }
      return {
        scenarioName: this.scenarioName,
        time: this.world.time,
        bodies: this.world.bodyCount(),
        joints: this.world.jointCount(),
        contacts,
        simMs,
        peakLoad: this.world.peakLoad(),
        failed: this.world.failedCount(),
        debris: 0,
        activeTool: this.activeTool,
        activeMaterial: this.material.name,
        paletteOpen: this.activeTool === 'parts',
        activePart: this.activePart,
        gravity: this.toys.gravity,
        readout: this.readout,
        readoutAt: this.readoutAt,
        statusOverride: this.flashT > 0 ? this.flashMsg : null,
        airborne,
        yielding,
      };
    }
  }
}
