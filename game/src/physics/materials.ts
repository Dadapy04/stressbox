namespace SB {
  /** One material: density drives mass, strength drives the break limit, color drives the look. */
  export interface Material {
    name: string;
    density: number;      // kg/m^2
    strength: number;     // kN (break limit scale)
    friction: number;
    restitution: number;
    brittle: number;      // 0 = never brittle; fracture ratio threshold multiplier
    color: string;
  }
  export const MATERIALS: Material[] = [
    { name: 'Steel',    density: 8.0,  strength: 320, friction: 0.55, restitution: 0.10, brittle: 0,    color: '#a8bcd4' },
    { name: 'Wood',     density: 2.5,  strength: 90,  friction: 0.65, restitution: 0.15, brittle: 0.90, color: '#c89a5e' },
    { name: 'Cable',    density: 0.6,  strength: 60,  friction: 0.30, restitution: 0.05, brittle: 0.85, color: '#e6d7a4' },
    { name: 'Rubber',   density: 3.0,  strength: 120, friction: 0.95, restitution: 0.75, brittle: 0,    color: '#6f8296' },
    { name: 'Concrete', density: 10.0, strength: 40,  friction: 0.70, restitution: 0.05, brittle: 0.60, color: '#8d95a3' },
  ];
  export function materialByName(name: string): Material {
    for (const m of MATERIALS) if (m.name === name) return m;
    return MATERIALS[0];
  }
  /**
   * Stress color ramp (ratio = load / strength): green -> amber -> orange -> red.
   * 0.00 #3ddc97, 0.60 #ffd166, 0.85 #ff8a3d, >=1.00 #ff2f5e.
   */
  export function stressColor(ratio: number): string {
    const stops: [number, number, number, number][] = [
      [0.00, 0x3d, 0xdc, 0x97],
      [0.60, 0xff, 0xd1, 0x66],
      [0.85, 0xff, 0x8a, 0x3d],
      [1.00, 0xff, 0x2f, 0x5e],
    ];
    const r = clamp(ratio, 0, 1);
    for (let i = 1; i < stops.length; i++) {
      const [t0, r0, g0, b0] = stops[i - 1];
      const [t1, r1, g1, b1] = stops[i];
      if (r <= t1) {
        const t = (r - t0) / (t1 - t0);
        const rr = Math.round(lerp(r0, r1, t));
        const gg = Math.round(lerp(g0, g1, t));
        const bb = Math.round(lerp(b0, b1, t));
        return `rgb(${rr},${gg},${bb})`;
      }
    }
    return '#ff2f5e';
  }
  /** Lighten a hex color by factor f (0..1 toward white) for edge highlights. */
  export function lighten(hex: string, f: number): string {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.round(((n >> 16) & 255) + (255 - ((n >> 16) & 255)) * f);
    const g = Math.round(((n >> 8) & 255) + (255 - ((n >> 8) & 255)) * f);
    const b = Math.round((n & 255) + (255 - (n & 255)) * f);
    return `rgb(${r},${g},${b})`;
  }
}
