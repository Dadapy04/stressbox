namespace SB {
  /** Screen-space HUD: title chip, stats panel, 10-tool toolbar, material strip,
   *  hint line, status chip, TEST toolbar (right), parts palette. All text >= 13 px.
   *  Layout rects are exposed for input hit-testing. */
  export interface HudState {
    scenarioName: string;
    time: number;
    bodies: number;
    joints: number;
    contacts: number;
    simMs: number;
    peakLoad: number;
    failed: number;
    debris: number;
    activeTool: ToolId;
    activeMaterial: string;
    paletteOpen: boolean;
    activePart: string;
    gravity: number;
    readout: string | null;      // beam drag readout near the cursor
    readoutAt: Vec2 | null;      // screen position of the readout
    statusOverride: string | null;
    airborne: boolean;
    yielding: number;
  }
  export interface Rect { x: number; y: number; w: number; h: number; }
  export function inRect(r: Rect, x: number, y: number): boolean {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  export class Hud {
    toolRects: { tool: ToolId; rect: Rect }[] = [];
    matRects: { name: string; rect: Rect }[] = [];
    testRects: { id: string; rect: Rect }[] = [];
    partRects: { id: string; rect: Rect }[] = [];
    gravityRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
    toolbarRect: Rect = { x: 0, y: 0, w: 0, h: 0 };
    paletteRect: Rect = { x: 0, y: 0, w: 0, h: 0 };

    draw(ctx: CanvasRenderingContext2D, cssW: number, cssH: number, s: HudState): void {
      ctx.save();
      ctx.textBaseline = 'middle';
      // ---- Title chip, top-left.
      const title = `STRESSBOX  ·  ${s.scenarioName}  ·  t=${s.time.toFixed(2)}s`;
      ctx.font = Theme.labelFont;
      const tw = ctx.measureText(title).width + 24;
      ctx.fillStyle = Theme.panelBg;
      ctx.fillRect(12, 12, tw, 30);
      ctx.strokeStyle = Theme.panelLine;
      ctx.lineWidth = 1;
      ctx.strokeRect(12, 12, tw, 30);
      ctx.fillStyle = Theme.text;
      ctx.fillText(title, 24, 28);
      // ---- Stats panel, top-right (monospace).
      const lines = [
        `BODIES ${s.bodies}`,
        `JOINTS ${s.joints}`,
        `CONTACTS ${s.contacts}`,
        `SIM ${s.simMs.toFixed(1)} ms`,
        `PEAK LOAD ${s.peakLoad.toFixed(2)}x`,
        `FAILED ${s.failed}`,
      ];
      ctx.font = Theme.numFont;
      let maxW = 0;
      for (const l of lines) maxW = Math.max(maxW, ctx.measureText(l).width);
      const pw = maxW + 24, ph = lines.length * 20 + 14;
      const px = cssW - pw - 12, py = 12;
      ctx.fillStyle = Theme.panelBg;
      ctx.fillRect(px, py, pw, ph);
      ctx.strokeStyle = Theme.panelLine;
      ctx.strokeRect(px, py, pw, ph);
      ctx.fillStyle = s.peakLoad > 1 ? Theme.fail : Theme.text;
      lines.forEach((l, i) => {
        ctx.fillStyle = i === 4 && s.peakLoad > 1 ? Theme.fail : (i === 5 && s.failed > 0 ? Theme.fail : Theme.text);
        ctx.fillText(l, px + 12, py + 17 + i * 20);
      });
      // ---- TEST toolbar, right side (vertical).
      const tests: [string, string][] = [
        ['ball', 'WRECKING BALL'],
        ['boulder', 'BOULDER 200kg'],
        ['cannon', 'CANNON'],
        ['wind', 'WIND GUST'],
        ['quake', 'QUAKE'],
      ];
      this.testRects = [];
      const tbW = 150, tbH = 26, tbGap = 6;
      const tbX = cssW - tbW - 12;
      let tbY = py + ph + 12;
      ctx.font = Theme.labelFontSmall;
      for (const [id, label] of tests) {
        const r = { x: tbX, y: tbY, w: tbW, h: tbH };
        this.testRects.push({ id, rect: r });
        ctx.fillStyle = Theme.panelBg;
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.strokeStyle = Theme.panelLine;
        ctx.strokeRect(r.x, r.y, r.w, r.h);
        ctx.fillStyle = Theme.accentAmber;
        ctx.fillText(label, r.x + 10, r.y + r.h / 2 + 0.5);
        tbY += tbH + tbGap;
      }
      // Gravity slider.
      const gRect = { x: tbX, y: tbY, w: tbW, h: 34 };
      this.gravityRect = gRect;
      ctx.fillStyle = Theme.panelBg;
      ctx.fillRect(gRect.x, gRect.y, gRect.w, gRect.h);
      ctx.strokeStyle = Theme.panelLine;
      ctx.strokeRect(gRect.x, gRect.y, gRect.w, gRect.h);
      ctx.fillStyle = Theme.textDim;
      ctx.fillText('GRAVITY', gRect.x + 10, gRect.y + 10);
      ctx.fillStyle = Theme.text;
      ctx.fillText(`${s.gravity.toFixed(1)} m/s²`, gRect.x + 10, gRect.y + 24);
      const gx0 = gRect.x + 92, gx1 = gRect.x + gRect.w - 10;
      ctx.strokeStyle = Theme.panelLine;
      ctx.beginPath(); ctx.moveTo(gx0, gRect.y + 24); ctx.lineTo(gx1, gRect.y + 24); ctx.stroke();
      const gx = gx0 + (clamp(s.gravity, 0, 25) / 25) * (gx1 - gx0);
      ctx.fillStyle = Theme.accentAmber;
      ctx.beginPath(); ctx.arc(gx, gRect.y + 24, 5, 0, Math.PI * 2); ctx.fill();
      // ---- Toolbar: 10 tools, bottom.
      const bw = 74, bh = 52, gap = 6;
      const totalW = 10 * bw + 9 * gap;
      const bx = (cssW - totalW) / 2;
      const by = cssH - bh - 44;
      this.toolRects = [];
      this.toolbarRect = { x: bx, y: by, w: totalW, h: bh };
      ctx.font = Theme.labelFontSmall;
      TOOL_ORDER.forEach((tool, i) => {
        const r = { x: bx + i * (bw + gap), y: by, w: bw, h: bh };
        this.toolRects.push({ tool, rect: r });
        const active = tool === s.activeTool;
        ctx.fillStyle = active ? 'rgba(255,179,71,0.18)' : Theme.panelBg;
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.strokeStyle = active ? Theme.accentAmber : Theme.panelLine;
        ctx.lineWidth = active ? 2 : 1;
        ctx.strokeRect(r.x, r.y, r.w, r.h);
        drawGlyph(ctx, tool, r.x + r.w / 2, r.y + 18, 26, active ? Theme.accentAmber : Theme.text);
        ctx.fillStyle = active ? Theme.accentAmber : Theme.textDim;
        ctx.textAlign = 'center';
        ctx.fillText(TOOL_LABELS[tool], r.x + r.w / 2, r.y + 38);
        ctx.fillStyle = Theme.textDim;
        ctx.fillText(String((i + 1) % 10), r.x + r.w - 10, r.y + 12);
        ctx.textAlign = 'left';
      });
      // ---- Material strip under the toolbar.
      const mw = 110, mh = 26;
      const mTotal = 5 * mw + 4 * gap;
      const mx = (cssW - mTotal) / 2;
      const my = by + bh + 6;
      this.matRects = [];
      ctx.font = Theme.labelFontSmall;
      MATERIALS.forEach((m, i) => {
        const r = { x: mx + i * (mw + gap), y: my, w: mw, h: mh };
        this.matRects.push({ name: m.name, rect: r });
        const active = m.name === s.activeMaterial;
        ctx.fillStyle = Theme.panelBg;
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.strokeStyle = active ? Theme.accentAmber : Theme.panelLine;
        ctx.lineWidth = active ? 2 : 1;
        ctx.strokeRect(r.x, r.y, r.w, r.h);
        ctx.fillStyle = m.color;
        ctx.fillRect(r.x + 8, r.y + 8, 12, 10);
        ctx.fillStyle = active ? Theme.text : Theme.textDim;
        ctx.fillText(m.name.toUpperCase(), r.x + 26, r.y + mh / 2 + 0.5);
      });
      // ---- Hint line.
      ctx.font = Theme.labelFontSmall;
      ctx.fillStyle = Theme.textDim;
      ctx.textAlign = 'center';
      ctx.fillText('1–0 tools · SHIFT+1–5 material · SPACE slow-mo · . step · P pause · H photo · Z/Y undo/redo · X clear', cssW / 2, cssH - 8);
      ctx.textAlign = 'left';
      // ---- Parts palette (when the Parts tool is active).
      this.partRects = [];
      if (s.paletteOpen) {
        const parts = ['domino', 'ramp', 'seesaw', 'catapult', 'crates', 'plank'];
        const labels = ['DOMINO', 'RAMP', 'SEESAW', 'CATAPULT', 'CRATE STACK', 'PLANK'];
        const pw2 = 110, ph2 = 64;
        const pTotal = 6 * pw2 + 5 * gap;
        const px2 = (cssW - pTotal) / 2;
        const py2 = by - ph2 - 10;
        this.paletteRect = { x: px2, y: py2, w: pTotal, h: ph2 };
        parts.forEach((id, i) => {
          const r = { x: px2 + i * (pw2 + gap), y: py2, w: pw2, h: ph2 };
          this.partRects.push({ id, rect: r });
          const active = id === s.activePart;
          ctx.fillStyle = active ? 'rgba(90,210,255,0.18)' : Theme.panelBg;
          ctx.fillRect(r.x, r.y, r.w, r.h);
          ctx.strokeStyle = active ? Theme.accentCyan : Theme.panelLine;
          ctx.lineWidth = active ? 2 : 1;
          ctx.strokeRect(r.x, r.y, r.w, r.h);
          this.drawPartThumb(ctx, id, r.x + r.w / 2, r.y + 24);
          ctx.fillStyle = active ? Theme.accentCyan : Theme.textDim;
          ctx.font = Theme.labelFontSmall;
          ctx.textAlign = 'center';
          ctx.fillText(labels[i], r.x + r.w / 2, r.y + 52);
          ctx.textAlign = 'left';
        });
      }
      // ---- Status chip, bottom-right.
      let status = 'SIM READY';
      let color = Theme.ok;
      if (s.statusOverride) { status = s.statusOverride; color = Theme.fail; }
      else if (s.failed > 0) { status = 'COLLAPSE'; color = Theme.fail; }
      else if (s.yielding > 0) { status = `YIELDING ${s.yielding}`; color = Theme.accentAmber; }
      else if (s.airborne) { status = 'AIRBORNE'; color = Theme.accentCyan; }
      ctx.font = Theme.labelFont;
      const sw = ctx.measureText(status).width + 28;
      const sx = cssW - sw - 12, sy = cssH - 30;
      ctx.fillStyle = Theme.panelBg;
      ctx.fillRect(sx, sy, sw, 22);
      ctx.strokeStyle = color;
      ctx.strokeRect(sx, sy, sw, 22);
      ctx.fillStyle = color;
      ctx.fillText(status, sx + 14, sy + 12);
      // ---- Beam readout chip near the cursor.
      if (s.readout && s.readoutAt) {
        ctx.font = Theme.numFont;
        const rw = ctx.measureText(s.readout).width + 20;
        const rx = clamp(s.readoutAt.x + 16, 8, cssW - rw - 8);
        const ry = clamp(s.readoutAt.y - 34, 8, cssH - 30);
        ctx.fillStyle = Theme.panelBg;
        ctx.fillRect(rx, ry, rw, 24);
        ctx.strokeStyle = Theme.accentCyan;
        ctx.strokeRect(rx, ry, rw, 24);
        ctx.fillStyle = Theme.text;
        ctx.fillText(s.readout, rx + 10, ry + 13);
      }
      ctx.restore();
    }
    private drawPartThumb(ctx: CanvasRenderingContext2D, id: string, x: number, y: number): void {
      ctx.save();
      ctx.strokeStyle = Theme.text;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      switch (id) {
        case 'domino':
          for (let i = 0; i < 3; i++) ctx.rect(x - 24 + i * 14, y - 10, 8, 20);
          break;
        case 'ramp':
          ctx.moveTo(x - 26, y + 12); ctx.lineTo(x + 26, y - 12); ctx.lineTo(x + 26, y + 12); ctx.closePath();
          break;
        case 'seesaw':
          ctx.moveTo(x - 26, y + 4); ctx.lineTo(x + 26, y - 4);
          ctx.moveTo(x, y + 4); ctx.lineTo(x, y + 14);
          break;
        case 'catapult':
          ctx.moveTo(x - 20, y + 12); ctx.lineTo(x - 20, y - 10);
          ctx.moveTo(x - 20, y - 10); ctx.lineTo(x + 20, y - 16);
          break;
        case 'crates':
          ctx.rect(x - 16, y + 2, 14, 12); ctx.rect(x + 2, y + 2, 14, 12); ctx.rect(x - 7, y - 12, 14, 12);
          break;
        case 'plank':
          ctx.rect(x - 26, y - 4, 52, 8);
          break;
      }
      ctx.stroke();
      ctx.restore();
    }
  }
}
