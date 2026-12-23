// Double-slit & phased-array interference: 2–4 coherent point sources along a
// barrier radiate expanding semicircular Huygens wavefronts toward a detector
// bar. Analytical nodal hyperbola curves trace destructive interference while a
// live intensity dot graph plots the coherent fringe envelope on the screen.
import { plural } from '../core/text.js';

const TAU = Math.PI * 2;

function arcPoints(cx, cy, r, a0, a1, segs) {
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const a = a0 + ((a1 - a0) * i) / segs;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

// Coherent complex intensity I(y) in [0, 1] at detector plane x = detX.
function intensityAt(y, detX, slitX, slits, k, phaseShift) {
  let re = 0;
  let im = 0;
  const n = slits.length;
  for (let i = 0; i < n; i++) {
    const r = Math.hypot(detX - slitX, y - slits[i]);
    const ph = k * r + i * phaseShift;
    re += Math.cos(ph);
    im += Math.sin(ph);
  }
  return (re * re + im * im) / (n * n);
}

export default {
  id: 'doubleslit',
  kind: 'particle',
  loopSeconds: 12,

  name: ({ slits, sweep }) =>
    slits === 2
      ? sweep
        ? 'Steered double-slit'
        : 'Double-slit interference'
      : sweep
        ? `${slits}-slit phased array`
        : `${slits}-slit diffraction`,

  describe({ slits, spacing, lambda, phaseDeg, sweep, nodes }) {
    const mode = sweep ? `sweeping phase shift ±${Math.abs(phaseDeg)}°` : phaseDeg === 0 ? 'in-phase' : `phase shift ${phaseDeg}° per slit`;
    const hyp = nodes ? ` ${plural(nodes, 'nodal curve')} mark destructive interference minima.` : '';
    return `${plural(slits, 'coherent slit')} spaced ${spacing.toFixed(2)} units apart (${mode}, λ = ${lambda.toFixed(2)}) radiating expanding wavefronts onto a live intensity detector bar.${hyp}`;
  },

  draw(out, R, detail, time = 0) {
    const slitPick = R();
    const slitCount = slitPick < 0.45 ? 2 : slitPick < 0.8 ? 3 : 4;
    const spacing = slitCount === 2 ? 1.8 + R() * 1.4 : slitCount === 3 ? 1.15 + R() * 0.7 : 0.85 + R() * 0.45;
    const sweep = R() < 0.55;
    const basePhase = sweep ? (0.35 + R() * 0.75) * Math.PI : (R() - 0.5) * Math.PI * 1.1;
    const phaseShift = sweep ? basePhase * Math.sin(time) : basePhase;
    const showNodes = R() < 0.82;
    const showIncoming = R() < 0.7;

    const slitX = -3.8;
    const detX = 3.8;
    const halfH = 4.6;
    const slits = [];
    for (let i = 0; i < slitCount; i++) {
      slits.push((i - (slitCount - 1) / 2) * spacing);
    }

    // Ring spacing kept <= ~5 px on screen so periodic ring wrap is seamless.
    const maxR = detX - slitX; // 7.6 world units
    const ringCount = 34 + Math.min(8, Math.floor(detail * 0.8));
    const lambda = maxR / ringCount;
    const k = TAU / lambda;
    const waveSpeed = 2; // integer cycles per loop
    const rawFrac = (time / TAU) * waveSpeed;
    const baseFrac = Math.max(0, rawFrac - Math.floor(rawFrac + 1e-9));

    // Optional incoming plane wave bars before the barrier.
    if (showIncoming) {
      const inBars = 5;
      const inSpan = 1.65;
      const inFrac = ((time / TAU) * 2) % 1;
      for (let b = 0; b < inBars; b++) {
        const x = slitX - inSpan + ((b + inFrac) / inBars) * inSpan;
        const fade = Math.min(1, Math.min((x - (slitX - inSpan)) / 0.4, (slitX - x) / 0.15));
        out.push({
          g: 0,
          r: false,
          open: true,
          opacity: 0.12 + 0.34 * Math.max(0, fade),
          weight: 0.7,
          p: [
            [x, -halfH * 0.88],
            [x, halfH * 0.88],
          ],
        });
      }
    }

    // Slit barrier wall with clean open gaps around each emitter.
    const gap = Math.min(0.26, spacing * 0.28);
    const stops = [-halfH];
    for (const sy of slits) {
      stops.push(sy - gap, sy + gap);
    }
    stops.push(halfH);
    for (let i = 0; i < stops.length; i += 2) {
      out.push({
        g: 0,
        r: false,
        open: true,
        opacity: 0.72,
        weight: 1.5,
        p: [
          [slitX, stops[i]],
          [slitX, stops[i + 1]],
        ],
      });
    }

    // Expanding semicircular wavefronts from each coherent slit (clipped to halfH & detX).
    const arcSegs = slitCount <= 2 ? 20 : slitCount === 3 ? 16 : 14;
    for (let s = 0; s < slitCount; s++) {
      const sy = slits[s];
      const slitPhase = (s * phaseShift) / TAU;
      for (let j = 0; j < ringCount; j++) {
        // Wrap smoothly in [0, ringCount).
        let u = j + baseFrac + slitPhase;
        u = ((u % ringCount) + ringCount) % ringCount;
        const r = Math.max(0.04, (u / ringCount) * maxR);
        const fade = Math.pow(1 - u / ringCount, 0.9);
        const span = Math.PI * 0.49;
        const pts = arcPoints(slitX, sy, r, -span, span, arcSegs).map(([x, y]) => [
          Math.min(detX, x),
          Math.max(-halfH, Math.min(halfH, y)),
        ]);
        out.push({
          g: 1,
          r: false,
          open: true,
          opacity: 0.05 + fade * (0.48 / Math.sqrt(slitCount * 0.65)),
          weight: 0.48 + 0.34 * fade,
          p: pts,
        });
      }
    }

    // Analytic nodal hyperbola curves for the two outermost slits (destructive minima).
    let nodeCount = 0;
    if (showNodes) {
      const dOuter = slits[slits.length - 1] - slits[0];
      const effectiveShift = ((slitCount - 1) * phaseShift) / TAU;
      const maxOrder = Math.min(3, Math.max(1, Math.floor(dOuter / (lambda * 2.8))));
      const nodeLambda = lambda * 2.2;
      for (let m = -maxOrder; m <= maxOrder; m++) {
        const rawDelta = (m + 0.5 - effectiveShift) * nodeLambda;
        // Smoothly saturate delta inside (-dOuter, dOuter) so curve count stays fixed.
        const delta = dOuter * 0.88 * Math.tanh(rawDelta / (dOuter * 0.88));
        const a = Math.abs(delta) * 0.5;
        const c = dOuter * 0.5;
        const b = Math.sqrt(Math.max(0.05, c * c - a * a));
        const sgn = delta >= 0 ? 1 : -1;
        const curve = [];
        for (let i = 0; i <= 18; i++) {
          const x = slitX + (i / 18) * maxR;
          const dx = x - slitX;
          const y = sgn * a * Math.sqrt(1 + (dx * dx) / (b * b));
          curve.push([x, Math.max(-halfH, Math.min(halfH, y))]);
        }
        out.push({
          g: 2,
          r: false,
          open: true,
          opacity: 0.4,
          dash: '2 3',
          weight: 0.7,
          p: curve,
        });
        nodeCount++;
      }
    }

    // Detector bar line.
    out.push({
      g: 2,
      r: false,
      open: true,
      opacity: 0.48,
      weight: 0.85,
      p: [
        [detX, -halfH],
        [detX, halfH],
      ],
    });

    // Intensity fringe envelope curve + live detector dots.
    const samples = 44 + detail * 4;
    const graphW = 2.0;
    const envPts = [];
    for (let i = 0; i <= samples; i++) {
      const y = -halfH + (i / samples) * halfH * 2;
      const I = intensityAt(y, detX, slitX, slits, k, phaseShift);
      envPts.push([detX + I * graphW, y]);
    }
    out.push({
      g: 3,
      r: false,
      open: true,
      opacity: 0.82,
      weight: 0.95,
      p: envPts,
    });

    const dotSamples = 26 + detail * 2;
    for (let i = 0; i < dotSamples; i++) {
      const y = -halfH + ((i + 0.5) / dotSamples) * halfH * 2;
      const I = intensityAt(y, detX, slitX, slits, k, phaseShift);
      const pulse = 0.85 + 0.15 * Math.cos(time * 2 - i * 0.18);
      out.push({
        g: 3,
        dot: true,
        solid: true,
        rad: 0.045 + 0.095 * I,
        opacity: (0.18 + 0.82 * I) * pulse,
        p: [[detX + I * graphW * 0.98, y]],
      });
    }

    // Slit source dots.
    for (const sy of slits) {
      out.push({ g: 4, dot: true, solid: true, rad: 0.145, opacity: 1, p: [[slitX, sy]] });
    }

    return {
      slits: slitCount,
      spacing,
      lambda,
      phaseDeg: Math.round((basePhase * 180) / Math.PI),
      sweep,
      nodes: nodeCount,
    };
  },
};
