namespace SB {
  /** Camera: pan/zoom/fit and world<->screen transforms (world is y-up, screen y-down). */
  export class Camera {
    cx = 8; cy = 4;      // world point at screen center
    zoom = 1;
    constructor(private viewW: number, private viewH: number) {}
    resize(w: number, h: number): void { this.viewW = w; this.viewH = h; }
    get pxm(): number { return Theme.pxPerMeter * this.zoom; }
    worldToScreen(p: Vec2): Vec2 {
      return {
        x: (p.x - this.cx) * this.pxm + this.viewW / 2,
        y: this.viewH / 2 - (p.y - this.cy) * this.pxm,
      };
    }
    screenToWorld(s: Vec2): Vec2 {
      return {
        x: (s.x - this.viewW / 2) / this.pxm + this.cx,
        y: this.cy - (s.y - this.viewH / 2) / this.pxm,
      };
    }
    /** Fit a world rect into the view (with 10% margin). */
    fit(minX: number, minY: number, maxX: number, maxY: number): void {
      const w = Math.max(maxX - minX, 1);
      const h = Math.max(maxY - minY, 1);
      this.zoom = Math.min(this.viewW / (w * Theme.pxPerMeter * 1.1), this.viewH / (h * Theme.pxPerMeter * 1.1));
      this.cx = (minX + maxX) / 2;
      this.cy = (minY + maxY) / 2;
    }
    pan(dxPx: number, dyPx: number): void {
      this.cx -= dxPx / this.pxm;
      this.cy += dyPx / this.pxm;
    }
    zoomAt(s: Vec2, factor: number): void {
      const before = this.screenToWorld(s);
      this.zoom = clamp(this.zoom * factor, 0.15, 4);
      const after = this.screenToWorld(s);
      this.cx += before.x - after.x;
      this.cy += before.y - after.y;
    }
  }
}
