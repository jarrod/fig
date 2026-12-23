// Riemann zeta spiral / Dirichlet partial-sum chain on the critical line
// ζ(1/2 + i·t). Computes ζ accurately via the Dirichlet eta function
// η(s) = Σ (-1)^(n-1) n^(-s) with Borwein binomial acceleration (N = 48),
// accurate to < 1e-6 across all first 10 non-trivial zeros (t = 14.13..49.77).
// A glowing partial-sum phasor chain extends from the origin to the moving
// pen dot as t sweeps smoothly back and forth across real zero crossings.
import { plural } from '../core/text.js';

const TAU = Math.PI * 2;
const LN2 = Math.log(2);
const SQRT2 = Math.SQRT2;
const BORWEIN_N = 48;

// First 10 imaginary parts of non-trivial zeros on Re(s) = 1/2.
const ZEROS = [
  14.134725, 21.02204, 25.010858, 30.424876, 32.935062,
  37.586178, 40.918719, 43.327073, 48.005151, 49.773832,
];

// Curated windows [tStart, tEnd] displaying rich spiral lobes around real zeros.
const WINDOWS = [
  [12.2, 22.4],
  [18.8, 26.8],
  [22.6, 31.8],
  [28.2, 34.8],
  [30.8, 39.2],
  [35.2, 42.4],
  [38.8, 45.2],
  [41.4, 49.2],
  [45.6, 51.2],
  [12.5, 26.2],
];

// Precompute Borwein Algorithm 1 weights once at module load.
function borweinWeights(N) {
  const d = new Float64Array(N + 1);
  let term = 1;
  let sum = N;
  d[0] = sum;
  for (let j = 1; j <= N; j++) {
    term *= ((N + j - 1) * (N - j + 1) * 4) / ((2 * j - 1) * (2 * j));
    sum += N * term;
    d[j] = sum;
  }
  const dN = d[N];
  const w = new Float64Array(N);
  for (let k = 0; k < N; k++) w[k] = ((k & 1) === 0 ? 1 : -1) * ((dN - d[k]) / dN);
  return w;
}

const WEIGHTS = borweinWeights(BORWEIN_N);
const LOG_N = Float64Array.from({ length: BORWEIN_N }, (_, k) => Math.log(k + 1));
const AMP_N = Float64Array.from({ length: BORWEIN_N }, (_, k) => WEIGHTS[k] / Math.sqrt(k + 1));

// Accurate ζ(1/2 + it) value.
function zetaAt(t) {
  let er = 0;
  let ei = 0;
  for (let k = 0; k < BORWEIN_N; k++) {
    const amp = AMP_N[k];
    const ang = -t * LOG_N[k];
    er += amp * Math.cos(ang);
    ei += amp * Math.sin(ang);
  }
  const a2 = -t * LN2;
  const dr = 1 - SQRT2 * Math.cos(a2);
  const di = -SQRT2 * Math.sin(a2);
  const denom = dr * dr + di * di;
  return [(er * dr + ei * di) / denom, (ei * dr - er * di) / denom];
}

// Partial-sum phasor chain P_0 = (0,0) -> ... -> P_N = ζ(1/2 + it).
function zetaChain(t) {
  const a2 = -t * LN2;
  const dr = 1 - SQRT2 * Math.cos(a2);
  const di = -SQRT2 * Math.sin(a2);
  const denom = dr * dr + di * di;
  const pts = [[0, 0]];
  let er = 0;
  let ei = 0;
  for (let k = 0; k < BORWEIN_N; k++) {
    const amp = AMP_N[k];
    const ang = -t * LOG_N[k];
    er += amp * Math.cos(ang);
    ei += amp * Math.sin(ang);
    pts.push([(er * dr + ei * di) / denom, (ei * dr - er * di) / denom]);
  }
  return pts;
}

// Small bounded cache for static curve polylines & zero crossing tangents.
const curveCache = new Map();

function getCurve(t0, t1, samples) {
  const key = `${t0.toFixed(3)}|${t1.toFixed(3)}|${samples}`;
  let entry = curveCache.get(key);
  if (entry) return entry;

  const pts = [];
  let maxAbs = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i <= samples; i++) {
    const t = t0 + (i / samples) * (t1 - t0);
    const q = zetaAt(t);
    pts.push(q);
    maxAbs = Math.max(maxAbs, Math.hypot(q[0], q[1]));
    minX = Math.min(minX, q[0]);
    maxX = Math.max(maxX, q[0]);
    minY = Math.min(minY, q[1]);
    maxY = Math.max(maxY, q[1]);
  }

  const zerosInView = [];
  for (const z of ZEROS) {
    if (z >= t0 && z <= t1) {
      const p1 = zetaAt(z - 0.015);
      const p2 = zetaAt(z + 0.015);
      zerosInView.push({ t: z, angle: Math.atan2(p2[1] - p1[1], p2[0] - p1[0]) });
    }
  }

  entry = { pts, maxAbs, minX, maxX, minY, maxY, zerosInView };
  if (curveCache.size > 40) curveCache.clear();
  curveCache.set(key, entry);
  return entry;
}

export default {
  id: 'zetaspiral',
  kind: 'line',
  loopSeconds: 26,

  name: ({ zeroCount, tCenter }) =>
    `Zeta spiral (t ≈ ${tCenter.toFixed(1)}, ${plural(zeroCount, 'zero')})`,

  describe({ tStart, tEnd, zeroCount, zeroList, chainTerms, sweepSpan, maxMod, unitRing, trail }) {
    const zText = zeroList.map((z) => z.toFixed(2)).join(', ');
    const extras = [];
    if (unitRing) extras.push('a unit modulus circle');
    if (trail) extras.push('a highlighted sweep trail');
    const extraText = extras.length ? `, framed by ${extras.join(' and ')}` : '';
    return `Critical-line curve ζ(½ + it) over t ∈ [${tStart.toFixed(1)}, ${tEnd.toFixed(1)}] (peak |ζ| = ${maxMod.toFixed(2)}), piercing the origin at ${plural(zeroCount, 'non-trivial zero')} (${zText}). A ${chainTerms}-term Borwein-accelerated Dirichlet phasor chain glides across a ${sweepSpan.toFixed(1)}-unit window${extraText}.`;
  },

  draw(out, R, detail, time = 0) {
    const win = WINDOWS[Math.floor(R() * WINDOWS.length)];
    const jitterLo = (R() - 0.5) * 0.9;
    const jitterHi = (R() - 0.5) * 0.9;
    const tStart = Math.max(11.6, win[0] + jitterLo);
    const tEnd = Math.min(51.8, win[1] + jitterHi);

    const samples = Math.min(420, 180 + detail * 24);
    const curve = getCurve(tStart, tEnd, samples);
    const { pts, maxAbs, minX, maxX, minY, maxY, zerosInView } = curve;

    // Pick a smooth focused sweep sub-window centered near a zero in view so
    // motion stays silky and glides directly through real zero crossing(s).
    const focusZero =
      zerosInView.length > 0
        ? zerosInView[Math.floor(R() * zerosInView.length)].t
        : (tStart + tEnd) * 0.5;
    const halfSpan = 1.65 + R() * 0.85; // total sweep span 3.3..5.0
    const sLo = Math.max(tStart + 0.15, focusZero - halfSpan);
    const sHi = Math.min(tEnd - 0.15, focusZero + halfSpan);
    const sweepMid = (sLo + sHi) * 0.5;
    const sweepHalf = (sHi - sLo) * 0.5;

    const dir = R() < 0.5 ? 1 : -1;
    const showUnitRing = R() < 0.72;
    const showTrail = R() < 0.82;
    const showResultant = R() < 0.58;
    const showTicks = R() < 0.85;
    const jointDots = Math.min(16, 8 + Math.floor(detail * 0.8));

    // Strictly 2π-periodic smooth ease-in-out sweep across [sLo, sHi].
    const tNow = sweepMid - sweepHalf * Math.cos(dir * time);

    // Group 0: Complex-plane origin crosshair, ticks, and optional unit circle.
    const pad = 0.35;
    const x0 = Math.min(-1.1, minX - pad);
    const x1 = Math.max(1.1, maxX + pad);
    const y0 = Math.min(-1.1, minY - pad);
    const y1 = Math.max(1.1, maxY + pad);
    out.push({
      g: 0,
      r: false,
      open: true,
      opacity: 0.28,
      weight: 0.65,
      dash: '2.5 3',
      p: [
        [x0, 0],
        [x1, 0],
      ],
    });
    out.push({
      g: 0,
      r: false,
      open: true,
      opacity: 0.28,
      weight: 0.65,
      dash: '2.5 3',
      p: [
        [0, y0],
        [0, y1],
      ],
    });

    if (showTicks) {
      const tickLen = 0.09;
      for (let i = Math.ceil(x0); i <= Math.floor(x1); i++) {
        if (i === 0) continue;
        out.push({
          g: 0,
          r: false,
          open: true,
          opacity: 0.3,
          weight: 0.6,
          p: [
            [i, -tickLen],
            [i, tickLen],
          ],
        });
      }
      for (let j = Math.ceil(y0); j <= Math.floor(y1); j++) {
        if (j === 0) continue;
        out.push({
          g: 0,
          r: false,
          open: true,
          opacity: 0.3,
          weight: 0.6,
          p: [
            [-tickLen, j],
            [tickLen, j],
          ],
        });
      }
    }

    if (showUnitRing) {
      const ring = [];
      const segs = 48;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * TAU;
        ring.push([Math.cos(a), Math.sin(a)]);
      }
      out.push({ g: 0, r: false, open: true, opacity: 0.16, weight: 0.58, dash: '2 3', p: ring });
    }

    // Group 1: Full static critical-line curve ζ(1/2 + it).
    out.push({ g: 1, r: false, open: true, opacity: 0.72, weight: 0.92, p: pts });

    // Optional highlighted sweep segment immediately around tNow.
    if (showTrail) {
      const trailHalf = 0.42;
      const trPts = [];
      const trSegs = 24;
      for (let i = 0; i <= trSegs; i++) {
        const tt = Math.max(tStart, Math.min(tEnd, tNow - trailHalf + (i / trSegs) * (trailHalf * 2)));
        trPts.push(zetaAt(tt));
      }
      out.push({ g: 2, r: false, open: true, opacity: 0.95, weight: 1.35, p: trPts });
    }

    // Zero-crossing ring markers & tangent direction ticks around the origin.
    const zCount = Math.max(1, zerosInView.length);
    for (let i = 0; i < Math.min(4, zCount); i++) {
      out.push({
        g: 2,
        dot: true,
        rad: 0.14 + i * 0.08,
        opacity: Math.max(0.24, 0.65 - i * 0.14),
        weight: i === 0 ? 0.9 : 0.62,
        p: [[0, 0]],
      });
    }
    for (const z of zerosInView) {
      const rIn = 0.14 + Math.min(3, zCount - 1) * 0.08;
      const rOut = rIn + 0.18;
      const ca = Math.cos(z.angle);
      const sa = Math.sin(z.angle);
      out.push({
        g: 2,
        r: false,
        open: true,
        opacity: 0.55,
        weight: 0.75,
        p: [
          [-ca * rOut, -sa * rOut],
          [-ca * rIn, -sa * rIn],
        ],
      });
      out.push({
        g: 2,
        r: false,
        open: true,
        opacity: 0.55,
        weight: 0.75,
        p: [
          [ca * rIn, sa * rIn],
          [ca * rOut, sa * rOut],
        ],
      });
    }

    // Group 3: Glowing Borwein-accelerated Dirichlet partial-sum phasor chain.
    const chain = zetaChain(tNow);
    const tip = chain[chain.length - 1];

    if (showResultant) {
      out.push({
        g: 3,
        r: false,
        open: true,
        opacity: 0.32,
        weight: 0.7,
        dash: '1.5 2',
        p: [[0, 0], tip],
      });
    }

    // Layered chain segments: bold early terms, medium mid terms, fine tail.
    const s1 = Math.min(10, chain.length - 1);
    const s2 = Math.min(22, chain.length - 1);
    out.push({ g: 3, r: false, open: true, opacity: 0.9, weight: 1.15, p: chain.slice(0, s1 + 1) });
    out.push({ g: 3, r: false, open: true, opacity: 0.68, weight: 0.85, p: chain.slice(s1, s2 + 1) });
    out.push({ g: 3, r: false, open: true, opacity: 0.48, weight: 0.65, p: chain.slice(s2) });

    // Group 4: Pivot rings on early phasor joints, origin dot, and glowing pen tip.
    out.push({ g: 4, dot: true, solid: true, rad: 0.055, opacity: 0.85, p: [[0, 0]] });
    for (let k = 1; k <= Math.min(jointDots, chain.length - 2); k++) {
      out.push({
        g: 4,
        dot: true,
        rad: k <= 6 ? 0.055 : 0.038,
        opacity: Math.max(0.35, 0.85 - k * 0.03),
        weight: 0.65,
        p: [chain[k]],
      });
    }
    out.push({ g: 4, dot: true, rad: 0.16, opacity: 0.55, weight: 0.78, p: [tip] });
    out.push({ g: 4, dot: true, solid: true, rad: 0.088, opacity: 1, p: [tip] });

    return {
      tStart,
      tEnd,
      tCenter: (tStart + tEnd) * 0.5,
      zeroCount: zerosInView.length,
      zeroList: zerosInView.map((z) => z.t),
      chainTerms: BORWEIN_N,
      sweepSpan: sHi - sLo,
      maxMod: maxAbs,
      unitRing: showUnitRing,
      trail: showTrail,
    };
  },
};
