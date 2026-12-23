// Flat geometric shapes for the shape designs. Each shape lies on one of
// the three planes of the isometric view (the floor, the left wall or the
// right wall) and is pushed straight out of that plane into a solid. A
// shape can turn within its plane, and grow out of it and sink back.
// No DOM.
//
// Each shape is drawn as one solid with no seams: the sides facing the
// viewer, then the face it grew to. A side is split only where the outline
// has a real corner, so a disc has one smooth side and a square shows its
// edges. Rings keep their hole.
import { project } from './geometry.js';

export const TAU = Math.PI * 2;
const CREASE = (20 * Math.PI) / 180; // A turn sharper than this is drawn as an edge.

// ---- Motion ---------------------------------------------------------------

export const ease = (f) => (f <= 0 ? 0 : f >= 1 ? 1 : f < 0.5 ? 4 * f * f * f : 1 - (-2 * f + 2) ** 3 / 2);

// `n` eased steps over one loop, each resting for `hold` of its share first.
// Returns 0 to n, and adds exactly n over a loop, so 1/n of a turn per step
// comes back to where it began. `delay` (a fraction of a loop) starts later.
export function steps(time, n, hold = 0.4, delay = 0) {
  const u = ((((time / TAU - delay) % 1) + 1) % 1) * n;
  const k = Math.floor(u);
  return k + ease((u - k - hold) / (1 - hold));
}

// 1 at time 0 (fully grown, the still drawing), down to 0 halfway through
// the loop (flat on its plane), and back.
export const growth = (time, phase = 0) => (1 + Math.cos(time - phase)) / 2;

// ---- Planes ---------------------------------------------------------------
// Each plane's own axes (u, v) and the way out of it (n), with u × v = n so
// an outline that runs counterclockwise in (u, v) stays outward-facing.
// Every plane faces the viewer, who looks down the line (1, 1, 1).

export const PLANES = {
  floor: { name: 'the floor', n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  left: { name: 'the left wall', n: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0] },
  right: { name: 'the right wall', n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] },
};

// ---- Outlines -------------------------------------------------------------
// Each is about one unit across, centred on the origin: an outer boundary
// running counterclockwise, and any holes running clockwise.

const arc = (cx, cy, r, a0, a1, n) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
const polygon = (sides, r, turn) => Array.from({ length: sides }, (_, i) => [Math.cos(turn + (i / sides) * TAU) * r, Math.sin(turn + (i / sides) * TAU) * r]);

export const OUTLINES = {
  square: { name: 'square', outer: () => [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] },
  circle: { name: 'circle', round: true, outer: () => arc(0, 0, 0.5, 0, TAU, 64).slice(0, -1) },
  quarter: { name: 'quarter circle', outer: () => [[-0.5, -0.5], ...arc(-0.5, -0.5, 1, 0, Math.PI / 2, 24)] },
  half: { name: 'half circle', outer: () => arc(0, -0.25, 0.5, 0, Math.PI, 32) },
  triangle: { name: 'triangle', outer: () => polygon(3, 0.58, Math.PI / 2).map(([x, y]) => [x, y - 0.14]) },
  hexagon: { name: 'hexagon', outer: () => polygon(6, 0.55, 0) },
  ring: {
    name: 'ring',
    round: true,
    outer: () => arc(0, 0, 0.5, 0, TAU, 64).slice(0, -1),
    holes: () => [arc(0, 0, 0.27, TAU, 0, 48).slice(0, -1)],
  },
  arc: { name: 'arc', outer: () => [...arc(0, -0.2, 0.5, 0, Math.PI, 32), ...arc(0, -0.2, 0.27, Math.PI, 0, 24)] },
};

export const SHAPES = Object.keys(OUTLINES);
// Shapes that look different as they turn.
export const TURNING = SHAPES.filter((k) => !OUTLINES[k].round);

export const pick = (R, list) => list[Math.floor(R() * list.length)];

// ---- Drawing --------------------------------------------------------------
// In every plane, the viewer's line (1, 1, 1) leans along (1, 1) in (u, v),
// so a screen column is a line u − v = c in the plane, and u + v grows
// toward the viewer along it.

// Where a run of sides crosses the column u − v = c, how near (u + v).
// Each run of sides facing the viewer crosses any column at most once.
function nearness(run, c) {
  for (let i = 1; i < run.length; i++) {
    const [au, av] = run[i - 1];
    const [bu, bv] = run[i];
    const ca = au - av;
    const cb = bu - bv;
    if ((ca - c) * (cb - c) > 0 || ca === cb) continue;
    const t = (c - ca) / (cb - ca);
    return au + av + t * (bu + bv - au - av);
  }
  return null;
}

// The runs of one closed loop's sides that face the viewer, split at corners.
function facingRuns(loop) {
  const n = loop.length;
  const dir = loop.map((a, i) => {
    const b = loop[(i + 1) % n];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  });
  // A side's outward normal is (dv, −du); it faces the viewer along (1, 1).
  const facing = loop.map((a, i) => {
    const b = loop[(i + 1) % n];
    return b[1] - a[1] - (b[0] - a[0]) > 1e-9;
  });
  const sharp = (i) => {
    let d = Math.abs(dir[i] - dir[(i - 1 + n) % n]) % TAU;
    if (d > Math.PI) d = TAU - d;
    return d > CREASE;
  };
  const runs = [];
  const start = facing.findIndex((f) => !f);
  if (start < 0) return runs;
  let run = null;
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n;
    if (!facing[i]) {
      if (run) runs.push(run);
      run = null;
      continue;
    }
    if (run && sharp(i)) {
      runs.push(run);
      run = null;
    }
    if (!run) run = [loop[i]];
    run.push(loop[(i + 1) % n]);
  }
  if (run) runs.push(run);
  return runs;
}

const signedArea = (p) => p.reduce((a, [x, y], i) => a + x * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * y, 0);

// Draws one shape: its outline and holes in its plane's (u, v), standing
// out of the plane from `origin` by `depth`.
function drawOne(out, shape, g) {
  const { outer, holes, plane, origin, depth } = shape;
  const at = ([u, v], w) =>
    project(
      origin[0] + u * plane.u[0] + v * plane.v[0] + w * plane.n[0],
      origin[1] + u * plane.u[1] + v * plane.v[1] + w * plane.n[1],
      origin[2] + u * plane.u[2] + v * plane.v[2] + w * plane.n[2],
    );
  if (depth > 1e-3) {
    const runs = [outer, ...holes].flatMap(facingRuns);
    // Back to front: where two runs share a screen column, the nearer is later.
    const span = runs.map((r) => {
      const c = r.map(([u, v]) => u - v);
      return [Math.min(...c), Math.max(...c)];
    });
    const after = runs.map(() => []);
    const before = runs.map(() => 0);
    for (let i = 0; i < runs.length; i++) {
      for (let j = i + 1; j < runs.length; j++) {
        const lo = Math.max(span[i][0], span[j][0]);
        const hi = Math.min(span[i][1], span[j][1]);
        if (hi - lo < 1e-6) continue;
        const c = (lo + hi) / 2;
        const [back, front] = nearness(runs[i], c) < nearness(runs[j], c) ? [i, j] : [j, i];
        after[back].push(front);
        before[front]++;
      }
    }
    const ready = runs.map((_, i) => i).filter((i) => !before[i]);
    while (ready.length) {
      const i = ready.pop();
      const r = runs[i];
      out.push({ g, r: true, p: [...r.map((q) => at(q, 0)), ...[...r].reverse().map((q) => at(q, depth))] });
      for (const j of after[i]) if (!--before[j]) ready.push(j);
    }
  }
  // The face it grew to is nearer than any side, so it goes last. Holes
  // wind against the outline, so they stay open when filled.
  const p = outer.map((q) => at(q, depth));
  const face = { g, r: true, p };
  if (holes.length) {
    const sign = Math.sign(signedArea(p));
    face.holes = holes.map((h) => {
      const hp = h.map((q) => at(q, depth));
      return Math.sign(signedArea(hp)) === sign ? hp.reverse() : hp;
    });
  }
  out.push(face);
}

// A shape ready to draw: `kind` on `plane`, its centre at (x, y, z), turned
// within the plane by `turn`, `size` across and standing `depth` out of it.
export function place(kind, { plane = 'floor', x = 0, y = 0, z = 0, turn = 0, size = 1, depth = 0.5 }) {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const move = (loop) => loop.map(([u, v]) => [(u * c - v * s) * size, (u * s + v * c) * size]);
  const o = OUTLINES[kind];
  return { outer: move(o.outer()), holes: (o.holes?.() ?? []).map(move), plane: PLANES[plane], origin: [x, y, z], depth: Math.max(0, depth) };
}

// Draws shapes standing apart from each other, furthest first.
export function drawShapes(out, shapes) {
  const near = ({ origin, plane, depth }) => origin[0] + origin[1] + origin[2] + (depth / 2) * (plane.n[0] + plane.n[1] + plane.n[2]);
  shapes
    .map((s, g) => ({ s, g }))
    .sort((a, b) => near(a.s) - near(b.s))
    .forEach(({ s, g }) => drawOne(out, s, g));
}
