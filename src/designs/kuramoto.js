// Coupled Kuramoto oscillators on the unit circle: RK4-integrates N phase
// oscillators with seeded natural frequencies over a smooth periodic coupling
// envelope K(t) = K_max * (0.5 - 0.5 * cos(t)) so the population drifts
// incoherently, spontaneously phase-locks into a coherent cluster, and eases
// back cleanly to its starting phases at 2π with zero loop seam.
import { rng } from '../core/geometry.js';

const TAU = Math.PI * 2;
const SAMPLES = 240;
const SUBSTEPS = 2;

const wrap = (a) => {
  let d = (a + Math.PI) % TAU;
  if (d < 0) d += TAU;
  return d - Math.PI;
};

const gauss = (R) => {
  const u = Math.max(1e-7, R());
  const v = R();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
};

// Precompute the Kuramoto phase trajectory using exact O(N) order-parameter
// coupling: (1/N) Σ sin(θ_j - θ_i) = S cos θ_i - C sin θ_i.
function simulate(seed, n, kMax, spread, dist, driftDir, omegaMean) {
  const R = rng((seed ^ 0x51f15e3d) | 0);

  // Stratified initial phases keep t = 0 nicely spread around the ring.
  const theta0 = new Float64Array(n);
  const shift = R() * TAU;
  for (let i = 0; i < n; i++) {
    theta0[i] = shift + (i / n) * TAU + (R() - 0.5) * (TAU / n) * 0.72;
  }

  // Zero-mean detuned natural frequencies, optionally bimodal.
  const omega = new Float64Array(n);
  let mean = 0;
  for (let i = 0; i < n; i++) {
    let w;
    if (dist === 'bimodal') {
      const sign = i % 2 === 0 ? 1 : -1;
      w = sign * spread * (0.7 + 0.35 * R());
    } else if (dist === 'uniform') {
      w = (R() * 2 - 1) * spread * 1.45;
    } else {
      w = gauss(R) * spread;
    }
    w = Math.max(-1.3, Math.min(1.3, w));
    omega[i] = w;
    mean += w;
  }
  mean /= n;
  for (let i = 0; i < n; i++) omega[i] = driftDir * (omega[i] - mean) + omegaMean;

  // Buffers for RK4 stages.
  const k1 = new Float64Array(n);
  const k2 = new Float64Array(n);
  const k3 = new Float64Array(n);
  const k4 = new Float64Array(n);
  const tmp = new Float64Array(n);
  const state = Float64Array.from(theta0);

  const deriv = (y, t, out) => {
    const K = kMax * (0.5 - 0.5 * Math.cos(t));
    let C = 0;
    let S = 0;
    for (let i = 0; i < n; i++) {
      C += Math.cos(y[i]);
      S += Math.sin(y[i]);
    }
    C /= n;
    S /= n;
    for (let i = 0; i < n; i++) {
      out[i] = omega[i] + K * (S * Math.cos(y[i]) - C * Math.sin(y[i]));
    }
  };

  const dt = TAU / (SAMPLES * SUBSTEPS);
  const frames = new Array(SAMPLES + 1);
  frames[0] = Float64Array.from(state);

  let t = 0;
  for (let s = 1; s <= SAMPLES; s++) {
    for (let sub = 0; sub < SUBSTEPS; sub++) {
      deriv(state, t, k1);
      for (let i = 0; i < n; i++) tmp[i] = state[i] + 0.5 * dt * k1[i];
      deriv(tmp, t + 0.5 * dt, k2);
      for (let i = 0; i < n; i++) tmp[i] = state[i] + 0.5 * dt * k2[i];
      deriv(tmp, t + 0.5 * dt, k3);
      for (let i = 0; i < n; i++) tmp[i] = state[i] + dt * k3[i];
      deriv(tmp, t + dt, k4);
      for (let i = 0; i < n; i++) state[i] += (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
      t += dt;
    }
    frames[s] = Float64Array.from(state);
  }

  // Close each oscillator cleanly onto theta0[i] (mod 2π) using a C¹ Hermite
  // adjustment during the release window [tClose, 2π] so t = 0..π is pure
  // unmodified RK4 Kuramoto dynamics and the seam has zero jump in position or slope.
  const tClose = Math.PI;
  const delta = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    delta[i] = wrap(frames[SAMPLES][i] - theta0[i]);
  }
  for (let s = 0; s <= SAMPLES; s++) {
    const ts = (s / SAMPLES) * TAU;
    if (ts > tClose) {
      const u = Math.min(1, (ts - tClose) / (TAU - tClose));
      const h = u * u * (3 - 2 * u);
      for (let i = 0; i < n; i++) frames[s][i] -= h * delta[i];
    }
  }
  // Guarantee exact numerical equality mod 2π at the wrap sample.
  for (let i = 0; i < n; i++) {
    const turns = Math.round((frames[SAMPLES][i] - theta0[i]) / TAU);
    frames[SAMPLES][i] = theta0[i] + turns * TAU;
  }

  // Measure order-parameter statistics across the loop.
  let r0 = 0;
  let rPeak = 0;
  let rMin = 1;
  let syncCount = 0;
  for (let s = 0; s < SAMPLES; s++) {
    const y = frames[s];
    let C = 0;
    let S = 0;
    for (let i = 0; i < n; i++) {
      C += Math.cos(y[i]);
      S += Math.sin(y[i]);
    }
    const r = Math.hypot(C, S) / n;
    if (s === 0) r0 = r;
    if (r > rPeak) rPeak = r;
    if (r < rMin) rMin = r;
    if (r >= 0.7) syncCount++;
  }

  // Pre-select fixed chord pairs (sorted by initial phase around the ring).
  const byPhase = Array.from({ length: n }, (_, i) => i).sort((a, b) => theta0[a] - theta0[b]);
  const maxAbsW = Math.max(0.2, ...Array.from(omega, (w) => Math.abs(w - omegaMean)));

  return {
    frames,
    omega,
    omegaMean,
    maxAbsW,
    byPhase,
    r0,
    rPeak,
    rMin,
    syncPct: Math.round((syncCount / SAMPLES) * 100),
  };
}

const circlePts = (rad, segs) => {
  const p = new Array(segs + 1);
  for (let i = 0; i <= segs; i++) {
    const a = ((i % segs) / segs) * TAU;
    p[i] = [rad * Math.cos(a), rad * Math.sin(a)];
  }
  return p;
};

const OUTER_RING = circlePts(1, 84);
const INNER_RING = circlePts(0.5, 64);
const cache = new Map();

export default {
  id: 'kuramoto',
  kind: 'particle',
  loopSeconds: 18,
  exportFrames: 30,

  name: ({ dist }) =>
    dist === 'bimodal' ? 'Bimodal Kuramoto ring' : dist === 'uniform' ? 'Coupled phase ring' : 'Kuramoto oscillators',

  describe(f) {
    const links =
      f.linkMode === 'both'
        ? 'phase chords and radial spokes'
        : f.linkMode === 'spokes'
          ? 'radial spokes'
          : `${f.chordCount} coherence chords`;
    return `${f.n} ${f.dist} oscillators (σ = ${f.spread.toFixed(2)}) driven by a periodic coupling wave peaking at K = ${f.kMax.toFixed(1)}. Order parameter rises from r = ${f.r0.toFixed(2)} to ${f.rPeak.toFixed(2)} (${f.syncPct}% locked), drawn with ${links}.`;
  },

  draw(out, R, detail, time = 0, seed = 0) {
    const n = 12 + detail * 2;
    const kMax = 2.4 + R() * 2.0;
    const spread = 0.25 + R() * 0.36;
    const distPick = R();
    const dist = distPick < 0.45 ? 'gaussian' : distPick < 0.75 ? 'uniform' : 'bimodal';
    const linkPick = R();
    const linkMode = linkPick < 0.45 ? 'chords' : linkPick < 0.72 ? 'both' : 'spokes';
    const chordSpan = 1 + (R() < 0.45 ? 1 : 0);
    const showTicks = R() < 0.68;
    const showGuide = R() < 0.75;
    const hollowSplit = R() < 0.65;
    const driftDir = R() < 0.5 ? 1 : -1;
    const meanPick = R();
    const omegaMean = meanPick < 0.5 ? 0 : meanPick < 0.75 ? 1 : -1;

    const key = `${seed}|${detail}`;
    let sim = cache.get(key);
    if (!sim) {
      sim = simulate(seed, n, kMax, spread, dist, driftDir, omegaMean);
      if (cache.size > 40) cache.delete(cache.keys().next().value);
      cache.set(key, sim);
    }

    // Wrap time strictly into [0, TAU) so time = 0 and time = TAU match bit-for-bit.
    let u = time % TAU;
    if (u < 0) u += TAU;
    if (u >= TAU - 1e-12) u = 0;
    const fIdx = (u / TAU) * SAMPLES;
    const s0 = Math.floor(fIdx);
    const s1 = s0 + 1;
    const frac = fIdx - s0;
    const A = sim.frames[s0];
    const B = sim.frames[Math.min(SAMPLES, s1)];

    const xs = new Float64Array(n);
    const ys = new Float64Array(n);
    const th = new Float64Array(n);
    let C = 0;
    let S = 0;
    for (let i = 0; i < n; i++) {
      const a = A[i] + (B[i] - A[i]) * frac;
      th[i] = a;
      const cx = Math.cos(a);
      const sy = Math.sin(a);
      xs[i] = cx;
      ys[i] = sy;
      C += cx;
      S += sy;
    }
    C /= n;
    S /= n;
    const r = Math.hypot(C, S);
    const psi = Math.atan2(S, C);

    // 1. Unit circle ring & optional dashed r = 0.5 guide ring.
    out.push({ g: 0, r: false, open: true, opacity: 0.36, weight: 0.85, p: OUTER_RING });
    if (showGuide) {
      out.push({ g: 0, r: false, open: true, opacity: 0.16, weight: 0.55, dash: '2 4', p: INNER_RING });
    }

    // 2. Spokes from the centre to each oscillator.
    if (linkMode === 'spokes' || linkMode === 'both') {
      for (let i = 0; i < n; i++) {
        const align = Math.max(0, Math.cos(th[i] - psi));
        const op = 0.08 + 0.24 * align * (0.35 + 0.65 * r);
        out.push({ g: 1, r: false, open: true, opacity: op, weight: 0.55, p: [[0, 0], [xs[i], ys[i]]] });
      }
    }

    // 3. Inner coherence chords between fixed oscillator pairs.
    let chordCount = 0;
    if (linkMode === 'chords' || linkMode === 'both') {
      const ord = sim.byPhase;
      for (let k = 0; k < n; k++) {
        const i = ord[k];
        for (let step = 1; step <= chordSpan; step++) {
          const j = ord[(k + step) % n];
          const coh = (0.5 + 0.5 * Math.cos(th[i] - th[j])) ** 3;
          const op = 0.04 + 0.38 * coh * (0.4 + 0.6 * r);
          out.push({ g: 1, r: false, open: true, opacity: op, weight: 0.6, p: [[xs[i], ys[i]], [xs[j], ys[j]]] });
          chordCount++;
        }
      }
      // Cross-ring chords connect opposite indices to reveal global locking.
      const half = n >> 1;
      for (let k = 0; k < half; k += 2) {
        const i = ord[k];
        const j = ord[(k + half) % n];
        const coh = (0.5 + 0.5 * Math.cos(th[i] - th[j])) ** 4;
        const op = 0.03 + 0.3 * coh;
        out.push({ g: 1, r: false, open: true, opacity: op, weight: 0.5, p: [[xs[i], ys[i]], [xs[j], ys[j]]] });
        chordCount++;
      }
    }

    // 4. Optional natural-frequency ticks extending radially from the ring.
    if (showTicks) {
      for (let i = 0; i < n; i++) {
        const wNorm = (sim.omega[i] - sim.omegaMean) / sim.maxAbsW;
        const rEnd = 1 + 0.08 * wNorm;
        out.push({
          g: 2,
          r: false,
          open: true,
          opacity: 0.34,
          weight: 0.65,
          p: [[xs[i], ys[i]], [rEnd * xs[i], rEnd * ys[i]]],
        });
      }
    }

    // 5. Centre anchor and dashed phase-order centroid vector r · e^(iψ).
    out.push({ g: 2, dot: true, solid: false, rad: 0.024, opacity: 0.35, weight: 0.7, p: [[0, 0]] });
    out.push({
      g: 3,
      r: false,
      open: true,
      opacity: 0.25 + 0.65 * Math.min(1, r * 1.4),
      weight: 1.0,
      dash: '4 3',
      p: [[0, 0], [C, S]],
    });
    const rHead = Math.min(1, r / 0.22);
    const headLen = 0.095 * rHead * rHead;
    const back = psi + Math.PI;
    out.push({
      g: 3,
      r: false,
      open: true,
      opacity: 0.16 + 0.78 * rHead,
      weight: 0.95,
      p: [
        [C + headLen * Math.cos(back + 0.45), S + headLen * Math.sin(back + 0.45)],
        [C, S],
        [C + headLen * Math.cos(back - 0.45), S + headLen * Math.sin(back - 0.45)],
      ],
    });
    out.push({
      g: 3,
      dot: true,
      solid: false,
      rad: 0.036 + 0.028 * r,
      opacity: 0.42 + 0.52 * r,
      weight: 0.95,
      p: [[C, S]],
    });

    // 6. Crisp oscillator dots on the unit circle.
    for (let i = 0; i < n; i++) {
      const align = 0.5 + 0.5 * Math.cos(th[i] - psi);
      const rad = 0.038 + 0.032 * align * (0.45 + 0.55 * r);
      const solid = hollowSplit ? sim.omega[i] >= sim.omegaMean : true;
      out.push({
        g: 4,
        dot: true,
        solid,
        rad,
        opacity: 0.48 + 0.5 * align,
        weight: solid ? undefined : 0.85,
        p: [[xs[i], ys[i]]],
      });
    }

    return {
      n,
      kMax,
      spread,
      dist,
      linkMode,
      chordCount,
      r0: sim.r0,
      rPeak: sim.rPeak,
      rMin: sim.rMin,
      syncPct: sim.syncPct,
    };
  },
};
