// Density-wave spiral galaxy (Lin–Shu theory): stars move on concentric
// elliptical orbits whose major axes twist smoothly with radius. Where the
// ellipses crowd together, persistent spiral arms appear while individual
// stars race through them at integer orbital frequencies (faster inside,
// slower outside) so every loop closes seamlessly.
import { plural } from '../core/text.js';

const TAU = Math.PI * 2;

export default {
  id: 'galaxy',
  kind: 'particle',
  loopSeconds: 26,

  name: ({ arms }) => (arms === 2 ? 'Barred spiral galaxy' : `${arms}-arm spiral galaxy`),

  describe({ stars, arms, rings, twist, tiltDeg, ecc }) {
    return `${plural(stars, 'star particle')} orbiting on ${rings} nested ellipses (eccentricity ${ecc.toFixed(2)}) twisting ${twist.toFixed(1)} radians outward to form ${arms} density-wave spiral arms, inclined ${tiltDeg}° from face-on.`;
  },

  draw(out, R, detail, time = 0) {
    const arms = 2 + Math.floor(R() * 3); // 2, 3, or 4 arms
    const rings = 10 + detail;
    const tilt = 0.35 + R() * 0.72;
    const yaw = R() * TAU;
    const twist = (R() < 0.5 ? 1 : -1) * (1.8 + R() * 2.2);
    const ecc = 0.18 + R() * 0.24;
    const showOrbits = R() < 0.45;
    const dir = R() < 0.5 ? 1 : -1;

    const ct = Math.cos(tilt);
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const proj = (x, y) => [x * cy - y * sy, (x * sy + y * cy) * ct];

    const pointOn = (r, e, orient, theta) => {
      const a = r;
      const b = r * (1 - e);
      // Offset angle so arm crests crowd along the spiral.
      const ox = a * Math.cos(theta);
      const oy = b * Math.sin(theta);
      const co = Math.cos(orient);
      const so = Math.sin(orient);
      return proj(ox * co - oy * so, ox * so + oy * co);
    };

    // Optional faint guide ellipses showing the underlying density-wave skeleton.
    if (showOrbits) {
      for (let i = 0; i < rings; i += 2) {
        const u = (i + 1) / rings;
        const r = 0.8 + u * 5.2;
        const e = ecc * (0.4 + 0.6 * Math.sin(u * Math.PI));
        const orient = twist * u;
        const p = [];
        for (let s = 0; s <= 48; s++) p.push(pointOn(r, e, orient, (s / 48) * TAU));
        out.push({ g: 0, r: false, open: true, opacity: 0.14 + 0.08 * (1 - u), weight: 0.6, p });
      }
    }

    // Core bulge halo rings.
    for (let k = 0; k < 2; k++) {
      const br = 0.42 + k * 0.38;
      const p = [];
      for (let s = 0; s <= 32; s++) p.push(proj(Math.cos((s / 32) * TAU) * br, Math.sin((s / 32) * TAU) * br));
      out.push({ g: 0, r: false, open: true, opacity: 0.25 - k * 0.08, weight: 0.65, p });
    }
    out.push({ g: 1, dot: true, solid: true, rad: 0.24, opacity: 0.92, p: [proj(0, 0)] });

    // Stars distributed per ring, denser near arm crossings (cos(arms*θ) > 0).
    let stars = 0;
    for (let i = 0; i < rings; i++) {
      const u = (i + 1) / rings;
      const r = 0.75 + u * 5.3;
      const e = ecc * (0.45 + 0.55 * Math.sin(u * Math.PI));
      // For `arms` density wave symmetry, twist rotates per arm pair.
      const orient = (twist * u) / (arms / 2);
      // Integer orbital frequency: inner rings orbit faster.
      const freq = dir * (u < 0.28 ? 3 : u < 0.65 ? 2 : 1);
      const count = 8 + Math.floor(detail * 1.4) + Math.floor(u * 10);

      for (let j = 0; j < count; j++) {
        // Slight bias toward the arms so the spiral reads strongly.
        const arm = j % arms;
        const jitter = (R() - 0.5) * (TAU / arms) * 0.65;
        const baseTheta = (arm / arms) * TAU + (j * 0.27) / count + jitter;
        const theta = baseTheta + freq * time;
        const dr = (R() - 0.5) * 0.24;
        const q = pointOn(r + dr, e, orient, theta);
        const rad = 0.045 + R() * 0.075 * (1.15 - 0.45 * u);
        // Brighter stars along arm ridges; faint wisps between arms.
        const armBoost = 0.5 + 0.5 * Math.cos(arms * (theta - orient));
        const op = 0.26 + 0.72 * armBoost * (1 - 0.35 * u);
        const hasTail = R() < 0.35;
        if (hasTail) {
          const tail = [];
          const span = (0.18 + R() * 0.14) * dir;
          for (let s = 0; s <= 4; s++) {
            tail.push(pointOn(r + dr, e, orient, theta - span + (span * s) / 4));
          }
          out.push({ g: 1, r: false, open: true, opacity: op * 0.42, weight: 0.65, p: tail });
        }
        out.push({
          g: 2,
          dot: true,
          solid: R() < 0.85,
          rad,
          opacity: op,
          p: [q],
        });
        stars++;
      }
    }

    return {
      stars,
      arms,
      rings,
      twist: Math.abs(twist),
      tiltDeg: Math.round((tilt * 180) / Math.PI),
      ecc,
    };
  },
};
