// Binary star system: two stars of unequal mass orbiting their shared
// barycenter on opposing Keplerian ellipses, encircled by circumbinary planets
// (and an orbiting moon). Shows the barycenter cross, subtle orbital tracks,
// fading velocity arcs, and star-to-star tether.
import { plural } from '../core/text.js';

const TAU = Math.PI * 2;

function solveKepler(M, e) {
  let E = M;
  for (let i = 0; i < 6; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  return E;
}

export default {
  id: 'binary',
  kind: 'orbit',
  loopSeconds: 24,

  name: ({ moons }) => (moons ? 'Binary system & moon' : 'Binary star system'),

  describe({ ratio, ecc, planets, moons, tiltDeg }) {
    const moonText = moons ? `, one carrying ${plural(moons, 'moon')}` : '';
    return `Two stars with mass ratio ${ratio.toFixed(2)}:1 orbit their shared barycenter on opposing ellipses (e = ${ecc.toFixed(2)}), circled by ${plural(planets, 'circumbinary planet')}${moonText} at ${tiltDeg}° tilt.`;
  },

  draw(out, R, detail, time = 0) {
    const massRatio = 0.35 + R() * 0.58; // m2 / m1
    const ecc = 0.15 + R() * 0.42;
    const tilt = 0.25 + R() * 0.65;
    const rot = R() * TAU;
    const binaryFreq = 3 + Math.floor(R() * 2);
    const planets = Math.min(4, 1 + Math.floor(detail / 3));
    const hasMoon = R() < 0.72;
    const moonFreq = 6 + Math.floor(R() * 3);

    const sep = 2.6 + R() * 0.8;
    const a1 = (sep * massRatio) / (1 + massRatio);
    const a2 = sep - a1;
    const phase0 = R() * TAU;
    const cr = Math.cos(rot);
    const sr = Math.sin(rot);
    const ct = Math.cos(tilt);
    const proj = (x, y) => [(x * cr - y * sr), (x * sr + y * cr) * ct];

    const starPos = (a, flip, t) => {
      const E = solveKepler(phase0 + binaryFreq * t, ecc);
      const ox = a * (Math.cos(E) - ecc) * flip;
      const oy = a * Math.sqrt(1 - ecc * ecc) * Math.sin(E) * flip;
      return proj(ox, oy);
    };

    // Binary star ellipses.
    const segs = 72;
    for (const [a, flip] of [[a1, 1], [a2, -1]]) {
      const ring = [];
      for (let i = 0; i <= segs; i++) {
        const E = (i / segs) * TAU;
        ring.push(proj(a * (Math.cos(E) - ecc) * flip, a * Math.sqrt(1 - ecc * ecc) * Math.sin(E) * flip));
      }
      out.push({ g: 0, r: false, open: true, opacity: 0.3, dash: '2 2.5', weight: 0.72, p: ring });
    }

    // Subtle barycenter cross.
    out.push({ g: 0, r: false, open: true, opacity: 0.32, weight: 0.65, p: [[-0.25, 0], [0.25, 0]] });
    out.push({ g: 0, r: false, open: true, opacity: 0.32, weight: 0.65, p: [[0, -0.25], [0, 0.25]] });

    // Current star positions and tether line.
    const s1 = starPos(a1, 1, time);
    const s2 = starPos(a2, -1, time);
    out.push({ g: 1, r: false, open: true, opacity: 0.42, dash: '1.5 2', weight: 0.75, p: [s1, s2] });

    // Fading star trails.
    for (const [a, flip] of [[a1, 1], [a2, -1]]) {
      for (let k = 0; k < 3; k++) {
        const t0 = time - ((k + 1) * 0.24) / 3;
        const t1 = time - (k * 0.24) / 3;
        const arc = [];
        for (let m = 0; m <= 5; m++) arc.push(starPos(a, flip, t0 + ((t1 - t0) * m) / 5));
        out.push({ g: 1, r: false, open: true, opacity: 0.2 + 0.22 * (2 - k), weight: 0.8 + 0.2 * (2 - k), p: arc });
      }
    }

    // Circumbinary planets.
    const planetSpecs = [];
    let moons = 0;
    for (let i = 0; i < planets; i++) {
      const a = sep * 1.18 + i * 1.25 + R() * 0.25;
      const e = 0.04 + R() * 0.14;
      const freq = i === 0 ? 2 : 1;
      const ph = R() * TAU;
      const w = R() * TAU;
      const spec = { a, e, freq, ph, cw: Math.cos(w), sw: Math.sin(w), rad: 0.13 + R() * 0.08, moon: hasMoon && i === planets - 1 };
      if (spec.moon) moons = 1;
      planetSpecs.push(spec);
    }

    const planetAt = (sp, t) => {
      const E = solveKepler(sp.ph + sp.freq * t, sp.e);
      const ox = sp.a * (Math.cos(E) - sp.e);
      const oy = sp.a * Math.sqrt(1 - sp.e * sp.e) * Math.sin(E);
      return [ox * sp.cw - oy * sp.sw, ox * sp.sw + oy * sp.cw];
    };

    planetSpecs.forEach((sp, i) => {
      const ring = [];
      for (let m = 0; m <= segs; m++) {
        const E = (m / segs) * TAU;
        const ox = sp.a * (Math.cos(E) - sp.e);
        const oy = sp.a * Math.sqrt(1 - sp.e * sp.e) * Math.sin(E);
        ring.push(proj(ox * sp.cw - oy * sp.sw, ox * sp.sw + oy * sp.cw));
      }
      out.push({ g: 0, r: false, open: true, opacity: 0.24 + 0.1 * (i % 2), weight: 0.7, p: ring });

      // Planet trail.
      for (let k = 0; k < 3; k++) {
        const t0 = time - ((k + 1) * 0.45) / 3;
        const t1 = time - (k * 0.45) / 3;
        const arc = [];
        for (let m = 0; m <= 5; m++) {
          const [px, py] = planetAt(sp, t0 + ((t1 - t0) * m) / 5);
          arc.push(proj(px, py));
        }
        out.push({ g: 1, r: false, open: true, opacity: 0.16 + 0.2 * (2 - k), weight: 0.75 + 0.2 * (2 - k), p: arc });
      }

      const [px, py] = planetAt(sp, time);
      const pp = proj(px, py);

      // Moon and its epicyclic loop around the planet.
      if (sp.moon) {
        const mr = 0.65;
        const mring = [];
        for (let m = 0; m <= 36; m++) {
          const a = (m / 36) * TAU;
          mring.push(proj(px + Math.cos(a) * mr, py + Math.sin(a) * mr));
        }
        out.push({ g: 2, r: false, open: true, opacity: 0.32, dash: '1.5 2', weight: 0.65, p: mring });
        const mp = proj(px + Math.cos(moonFreq * time) * mr, py + Math.sin(moonFreq * time) * mr);
        out.push({ g: 3, dot: true, solid: true, rad: 0.08, opacity: 0.9, p: [mp] });
      }

      out.push({ g: 3, dot: true, solid: true, rad: sp.rad, opacity: 0.95, p: [pp] });
    });

    // Stars (larger primary, smaller secondary, with subtle halo rings).
    const r1 = 0.34;
    const r2 = 0.34 * Math.max(0.55, Math.cbrt(massRatio));
    out.push({ g: 4, dot: true, rad: r1 * 1.55, opacity: 0.32, weight: 0.7, p: [s1] });
    out.push({ g: 4, dot: true, solid: true, rad: r1, opacity: 1, p: [s1] });
    out.push({ g: 4, dot: true, rad: r2 * 1.55, opacity: 0.32, weight: 0.7, p: [s2] });
    out.push({ g: 4, dot: true, solid: true, rad: r2, opacity: 1, p: [s2] });

    return {
      ratio: 1 / massRatio,
      ecc,
      planets,
      moons,
      tiltDeg: Math.round((tilt * 180) / Math.PI),
    };
  },
};
