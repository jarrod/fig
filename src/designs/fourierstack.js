// Fourier waveform stack: rotating phasor circles synthesize a square,
// sawtooth, triangle, or pulse-train wave on the left, while the tip projects
// horizontally into a scrolling composite waveform fronting an isometric stack
// of partial-sum harmonics receding in depth.
import { plural } from '../core/text.js';

const TAU = Math.PI * 2;
const RING = 32;
const WAVEFORMS = ['square', 'sawtooth', 'triangle', 'pulse'];

function buildTerms(kind, count, duty) {
  const terms = [];
  if (kind === 'square') {
    for (let i = 0; i < count; i++) {
      const k = 2 * i + 1;
      terms.push({ k, r: (4 / (Math.PI * k)) * 1.18, phase: 0 });
    }
  } else if (kind === 'sawtooth') {
    for (let i = 0; i < count; i++) {
      const k = i + 1;
      terms.push({ k, r: (2 / (Math.PI * k)) * 1.32, phase: k % 2 === 1 ? 0 : Math.PI });
    }
  } else if (kind === 'triangle') {
    for (let i = 0; i < count; i++) {
      const k = 2 * i + 1;
      const sign = i % 2 === 0 ? 1 : -1;
      terms.push({ k, r: (8 / (Math.PI * Math.PI * k * k)) * 1.52, phase: sign > 0 ? 0 : Math.PI });
    }
  } else {
    // Centered periodic pulse train: f(θ) - d = (2/π) Σ sin(kπd)/k cos(kθ).
    // Shift phase by ±π/2 so sin(kθ + phase) = ±cos(kθ).
    for (let k = 1; terms.length < count && k <= count * 4; k++) {
      const c = (2 / (Math.PI * k)) * Math.sin(k * Math.PI * duty);
      if (Math.abs(c) < 1e-3) continue;
      terms.push({ k, r: Math.abs(c) * 1.38, phase: c >= 0 ? Math.PI / 2 : -Math.PI / 2 });
    }
  }
  return terms;
}

function idealAt(kind, theta, duty, norm) {
  // Wrap theta into [-π, π).
  const u = ((((theta + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
  if (kind === 'square') return (u >= 0 ? 1 : -1) * norm;
  if (kind === 'sawtooth') return (u / Math.PI) * norm;
  if (kind === 'triangle') {
    const t = ((theta % TAU) + TAU) % TAU;
    if (t < Math.PI / 2) return (t / (Math.PI / 2)) * norm;
    if (t < (3 * Math.PI) / 2) return (2 - t / (Math.PI / 2)) * norm;
    return (t / (Math.PI / 2) - 4) * norm;
  }
  // Centered pulse train minus DC offset d.
  return (Math.abs(u) <= Math.PI * duty ? 1 - duty : -duty) * norm;
}

const sumY = (terms, count, s) => {
  let y = 0;
  for (let i = 0; i < count; i++) {
    const t = terms[i];
    y += t.r * Math.sin(t.k * s + t.phase);
  }
  return y;
};

export default {
  id: 'fourierstack',
  kind: 'line',
  loopSeconds: 20,

  name: ({ kind, terms }) => {
    const label = kind === 'pulse' ? 'Pulse-train' : kind[0].toUpperCase() + kind.slice(1);
    return `${label} Fourier stack (${terms})`;
  },

  describe({ kind, terms, layers, cycles, dutyPct, recessDeg, overshootPct, showIdeal }) {
    const waveLabel =
      kind === 'pulse' ? `a ${dutyPct}%-duty pulse train` : `a ${kind} wave`;
    const idealNote = showIdeal ? ' against a dashed target profile' : '';
    const peakNote =
      kind === 'square' || kind === 'sawtooth' || kind === 'pulse'
        ? ` ringing to ${overshootPct}% peak overshoot`
        : '';
    return `${plural(terms, 'rotating phasor')} synthesize ${waveLabel} over ${cycles.toFixed(2)} cycles${idealNote}${peakNote}. The live tip projects into ${plural(layers, 'stacked partial-sum layer')} receding at ${recessDeg}° in oblique depth.`;
  },

  draw(out, R, detail, time = 0) {
    const kind = WAVEFORMS[Math.floor(R() * WAVEFORMS.length)];
    const duty = 0.18 + R() * 0.24;
    const minTerms = detail <= 2 ? 3 : detail <= 6 ? 5 : 7;
    const maxTerms = detail <= 2 ? 4 : detail <= 6 ? 7 : 10;
    const termCount = minTerms + Math.floor(R() * (maxTerms - minTerms + 1));
    const terms = buildTerms(kind, termCount, duty);
    const actualTerms = terms.length;

    const dir = R() < 0.5 ? 1 : -1;
    const phaseOff = R() * TAU;
    const cycles = 1.25 + R() * 0.85;
    const showIdeal = R() < 0.68;
    const showSpine = R() < 0.88;
    const showLayerDots = R() < 0.78;
    const showAxes = R() < 0.8;
    const recessAngle = ((34 + R() * 20) * Math.PI) / 180;
    const recessDeg = Math.round((recessAngle * 180) / Math.PI);
    const depthScale = 0.78 + R() * 0.24;
    const depthStepX = Math.cos(recessAngle) * depthScale * 0.72;
    const depthStepY = -Math.sin(recessAngle) * depthScale;

    // Choose which partial-sum counts appear in the receding stack.
    const desiredLayers = Math.min(actualTerms, Math.max(3, Math.min(7, 3 + Math.floor(detail * 0.45))));
    const layerCounts = [];
    for (let i = 0; i < desiredLayers; i++) {
      const m =
        desiredLayers === 1
          ? actualTerms
          : Math.round(actualTerms - (i / (desiredLayers - 1)) * (actualTerms - 1));
      if (!layerCounts.includes(m)) layerCounts.push(m);
    }
    if (layerCounts[0] !== actualTerms) layerCounts.unshift(actualTerms);

    const t = dir * time + phaseOff;
    const waveW = 4.35 + R() * 0.65;
    const phasorCx = -4.25;
    const waveX0 = -1.65;
    const segs = Math.min(110, 56 + detail * 6);
    const span = cycles * TAU;

    // Group 0: Receding stack of partial-sum harmonics (drawn back to front).
    const spinePts = [];
    const layerDots = [];
    for (let li = layerCounts.length - 1; li >= 0; li--) {
      const m = layerCounts[li];
      const ox = li * depthStepX;
      const oy = li * depthStepY;
      const isFront = li === 0;
      const fade = li / Math.max(1, layerCounts.length - 1);

      if (showAxes && (isFront || li === layerCounts.length - 1 || li % 2 === 0)) {
        out.push({
          g: 0,
          r: false,
          open: true,
          opacity: isFront ? 0.24 : 0.11,
          weight: 0.55,
          dash: '2 3',
          p: [
            [waveX0 + ox, oy],
            [waveX0 + waveW + ox, oy],
          ],
        });
      }

      const pts = [];
      for (let i = 0; i <= segs; i++) {
        const u = (i / segs) * span;
        pts.push([waveX0 + ox + (i / segs) * waveW, oy + sumY(terms, m, t - u)]);
      }

      out.push({
        g: isFront ? 2 : 1,
        r: false,
        open: true,
        opacity: isFront ? 0.98 : Math.max(0.24, 0.72 - fade * 0.45),
        weight: isFront ? 1.25 : Math.max(0.62, 0.95 - fade * 0.3),
        p: pts,
      });

      spinePts.push(pts[0]);
      if (!isFront && showLayerDots) layerDots.push({ p: pts[0], fade });
    }

    // Ideal target waveform reference on the front plane.
    const idealNorm =
      kind === 'square' ? 1.18 : kind === 'sawtooth' ? 1.32 : kind === 'triangle' ? 1.52 : 1.38;
    if (showIdeal) {
      const idealPts = [];
      const idealSegs = segs;
      for (let i = 0; i <= idealSegs; i++) {
        const u = (i / idealSegs) * span;
        idealPts.push([waveX0 + (i / idealSegs) * waveW, idealAt(kind, t - u, duty, idealNorm)]);
      }
      out.push({
        g: 1,
        r: false,
        open: true,
        opacity: 0.22,
        weight: 0.65,
        dash: '2 2.5',
        p: idealPts,
      });
    }

    // Oblique spine connecting every partial sum's live value back into depth.
    if (showSpine && spinePts.length > 1) {
      out.push({
        g: 1,
        r: false,
        open: true,
        opacity: 0.34,
        weight: 0.68,
        dash: '1.5 2',
        p: spinePts,
      });
    }

    // Group 3: Left-side rotating phasor circles and arms.
    let cx = phasorCx;
    let cy = 0;
    const arms = [[cx, cy]];
    const joints = [];
    for (let i = 0; i < actualTerms; i++) {
      const term = terms[i];
      const a = term.k * t + term.phase;
      // Draw phasor circle (skip sub-pixel rings for very high triangle terms).
      if (term.r >= 0.045) {
        const ring = [];
        for (let j = 0; j <= RING; j++) {
          const b = (j / RING) * TAU;
          ring.push([cx + term.r * Math.cos(b), cy + term.r * Math.sin(b)]);
        }
        out.push({
          g: 3,
          r: false,
          open: true,
          opacity: Math.max(0.18, 0.5 - i * 0.04),
          weight: i === 0 ? 0.85 : 0.62,
          dash: i >= 2 ? '2 2' : undefined,
          p: ring,
        });
      }
      cx += term.r * Math.cos(a);
      cy += term.r * Math.sin(a);
      arms.push([cx, cy]);
      if (i < actualTerms - 1) joints.push([cx, cy]);
    }

    // Horizontal projection from phasor tip to the front waveform edge.
    out.push({
      g: 3,
      r: false,
      open: true,
      opacity: 0.55,
      weight: 0.78,
      dash: '2.5 2.5',
      p: [
        [cx, cy],
        [waveX0, cy],
      ],
    });

    // Phasor linkage arms.
    out.push({
      g: 4,
      r: false,
      open: true,
      opacity: 0.92,
      weight: 1.15,
      p: arms,
    });

    // Dots: origin pivot, intermediate joints, tip, front wave pen, layer markers.
    out.push({ g: 4, dot: true, rad: 0.08, opacity: 0.65, weight: 0.7, p: [[phasorCx, 0]] });
    for (const j of joints) {
      out.push({ g: 4, dot: true, rad: 0.055, opacity: 0.7, weight: 0.65, p: [j] });
    }
    out.push({ g: 4, dot: true, solid: true, rad: 0.09, opacity: 0.98, p: [[cx, cy]] });

    for (const ld of layerDots) {
      out.push({
        g: 4,
        dot: true,
        solid: true,
        rad: 0.055,
        opacity: Math.max(0.32, 0.78 - ld.fade * 0.4),
        p: [ld.p],
      });
    }
    // Front composite wave pen dot with soft halo ring.
    out.push({ g: 4, dot: true, rad: 0.16, opacity: 0.48, weight: 0.72, p: [[waveX0, cy]] });
    out.push({ g: 4, dot: true, solid: true, rad: 0.095, opacity: 1, p: [[waveX0, cy]] });

    // Measure peak overshoot relative to the ideal target amplitude.
    let peak = 0;
    for (let i = 0; i <= 120; i++) {
      const y = Math.abs(sumY(terms, actualTerms, (i / 120) * TAU));
      if (y > peak) peak = y;
    }
    const refAmp = kind === 'pulse' ? Math.max(duty, 1 - duty) * idealNorm : idealNorm;
    const overshootPct = Math.round((peak / (refAmp || 1)) * 100);

    return {
      kind,
      terms: actualTerms,
      layers: layerCounts.length,
      cycles,
      dutyPct: Math.round(duty * 100),
      recessDeg,
      overshootPct,
      showIdeal,
    };
  },
};
