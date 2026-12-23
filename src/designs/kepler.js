// Keplerian orrery: planets on inclined ellipses sharing a focus at the
// star, solving Kepler's equation M = E − e sin E by Newton–Raphson so bodies
// speed up at periapsis and slow down at apoapsis. Integer orbital frequencies
// keep every planet returning to its exact starting point each loop.
import { plural } from '../core/text.js';

const TAU = Math.PI * 2;
const RESONANCES = [
  [1, 2, 3, 4],
  [1, 2, 4, 8],
  [1, 2, 3, 5],
  [2, 3, 4, 6],
  [1, 3, 4, 6],
  [1, 2, 4, 6],
  [2, 3, 5, 7],
];

// Solves Kepler's equation M = E − e sin E for eccentric anomaly E.
function solveKepler(M, e) {
  let E = M;
  for (let i = 0; i < 6; i++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1 - e * Math.cos(E);
    E -= f / fp;
  }
  return E;
}

// 3D tilted ellipse point projected softly onto 2D.
function makeProject(tilt, yaw) {
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  return (x, y) => {
    const rx = x * cy - y * sy;
    const ry = x * sy + y * cy;
    return [rx, ry * ct + rx * 0 * st];
  };
}

function orbitPoint(p, E, proj) {
  const ox = p.a * (Math.cos(E) - p.e);
  const oy = p.b * Math.sin(E);
  const x = ox * p.cw - oy * p.sw;
  const y = ox * p.sw + oy * p.cw;
  return proj(x, y);
}

export default {
  id: 'kepler',
  kind: 'orbit',
  loopSeconds: 24,

  name: ({ resonant }) => (resonant ? 'Resonant orrery' : 'Keplerian orrery'),

  describe({ count, ratio, maxE, tiltDeg, chords, sector }) {
    const sweep = sector ? ', with equal-area sweep lines fanning from the star' : '';
    const web = chords ? ` Resonance chords trace ${chords} instantaneous alignments between bodies.` : '';
    return `${plural(count, 'planet')} on elliptical orbits in a ${ratio} mean-motion resonance around a shared focus, tilted ${tiltDeg}° from face-on. The most eccentric orbit reaches e = ${maxE.toFixed(2)}, speeding through periapsis under Kepler's equation${sweep}.${web}`;
  },

  draw(out, R, detail, time = 0) {
    const count = Math.min(7, 3 + Math.floor(detail / 2));
    const baseRatio = RESONANCES[Math.floor(R() * RESONANCES.length)];
    const tilt = 0.25 + R() * 0.85;
    const yaw = R() * TAU;
    const proj = makeProject(tilt, yaw);
    const maxEcc = 0.18 + R() * 0.34;
    const showChords = R() < 0.72;
    const showSector = R() < 0.55;
    const dir = R() < 0.5 ? 1 : -1;
    const chordPairs = showChords ? Math.min(3, count - 1) : 0;

    // Pick orbital frequencies from outer (slowest) to inner (fastest).
    const freqs = [];
    for (let i = 0; i < count; i++) {
      freqs.push(baseRatio[i] ?? baseRatio[baseRatio.length - 1] + (i - baseRatio.length + 1) * 2);
    }
    // Reverse so inner planets orbit faster.
    freqs.reverse();

    const planets = [];
    let maxE = 0;
    for (let i = 0; i < count; i++) {
      const a = 1.6 + i * 1.15 + R() * 0.2;
      const e = Math.min(0.62, maxEcc * (0.4 + 0.6 * R()) * (i % 2 === 0 ? 1 : 0.72));
      maxE = Math.max(maxE, e);
      const b = a * Math.sqrt(1 - e * e);
      const w = R() * TAU;
      const phase = R() * TAU;
      const rad = 0.11 + (0.04 + R() * 0.08) * (i === count - 1 ? 1.2 : 1);
      planets.push({
        a,
        b,
        e,
        cw: Math.cos(w),
        sw: Math.sin(w),
        freq: freqs[i] * dir,
        phase,
        rad,
        ringed: R() < 0.22 && i >= 1,
      });
    }

    // Orbit tracks (subtle elliptical paths, alternating dashed/solid for rhythm).
    const segs = 72 + detail * 4;
    planets.forEach((p, idx) => {
      const ring = [];
      for (let s = 0; s <= segs; s++) ring.push(orbitPoint(p, (s / segs) * TAU, proj));
      out.push({
        g: 0,
        r: false,
        open: true,
        opacity: 0.26 + 0.14 * (idx % 2),
        weight: 0.72,
        dash: idx % 3 === 1 ? '2 3' : undefined,
        p: ring,
      });
    });

    // Compute current positions and trailing arcs.
    const positions = [];
    const trailSteps = 12;
    let sectorIndex = 0;
    planets.forEach((p, idx) => {
      if (p.e > planets[sectorIndex].e) sectorIndex = idx;
      const M = p.phase + p.freq * time;
      const E = solveKepler(M, p.e);
      positions.push(orbitPoint(p, E, proj));

      // Fading velocity trail behind each planet.
      const tailSpan = 0.55 / Math.max(1, Math.abs(p.freq) * 0.55);
      for (let s = 0; s < 3; s++) {
        const t0 = time - ((s + 1) * tailSpan) / 3;
        const t1 = time - (s * tailSpan) / 3;
        const arc = [];
        const steps = Math.max(4, Math.floor(trailSteps / 3));
        for (let k = 0; k <= steps; k++) {
          const tt = t0 + ((t1 - t0) * k) / steps;
          arc.push(orbitPoint(p, solveKepler(p.phase + p.freq * tt, p.e), proj));
        }
        out.push({
          g: 1,
          r: false,
          open: true,
          opacity: 0.2 + 0.24 * (2 - s),
          weight: 0.75 + 0.25 * (2 - s),
          p: arc,
        });
      }
    });

    // Equal-area swept sector (Kepler's second law) for the most eccentric orbit.
    if (showSector) {
      const sp = planets[sectorIndex];
      const dt = 0.22;
      const rays = 5;
      for (let r = 0; r <= rays; r++) {
        const tt = time - dt + (dt * 2 * r) / rays;
        const q = orbitPoint(sp, solveKepler(sp.phase + sp.freq * tt, sp.e), proj);
        out.push({ g: 1, r: false, open: true, opacity: 0.14 + 0.12 * (r === 0 || r === rays ? 1 : 0), weight: 0.65, p: [[0, 0], q] });
      }
    }

    // Resonance chords connecting adjacent pairs of bodies at this instant.
    const resonant = count >= 3;
    for (let i = 0; i < chordPairs; i++) {
      const a = positions[i];
      const b = positions[(i + 1) % count];
      out.push({ g: 2, r: false, open: true, opacity: 0.24, dash: '1.5 2.5', weight: 0.65, p: [a, b] });
    }

    // Central star (halo ring + solid core).
    out.push({ g: 3, dot: true, rad: 0.56, opacity: 0.3, weight: 0.7, p: [[0, 0]] });
    out.push({ g: 3, dot: true, solid: true, rad: 0.34, opacity: 1, p: [[0, 0]] });

    // Planet bodies (solid core, optional hollow ring halo for ringed worlds).
    planets.forEach((p, idx) => {
      const q = positions[idx];
      if (p.ringed) {
        out.push({ g: 4, dot: true, rad: p.rad * 1.9, opacity: 0.55, weight: 0.7, p: [q] });
      }
      out.push({ g: 4, dot: true, solid: true, rad: p.rad, opacity: 0.96, p: [q] });
    });

    return {
      count,
      resonant,
      ratio: freqs.slice().reverse().join(':'),
      maxE,
      tiltDeg: Math.round((tilt * 180) / Math.PI),
      chords: chordPairs,
      sector: showSector,
    };
  },
};
