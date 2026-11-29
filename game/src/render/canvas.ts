namespace SB {
  /**
   * Canvas setup: devicePixelRatio handling, letterbox 16:10 resize, and the
   * world->screen transform applied to the context (y-flip included).
   */
  export class Canvas2D {
    ctx: CanvasRenderingContext2D;
    cssW = 1280; cssH = 800;
    dpr = 1;
    constructor(private canvas: HTMLCanvasElement) {
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('no 2d context');
      this.ctx = ctx;
    }
    /** Set the backing size for a CSS size and DPR. */
    resize(cssW: number, cssH: number, dpr: number): void {
      this.cssW = cssW; this.cssH = cssH; this.dpr = dpr;
      this.canvas.width = Math.round(cssW * dpr);
      this.canvas.height = Math.round(cssH * dpr);
      this.canvas.style.width = cssW + 'px';
      this.canvas.style.height = cssH + 'px';
    }
    /** Letterbox the canvas into the window, keeping 16:10. */
    fitWindow(): void {
      const w = window.innerWidth, h = window.innerHeight;
      const scale = Math.min(w / 1280, h / 800);
      const cssW = Math.floor(1280 * scale);
      const cssH = Math.floor(800 * scale);
      this.resize(cssW, cssH, Math.min(window.devicePixelRatio || 1, 2));
    }
    beginWorld(cam: Camera): void {
      const ctx = this.ctx;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.cssW, this.cssH);
      // Background gradient.
      const g = ctx.createRadialGradient(this.cssW / 2, this.cssH * 0.15, 40, this.cssW / 2, this.cssH / 2, Math.max(this.cssW, this.cssH) * 0.75);
      g.addColorStop(0, Theme.bgInner);
      g.addColorStop(1, Theme.bgOuter);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.cssW, this.cssH);
      // World transform: translate to center, scale by pxm, flip y.
      ctx.translate(this.cssW / 2, this.cssH / 2);
      ctx.scale(cam.pxm, -cam.pxm);
      ctx.translate(-cam.cx, -cam.cy);
    }
    endWorld(): void {
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
  }
}
