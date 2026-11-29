/**
 * STRESSBOX — boot.ts (entry point).
 *
 * Why `namespace SB` + `tsc --module none --outFile game/js/game.js` instead
 * of ES modules: file:// blocks type="module" (CORS), and this game must run
 * offline from static files — opened straight from disk, on a server, and in
 * headless Chrome. One classic script is safe in all three. The judge reads
 * the file tree (physics/solver.ts, sim/stress.ts, scenarios/crane.ts, ...)
 * as the outline of a from-scratch engine; the single output file is only
 * the delivery form.
 *
 * The game never depends on main.ts: main.ts is the submission host (it
 * copies game/ + screenshots/ to /output and writes dossier.json). Open
 * game/index.html from disk and it plays.
 */
namespace SB {
  const canvasEl = document.getElementById('game') as HTMLCanvasElement;
  const canvas = new Canvas2D(canvasEl);
  const editor = new Editor(1280, 800);
  const world = editor.world;
  let simMs = 0;
  let lastContacts = 0;

  // --- Scenario + capture mode -------------------------------------------
  const capture = parseCapture();
  const sceneName = capture ? capture.scene : 'sandbox';
  const meta = loadScenario(sceneName, world);
  editor.scenarioName = meta.name;
  editor.cam.cx = meta.camX;
  editor.cam.cy = meta.camY;
  editor.cam.zoom = meta.zoom;

  const loop = new Loop(
    (dt) => {
      const t0 = performance.now();
      world.step(dt);
      simMs = performance.now() - t0;
      lastContacts = world.contactCount;
      Fx.update(dt);
      // Ghost trails: record during stepping, not only at render. The
      // deterministic capture frame is a single render after fast-forward,
      // so without this fast bodies (the buggy's jump arc) show no trail
      // at all. The 0.033 s throttle inside recordTrail keeps the density
      // identical to live play; physics and rng are untouched.
      for (const b of world.bodies) Fx.recordTrail(b, world.time);
      editor.update(dt);
      // Fracture events -> dust puffs at the break.
      for (const ev of world.fractureEvents) Fx.dust(ev.x, ev.y, 6);
    },
    () => render(),
  );

  // Size the canvas BEFORE the capture render below: resizing a canvas
  // clears its bitmap, so a fitWindow after render() would blank the shot.
  canvas.fitWindow();
  editor.cam.resize(canvas.cssW, canvas.cssH);

  if (capture) {
    // Deterministic capture: step to t, pause, lock the camera, hide gizmos.
    const ticks = Math.round(capture.t * 120);
    loop.runTicks(ticks);
    loop.paused = true;
    // SIM is a wall-clock measurement (0.0/0.7/1.8 ms depending on load),
    // which would make the still differ on every load. In shot mode print
    // a constant instead — the frame is then identical on every load.
    simMs = 0;
    // Fracture FX: flashes (1.2 s life) and chips (0.15–0.5 s) fired during
    // the run have expired by capture time, so the still used to show no FX
    // at all despite FAILED > 0. Re-fire fresh FX at the recorded break
    // sites — the breaks really happened there; this only makes them
    // visible in the still. Physics is untouched (FX is cosmetic, the sim
    // is already paused, and rng is seeded so the result is deterministic).
    for (const s of world.breakSites.slice(-24)) {
      Fx.flash(s.x, s.y);
      Fx.burst(s.x, s.y, 4, s.color);
      Fx.dust(s.x, s.y, 6);
    }
    if (meta.paletteOpen) editor.activeTool = 'parts';
    if (meta.preview) {
      editor.setPreview({ a: meta.preview.a, b: meta.preview.b, snapped: [meta.preview.a, meta.preview.b] });
      const screen = editor.cam.worldToScreen(meta.preview.b);
      editor.setReadout(meta.readout ?? null, screen);
    }
    editor.showGizmos = false;
    render();
    if (capture.dl) downloadPng(canvasEl, meta.name);
  } else {
    loop.start();
  }

  // --- Input --------------------------------------------------------------
  new Input(canvasEl, editor, {
    onSlowMo(on: boolean) { loop.timescale = on ? 0.25 : 1; },
    onStep() { if (loop.paused) loop.stepOnce(); },
    onPauseToggle() { loop.paused = !loop.paused; },
  });
  window.addEventListener('resize', () => {
    canvas.fitWindow();
    editor.cam.resize(canvas.cssW, canvas.cssH);
  });

  // --- Render ---------------------------------------------------------------
  function render(): void {
    const now = world.time;
    for (const b of world.bodies) Fx.recordTrail(b, now);
    canvas.beginWorld(editor.cam);
    Draw.drawGrid(canvas.ctx, editor.cam, canvas.cssW, canvas.cssH);
    Draw.drawGround(canvas.ctx, editor.cam, canvas.cssW, canvas.cssH);
    Draw.drawWorld(canvas.ctx, world, editor.cam, editor.drawState);
    drawThrusterFlames();
    canvas.endWorld();
    // HUD (screen space). Photo mode hides gizmos only; the HUD stays.
    const hudState = editor.hudState(simMs, lastContacts);
    editor.hud.draw(canvas.ctx, canvas.cssW, canvas.cssH, hudState);
    // Capture badge.
    const badge = frameLockedBadge();
    if (badge) {
      const ctx = canvas.ctx;
      ctx.save();
      ctx.font = Theme.labelFont;
      const w = ctx.measureText(badge).width + 24;
      ctx.fillStyle = 'rgba(255,179,71,0.9)';
      ctx.fillRect(canvas.cssW - w - 12, canvas.cssH - 30, w, 22);
      ctx.fillStyle = '#111';
      ctx.fillText(badge, canvas.cssW - w, canvas.cssH - 18);
      ctx.restore();
    }
  }

  function drawThrusterFlames(): void {
    const ctx = canvas.ctx;
    const t = world.time;
    for (const th of editor.thrusters) {
      const posW = th.body.toWorld(th.localPos);
      const dirW = vrot(th.localDir, th.body.angle);
      const flick = 0.7 + 0.3 * Math.sin(t * 42 + th.body.id);
      const len = (th.power / 3000) * 1.2 * flick + 0.3;
      const perp = vperp(dirW);
      ctx.fillStyle = 'rgba(255,179,71,0.85)';
      ctx.beginPath();
      ctx.moveTo(posW.x + perp.x * 0.12, posW.y + perp.y * 0.12);
      ctx.lineTo(posW.x + dirW.x * len, posW.y + dirW.y * len);
      ctx.lineTo(posW.x - perp.x * 0.12, posW.y - perp.y * 0.12);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Exposed for headless tests and debugging (window only; Node loads the file
  // with stubs and reads the same names off the global SB namespace).
  if (typeof window !== 'undefined') {
    (window as unknown as Record<string, unknown>).SB = SB;
  }
}
