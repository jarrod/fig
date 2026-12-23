// Lissajous harmonic matrix (Bowditch table): top row and left column of
// rotating guide circles drive dashed horizontal and vertical crosshairs
// across a grid of cells, each tracing its coupled Lissajous curve with a
// moving phase-locked pen dot and optional trailing comet arc.
import { plural } from '../core/text.js';

const TAU = Math.PI * 2;
const RING = 40;

const FREQ_MODES = ['harmonic', 'odd', 'shifted', 'stepped', 'asymmetric'];

function pickFrequencies(mode, n, R) {
  if (mode === 'odd') {
    const fx = Array.from({ length: n }, (_, i) => 1 + i * 2);
    // Keep highest frequencies moderate so loops stay crisp and readable.
    if (n > 4) {
      const cap = [1, 2, 3, 5, 7, 9];
      return { fx: cap.slice(0, n), fy: cap.slice(0, n) };
    }
    return { fx, fy: fx.slice() };
  }
  if (mode === 'shifted') {
    const base = 1 + Math.floor(R() * 2);
    const fx = Array.from({ length: n }, (_, i) => base + i);
    return { fx, fy: fx.slice() };
  }
  if (mode === 'stepped') {
    const skip = 2 + Math.floor(R() * (n - 1));
    const build = () => {
      const out = [];
      let v = 1;
      while (out.length < n) {
        if (v !== skip) out.push(v);
        v++;
      }
      return out;
    };
    const fx = build();
    return { fx, fy: fx.slice() };
  }
  if (mode === 'asymmetric') {
    const fx = Array.from({ length: n }, (_, i) => 1 + i);
    const shift = R() < 0.5 ? 1 : 2;
    const fy = Array.from({ length: n }, (_, i) => i + shift);
    return { fx, fy };
  }
  const fx = Array.from({ length: n }, (_, i) => 1 + i);
  return { fx, fy: fx.slice() };
}

function gcd(a, b) {
  while (b) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a;
}

export default {
  id: 'lissajousgrid',
  kind: 'line',
  loopSeconds: 20,

  name: ({ n, mode }) =>
    mode === 'odd'
      ? `Odd Lissajous matrix (${n}×${n})`
      : mode === 'asymmetric'
        ? `Offset Lissajous grid (${n}×${n})`
        : `Lissajous matrix (${n}×${n})`,

  describe({ n, fx, fy, phaseDeg, phaseStepDeg, mode, unisons, trails, spokes }) {
    const fxStr = fx.join(',');
    const fyStr = fy.join(',');
    const freqText =
      fxStr === fyStr
        ? `frequencies [${fxStr}]`
        : `column frequencies [${fxStr}] against row frequencies [${fyStr}]`;
    const phaseText =
      phaseStepDeg > 0
        ? `phase stepping ${phaseStepDeg}° per index from ${phaseDeg}°`
        : `a ${phaseDeg}° base phase offset`;
    const extras = [];
    if (trails) extras.push('bright trailing arcs');
    if (spokes) extras.push('guide spokes');
    const extraText = extras.length ? `, accented with ${extras.join(' and ')}` : '';
    return `A ${n}×${n} Bowditch harmonic table (${mode} tuning) pairing ${freqText} with ${phaseText}. Dashed crosshairs lock ${plural(n * n, 'coupled curve')} to rotating guide circles, highlighting ${plural(unisons, 'unison ratio')}${extraText}.`;
  },

  draw(out, R, detail, time = 0) {
    const baseN = detail <= 1 ? 3 : detail <= 3 ? 4 : detail <= 7 ? 5 : 6;
    const n = detail >= 4 && detail <= 7 ? baseN - (R() < 0.35 ? 1 : 0) : baseN;
    const mode = FREQ_MODES[Math.floor(R() * FREQ_MODES.length)];
    const { fx, fy } = pickFrequencies(mode, n, R);

    const phaseChoices = [0, 30, 45, 60, 90, 120, 135];
    const phaseDeg = phaseChoices[Math.floor(R() * phaseChoices.length)];
    const useStep = R() < 0.45;
    const phaseStepDeg = useStep ? [15, 30, 45][Math.floor(R() * 3)] : 0;
    const phaseBase = (phaseDeg * Math.PI) / 180;
    const phaseStep = (phaseStepDeg * Math.PI) / 180;
    const phaseX = (c) => phaseBase + c * phaseStep;
    const phaseY = (r) => r * phaseStep;

    const dir = R() < 0.5 ? 1 : -1;
    const showSpokes = R() < 0.78;
    const showTrails = R() < 0.72;
    const showCornerDial = R() < 0.85;
    const diagBoost = R() < 0.82;
    const showHalo = R() < 0.65;

    const cell = 2.0;
    const gap = 0.24 + R() * 0.14;
    const step = cell + gap;
    const rad = cell * (0.42 + R() * 0.03);
    const total = (n + 1) * step - gap;
    const originX = -total / 2 + cell / 2;
    const originY = -total / 2 + cell / 2;

    const colCx = (c) => originX + (c + 1) * step;
    const rowCy = (r) => originY + (r + 1) * step;
    const topY = originY;
    const leftX = originX;
    const rightEdge = originX + n * step + rad * 1.06;
    const bottomEdge = originY + n * step + rad * 1.06;

    const t = dir * time;

    // Group 0: Corner phase dial & faint grid crosshairs.
    if (showCornerDial) {
      const dr = rad * 0.52;
      const dial = [];
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * TAU;
        dial.push([leftX + dr * Math.cos(a), topY + dr * Math.sin(a)]);
      }
      out.push({ g: 0, r: false, open: true, opacity: 0.24, weight: 0.65, p: dial });
      const da = t;
      out.push({
        g: 0,
        r: false,
        open: true,
        opacity: 0.42,
        weight: 0.7,
        p: [
          [leftX, topY],
          [leftX + dr * Math.cos(da), topY + dr * Math.sin(da)],
        ],
      });
      out.push({ g: 0, dot: true, solid: true, rad: rad * 0.08, opacity: 0.65, p: [[leftX, topY]] });
    }

    // Guide dot positions (computed once, reused for crosshairs and curves).
    const topDots = [];
    for (let c = 0; c < n; c++) {
      const a = fx[c] * t + phaseX(c);
      topDots.push([colCx(c) + rad * Math.cos(a), topY + rad * Math.sin(a)]);
    }
    const leftDots = [];
    for (let r = 0; r < n; r++) {
      const a = fy[r] * t + phaseY(r);
      leftDots.push([leftX + rad * Math.cos(a), rowCy(r) + rad * Math.sin(a)]);
    }

    // Sweeping dashed vertical & horizontal crosshairs.
    for (let c = 0; c < n; c++) {
      const [gx, gy] = topDots[c];
      out.push({
        g: 0,
        r: false,
        open: true,
        opacity: 0.22,
        weight: 0.58,
        dash: '2 2.5',
        p: [
          [gx, gy],
          [gx, bottomEdge],
        ],
      });
    }
    for (let r = 0; r < n; r++) {
      const [gx, gy] = leftDots[r];
      out.push({
        g: 0,
        r: false,
        open: true,
        opacity: 0.22,
        weight: 0.58,
        dash: '2 2.5',
        p: [
          [gx, gy],
          [rightEdge, gy],
        ],
      });
    }

    // Group 1: Rotating guide circles (top row & left column).
    for (let c = 0; c < n; c++) {
      const cx = colCx(c);
      const ring = [];
      for (let i = 0; i <= RING; i++) {
        const a = (i / RING) * TAU;
        ring.push([cx + rad * Math.cos(a), topY + rad * Math.sin(a)]);
      }
      out.push({ g: 1, r: false, open: true, opacity: 0.56, weight: 0.85, p: ring });
      if (showSpokes) {
        out.push({
          g: 1,
          r: false,
          open: true,
          opacity: 0.45,
          weight: 0.75,
          p: [[cx, topY], topDots[c]],
        });
      }
    }
    for (let r = 0; r < n; r++) {
      const cy = rowCy(r);
      const ring = [];
      for (let i = 0; i <= RING; i++) {
        const a = (i / RING) * TAU;
        ring.push([leftX + rad * Math.cos(a), cy + rad * Math.sin(a)]);
      }
      out.push({ g: 1, r: false, open: true, opacity: 0.56, weight: 0.85, p: ring });
      if (showSpokes) {
        out.push({
          g: 1,
          r: false,
          open: true,
          opacity: 0.45,
          weight: 0.75,
          p: [[leftX, cy], leftDots[r]],
        });
      }
    }

    // Group 2: Static Lissajous curves in every cell (r, c).
    let unisons = 0;
    const trailSteps = 10;
    const trailSpan = 0.55;
    const penDots = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const cx = colCx(c);
        const cy = rowCy(r);
        const aFreq = fx[c];
        const bFreq = fy[r];
        const px = phaseX(c);
        const py = phaseY(r);
        const g = gcd(aFreq, bFreq);
        const isUnison = aFreq === bFreq;
        if (isUnison) unisons++;

        // Enough samples for smooth loops even at higher harmonics.
        const maxF = Math.max(aFreq, bFreq) / g;
        const segs = Math.min(128, Math.max(48, Math.round(maxF * 28 + detail * 4)));
        const curve = [];
        for (let i = 0; i <= segs; i++) {
          const s = (i / segs) * TAU;
          curve.push([cx + rad * Math.cos(aFreq * s + px), cy + rad * Math.sin(bFreq * s + py)]);
        }
        const op = diagBoost && isUnison ? 0.76 : 0.46 + (g > 1 ? 0.08 : 0);
        const wt = diagBoost && isUnison ? 1.0 : 0.78;
        out.push({ g: 2, r: false, open: true, opacity: op, weight: wt, p: curve });

        if (showTrails) {
          const dt = trailSpan / Math.max(1, Math.sqrt(Math.max(aFreq, bFreq)));
          const trail = [];
          for (let i = 0; i <= trailSteps; i++) {
            const s = t - dir * dt * (1 - i / trailSteps);
            trail.push([cx + rad * Math.cos(aFreq * s + px), cy + rad * Math.sin(bFreq * s + py)]);
          }
          out.push({ g: 3, r: false, open: true, opacity: 0.96, weight: 1.28, p: trail });
        }

        // Exact intersection of top vertical crosshair and left horizontal crosshair.
        penDots.push({ p: [topDots[c][0], leftDots[r][1]], unison: isUnison });
      }
    }

    // Group 4: Solid moving phase dots on guides and crisp pen dots on curves.
    const guideRad = rad * 0.125;
    for (let c = 0; c < n; c++) {
      out.push({ g: 4, dot: true, solid: true, rad: guideRad, opacity: 0.95, p: [topDots[c]] });
    }
    for (let r = 0; r < n; r++) {
      out.push({ g: 4, dot: true, solid: true, rad: guideRad, opacity: 0.95, p: [leftDots[r]] });
    }

    const penRad = rad * 0.1;
    for (const d of penDots) {
      if (showHalo && d.unison && diagBoost) {
        out.push({ g: 4, dot: true, rad: penRad * 1.9, opacity: 0.48, weight: 0.7, p: [d.p] });
      }
      out.push({ g: 4, dot: true, solid: true, rad: penRad, opacity: 1, p: [d.p] });
    }

    return {
      n,
      mode,
      fx,
      fy,
      phaseDeg,
      phaseStepDeg,
      unisons,
      trails: showTrails,
      spokes: showSpokes,
    };
  },
};
