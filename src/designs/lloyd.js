// Lloyd relaxation: a clustered seeded scatter of points relaxes iteratively
// toward the area-weighted centroids of its exact Voronoi cells. All relaxation
// steps are precomputed and cached per seed via rng(seed ^ ...), then smoothly
// interpolated forward to a near-hexagonal honeycomb and back over the loop.
import { area, clipHalf, rng } from '../core/geometry.js';
import { plural } from '../core/text.js';

const SIDE = 12;
const HALF = SIDE / 2;
const TAU = Math.PI * 2;
const lloydCache = new Map();

function makeBound(shape) {
  if (shape === 'square') {
    return [
      [0, 0],
      [SIDE, 0],
      [SIDE, SIDE],
      [0, SIDE],
    ];
  }
  const n = shape === 'hexagon' ? 6 : 36;
  const r = HALF - 0.1;
  const offset = shape === 'hexagon' ? Math.PI / 6 : 0;
  return Array.from({ length: n }, (_, i) => {
    const a = offset + (i / n) * TAU;
    return [HALF + Math.cos(a) * r, HALF + Math.sin(a) * r];
  });
}

function polyCentroid(poly) {
  let a = 0;
  let cx = 0;
  let cy = 0;
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = poly[i];
    const [x1, y1] = poly[(i + 1) % n];
    const c = x0 * y1 - x1 * y0;
    a += c;
    cx += (x0 + x1) * c;
    cy += (y0 + y1) * c;
  }
  if (Math.abs(a) < 1e-8) {
    return [
      poly.reduce((s, p) => s + p[0], 0) / n,
      poly.reduce((s, p) => s + p[1], 0) / n,
    ];
  }
  return [cx / (3 * a), cy / (3 * a)];
}

function computeVoronoi(sites, bound) {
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
  return cells;
}

function areaSpread(cells) {
  const areas = cells.filter((p) => p.length >= 3).map((p) => Math.abs(area(p)));
  if (!areas.length) return 0;
  const mean = areas.reduce((s, v) => s + v, 0) / areas.length;
  if (mean <= 1e-6) return 0;
  const variance = areas.reduce((s, v) => s + (v - mean) ** 2, 0) / areas.length;
  return Math.sqrt(variance) / mean;
}

function insideShape(x, y, shape) {
  if (shape === 'square') {
    return x > 0.35 && x < SIDE - 0.35 && y > 0.35 && y < SIDE - 0.35;
  }
  const r = shape === 'hexagon' ? HALF - 1.05 : HALF - 0.45;
  return Math.hypot(x - HALF, y - HALF) < r;
}

function buildRelaxation(seed, detail) {
  const key = `${seed}:${detail}`;
  if (lloydCache.has(key)) return lloydCache.get(key);

  const R = rng(seed ^ 0x517cc1b7);
  const shapeRoll = R();
  const shape = shapeRoll < 0.42 ? 'square' : shapeRoll < 0.74 ? 'circle' : 'hexagon';
  const count = 18 + Math.round(detail * 3.1) + Math.floor(R() * 6);
  const iters = 12 + Math.floor(R() * 7);
  const clusterCount = 2 + Math.floor(R() * 3);
  const bound = makeBound(shape);

  // Seeded clusters so initial scatter shows dramatic relaxation drift.
  const centers = [];
  for (let c = 0; c < clusterCount; c++) {
    const a = (c / clusterCount) * TAU + R() * 1.1;
    const rad = 1.6 + R() * 2.2;
    centers.push([HALF + Math.cos(a) * rad, HALF + Math.sin(a) * rad]);
  }

  let current = [];
  let attempts = 0;
  while (current.length < count && attempts < count * 40) {
    attempts++;
    let x;
    let y;
    if (R() < 0.62) {
      const c = centers[Math.floor(R() * centers.length)];
      const a = R() * TAU;
      const d = (R() + R()) * 1.45;
      x = c[0] + Math.cos(a) * d;
      y = c[1] + Math.sin(a) * d;
    } else {
      x = 0.5 + R() * (SIDE - 1);
      y = 0.5 + R() * (SIDE - 1);
    }
    if (!insideShape(x, y, shape)) continue;
    // Enforce minimal spacing so initial sites remain distinct.
    let tooClose = false;
    for (const p of current) {
      if (Math.hypot(x - p[0], y - p[1]) < 0.24) {
        tooClose = true;
        break;
      }
    }
    if (!tooClose) current.push([x, y]);
  }
  while (current.length < count) {
    const a = R() * TAU;
    const d = Math.sqrt(R()) * (HALF - 1.2);
    current.push([HALF + Math.cos(a) * d, HALF + Math.sin(a) * d]);
  }

  const steps = [current];
  let startSpread = 0;
  let endSpread = 0;
  let hexCount = 0;

  for (let k = 0; k < iters; k++) {
    const cells = computeVoronoi(current, bound);
    if (k === 0) startSpread = areaSpread(cells);
    const next = cells.map((poly, i) => (poly.length >= 3 ? polyCentroid(poly) : current[i]));
    steps.push(next);
    current = next;
    if (k === iters - 1) {
      const finalCells = computeVoronoi(current, bound);
      endSpread = areaSpread(finalCells);
      hexCount = finalCells.filter((p) => p.length === 6).length;
    }
  }

  // Average displacement from start to final centroidal Voronoi lattice.
  const first = steps[0];
  const last = steps[steps.length - 1];
  const totalDrift = first.reduce((s, p, i) => s + Math.hypot(last[i][0] - p[0], last[i][1] - p[1]), 0);
  const avgDrift = totalDrift / Math.max(1, count);

  // Sample trails to fixed length so trails are lean and smooth.
  const trailSamples = 7;
  const trails = Array.from({ length: count }, (_, i) =>
    Array.from({ length: trailSamples }, (_, s) => {
      const idx = Math.min(iters, Math.round((s / (trailSamples - 1)) * iters));
      return steps[idx][i];
    }),
  );

  const result = {
    shape,
    bound,
    count,
    iters,
    steps,
    trails,
    clusterCount,
    startSpread,
    endSpread,
    hexCount,
    avgDrift,
  };
  if (lloydCache.size > 32) lloydCache.clear();
  lloydCache.set(key, result);
  return result;
}

function sampleSites(steps, u) {
  const maxIdx = steps.length - 1;
  const f = Math.max(0, Math.min(1, u)) * maxIdx;
  const i0 = Math.floor(f);
  const i1 = Math.min(maxIdx, i0 + 1);
  const t = f - i0;
  const a = steps[i0];
  const b = steps[i1];
  const out = new Array(a.length);
  for (let i = 0; i < a.length; i++) {
    out[i] = [a[i][0] + (b[i][0] - a[i][0]) * t, a[i][1] + (b[i][1] - a[i][1]) * t];
  }
  return out;
}

export default {
  id: 'lloyd',
  kind: 'particle',
  loopSeconds: 20,
  resorts: true,
  swapFrames: 20,

  name: ({ shape }) => `Lloyd relaxation (${shape})`,

  describe({ count, shape, iters, startSpread, endSpread, hexCount, avgDrift }) {
    const reduction = startSpread > 0 ? Math.round((1 - endSpread / startSpread) * 100) : 0;
    return `${plural(count, 'point')} relaxing inside a ${shape} across ${iters} Lloyd Voronoi iterations (${reduction}% lower area spread, ${hexCount} final hexagons, mean drift ${avgDrift.toFixed(2)} units).`;
  },

  draw(out, R, detail, time = 0, seed = 0) {
    // Fixed R consumption keeps determinism invariant across cache hits.
    const showTrails = R() < 0.9;
    const dotBase = 0.095 + R() * 0.03;
    const data = buildRelaxation(seed, detail);
    const { bound, steps, trails, shape, count, iters, startSpread, endSpread, hexCount, avgDrift } = data;

    // Smooth ease forward to near-hexagonal honeycomb and back over the loop.
    const u = 0.5 - 0.5 * Math.cos(time);
    const sites = sampleSites(steps, u);
    const cells = computeVoronoi(sites, bound);

    // Layer 0: Faint Voronoi cell outlines.
    for (let i = 0; i < cells.length; i++) {
      const poly = cells[i];
      if (poly.length < 3) continue;
      out.push({
        g: 0,
        r: false,
        open: true,
        opacity: 0.24 + 0.28 * u,
        weight: 0.65,
        p: [...poly, poly[0]],
      });
    }

    // Layer 1: Outer domain border.
    out.push({
      g: 1,
      r: false,
      open: true,
      opacity: 0.55,
      weight: 1.0,
      p: [...bound, bound[0]],
    });

    // Layer 2: Centroid relaxation trails.
    if (showTrails) {
      for (let i = 0; i < trails.length; i++) {
        out.push({
          g: 2,
          r: false,
          open: true,
          opacity: 0.22,
          weight: 0.6,
          p: trails[i],
        });
      }
    }

    // Layer 3: Anchor ring showing initial scattered positions + current dots.
    for (let i = 0; i < sites.length; i++) {
      const poly = cells[i];
      const isHex = poly.length === 6;
      out.push({
        g: 3,
        dot: true,
        solid: true,
        rad: dotBase * (isHex ? 1.18 : 0.96),
        opacity: 0.72 + 0.24 * u,
        p: [sites[i]],
      });
      if (isHex && u > 0.25) {
        out.push({
          g: 3,
          dot: true,
          solid: false,
          rad: dotBase * 2.25,
          opacity: 0.14 + 0.2 * u,
          weight: 0.6,
          p: [sites[i]],
        });
      }
    }

    return { shape, count, iters, startSpread, endSpread, hexCount, avgDrift };
  },
};
