namespace SB {
  /**
   * Theme: every color and type scale in one file (design doc §2.11).
   * Background: radial #0b1220 -> #070b14. Grid minor rgba(110,160,255,.07)
   * every 0.5 m, major rgba(110,160,255,.14) every 2.5 m. Ground fill #101a2b,
   * top line 2 px #2b3d5c, hatch rgba(255,255,255,.04).
   */
  export const Theme = {
    bgInner: '#0b1220',
    bgOuter: '#070b14',
    gridMinor: 'rgba(110,160,255,0.07)',
    gridMajor: 'rgba(110,160,255,0.14)',
    groundFill: '#101a2b',
    groundLine: '#2b3d5c',
    groundHatch: 'rgba(255,255,255,0.04)',
    accentAmber: '#ffb347',
    accentCyan: '#5ad2ff',
    fail: '#ff3d7f',
    ok: '#3ddc97',
    text: '#e8eef8',
    textDim: 'rgba(232,238,248,0.55)',
    panelBg: 'rgba(11,18,32,0.82)',
    panelLine: '#2b3d5c',
    labelFont: '700 13px ui-sans-serif, system-ui, "Segoe UI", sans-serif',
    labelFontSmall: '700 11px ui-sans-serif, system-ui, "Segoe UI", sans-serif',
    numFont: '500 14px ui-monospace, "SF Mono", Menlo, monospace',
    numFontBig: '600 16px ui-monospace, "SF Mono", Menlo, monospace',
    // World scale: 1 m = 48 px at zoom 1.0.
    pxPerMeter: 48,
  };
}
