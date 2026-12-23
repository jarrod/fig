// Abelian sandpile ripples: runs a real deterministic Bak–Tang–Wiesenfeld
// synchronous toppling simulation on a symmetric odd-sized square grid, then
// displays isometric columns animating smoothly across the avalanche wave
// stages and breathing with each cell's toppling activity.
import { box, rng } from '../core/geometry.js';

const TAU = Math.PI * 2;
const MAX_SIM_WAVES = 220;

const smooth = (t) => t * t * (3 - 2 * t);

// Odd grid size keeps the central cell uniquely centered for 4-fold symmetry.
const gridSizeFor = (detail) => (detail <= 3 ? 7 : detail <= 6 ? 9 : detail <= 9 ? 11 : 13);

function addSym(grid, L, dx, dy, grains) {
  const c = L >> 1;
  const seen = new Set();
  const pts = [
    [c + dx, c + dy],
    [c - dx, c + dy],
    [c + dx, c - dy],
    [c - dx, c - dy],
    [c + dy, c + dx],
    [c - dy, c + dx],
    [c + dy, c - dx],
    [c - dy, c - dx],
  ];
  for (const [x, y] of pts) {
    if (x < 0 || x >= L || y < 0 || y >= L) continue;
    const key = y * L + x;
    if (seen.has(key)) continue;
    seen.add(key);
    grid[key] += grains;
  }
}

function simulateSandpile(seed, L, pattern, dropPower, bgMode) {
  const R = rng((seed ^ 0x4b1d9a23) | 0);
  const c = L >> 1;
  const grid = new Int32Array(L * L);

  // Symmetric background grain bed.
  for (let y = 0; y <= c; y++) {
    for (let x = 0; x <= y; x++) {
      let base = 0;
      if (bgMode === 'flat1') base = 1;
      else if (bgMode === 'flat2') base = 2;
      else if (bgMode === 'checker') base = (x + y) & 1;
      else if (bgMode === 'ring') base = Math.hypot(c - x, c - y) >= c * 0.72 ? 1 : 0;
      if (base) addSym(grid, L, c - x, c - y, base);
    }
  }

  // Symmetric primary seed drops.
  let initialGrains = 0;
  const totalDrop = Math.round(dropPower * L * L);
  if (pattern === 'center') {
    grid[c * L + c] += totalDrop;
  } else if (pattern === 'cross') {
    const arm = Math.max(1, Math.min(c - 1, 1 + Math.floor(R() * Math.max(1, c - 1))));
    grid[c * L + c] += Math.round(totalDrop * 0.45);
    addSym(grid, L, arm, 0, Math.round(totalDrop * 0.14));
  } else if (pattern === 'corners') {
    const off = Math.max(1, Math.min(c - 1, Math.round(c * (0.45 + 0.3 * R()))));
    addSym(grid, L, off, off, Math.round(totalDrop * 0.25));
    grid[c * L + c] += Math.round(totalDrop * 0.12);
  } else if (pattern === 'ring') {
    const rad = Math.max(1, c - 1);
    for (let d = 0; d <= rad; d++) {
      addSym(grid, L, rad, d, Math.round((totalDrop * 0.12) / (rad + 1)));
    }
    grid[c * L + c] += Math.round(totalDrop * 0.2);
  } else {
    // Diamond pyramid centered on the grid.
    const layers = Math.max(2, Math.floor(c * 0.75));
    for (let d = 0; d <= layers; d++) {
      for (let x = 0; x <= d; x++) {
        const y = d - x;
        addSym(grid, L, x, y, Math.max(1, Math.round((totalDrop * 0.08 * (layers + 1 - d)) / (layers + 1))));
      }
    }
  }

  // Subtle symmetric seeded variation so every seed carves its own ridge map.
  const extraSpots = 1 + Math.floor(R() * 2);
  for (let s = 0; s < extraSpots; s++) {
    const dx = Math.floor(R() * (c + 1));
    const dy = Math.floor(R() * (dx + 1));
    addSym(grid, L, dx, dy, 1 + Math.floor(R() * 3));
  }

  for (let i = 0; i < grid.length; i++) initialGrains += grid[i];

  // Synchronous parallel toppling: every cell >= 4 fires simultaneously.
  const waves = [];
  const topples = new Int32Array(L * L);
  let totalTopples = 0;
  let spilled = 0;
  const next = new Int32Array(L * L);

  const snapshot = (arr) => {
    const out = new Uint8Array(L * L);
    for (let i = 0; i < arr.length; i++) out[i] = Math.min(5, arr[i]);
    return out;
  };
  waves.push(snapshot(grid));

  for (let step = 0; step < MAX_SIM_WAVES; step++) {
    let any = false;
    next.set(grid);
    for (let y = 0; y < L; y++) {
      const row = y * L;
      for (let x = 0; x < L; x++) {
        const i = row + x;
        const h = grid[i];
        if (h < 4) continue;
        any = true;
        const q = h >> 2;
        next[i] -= q * 4;
        topples[i] += q;
        totalTopples += q;
        if (x > 0) next[i - 1] += q;
        else spilled += q;
        if (x < L - 1) next[i + 1] += q;
        else spilled += q;
        if (y > 0) next[i - L] += q;
        else spilled += q;
        if (y < L - 1) next[i + L] += q;
        else spilled += q;
      }
    }
    grid.set(next);
    waves.push(snapshot(grid));
    if (!any) break;
  }

  // Pick a crisp sequence ending on the fully settled equilibrium state so
  // time = 0 always presents a rich, full-bloom symmetric sandpile fractal.
  const endIdx = waves.length - 1;
  const startIdx = Math.max(0, endIdx - Math.min(16, Math.max(6, Math.floor(waves.length * 0.65))));
  const rawSeq = waves.slice(startIdx, endIdx + 1);
  if (rawSeq.length < 2) rawSeq.push(rawSeq[0]);

  // Lightly smooth intermediate avalanche frames so blocks ripple gracefully
  // without single-wave snaps, while keeping the final settled frame exact.
  const seq = rawSeq.map((cur, idx) => {
    if (idx === rawSeq.length - 1) return Float32Array.from(cur);
    const out = new Float32Array(L * L);
    const prev = rawSeq[Math.max(0, idx - 1)];
    const nxt = rawSeq[Math.min(rawSeq.length - 1, idx + 1)];
    for (let i = 0; i < out.length; i++) out[i] = 0.25 * prev[i] + 0.5 * cur[i] + 0.25 * nxt[i];
    return out;
  });

  const maxTopple = Math.max(1, ...topples);
  const act = new Float32Array(L * L);
  const dist = new Float32Array(L * L);
  for (let y = 0; y < L; y++) {
    for (let x = 0; x < L; x++) {
      const i = y * L + x;
      act[i] = topples[i] / maxTopple;
      dist[i] = Math.hypot(x - c, y - c);
    }
  }

  const final = seq[seq.length - 1];
  const counts = [0, 0, 0, 0];
  let maxFinal = 0;
  for (let i = 0; i < final.length; i++) {
    const v = Math.min(3, final[i]);
    counts[v]++;
    if (final[i] > maxFinal) maxFinal = final[i];
  }

  return {
    seq,
    act,
    dist,
    initialGrains,
    waveSteps: waves.length - 1,
    totalTopples,
    spilled,
    counts,
    maxFinal,
  };
}

const cache = new Map();

export default {
  id: 'sandpile',
  kind: 'solid',
  loopSeconds: 20,
  exportFrames: 20,

  name: ({ pattern }) =>
    pattern === 'center'
      ? 'Abelian sandpile'
      : pattern === 'diamond'
        ? 'Diamond sandpile'
        : pattern === 'corners'
          ? 'Quad sandpile ripples'
          : pattern === 'ring'
            ? 'Ring sandpile ripples'
            : 'Cross sandpile ripples',

  describe(f) {
    const bed = f.bgMode === 'empty' ? 'an empty grid' : `a ${f.bgMode} grain bed`;
    return `A ${f.L}×${f.L} Abelian sandpile drops ${f.initialGrains} grains in a ${f.pattern} seed onto ${bed}. ${f.waveSteps} synchronous waves trigger ${f.totalTopples} topplings (${f.spilled} lost off the edge), leaving ${f.tallCells} ridge cells at height 3.`;
  },

  draw(out, R, detail, time = 0, seed = 0) {
    const L = gridSizeFor(detail);
    const patPick = R();
    const pattern =
      patPick < 0.28 ? 'center' : patPick < 0.5 ? 'cross' : patPick < 0.68 ? 'corners' : patPick < 0.85 ? 'ring' : 'diamond';
    const bgPick = R();
    const bgMode = bgPick < 0.42 ? 'empty' : bgPick < 0.64 ? 'flat1' : bgPick < 0.8 ? 'checker' : bgPick < 0.92 ? 'ring' : 'flat2';
    const dropPower = 1.65 + R() * 1.15;
    const grainH = 0.44 + R() * 0.26;
    const gapFrac = 0.84 + R() * 0.12;
    const plinth = R() < 0.72;
    const rippleAmp = 0.08 + R() * 0.14;
    const rippleFreq = 0.75 + R() * 0.55;
    const capped = R() < 0.38;

    const key = `${seed}|${detail}`;
    let sim = cache.get(key);
    if (!sim) {
      sim = simulateSandpile(seed, L, pattern, dropPower, bgMode);
      if (cache.size > 36) cache.delete(cache.keys().next().value);
      cache.set(key, sim);
    }

    // Smooth periodic progress: time = 0 sits at the rich equilibrium fractal
    // (u = 1), dips smoothly into active mid-avalanche waves at π, and returns.
    const u = 0.5 + 0.5 * Math.cos(time);
    const maxW = sim.seq.length - 1;
    const wPos = u * maxW;
    const w0 = Math.floor(wPos);
    const w1 = Math.min(maxW, w0 + 1);
    const wf = smooth(wPos - w0);
    const A = sim.seq[w0];
    const B = sim.seq[w1];

    // Ripple envelope is strictly zero at time = 0 and 2π for a 0.000 px seam.
    const env = 0.5 - 0.5 * Math.cos(time);

    if (plinth) {
      box(out, -0.18, -0.18, -0.26, L + 0.36, L + 0.36, 0.22, 0, 7);
      out[out.length - 1].opacity = 0.45;
      out[out.length - 2].opacity = 0.45;
      out[out.length - 3].opacity = 0.45;
    }

    const baseH = 0.12;
    const off = (1 - gapFrac) * 0.5;
    const w = gapFrac;
    let g = 1;

    // Painter's order: back to front along (x, y).
    for (let x = 0; x < L; x++) {
      for (let y = 0; y < L; y++) {
        const i = y * L + x;
        const val = A[i] + (B[i] - A[i]) * wf;
        const breath = env * rippleAmp * (0.35 + 0.65 * sim.act[i]) * (0.5 + 0.5 * Math.sin(sim.dist[i] * rippleFreq - time));
        const h = Math.max(0.08, baseH + grainH * val + breath);
        const start = out.length;
        box(out, x + off, y + off, 0, w, w, h, g++, 7);

        // Modulate outline opacity by elevation so taller ridges read vividly.
        const op = Math.max(0.38, Math.min(0.98, 0.4 + 0.18 * val + 0.12 * sim.act[i]));
        for (let k = start; k < out.length; k++) out[k].opacity = op;

        if (capped) {
          const inset = w * 0.18;
          const capH = 0.08 + 0.07 * Math.min(1, val / 3);
          const capStart = out.length;
          box(out, x + off + inset, y + off + inset, h, w - inset * 2, w - inset * 2, capH, g++, 7);
          const capOp = Math.min(1, op + 0.06);
          for (let k = capStart; k < out.length; k++) out[k].opacity = capOp;
        }
      }
    }

    return {
      L,
      pattern,
      bgMode,
      initialGrains: sim.initialGrains,
      waveSteps: sim.waveSteps,
      totalTopples: sim.totalTopples,
      spilled: sim.spilled,
      tallCells: sim.counts[3],
      maxFinal: sim.maxFinal,
    };
  },
};
