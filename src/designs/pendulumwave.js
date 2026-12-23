// Harmonic pendulum wave: a row of uncoupled simple pendulums whose periods
// are tuned so each completes k, k+1, ..., k+N-1 exact oscillations per loop.
// Together they cascade through travelling waves, double and triple phase
// splits, opposing ranks, and perfect realignment at 2π.
import { project } from '../core/geometry.js';

const TAU = Math.PI * 2;

export default {
  id: 'pendulumwave',
  kind: 'particle',
  loopSeconds: 20,

  name: ({ count }) => `Pendulum wave (${count})`,

  describe({ count, baseFreq, ampDeg, front, envelope }) {
    const view = front ? 'seen straight on' : 'staged in isometric depth';
    const env = envelope ? ', linked by a harmonic envelope curve' : '';
    return `${count} uncoupled pendulums oscillating from ${baseFreq} to ${baseFreq + count - 1} cycles per loop at ${ampDeg}° swing, ${view}${env}.`;
  },

  draw(out, R, detail, time = 0) {
    const count = 8 + Math.min(8, detail);
    const baseFreq = 1 + Math.floor(R() * 2);
    const amp = 0.24 + R() * 0.24; // radians
    const front = R() < 0.35;
    const envelope = R() < 0.8;
    const showStrings = R() < 0.9;
    const showBar = R() < 0.8;
    const mirrorWave = R() < 0.28; // Symmetric V-shaped frequency tuning

    const maxLen = 6.8;
    const span = 10.4;
    const pivots = [];
    const bobs = [];
    const lengths = [];

    for (let i = 0; i < count; i++) {
      const idx = mirrorWave ? Math.abs(i - (count - 1) / 2) : i;
      const n = baseFreq + idx;
      // Shorter length for higher frequency gives realistic visual cascade.
      const len = maxLen * (baseFreq / (n * 0.35 + baseFreq * 0.65));
      const u = i / (count - 1);
      const phase = amp * Math.sin(n * time);
      const xAlong = (u - 0.5) * span;
      const sway = Math.sin(phase) * len;
      const drop = Math.cos(phase) * len;
      const pivot = front ? [xAlong, -maxLen * 0.55] : project(xAlong + 6, 4.5, maxLen + 1.2);
      const bob = front ? [xAlong + sway * 0.65, -maxLen * 0.55 + drop] : project(xAlong + 6, 4.5 + sway, maxLen + 1.2 - drop);
      pivots.push(pivot);
      bobs.push(bob);
      lengths.push(len);
    }

    // Ceiling mounting bar.
    if (showBar && pivots.length > 1) {
      out.push({
        g: 0,
        r: false,
        open: true,
        opacity: 0.38,
        weight: 0.9,
        p: [pivots[0], pivots[pivots.length - 1]],
      });
    }

    // Thin suspension threads.
    if (showStrings) {
      for (let i = 0; i < count; i++) {
        out.push({
          g: 0,
          r: false,
          open: true,
          opacity: 0.26,
          weight: 0.6,
          p: [pivots[i], bobs[i]],
        });
      }
    }

    // Connecting harmonic envelope ribbon linking adjacent bobs.
    if (envelope) {
      out.push({
        g: 1,
        r: false,
        open: true,
        opacity: 0.62,
        weight: 1.0,
        p: bobs,
      });
      // Soft faint shadow wave underneath on isometric view.
      if (!front) {
        const shadows = bobs.map(([x, y], i) => [x, y + (maxLen - lengths[i]) * 0.1 + 1.1]);
        out.push({
          g: 1,
          r: false,
          open: true,
          opacity: 0.16,
          dash: '2 2.5',
          weight: 0.6,
          p: shadows,
        });
      }
    }

    // Pivot anchor dots and solid bob particles.
    for (let i = 0; i < count; i++) {
      out.push({ g: 2, dot: true, rad: 0.08, opacity: 0.45, weight: 0.65, p: [pivots[i]] });
      out.push({
        g: 2,
        dot: true,
        solid: i % 2 === 0 || !front,
        rad: 0.19 + (i / (count - 1)) * 0.08,
        opacity: 0.95,
        weight: 0.9,
        p: [bobs[i]],
      });
    }

    return {
      count,
      baseFreq,
      ampDeg: Math.round((amp * 180) / Math.PI),
      front,
      envelope,
    };
  },
};
