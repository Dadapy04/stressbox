namespace SB {
  /**
   * The 10 toolbar glyphs, drawn as vector strokes (1.5 px) inside a square
   * of side `s` centered at (x, y). No images, no emoji, no font icons.
   */
  export type ToolId = 'beam' | 'plate' | 'wheel' | 'thruster' | 'ballast' | 'rope' | 'spring' | 'weld' | 'erase' | 'parts';
  export const TOOL_ORDER: ToolId[] = ['beam', 'plate', 'wheel', 'thruster', 'ballast', 'rope', 'spring', 'weld', 'erase', 'parts'];
  export const TOOL_LABELS: Record<ToolId, string> = {
    beam: 'Beam', plate: 'Plate', wheel: 'Wheel', thruster: 'Thruster', ballast: 'Ballast',
    rope: 'Rope', spring: 'Spring', weld: 'Weld', erase: 'Erase', parts: 'Parts',
  };
  export function drawGlyph(ctx: CanvasRenderingContext2D, tool: ToolId, x: number, y: number, s: number, color: string): void {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const h = s / 2;
    ctx.beginPath();
    switch (tool) {
      case 'beam':
        ctx.moveTo(x - h, y); ctx.lineTo(x + h, y);
        ctx.moveTo(x - h * 0.6, y - h * 0.45); ctx.lineTo(x + h * 0.6, y - h * 0.45);
        ctx.moveTo(x - h * 0.6, y + h * 0.45); ctx.lineTo(x + h * 0.6, y + h * 0.45);
        break;
      case 'plate':
        ctx.rect(x - h, y - h * 0.55, s, h * 1.1);
        break;
      case 'wheel':
        ctx.arc(x, y, h * 0.8, 0, Math.PI * 2);
        ctx.moveTo(x, y); ctx.lineTo(x + h * 0.8, y);
        ctx.moveTo(x, y); ctx.lineTo(x - h * 0.4, y + h * 0.7);
        ctx.moveTo(x, y); ctx.lineTo(x - h * 0.4, y - h * 0.7);
        break;
      case 'thruster':
        ctx.moveTo(x - h * 0.5, y - h * 0.7); ctx.lineTo(x + h * 0.5, y - h * 0.7);
        ctx.lineTo(x, y + h * 0.8); ctx.closePath();
        ctx.moveTo(x, y + h * 0.8); ctx.lineTo(x, y + h * 1.1);
        break;
      case 'ballast':
        ctx.arc(x, y, h * 0.7, 0, Math.PI * 2);
        ctx.moveTo(x - h * 0.7, y); ctx.lineTo(x + h * 0.7, y);
        ctx.moveTo(x, y - h * 0.7); ctx.lineTo(x, y + h * 0.7);
        break;
      case 'rope':
        ctx.moveTo(x - h, y - h * 0.6);
        ctx.quadraticCurveTo(x, y + h * 0.9, x + h, y - h * 0.6);
        break;
      case 'spring':
        ctx.moveTo(x - h, y);
        for (let i = 0; i < 4; i++) {
          ctx.lineTo(x - h + ((i + 0.5) / 4) * s, y + (i % 2 === 0 ? -h * 0.5 : h * 0.5));
        }
        ctx.lineTo(x + h, y);
        break;
      case 'weld':
        ctx.moveTo(x - h * 0.7, y - h * 0.7); ctx.lineTo(x + h * 0.7, y + h * 0.7);
        ctx.moveTo(x + h * 0.7, y - h * 0.7); ctx.lineTo(x - h * 0.7, y + h * 0.7);
        ctx.arc(x, y, h * 0.25, 0, Math.PI * 2);
        break;
      case 'erase':
        ctx.moveTo(x - h * 0.6, y + h * 0.5); ctx.lineTo(x - h * 0.6, y - h * 0.1);
        ctx.lineTo(x + h * 0.2, y - h * 0.7); ctx.lineTo(x + h * 0.7, y - h * 0.2);
        ctx.lineTo(x + h * 0.7, y + h * 0.5); ctx.closePath();
        ctx.moveTo(x - h * 0.2, y - h * 0.1); ctx.lineTo(x + h * 0.3, y + h * 0.4);
        break;
      case 'parts':
        ctx.rect(x - h, y - h, h * 0.9, h * 0.9);
        ctx.rect(x + h * 0.1, y + h * 0.1, h * 0.9, h * 0.9);
        break;
    }
    ctx.stroke();
    ctx.restore();
  }
}
