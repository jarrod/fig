// Möbius-transformed Apollonian gasket: builds a real Descartes Circle Theorem
// complex Soddy circle packing inside the unit disc, then animates it with a
// smooth periodic elliptic, hyperbolic, or compound disc automorphism so every
// pair of kissing circles remains in exact tangency while rolling and swelling.
import { pct } from '../core/text.js';

const TAU = Math.PI * 2;
const PX = 112;

// Classic integral Descartes quadruples [outer (negative), k1, k2, k3].
const INTEGRAL = [
  [-1, 2, 2, 3],
  [-2, 3, 6, 7],
  [-3, 5, 8, 8],
  [-6, 11, 14, 15],
  [-4, 8, 9, 9],
  [-3, 4, 12, 13],
  [-5, 6, 30, 31],
  [-10, 18, 23, 27],
];

const cAdd = (p, q) => [p[0] + q[0], p[1] + q[1]];
const cMul = (p, q) => [p[0] * q[0] - p[1] * q[1], p[0] * q[1] + p[1] * q[0]];
const matMul = (A, B) => [
  cAdd(cMul(A[0], B[0]), cMul(A[1], B[2])),
  cAdd(cMul(A[0], B[1]), cMul(A[1], B[3])),
  cAdd(cMul(A[2], B[0]), cMul(A[3], B[2])),
  cAdd(cMul(A[2], B[1]), cMul(A[3], B[3])),
];

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a || 1));
  return t * t * (3 - 2 * t);
};

const cutoffFor = (detail) => Math.max(0.014, 0.062 * 0.84 ** (detail - 1));
const maxCirclesFor = (detail) => Math.round(42 + detail * 18);
const pointsFor = (r) => Math.max(12, Math.min(64, Math.ceil(Math.PI * Math.sqrt((r * PX) / 0.36))));

// Image of circle (cx, cy, r) under Möbius map z -> (a z + b) / (c z + d).
function mapCircle([a, b, c, d], cx, cy, r) {
  const ux = c[0] * cx - c[1] * cy + d[0];
  const uy = c[0] * cy + c[1] * cx + d[1];
  const vx = a[0] * cx - a[1] * cy + b[0];
  const vy = a[0] * cy + a[1] * cx + b[1];
  const g2 = c[0] * c[0] + c[1] * c[1];
  const den = ux * ux + uy * uy - g2 * r * r;
  const nx = vx * ux + vy * uy - (a[0] * c[0] + a[1] * c[1]) * r * r;
  const ny = vy * ux - vx * uy - (a[1] * c[0] - a[0] * c[1]) * r * r;
  const detx = a[0] * d[0] - a[1] * d[1] - (b[0] * c[0] - b[1] * c[1]);
  const dety = a[0] * d[1] + a[1] * d[0] - (b[0] * c[1] + b[1] * c[0]);
  return [nx / den, ny / den, (r * Math.hypot(detx, dety)) / Math.abs(den)];
}

// Elliptic disc automorphism rotating by th around internal fixed point a.
function ellipticMatrix(ax, ay, th) {
  const e = [Math.cos(th), Math.sin(th)];
  const phi = [[1, 0], [-ax, -ay], [-ax, ay], [1, 0]];
  const rot = [e, [0, 0], [0, 0], [1, 0]];
  const inv = [[1, 0], [ax, ay], [ax, -ay], [1, 0]];
  return matMul(inv, matMul(rot, phi));
}

// Hyperbolic translation inside the unit disc: z -> (z + b) / (1 + conj(b) z).
const hyperbolicMatrix = (bx, by) => [[1, 0], [bx, by], [bx, -by], [1, 0]];

// Build the exact Möbius matrix for a given mode and loop angle `time`.
function flowMatrix(p, time) {
  if (p.mode === 'hyperbolic') {
    const s = p.amp * Math.sin(time);
    return hyperbolicMatrix(s * Math.cos(p.axisAngle), s * Math.sin(p.axisAngle));
  }
  const E = ellipticMatrix(p.ax, p.ay, p.turns * time);
  if (p.mode === 'elliptic') return E;
  const s = p.pulse * Math.sin(time);
  return matMul(hyperbolicMatrix(s * Math.cos(p.axisAngle), s * Math.sin(p.axisAngle)), E);
}

// Four initial mutually tangent circles [k, x, y] using Descartes' complex theorem.
function startCircles(k1, k2, spin) {
  const r1 = 1 / k1;
  const r2 = 1 / k2;
  const d1 = 1 - r1;
  const d2 = 1 - r2;
  const cos = (d1 * d1 + d2 * d2 - (r1 + r2) ** 2) / (2 * d1 * d2 || 1);
  const ang = Math.acos(Math.max(-1, Math.min(1, cos)));
  const c0 = [-1, 0, 0];
  const c1 = [k1, d1 * Math.cos(spin), d1 * Math.sin(spin)];
  const c2 = [k2, d2 * Math.cos(spin + ang), d2 * Math.sin(spin + ang)];

  const k3 = -1 + k1 + k2 + 2 * Math.sqrt(Math.max(0, -k1 - k2 + k1 * k2));
  const zx = k1 * k2 * (c1[1] * c2[1] - c1[2] * c2[2]);
  const zy = k1 * k2 * (c1[1] * c2[2] + c1[2] * c2[1]);
  const m = Math.hypot(zx, zy);
  const sx = Math.sqrt((m + zx) / 2);
  const sy = (Math.sign(zy) || 1) * Math.sqrt(Math.max(0, (m - zx) / 2));
  const bx = k1 * c1[1] + k2 * c2[1];
  const by = k1 * c1[2] + k2 * c2[2];

  let best = null;
  for (const s of [1, -1]) {
    const x = (bx + 2 * s * sx) / k3;
    const y = (by + 2 * s * sy) / k3;
    const r3 = 1 / k3;
    const err =
      Math.abs(Math.hypot(x, y) - (1 - r3)) +
      Math.abs(Math.hypot(x - c1[1], y - c1[2]) - (r1 + r3)) +
      Math.abs(Math.hypot(x - c2[1], y - c2[2]) - (r2 + r3));
    if (!best || err < best.err) best = { err, c: [k3, x, y] };
  }
  return [c0, c1, c2, best.c];
}

// Fill curved triangular gaps largest-first (by max animated radius) so the
// packing stays balanced and hole-free even under a capped circle budget.
function fillPriority(start, maxRFor, cut, limit) {
  const circles = start.map((c, i) => ({
    k: c[0],
    x: c[1],
    y: c[2],
    r: Math.abs(1 / c[0]),
    gen: i === 0 ? 0 : 1,
    big: i === 0 ? 1 : maxRFor(c[1], c[2], Math.abs(1 / c[0])),
  }));

  const [A, B, C, D] = start;
  const makeCand = (a, b, c, d, gen) => {
    const k = 2 * (a[0] + b[0] + c[0]) - d[0];
    if (k <= 0) return null;
    const x = (2 * (a[0] * a[1] + b[0] * b[1] + c[0] * c[1]) - d[0] * d[1]) / k;
    const y = (2 * (a[0] * a[2] + b[0] * b[2] + c[0] * c[2]) - d[0] * d[2]) / k;
    const r = 1 / k;
    if (!Number.isFinite(x) || !Number.isFinite(y) || r < 1e-4) return null;
    const big = maxRFor(x, y, r);
    if (big < cut) return null;
    return { a, b, c, d, e: [k, x, y], r, gen, big };
  };

  // Simple binary max-heap on `big` so candidate selection is O(log N).
  const heap = [];
  const push = (item) => {
    if (!item) return;
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p].big >= heap[i].big) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l].big > heap[m].big) m = l;
        if (r < heap.length && heap[r].big > heap[m].big) m = r;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m], heap[i]];
        i = m;
      }
    }
    return top;
  };

  push(makeCand(A, B, C, D, 2));
  push(makeCand(A, B, D, C, 2));
  push(makeCand(A, C, D, B, 2));
  push(makeCand(B, C, D, A, 2));

  while (heap.length && circles.length < limit) {
    const node = pop();
    const { a, b, c, e, r, gen, big } = node;
    circles.push({ k: e[0], x: e[1], y: e[2], r, gen, big });
    push(makeCand(a, b, e, c, gen + 1));
    push(makeCand(a, c, e, b, gen + 1));
    push(makeCand(b, c, e, a, gen + 1));
  }
  return circles;
}

const ring = (cx, cy, r, n, g, extra) => {
  const p = new Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const a = ((i % n) / n) * TAU;
    p[i] = [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  }
  return { g, r: false, open: true, p, ...extra };
};

const cache = new Map();

export default {
  id: 'apollonianflow',
  kind: 'line',
  loopSeconds: 28,
  exportFrames: 24,

  name: ({ mode }) =>
    mode === 'hyperbolic'
      ? 'Hyperbolic Apollonian flow'
      : mode === 'compound'
        ? 'Loxodromic Apollonian flow'
        : 'Elliptic Apollonian flow',

  describe(f) {
    const family = f.curv
      ? `integral Soddy triple (${f.curv.join(', ').replace(/-/g, '−')})`
      : `inner curvatures ${f.k1.toFixed(2)}, ${f.k2.toFixed(2)} and ${f.k3.toFixed(2)}`;
    const motion =
      f.mode === 'hyperbolic'
        ? `a hyperbolic surge (${pct(f.amp)}% shift along ${f.axisDeg}°)`
        : f.mode === 'compound'
          ? `an elliptic turn about ${pct(f.pull)}% radius with a ${pct(f.pulse)}% hyperbolic pulse`
          : `an elliptic rotation about a focus ${pct(f.pull)}% from the centre`;
    const accents = f.centerCount
      ? `, marking ${f.centerCount} primary centres`
      : f.haloCount
        ? `, echoing ${f.haloCount} inner rings`
        : '';
    return `A Descartes packing from ${family} places ${f.shown} kissing circles across ${f.deepest} generations under ${motion}, swelling circles up to ${f.swell.toFixed(1)}×${accents}.`;
  },

  draw(out, R, detail, time = 0, seed = 0) {
    // Draw every random parameter unconditionally so cache hit and miss consume identically.
    const modePick = R();
    const mode = modePick < 0.45 ? 'elliptic' : modePick < 0.78 ? 'compound' : 'hyperbolic';
    const integral = R() < 0.55;
    const which = INTEGRAL[Math.floor(R() * INTEGRAL.length)];
    const u1 = R();
    const u2 = R();
    const spin = R() * TAU;
    const pull = 0.16 + R() * 0.16;
    const pullAngle = R() * TAU;
    const amp = 0.18 + R() * 0.16;
    const pulse = 0.08 + R() * 0.1;
    const axisAngle = R() * TAU;
    const turns = R() < 0.5 ? 1 : -1;
    const showCenters = R() < 0.62;
    const showHalos = !showCenters && R() < 0.75;

    let k1;
    let k2;
    if (integral) {
      k1 = which[1] / -which[0];
      k2 = which[2] / -which[0];
    } else {
      const r1 = 0.29 + u1 * 0.39;
      const r2 = 0.14 + u2 * Math.max(0.06, Math.min(r1, 1 - r1) - 0.14);
      k1 = 1 / r1;
      k2 = 1 / r2;
    }

    const params = {
      mode,
      ax: pull * Math.cos(pullAngle),
      ay: pull * Math.sin(pullAngle),
      amp,
      pulse,
      axisAngle,
      turns,
    };

    const cut = cutoffFor(detail);
    const limit = maxCirclesFor(detail);
    const key = `${seed}|${detail}`;
    let entry = cache.get(key);
    if (!entry) {
      const mats = Array.from({ length: 12 }, (_, i) => flowMatrix(params, (i / 12) * TAU));
      const maxRFor = (x, y, r) => {
        let best = r;
        for (let i = 0; i < mats.length; i++) {
          const m = mapCircle(mats[i], x, y, r);
          if (m[2] > best) best = m[2];
        }
        return best;
      };
      const start = startCircles(k1, k2, spin);
      const raw = fillPriority(start, maxRFor, cut, limit);
      const inner = raw.slice(1).map((c) => ({
        ...c,
        n: pointsFor(c.big),
      }));

      // Choose fixed indices for optional center dots / inner dashed halos.
      const bySize = inner
        .map((c, idx) => ({ idx, r: c.r }))
        .sort((a, b) => b.r - a.r);
      const centerSet = new Set();
      const haloSet = new Set();
      if (showCenters) {
        const cap = Math.min(inner.length, Math.max(4, Math.round(inner.length * 0.14)));
        for (let i = 0; i < cap; i++) if (bySize[i].r >= cut * 2.1) centerSet.add(bySize[i].idx);
      } else if (showHalos) {
        for (let i = 0; i < Math.min(3, bySize.length); i++) if (bySize[i].r >= 0.14) haloSet.add(bySize[i].idx);
      }

      let deepest = 0;
      let maxSwell = 1;
      for (const c of inner) {
        if (c.gen > deepest) deepest = c.gen;
        const ratio = c.big / Math.max(1e-4, c.r);
        if (ratio > maxSwell) maxSwell = ratio;
      }

      entry = {
        inner,
        k3: raw[3]?.k ?? 0,
        deepest,
        centerSet,
        haloSet,
        maxSwell,
      };
      if (cache.size > 40) cache.delete(cache.keys().next().value);
      cache.set(key, entry);
    }

    const M = flowMatrix(params, time);

    // Faint outer unit circle rim.
    out.push(ring(0, 0, 1, 96, 0, { opacity: 0.38, weight: 0.9 }));

    for (let i = 0; i < entry.inner.length; i++) {
      const c = entry.inner[i];
      const [x, y, r] = mapCircle(M, c.x, c.y, c.r);
      const fade = smooth(cut * 0.42, cut * 1.15, r);
      const sizeU = smooth(cut, 0.42, r);
      const genFade = Math.max(0.45, 1 - (c.gen - 1) * 0.085);
      const opacity = Math.max(0.06, Math.min(0.95, (0.28 + 0.64 * sizeU) * genFade * (0.2 + 0.8 * fade)));
      const weight = 0.42 + 0.68 * sizeU;
      const drawR = Math.max(0.002, r * (0.15 + 0.85 * fade));
      const g = Math.min(9, c.gen);

      out.push(ring(x, y, drawR, c.n, g, { opacity, weight }));

      if (entry.haloSet.has(i)) {
        out.push(ring(x, y, drawR * 0.74, Math.max(18, Math.round(c.n * 0.8)), g, {
          opacity: opacity * 0.34,
          weight: 0.55,
          dash: '2 3',
        }));
      }
      if (entry.centerSet.has(i)) {
        out.push({
          g: g + 1,
          dot: true,
          solid: true,
          rad: Math.max(0.009, Math.min(0.036, drawR * 0.14)),
          opacity: Math.max(0.18, opacity * 0.85),
          p: [[x, y]],
        });
      }
    }

    const effPull = mode === 'hyperbolic' ? amp : mode === 'compound' ? Math.min(0.48, pull + pulse) : pull;
    return {
      mode,
      curv: integral ? which : null,
      k1,
      k2,
      k3: entry.k3,
      shown: entry.inner.length + 1,
      deepest: entry.deepest,
      pull,
      amp,
      pulse,
      axisDeg: Math.round((((axisAngle * 180) / Math.PI) % 180 + 180) % 180),
      centerCount: entry.centerSet.size,
      haloCount: entry.haloSet.size,
      swell: Math.max(entry.maxSwell, ((1 + effPull) / (1 - effPull)) ** 1.3),
    };
  },
};
