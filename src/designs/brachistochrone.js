// Brachistochrone & tautochrone race: frictionless beads released from rest
// slide simultaneously down a straight ramp, circular arc, parabola, and exact
// cycloid between two points. Precomputed arc-length and gravity-time tables
// let the cycloid strictly win every race, while optional tautochrone beads
// starting at staggered heights along the cycloid all meet at the bottom at
// the exact same instant.
import { plural } from '../core/text.js';

const TAU = Math.PI * 2;
const GRAVITIES = [
  { name: 'Earth', g: 9.81 },
  { name: 'Mars', g: 3.72 },
  { name: 'Moon', g: 1.62 },
  { name: 'Jupiter', g: 24.79 },
];

// Build a lookup table of exact gravity time t(s) = ∫ ds / sqrt(2 g y) for a
// curve sampled as [{ x, y }, ...] starting from rest at (0, 0) with y >= 0.
function buildTimingTable(pts, g) {
  const n = pts.length;
  const ts = new Float64Array(n);
  const ss = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const ds = Math.hypot(b.x - a.x, b.y - a.y);
    ss[i] = ss[i - 1] + ds;
    const yAvg = 0.5 * (a.y + b.y);
    let dt;
    if (i === 1 && a.y <= 1e-6) {
      // Exact integrable start from rest: ∫_0^ds ds/sqrt(2 g y) ≈ 2 ds / sqrt(2 g y_b)
      dt = b.y > 1e-9 ? (2 * ds) / Math.sqrt(2 * g * b.y) : 0;
    } else {
      dt = yAvg > 1e-9 ? ds / Math.sqrt(2 * g * yAvg) : 0;
    }
    ts[i] = ts[i - 1] + dt;
  }
  return { pts, ts, ss, T: ts[n - 1] };
}

function sampleAtTime(curve, t) {
  const { pts, ts, T } = curve;
  if (t <= 0) return pts[0];
  if (t >= T) return pts[pts.length - 1];
  let lo = 0;
  let hi = ts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (ts[mid] <= t) lo = mid;
    else hi = mid;
  }
  const span = ts[hi] - ts[lo] || 1e-9;
  const u = (t - ts[lo]) / span;
  const a = pts[lo];
  const b = pts[hi];
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
}

function sampleRange(curve, t0, t1, steps) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const p = sampleAtTime(curve, t0 + ((t1 - t0) * i) / steps);
    out.push([p.x, p.y]);
  }
  return out;
}

// Cycloid point x(θ) = r(θ − sin θ), y(θ) = r(1 − cos θ).
function cycloidPt(r, th) {
  return { x: r * (th - Math.sin(th)), y: r * (1 - Math.cos(th)) };
}

export default {
  id: 'brachistochrone',
  kind: 'orbit',
  loopSeconds: 18,

  name: ({ mode }) =>
    mode === 'tautochrone'
      ? 'Tautochrone cycloid'
      : mode === 'both'
        ? 'Brachistochrone & tautochrone'
        : 'Brachistochrone race',

  describe({ mode, gravityName, g, tCycloid, tRamp, ratio, tautoCount, dropAngleDeg, isochrone }) {
    if (mode === 'tautochrone') {
      return `${plural(tautoCount, 'bead')} released from staggered heights along a full cycloid arch under ${gravityName} gravity (g = ${g.toFixed(2)} m/s²). Because the restoring acceleration is strictly proportional to arc length, every bead crosses the bottom together in ${tCycloid.toFixed(2)} s.`;
    }
    const extra = tautoCount > 0 ? ` ${plural(tautoCount, 'tautochrone bead')} on the cycloid also arrive together at the bottom.` : '';
    const link = isochrone ? ' A dashed isochrone links the racing beads at each instant.' : '';
    return `Gravity race under ${gravityName} (g = ${g.toFixed(2)} m/s²) along a cycloid ending at ${dropAngleDeg}°, circular arc, parabola, and straight ramp. The cycloid finishes in ${tCycloid.toFixed(2)} s versus ${tRamp.toFixed(2)} s on the ramp (${ratio.toFixed(2)}× faster).${extra}${link}`;
  },

  draw(out, R, detail, time = 0) {
    const modePick = R();
    const mode = modePick < 0.45 ? 'both' : modePick < 0.78 ? 'race' : 'tautochrone';
    const grav = GRAVITIES[Math.floor(R() * GRAVITIES.length)];
    const g = grav.g;
    const r = 2.1 + R() * 0.65;
    const flip = R() < 0.5 ? 1 : -1;
    const showGrid = R() < 0.65;
    const showIsochrone = mode !== 'tautochrone' && R() < 0.68;
    const trailSpan = 0.1 + R() * 0.08;
    const parabolaPower = 1.85 + R() * 0.45;
    const thetaMax = mode === 'race' ? (0.84 + R() * 0.24) * Math.PI : Math.PI;
    const tautoCount =
      mode === 'race'
        ? 0
        : mode === 'tautochrone'
          ? 4 + Math.min(4, Math.floor(detail * 0.45))
          : 2 + Math.min(3, Math.floor(detail * 0.35));

    const fx = (x) => (mode === 'tautochrone' ? (x - Math.PI * r) * flip : x * flip);
    const fy = (y) => y;
    const samples = 140 + detail * 8;

    const endPt = cycloidPt(r, thetaMax);
    const x1 = endPt.x;
    const y1 = endPt.y;

    // Exact analytic cycloid time from rest at θ = 0.
    const tCycloid = Math.sqrt(r / g) * thetaMax;

    // Build tracks depending on mode.
    const tracks = [];
    if (mode !== 'tautochrone') {
      // 1. Straight ramp
      const rampPts = [];
      for (let i = 0; i <= samples; i++) {
        const u = i / samples;
        rampPts.push({ x: x1 * u, y: y1 * u });
      }
      const ramp = buildTimingTable(rampPts, g);
      // Exact ramp time overwrite for precision.
      const L = Math.hypot(x1, y1);
      ramp.T = Math.sqrt((2 * L * L) / (g * y1));
      tracks.push({ label: 'ramp', curve: ramp, opacity: 0.24, dash: '2 3', weight: 0.65, rad: 0.12 });

      // 2. Parabola y = y1 * (1 - (1 - u)^p)
      const paraPts = [];
      for (let i = 0; i <= samples; i++) {
        const u = i / samples;
        paraPts.push({ x: x1 * u, y: y1 * (1 - Math.pow(1 - u, parabolaPower)) });
      }
      tracks.push({ label: 'parabola', curve: buildTimingTable(paraPts, g), opacity: 0.34, dash: '4 2.5', weight: 0.72, rad: 0.13 });

      // 3. Circular arc tangent to vertical at start (center at (Rc, 0), radius Rc)
      const Rc = (x1 * x1 + y1 * y1) / (2 * x1);
      const endAng = Math.atan2(y1, x1 - Rc);
      const circPts = [];
      for (let i = 0; i <= samples; i++) {
        const u = i / samples;
        const ang = Math.PI + (endAng - Math.PI) * u;
        circPts.push({ x: Rc + Rc * Math.cos(ang), y: Rc * Math.sin(ang) });
      }
      tracks.push({ label: 'circle', curve: buildTimingTable(circPts, g), opacity: 0.42, dash: '1.5 2.5', weight: 0.75, rad: 0.135 });

      // 4. Exact cycloid (brachistochrone)
      const cycPts = [];
      for (let i = 0; i <= samples; i++) {
        cycPts.push(cycloidPt(r, (i / samples) * thetaMax));
      }
      const cycCurve = buildTimingTable(cycPts, g);
      cycCurve.T = tCycloid;
      tracks.push({ label: 'cycloid', curve: cycCurve, opacity: 0.85, weight: 1.05, rad: 0.18 });
    }

    // Subtle reference grid / drop frame.
    const dropTop = 0;
    const dropBot = Math.max(y1, 2 * r);
    const leftX = mode === 'tautochrone' ? -Math.PI * r : 0;
    const rightX = mode === 'tautochrone' ? Math.PI * r : x1;
    if (showGrid) {
      out.push({
        g: 0,
        r: false,
        open: true,
        opacity: 0.13,
        dash: '2 4',
        weight: 0.55,
        p: [
          [fx(leftX), fy(dropTop)],
          [fx(rightX), fy(dropTop)],
        ],
      });
      out.push({
        g: 0,
        r: false,
        open: true,
        opacity: 0.13,
        dash: '2 4',
        weight: 0.55,
        p: [
          [fx(leftX), fy(dropBot)],
          [fx(rightX), fy(dropBot)],
        ],
      });
      // Vertical drop marker at start/finish (or center bottom for tautochrone).
      const markX = mode === 'tautochrone' ? 0 : x1;
      out.push({
        g: 0,
        r: false,
        open: true,
        opacity: 0.18,
        dash: '1.5 3',
        weight: 0.55,
        p: [
          [fx(markX), fy(dropTop)],
          [fx(markX), fy(dropBot)],
        ],
      });
    }

    // Smooth periodic physical time mapping:
    // races down for time ∈ [0, π], smoothly rewinds for time ∈ [π, 2π].
    const tMax = mode === 'tautochrone' ? tCycloid : tracks[0].curve.T;
    const phase01 = 0.5 - 0.5 * Math.cos(time);
    const tPhys = phase01 * tMax;
    const dirSign = Math.sin(time);

    // Draw racing guide tracks.
    const trackSegs = 48 + detail * 4;
    tracks.forEach((tr) => {
      const pts = [];
      for (let i = 0; i <= trackSegs; i++) {
        const idx = Math.min(tr.curve.pts.length - 1, Math.round((i / trackSegs) * (tr.curve.pts.length - 1)));
        const q = tr.curve.pts[idx];
        pts.push([fx(q.x), fy(q.y)]);
      }
      out.push({
        g: 0,
        r: false,
        open: true,
        opacity: tr.opacity,
        weight: tr.weight,
        dash: tr.dash,
        p: pts,
      });
    });

    // If tautochrone or both, draw full cycloid arch (in tautochrone mode) and
    // staggered tautochrone beads satisfying exact SHM: cos(θ/2) = cos(θ0/2) cos(ωt).
    const tautoBeads = [];
    if (mode === 'tautochrone') {
      const arch = [];
      for (let i = 0; i <= trackSegs * 2; i++) {
        const th = (i / (trackSegs * 2)) * TAU;
        const q = cycloidPt(r, th);
        arch.push([fx(q.x), fy(q.y)]);
      }
      out.push({ g: 0, r: false, open: true, opacity: 0.72, weight: 0.95, p: arch });

      // Exact symmetric harmonic oscillation across the entire arch:
      // every bead crosses θ = π simultaneously at time = π/2 and 3π/2.
      const cTime = Math.cos(time);
      const trailStep = 0.08;
      for (let b = 0; b < tautoCount; b++) {
        const frac = (b + 1) / (tautoCount + 1);
        const side = b % 2 === 0 ? 1 : -1;
        const th0 = side > 0 ? frac * Math.PI * 0.85 : TAU - frac * Math.PI * 0.85;
        const cosHalf0 = Math.cos(th0 / 2);

        const thAt = (tt) => 2 * Math.acos(Math.max(-1, Math.min(1, cosHalf0 * Math.cos(tt))));
        const pos = cycloidPt(r, thAt(time));
        const trail = [];
        const steps = 10;
        for (let k = 0; k <= steps; k++) {
          const tt = time - ((steps - k) / steps) * trailStep * 4;
          const q = cycloidPt(r, thAt(tt));
          trail.push([fx(q.x), fy(q.y)]);
        }
        out.push({ g: 1, r: false, open: true, opacity: 0.42, weight: 0.85, p: trail });
        tautoBeads.push({ p: [fx(pos.x), fy(pos.y)], rad: 0.13 + 0.04 * (1 - Math.abs(cTime)), opacity: 0.92 });
      }
    } else if (tautoCount > 0) {
      const omega = Math.sqrt(g / (4 * r));
      for (let b = 0; b < tautoCount; b++) {
        const th0 = (0.18 + ((b + 0.5) / tautoCount) * 0.56) * Math.PI;
        const cosHalf0 = Math.cos(th0 / 2);
        const thAt = (tp) => {
          const u = Math.min(tp, tCycloid);
          return 2 * Math.acos(Math.max(-1, Math.min(1, cosHalf0 * Math.cos(omega * u))));
        };
        const pos = cycloidPt(r, thAt(tPhys));
        const trail = [];
        const dtBack = tMax * trailSpan * 0.7;
        const steps = 8;
        for (let k = 0; k <= steps; k++) {
          const tp = Math.max(0, Math.min(tMax, tPhys - dirSign * ((steps - k) / steps) * dtBack));
          const q = cycloidPt(r, thAt(tp));
          trail.push([fx(q.x), fy(q.y)]);
        }
        out.push({ g: 1, r: false, open: true, opacity: 0.35, weight: 0.75, p: trail });
        tautoBeads.push({ p: [fx(pos.x), fy(pos.y)], rad: 0.105, opacity: 0.78 });
      }
    }

    // Racing beads + fading trails + instantaneous isochrone curve.
    const racePositions = [];
    const raceDots = [];
    tracks.forEach((tr) => {
      const tc = Math.min(tPhys, tr.curve.T);
      const pos = sampleAtTime(tr.curve, tc);
      racePositions.push([fx(pos.x), fy(pos.y)]);

      const dtBack = tMax * trailSpan;
      const tTail = Math.max(0, Math.min(tr.curve.T, tc - dirSign * dtBack));
      const t0 = Math.min(tTail, tc);
      const t1 = Math.max(tTail, tc);
      for (let seg = 0; seg < 2; seg++) {
        const a = t0 + ((t1 - t0) * seg) / 2;
        const b = t0 + ((t1 - t0) * (seg + 1)) / 2;
        const raw = sampleRange(tr.curve, a, b, 5).map(([x, y]) => [fx(x), fy(y)]);
        const nearHead = dirSign > 0 ? seg === 1 : seg === 0;
        out.push({
          g: 1,
          r: false,
          open: true,
          opacity: (nearHead ? 0.62 : 0.28) * (tr.label === 'cycloid' ? 1 : 0.72),
          weight: tr.label === 'cycloid' ? 1.15 : 0.8,
          p: raw,
        });
      }

      // Subtle finish tick along the cycloid or pulse ring when arrived.
      raceDots.push({
        p: [fx(pos.x), fy(pos.y)],
        rad: tr.rad,
        opacity: tr.label === 'cycloid' ? 1 : 0.86,
      });
    });

    if (showIsochrone && racePositions.length >= 2) {
      out.push({
        g: 2,
        r: false,
        open: true,
        opacity: 0.34,
        dash: '1.5 2.5',
        weight: 0.7,
        p: racePositions,
      });
    }

    // Start / finish markers (open small crosshairs so they don't occlude).
    const markCross = (x, y, s, op) => {
      out.push({ g: 2, r: false, open: true, opacity: op, weight: 0.85, p: [[x - s, y], [x + s, y]] });
      out.push({ g: 2, r: false, open: true, opacity: op, weight: 0.85, p: [[x, y - s], [x, y + s]] });
    };
    if (mode === 'tautochrone') {
      markCross(fx(Math.PI * r), fy(2 * r), 0.24, 0.7);
      // Small ring at the bottom convergence point.
      const ring = [];
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * TAU;
        ring.push([fx(Math.PI * r) + Math.cos(a) * 0.32, fy(2 * r) + Math.sin(a) * 0.32]);
      }
      const pulse = Math.pow(1 - Math.abs(Math.cos(time)), 3);
      out.push({ g: 2, r: false, open: true, opacity: 0.22 + 0.5 * pulse, weight: 0.75, p: ring });
    } else {
      markCross(fx(0), fy(0), 0.2, 0.65);
      markCross(fx(x1), fy(y1), 0.24, 0.75);
      // Small finish ring that glows when the cycloid bead arrives.
      const arrived = Math.max(0, 1 - Math.abs(tPhys - tCycloid) / (tMax * 0.08));
      const ring = [];
      for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * TAU;
        ring.push([fx(x1) + Math.cos(a) * (0.28 + 0.14 * arrived), fy(y1) + Math.sin(a) * (0.28 + 0.14 * arrived)]);
      }
      out.push({ g: 2, r: false, open: true, opacity: 0.28 + 0.55 * arrived, weight: 0.8, p: ring });
    }

    // Draw beads on top.
    for (const b of tautoBeads) {
      out.push({ g: 3, dot: true, solid: true, rad: b.rad, opacity: b.opacity, p: [b.p] });
    }
    for (const d of raceDots) {
      out.push({ g: 4, dot: true, solid: true, rad: d.rad, opacity: d.opacity, p: [d.p] });
    }

    const tRamp = mode === 'tautochrone' ? tCycloid : tracks[0].curve.T;
    return {
      mode,
      gravityName: grav.name,
      g,
      tCycloid,
      tRamp,
      ratio: tRamp / tCycloid,
      tautoCount,
      dropAngleDeg: Math.round((thetaMax * 180) / Math.PI),
      isochrone: showIsochrone,
    };
  },
};
