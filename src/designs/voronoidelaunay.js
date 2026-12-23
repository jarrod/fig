// Live Voronoi / Delaunay dual: seeded sites drift on closed integer-frequency
// harmonic paths inside a square or circular boundary. Exact Voronoi cells are
// clipped via half-planes (clipHalf), and exact Delaunay dual edges and
// circumcenters are derived directly from shared interior Voronoi edges and
// triple-cell vertices.
import { clipHalf } from '../core/geometry.js';
import { plural } from '../core/text.js';

const TAU = Math.PI * 2;
const SIDE = 12;
const HALF = SIDE / 2;

function boundaryPoly(isCircle, segs = 36) {
  if (!isCircle) {
    return [
      [0, 0],
      [SIDE, 0],
      [SIDE, SIDE],
      [0, SIDE],
    ];
  }
  const r = HALF - 0.1;
  return Array.from({ length: segs }, (_, i) => {
    const a = (i / segs) * TAU;
    return [HALF + Math.cos(a) * r, HALF + Math.sin(a) * r];
  });
}

function insideBoundary(x, y, isCircle, margin = 0.08) {
  if (!isCircle) {
    return x > margin && x < SIDE - margin && y > margin && y < SIDE - margin;
  }
  const r = HALF - 0.1 - margin;
  const dx = x - HALF;
  const dy = y - HALF;
  return dx * dx + dy * dy < r * r;
}

function clampToBoundary(x, y, isCircle, pad = 0.45) {
  if (!isCircle) {
    return [Math.max(pad, Math.min(SIDE - pad, x)), Math.max(pad, Math.min(SIDE - pad, y))];
  }
  const rMax = HALF - 0.1 - pad;
  const dx = x - HALF;
  const dy = y - HALF;
  const d = Math.hypot(dx, dy);
  if (d <= rMax) return [x, y];
  const s = rMax / d;
  return [HALF + dx * s, HALF + dy * s];
}

// Compute exact Voronoi polygons and extract shared interior edges (Delaunay
// dual) and triple-cell vertices (Delaunay circumcenters).
function computeDual(sites, bound) {
  const n = sites.length;
  const cells = new Array(n);

  for (let i = 0; i < n; i++) {
    const [x, y] = sites[i];
    let poly = bound;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const [sx, sy] = sites[j];
      poly = clipHalf(poly, (x + sx) * 0.5, (y + sy) * 0.5, sx - x, sy - y);
      if (poly.length < 3) break;
    }
    cells[i] = poly;
  }

  // Deduplicate vertices across cells to identify shared edges and triple vertices.
  const scale = 1e4;
  const vKey = ([x, y]) => `${Math.round(x * scale)},${Math.round(y * scale)}`;
  const vertexCells = new Map();
  const cellKeys = cells.map((poly, i) => {
    const keys = [];
    for (const p of poly) {
      const k = vKey(p);
      keys.push(k);
      let entry = vertexCells.get(k);
      if (!entry) {
        entry = { x: p[0], y: p[1], cells: new Set() };
        vertexCells.set(k, entry);
      }
      entry.cells.add(i);
    }
    return keys;
  });

  // Shared edge lookup between cell pairs.
  const edgeVerts = new Map();
  for (let i = 0; i < n; i++) {
    const poly = cells[i];
    const keys = cellKeys[i];
    for (let e = 0; e < poly.length; e++) {
      const k1 = keys[e];
      const k2 = keys[(e + 1) % poly.length];
      if (k1 === k2) continue;
      const e1 = vertexCells.get(k1);
      const e2 = vertexCells.get(k2);
      if (!e1 || !e2 || e1.cells.size < 2 || e2.cells.size < 2) continue;
      for (const j of e1.cells) {
        if (j <= i || !e2.cells.has(j)) continue;
        const pKey = i < j ? `${i}:${j}` : `${j}:${i}`;
        if (!edgeVerts.has(pKey)) {
          const len = Math.hypot(e2.x - e1.x, e2.y - e1.y);
          edgeVerts.set(pKey, { i, j, len });
        }
      }
    }
  }

  const edges = [];
  for (const ev of edgeVerts.values()) {
    if (ev.len > 1e-4) edges.push(ev);
  }

  // Exact circumcenters are Voronoi vertices shared by 3+ cells.
  const circles = [];
  for (const v of vertexCells.values()) {
    if (v.cells.size >= 3) {
      const iter = v.cells.values();
      const i0 = iter.next().value;
      const rad = Math.hypot(v.x - sites[i0][0], v.y - sites[i0][1]);
      if (rad > 0.25 && rad < SIDE * 0.55) {
        circles.push({ cx: v.x, cy: v.y, r: rad, interior: v.cells.size >= 3 });
      }
    }
  }

  return { cells, edges, circles };
}

export default {
  id: 'voronoidelaunay',
  kind: 'line',
  loopSeconds: 18,
  resorts: true,
  swapFrames: 24,

  name: ({ isCircle }) => (isCircle ? 'Circular Voronoi dual' : 'Voronoi / Delaunay dual'),

  describe({ count, edges, circles, isCircle, maxFreq, showCircles, common }) {
    const bound = isCircle ? 'inside a circle' : 'inside a square';
    const circ = showCircles ? `, with ${plural(circles, 'circumcircle')} traced` : '';
    return `${plural(count, 'drifting site')} ${bound} following harmonic orbits up to frequency ${maxFreq}, partitioned into Voronoi cells (most ${common}-sided) and linked by ${plural(edges, 'Delaunay dual edge')}${circ}.`;
  },

  draw(out, R, detail, time = 0) {
    const isCircle = R() < 0.45;
    const showCircles = R() < 0.55;
    const count = 8 + Math.round(detail * 1.9) + Math.floor(R() * 4);
    const maxFreq = R() < 0.55 ? 2 : 1;
    const circleLimit = 2 + Math.floor(R() * 4);
    const dashLen = 1.6 + R() * 1.4;
    const dashGap = 1.8 + R() * 1.2;
    const dash = `${dashLen.toFixed(1)} ${dashGap.toFixed(1)}`;
    const driftScale = 0.55 + R() * 0.55;

    // Seeded site orbits using closed integer-frequency harmonics.
    const cols = Math.ceil(Math.sqrt(count));
    const rows = Math.ceil(count / cols);
    const orbits = [];
    for (let i = 0; i < count; i++) {
      const gx = i % cols;
      const gy = Math.floor(i / cols);
      let bx;
      let by;
      if (isCircle) {
        const ring = Math.sqrt((i + 0.5) / count);
        const angle = i * 2.399963229728653 + R() * 0.4;
        const r = ring * (HALF - 1.15);
        bx = HALF + Math.cos(angle) * r;
        by = HALF + Math.sin(angle) * r;
      } else {
        bx = ((gx + 0.5 + (R() - 0.5) * 0.65) / cols) * (SIDE - 1.4) + 0.7;
        by = ((gy + 0.5 + (R() - 0.5) * 0.65) / rows) * (SIDE - 1.4) + 0.7;
      }
      const fx = 1 + (R() < 0.45 && maxFreq > 1 ? 1 : 0);
      const fy = 1 + (R() < 0.45 && maxFreq > 1 ? 1 : 0);
      const ax = (0.35 + R() * 0.65) * driftScale;
      const ay = (0.35 + R() * 0.65) * driftScale;
      const px = R() * TAU;
      const py = R() * TAU;
      const [sx, sy] = clampToBoundary(bx, by, isCircle, 0.7);
      orbits.push({ sx, sy, fx, fy, ax, ay, px, py });
    }

    const sites = orbits.map((o) => {
      const rawX = o.sx + Math.cos(o.fx * time + o.px) * o.ax - Math.cos(o.px) * o.ax * 0.2;
      const rawY = o.sy + Math.sin(o.fy * time + o.py) * o.ay - Math.sin(o.py) * o.ay * 0.2;
      return clampToBoundary(rawX, rawY, isCircle, 0.48);
    });

    const bound = boundaryPoly(isCircle, isCircle ? 40 : 4);
    const { cells, edges, circles } = computeDual(sites, bound);

    // Layer 0: Subtle circumcircles (selected well-centered circles inside bounds).
    let drawnCircles = 0;
    if (showCircles) {
      const candidates = circles
        .filter((c) => insideBoundary(c.cx, c.cy, isCircle, 0.15) && c.r < SIDE * 0.34)
        .sort((a, b) => a.r - b.r)
        .slice(0, circleLimit);
      for (const c of candidates) {
        out.push({
          g: 0,
          dot: true,
          solid: false,
          rad: c.r,
          opacity: 0.16,
          weight: 0.6,
          dash: '1.2 2.2',
          p: [[c.cx, c.cy]],
        });
        drawnCircles++;
      }
    }

    // Layer 1: Clipped Voronoi cells.
    const sideCounts = {};
    for (let i = 0; i < cells.length; i++) {
      const poly = cells[i];
      if (poly.length < 3) continue;
      sideCounts[poly.length] = (sideCounts[poly.length] || 0) + 1;
      const closed = [...poly, poly[0]];
      out.push({
        g: 1,
        r: false,
        open: true,
        opacity: 0.78,
        weight: 0.95,
        p: closed,
      });
    }

    // Layer 2: Outer frame boundary.
    out.push({
      g: 2,
      r: false,
      open: true,
      opacity: 0.65,
      weight: 1.15,
      p: [...bound, bound[0]],
    });

    // Layer 3: Exact Delaunay dual edges, softly faded as dual Voronoi edge shrinks.
    for (const e of edges) {
      const fade = Math.min(1, e.len / 0.38);
      if (fade < 0.04) continue;
      out.push({
        g: 3,
        r: false,
        open: true,
        opacity: 0.18 + 0.42 * fade,
        weight: 0.75,
        dash,
        p: [sites[e.i], sites[e.j]],
      });
    }

    // Layer 4: Seed dots + delicate center halo on every third site.
    for (let i = 0; i < sites.length; i++) {
      out.push({
        g: 4,
        dot: true,
        solid: true,
        rad: 0.115,
        opacity: 0.95,
        p: [sites[i]],
      });
      if (i % 4 === 0) {
        out.push({
          g: 4,
          dot: true,
          solid: false,
          rad: 0.24,
          opacity: 0.32,
          weight: 0.65,
          p: [sites[i]],
        });
      }
    }

    const common = Number(
      Object.keys(sideCounts).reduce((a, b) => (sideCounts[b] > sideCounts[a] ? b : a), '6'),
    );

    return {
      count,
      edges: edges.length,
      circles: drawnCircles,
      isCircle,
      maxFreq,
      showCircles,
      common,
    };
  },
};
