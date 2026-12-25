// Universal rectangular/square frame for every design in Fig.
//
// Every design can be framed in a configurable rectangle (default 320 × 320
// square) with custom width, height, corner radius, border colour/width, and
// a `fill` mode that scales the pattern edge-to-edge to fill the frame.
//
// Field designs (design.framed) also sample a ground patch matching the
// frame's aspect ratio, so they fill wide or tall frames natively.

// Card gallery default dimensions.
export const WIDTH = 320;
export const HEIGHT = 270;

const SIDE = 12; // Base ground span for field designs.

export const DEFAULT_FRAME = {
  width: 320,
  height: 320,
  radius: 0,
  showBorder: true,
  border: '#2b2f36',
  borderWidth: 1,
  fill: false,
  zoom: 1,
};

const clamp = (v, lo, hi, fallback) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Number(v))) : fallback);
const isHex = (v) => /^#[0-9a-f]{6}$/i.test(v ?? '');

// Normalises any frame input (object, undefined, or legacy string) into a clean
// frame config with safe bounds.
export function normalizeFrame(input, fallback = DEFAULT_FRAME) {
  if (!input || typeof input !== 'object') return { ...fallback };
  const width = Math.round(clamp(input.width, 160, 800, fallback.width));
  const height = Math.round(clamp(input.height, 160, 800, fallback.height));
  const maxRadius = Math.floor(Math.min(width, height) / 2);
  const radius = Math.round(clamp(input.radius, 0, maxRadius, fallback.radius));
  const borderWidth = +clamp(input.borderWidth, 0, 8, fallback.borderWidth).toFixed(1);
  const showBorder = input.showBorder !== undefined ? Boolean(input.showBorder) : borderWidth > 0;
  const border = isHex(input.border) ? input.border : fallback.border;
  const fill = Boolean(input.fill ?? fallback.fill);
  const zoom = +clamp(input.zoom, 0.25, 8, fallback.zoom).toFixed(2);
  return { width, height, radius, showBorder, border, borderWidth, fill, zoom };
}

// Clips a segment a→b to the rectangle [0, w] × [0, h], returning [t0, t1] or null.
function rectClipper(w, h) {
  return (a, b) => {
    let t0 = 0;
    let t1 = 1;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    for (const [d, s0, hi] of [
      [dx, a[0], w],
      [dy, a[1], h],
    ]) {
      if (Math.abs(d) < 1e-12) {
        if (s0 < 0 || s0 > hi) return null;
        continue;
      }
      let ta = -s0 / d;
      let tb = (hi - s0) / d;
      if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta);
      t1 = Math.min(t1, tb);
      if (t0 >= t1) return null;
    }
    return [t0, t1];
  };
}

// Cuts a polyline into the runs that lie inside the clipper.
export function clipPolyline(points, clip) {
  const runs = [];
  let run = null;
  const at = (a, b, t) => (t === 0 ? a : t === 1 ? b : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const part = clip(a, b);
    if (!part) {
      if (run) runs.push(run);
      run = null;
      continue;
    }
    const [t0, t1] = part;
    if (!run || t0 > 0) {
      if (run) runs.push(run);
      run = [at(a, b, t0)];
    }
    run.push(at(a, b, t1));
    if (t1 < 1) {
      runs.push(run);
      run = null;
    }
  }
  if (run) runs.push(run);
  return runs.filter((r) => r.length > 1);
}

// Builds the ground patch + viewport geometry for any frame config.
// Field designs (design.framed) sample (0..w, 0..h) matching the frame's aspect
// ratio so lines fill rectangular frames natively without stretching.
export function makeFrame(input) {
  const cfg = normalizeFrame(input);
  const ratio = cfg.width / cfg.height;
  // Keep ground area close to SIDE² across wide/tall frames so line density
  // and grid resolution stay balanced and fast.
  const w = SIDE * Math.sqrt(ratio);
  const h = SIDE / Math.sqrt(ratio);
  const clip = rectClipper(w, h);
  const shapeWord = cfg.width === cfg.height ? `a ${cfg.width}×${cfg.height} square` : `a ${cfg.width}×${cfg.height} rectangle`;
  return {
    ...cfg,
    w,
    h,
    iso: false,
    bleed: cfg.fill,
    where: `across ${shapeWord}`,
    scale: (w * h) / (SIDE * SIDE),
    bounds: [0, 0, w, h],
    to: (x, y) => [x, y],
    push(out, face) {
      for (const p of clipPolyline(face.p, clip)) out.push({ ...face, p });
    },
  };
}
