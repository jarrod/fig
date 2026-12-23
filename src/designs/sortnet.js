// Sorting network braid: Knuth-style comparator networks (odd-even
// transposition, Batcher odd-even mergesort, or bitonic sort) with horizontal
// rails, non-overlapping vertical comparator gates, braided path guides, and
// value-sized bead particles traveling smoothly left-to-right and back.
import { rng } from '../core/geometry.js';
import { plural } from '../core/text.js';

const TAU = Math.PI * 2;
const WIDTH = 12;
const HEIGHT = 8.4;
const netCache = new Map();

function oddEvenTransposition(n) {
  const comps = [];
  for (let pass = 0; pass < n; pass++) {
    for (let i = pass % 2; i + 1 < n; i += 2) {
      comps.push([i, i + 1]);
    }
  }
  return comps;
}

// Batcher's odd-even mergesort for power-of-2 sizes.
function oddEvenMergeSort(n) {
  const comps = [];
  function merge(lo, len, r) {
    const step = r * 2;
    if (step < len) {
      merge(lo, len, step);
      merge(lo + r, len, step);
      for (let i = lo + r; i + r < lo + len; i += step) {
        comps.push([i, i + r]);
      }
    } else {
      comps.push([lo, lo + r]);
    }
  }
  function sort(lo, len) {
    if (len > 1) {
      const m = len >> 1;
      sort(lo, m);
      sort(lo + m, m);
      merge(lo, len, 1);
    }
  }
  sort(0, n);
  return comps;
}

// Bitonic sorting network (all-ascending standard form) for power-of-2 sizes.
function bitonicSort(n) {
  const comps = [];
  for (let k = 2; k <= n; k <<= 1) {
    for (let j = k >> 1; j > 0; j >>= 1) {
      for (let i = 0; i < n; i++) {
        const l = j === k >> 1 ? i ^ (k - 1) : i ^ j;
        if (l > i) {
          comps.push([i, l]);
        }
      }
    }
  }
  return comps;
}

// Bose-Nelson sorting network works cleanly for any wire count n >= 2.
function boseNelson(n) {
  const comps = [];
  function merge(i, r, j, s) {
    if (r === 1 && s === 1) {
      comps.push([i, j]);
    } else if (r === 1 && s === 2) {
      comps.push([i, j + 1]);
      comps.push([i, j]);
    } else if (r === 2 && s === 1) {
      comps.push([i, j]);
      comps.push([i + 1, j]);
    } else {
      const r2 = r >> 1;
      const s2 = r & 1 ? s >> 1 : (s + 1) >> 1;
      merge(i, r2, j, s2);
      merge(i + r2, r - r2, j + s2, s - s2);
      merge(i + r2, r - r2, j, s2);
    }
  }
  function sort(i, m) {
    if (m <= 1) return;
    const h = m >> 1;
    sort(i, h);
    sort(i + h, m - h);
    merge(i, h, i + h, m - h);
  }
  sort(0, n);
  return comps;
}

// Pack comparators into vertical columns so neither wire nor vertical interval
// overlaps inside the same column (textbook Knuth layout).
function packColumns(comps) {
  const columns = [];
  const wireEnd = new Map();
  for (const [a, b] of comps) {
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const earliest = Math.max(wireEnd.get(lo) ?? -1, wireEnd.get(hi) ?? -1) + 1;
    let col = earliest;
    while (col < columns.length) {
      const clash = columns[col].some((g) => !(hi < g.lo || lo > g.hi));
      if (!clash) break;
      col++;
    }
    if (col === columns.length) columns.push([]);
    columns[col].push({ lo, hi, col });
    wireEnd.set(lo, col);
    wireEnd.set(hi, col);
  }
  return columns;
}

function buildNetwork(seed, detail) {
  const key = `${seed}:${detail}`;
  if (netCache.has(key)) return netCache.get(key);

  const R = rng(seed ^ 0x243f6a88);
  const algoRoll = R();
  let wires;
  let algo;
  let rawComps;

  if (detail <= 2) {
    wires = 6;
    algo = algoRoll < 0.5 ? 'odd-even transposition' : 'Bose-Nelson';
    rawComps = algoRoll < 0.5 ? oddEvenTransposition(wires) : boseNelson(wires);
  } else if (algoRoll < 0.34) {
    wires = detail >= 8 ? 10 : 8;
    algo = 'odd-even transposition';
    rawComps = oddEvenTransposition(wires);
  } else if (algoRoll < 0.68) {
    wires = 8;
    algo = 'Batcher odd-even merge';
    rawComps = oddEvenMergeSort(wires);
  } else {
    wires = detail >= 8 ? 10 : 8;
    algo = algoRoll < 0.85 && wires === 8 ? 'bitonic' : 'Bose-Nelson';
    rawComps = algo === 'bitonic' ? bitonicSort(wires) : boseNelson(wires);
  }

  const columns = packColumns(rawComps);
  const numCols = columns.length;
  const xLeft = 0.7;
  const xRight = WIDTH - 0.7;
  const gateLeft = 1.65;
  const gateRight = WIDTH - 1.65;
  const colStep = numCols > 1 ? (gateRight - gateLeft) / (numCols - 1) : 0;
  const yPad = 0.8;
  const wireY = (w) => yPad + (w / Math.max(1, wires - 1)) * (HEIGHT - yPad * 2);

  // Build gates list with x coordinate.
  const gates = [];
  columns.forEach((col, cIdx) => {
    const x = gateLeft + cIdx * colStep;
    for (const g of col) {
      gates.push({ lo: g.lo, hi: g.hi, col: cIdx, x, y0: wireY(g.lo), y1: wireY(g.hi), swaps: false });
    }
  });

  // Shuffle initial values 0..wires-1 (ensuring visibly unsorted).
  const initialOrder = Array.from({ length: wires }, (_, i) => i);
  for (let i = wires - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [initialOrder[i], initialOrder[j]] = [initialOrder[j], initialOrder[i]];
  }
  if (initialOrder.every((v, i) => v === i)) {
    [initialOrder[0], initialOrder[wires - 1]] = [initialOrder[wires - 1], initialOrder[0]];
  }

  // Simulate each bead's journey left to right, recording events per wire.
  // track[w] holds the bead index currently riding rail w.
  const track = Array.from({ length: wires }, (_, i) => i);
  const beadVals = initialOrder.slice();
  const swapEvents = Array.from({ length: wires }, () => []);
  let swaps = 0;

  for (const g of gates) {
    const bLo = track[g.lo];
    const bHi = track[g.hi];
    if (beadVals[bLo] > beadVals[bHi]) {
      g.swaps = true;
      swaps++;
      swapEvents[bLo].push({ x: g.x, fromY: g.y0, toY: g.y1, dir: 1 });
      swapEvents[bHi].push({ x: g.x, fromY: g.y1, toY: g.y0, dir: -1 });
      track[g.lo] = bHi;
      track[g.hi] = bLo;
    }
  }

  const halfSwap = Math.max(0.24, Math.min(0.46, (colStep || 0.7) * 0.46));
  const startY = Array.from({ length: wires }, (_, i) => wireY(i));
  const endY = new Array(wires).fill(0);
  for (let w = 0; w < wires; w++) endY[track[w]] = wireY(w);

  // Measure inversions in the initial permutation and longest vertical swap span.
  let inversions = 0;
  for (let i = 0; i < wires; i++) {
    for (let j = i + 1; j < wires; j++) {
      if (initialOrder[i] > initialOrder[j]) inversions++;
    }
  }
  const maxSpan = gates.reduce((m, g) => (g.swaps ? Math.max(m, g.hi - g.lo) : m), 0);

  // Build braid preview polyline for each bead (sampled smoothly left to right).
  const evalBead = (bIdx, x) => {
    let y = startY[bIdx];
    let arcOff = 0;
    for (const ev of swapEvents[bIdx]) {
      if (x >= ev.x + halfSwap) {
        y = ev.toY;
      } else if (x > ev.x - halfSwap) {
        const t = (x - (ev.x - halfSwap)) / (2 * halfSwap);
        const s = 0.5 - 0.5 * Math.cos(Math.PI * t);
        y = ev.fromY + (ev.toY - ev.fromY) * s;
        // Slight counter-directional horizontal bow so crossing beads never collide.
        arcOff = ev.dir * Math.sin(Math.PI * t) * 0.14;
        break;
      } else {
        break;
      }
    }
    return [x + arcOff, y];
  };

  // Precompute arc-length warped lookup u in [0, 1] -> x in [xLeft, xRight] so
  // beads slow down smoothly through tall swaps and keep constant visual speed.
  const warpN = 180;
  const cumLen = new Float64Array(warpN + 1);
  const prevPts = Array.from({ length: wires }, (_, b) => evalBead(b, xLeft));
  for (let s = 1; s <= warpN; s++) {
    const x = xLeft + (s / warpN) * (xRight - xLeft);
    let maxStep = (xRight - xLeft) / warpN;
    for (let b = 0; b < wires; b++) {
      const q = evalBead(b, x);
      const d = Math.hypot(q[0] - prevPts[b][0], q[1] - prevPts[b][1]);
      if (d > maxStep) maxStep = d;
      prevPts[b] = q;
    }
    cumLen[s] = cumLen[s - 1] + maxStep;
  }
  const totalLen = cumLen[warpN] || 1;
  const xForProgress = (u) => {
    const target = Math.max(0, Math.min(1, u)) * totalLen;
    let lo = 0;
    let hi = warpN;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (cumLen[mid] <= target) lo = mid;
      else hi = mid;
    }
    const seg = cumLen[hi] - cumLen[lo] || 1;
    const f = lo + (target - cumLen[lo]) / seg;
    return xLeft + (f / warpN) * (xRight - xLeft);
  };

  const sampleCount = 44;
  const braids = Array.from({ length: wires }, (_, bIdx) =>
    Array.from({ length: sampleCount }, (_, s) => {
      const x = xLeft + (s / (sampleCount - 1)) * (xRight - xLeft);
      return evalBead(bIdx, x);
    }),
  );

  const res = {
    wires,
    algo,
    gates,
    columns: numCols,
    swaps,
    inversions,
    maxSpan,
    initialOrder,
    beadVals,
    swapEvents,
    startY,
    endY,
    braids,
    xLeft,
    xRight,
    halfSwap,
    wireY,
    evalBead,
    xForProgress,
  };
  if (netCache.size > 32) netCache.clear();
  netCache.set(key, res);
  return res;
}

export default {
  id: 'sortnet',
  kind: 'line',
  loopSeconds: 18,

  name: ({ algo }) => `Sorting network (${algo})`,

  describe({ wires, algo, gates, columns, swaps, inversions, maxSpan, order }) {
    const idle = gates - swaps;
    return `A ${wires}-wire ${algo} sorting network (${plural(gates, 'comparator')}, ${columns} columns) sorting [${order}] (${plural(inversions, 'inversion')}): ${plural(swaps, 'active swap')}, ${idle} pass-through, widest span ${maxSpan}.`;
  },

  draw(out, R, detail, time = 0, seed = 0) {
    // Fixed R consumption keeps determinism invariant across cache hits.
    const showBraids = R() < 0.72;
    const phase = R() * 0.35 + 0.36;
    const data = buildNetwork(seed, detail);
    const {
      wires,
      algo,
      gates,
      columns,
      swaps,
      inversions,
      maxSpan,
      initialOrder,
      beadVals,
      xLeft,
      xRight,
      wireY,
      evalBead,
      xForProgress,
      braids,
    } = data;

    // Continuous smooth sweep left -> right -> left, offset so time 0 is mid-braid.
    const s = 0.5 - 0.5 * Math.cos(time + phase * Math.PI);
    const xNow = xForProgress(s);

    // Layer 0: Subtle horizontal rails.
    for (let w = 0; w < wires; w++) {
      const y = wireY(w);
      out.push({
        g: 0,
        r: false,
        open: true,
        opacity: 0.36,
        weight: 0.8,
        p: [
          [xLeft, y],
          [xRight, y],
        ],
      });
    }

    // Layer 1: Faint braided trajectories showing how each value crosses the network.
    if (showBraids) {
      for (let b = 0; b < wires; b++) {
        out.push({
          g: 1,
          r: false,
          open: true,
          opacity: 0.12 + (beadVals[b] / Math.max(1, wires - 1)) * 0.08,
          weight: 0.55,
          p: braids[b],
        });
      }
    }

    // Layer 2: Vertical comparator gates + endpoint dots, glowing when beads cross.
    for (const g of gates) {
      const dist = Math.abs(xNow - g.x);
      const pulse = Math.max(0, 1 - dist / 0.65);
      const op = (g.swaps ? 0.58 : 0.3) + 0.42 * pulse;
      out.push({
        g: 2,
        r: false,
        open: true,
        opacity: Math.min(1, op),
        weight: g.swaps ? 1.15 : 0.85,
        p: [
          [g.x, g.y0],
          [g.x, g.y1],
        ],
      });
      const endRad = 0.085 + 0.045 * pulse;
      out.push({
        g: 2,
        dot: true,
        solid: g.swaps,
        rad: endRad,
        opacity: Math.min(1, op + 0.1),
        p: [[g.x, g.y0]],
      });
      out.push({
        g: 2,
        dot: true,
        solid: g.swaps,
        rad: endRad,
        opacity: Math.min(1, op + 0.1),
        p: [[g.x, g.y1]],
      });
    }

    // Layer 3: Traveling value-sized solid beads + short trailing echo.
    for (let b = 0; b < wires; b++) {
      const valNorm = beadVals[b] / Math.max(1, wires - 1);
      const rad = 0.105 + valNorm * 0.155;
      const [bx, by] = evalBead(b, xNow);
      out.push({
        g: 3,
        dot: true,
        solid: true,
        rad,
        opacity: 0.94,
        p: [[bx, by]],
      });
      // Outer crisp ring on the largest & smallest quartile for easy tracking.
      if (beadVals[b] === 0 || beadVals[b] === wires - 1) {
        out.push({
          g: 3,
          dot: true,
          solid: false,
          rad: rad + 0.085,
          opacity: 0.35,
          weight: 0.65,
          p: [[bx, by]],
        });
      }
    }

    return {
      wires,
      algo,
      gates: gates.length,
      columns,
      swaps,
      inversions,
      maxSpan,
      order: initialOrder.join(','),
    };
  },
};
