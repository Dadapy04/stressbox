namespace SB {
  /**
   * Deterministic capture mode (design doc §3.1): the URL drives the shot.
   *   game/index.html?scene=<name>&t=<seconds>&shot=1[&dl=1]
   * Loads the scenario, steps tick = round(t * 120), pauses, sets the
   * scenario camera, hides gizmos + cursor, renders one frame and shows a
   * "FRAME LOCKED t=…" badge. &dl=1 auto-downloads <name>.png (works on file://).
   * Headless fallback:
   *   chrome --headless=new --window-size=1280,800 --screenshot=01.png
   *     "file:///.../game/index.html?scene=ramp&t=1.85&shot=1"
   */
  export interface CaptureRequest {
    scene: string;
    t: number;
    shot: boolean;
    dl: boolean;
  }
  export function parseCapture(): CaptureRequest | null {
    const q = new URLSearchParams(window.location.search);
    const scene = q.get('scene');
    if (!scene) return null;
    return {
      scene,
      t: parseFloat(q.get('t') ?? '0'),
      shot: q.get('shot') === '1',
      dl: q.get('dl') === '1',
    };
  }
  export function frameLockedBadge(): string | null {
    const q = new URLSearchParams(window.location.search);
    if (q.get('shot') !== '1') return null;
    return `FRAME LOCKED t=${q.get('t') ?? '0'}`;
  }
  /** The four capture URLs (also listed in game/README.md for reproduction). */
  export const CAPTURE_URLS: Record<string, string> = {
    '01-ramp-jump': 'game/index.html?scene=ramp&t=0.25&shot=1',
    '02-cantilever-collapse': 'game/index.html?scene=crane&t=2.40&shot=1',
    '03-the-editor': 'game/index.html?scene=sandbox&t=0&shot=1',
    '04-the-machine': 'game/index.html?scene=machine&t=0.15&shot=1',
  };
  export function downloadPng(canvas: HTMLCanvasElement, name: string): void {
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name + '.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  }
}
