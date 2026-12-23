// Lagrange & Trojan orbits in the rotating frame of a star–planet pair:
// effective (Roche) equipotential contours traced with marching squares,
// L1–L5 equilibrium markers, and swarms of Trojan particles librating in
// tadpole and horseshoe paths around L4 and L5.
import { contourLines } from '../core/marching.js';
import { plural } from '../core/text.js';

const TAU = Math.PI * 2;
const potentialCache = new Map();

// Effective potential of the circular restricted three-body problem in the
// co-rotating frame (primary at (−μ, 0), secondary at (1 − μ, 0)).
function rocheField(mu, n, span) {
  const key = `${mu.toFixed(4)}:${n}:${span}`;
  if (potentialCache.has(key)) return potentialCache.get(key);
  const f = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    const y = -span + (2 * span * j) / (n - 1);
    for (let i = 0; i < n; i++) {
      const x = -span + (2 * span * i) / (n - 1);
      const r1 = Math.sqrt((x + mu) ** 2 + y * y + 0.002);
      const r2 = Math.sqrt((x - 1 + mu) ** 2 + y * y + 0.002);
      const u = -(1 - mu) / r1 - mu / r2 - 0.5 * (x * x + y * y);
      f[j * n + i] = Math.max(-4.5, u);
    }
  }
  if (potentialCache.size > 16) potentialCache.clear();
  potentialCache.set(key, f);
  return f;
}

export default {
  id: 'lagrange',
  kind: 'orbit',
  loopSeconds: 22,

  name: () => 'Lagrange & Trojans',

  describe({ mu, trojans, horseshoes, levels, tiltDeg }) {
    const hs = horseshoes ? ` and ${plural(horseshoes, 'horseshoe particle')} swinging behind the star` : '';
    return `Effective potential contours around a binary mass ratio μ = ${mu.toFixed(3)} (${levels} Roche levels), marking equilibrium points L1–L5. ${plural(trojans, 'Trojan particle')} librate around L4 and L5${hs}, rotated ${tiltDeg}°.`;
  },

  draw(out, R, detail, time = 0) {
    const mu = 0.06 + R() * 0.14;
    const rot = R() * TAU;
    const levels = 6 + Math.floor(detail * 0.7);
    const trojans = 8 + detail * 4;
    const horseshoes = Math.max(0, Math.floor(detail / 2) + (R() < 0.5 ? 1 : 0));
    const span = 1.65;
    const n = 56;
    const cr = Math.cos(rot);
    const sr = Math.sin(rot);
    const to = ([x, y]) => [(x * cr - y * sr) * 4, (x * sr + y * cr) * 4];

    const field = rocheField(mu, n, span);
    const scale = (2 * span) / (n - 1);
    const toWorld = ([i, j]) => to([-span + i * scale, -span + j * scale]);

    // Equipotential levels clustered nicely around the L1..L5 saddle/max values.
    const vals = [];
    for (let k = 0; k < levels; k++) {
      const t = k / (levels - 1);
      vals.push(-1.42 - t * 0.92);
    }
    vals.forEach((v, idx) => {
      for (const line of contourLines(field, n, n, v)) {
        if (line.length < 4) continue;
        out.push({
          g: 0,
          r: false,
          open: true,
          opacity: 0.18 + 0.18 * (idx % 2 === 0 ? 1 : 0.45),
          weight: idx === 0 ? 0.9 : 0.65,
          p: line.map(toWorld),
        });
      }
    });

    // Primary and secondary positions.
    const p1 = to([-mu, 0]);
    const p2 = to([1 - mu, 0]);

    // Approximate L1, L2, L3 along x-axis, exact L4 and L5 at 60° equilateral.
    const rh = (mu / 3) ** (1 / 3);
    const l1 = to([1 - mu - rh, 0]);
    const l2 = to([1 - mu + rh, 0]);
    const l3 = to([-(1 + (5 / 12) * mu), 0]);
    const l4 = to([0.5 - mu, Math.sqrt(3) / 2]);
    const l5 = to([0.5 - mu, -Math.sqrt(3) / 2]);

    // Faint equilateral guide triangle star–planet–L4 and L5.
    out.push({ g: 1, r: false, open: true, opacity: 0.24, dash: '2 2.5', weight: 0.65, p: [p1, l4, p2, l5, p1] });

    // Trojan swarm librating on tadpole orbits around L4 (+1) and L5 (-1).
    for (let k = 0; k < trojans; k++) {
      const side = k % 2 === 0 ? 1 : -1;
      const a0 = side * (Math.PI / 3);
      const lib = 0.08 + R() * 0.34;
      const rad = 0.04 + R() * 0.055;
      const radOff = (R() - 0.5) * 0.07;
      const phase = R() * TAU;
      const freq = R() < 0.7 ? 1 : 2;
      const ptAt = (t) => {
        const ang = a0 + lib * Math.sin(freq * t + phase);
        const rr = 1 + radOff + 0.035 * Math.cos(freq * t + phase) * side;
        return to([rr * Math.cos(ang) - mu, rr * Math.sin(ang)]);
      };
      // Short fading velocity arc behind each Trojan.
      const q0 = ptAt(time - 0.18);
      const q1 = ptAt(time);
      out.push({ g: 2, r: false, open: true, opacity: 0.34, weight: 0.7, p: [q0, q1] });
      out.push({ g: 2, dot: true, solid: true, rad: rad * 4 * 0.32, opacity: 0.85, p: [q1] });
    }

    // Horseshoe particles swinging smoothly from near L4 around L3 to near L5 and back.
    for (let k = 0; k < horseshoes; k++) {
      const phase = R() * TAU;
      const amp = 1.9 + R() * 0.45;
      const dr = 0.07 + R() * 0.05;
      const hsAt = (t) => {
        const ang = Math.PI + amp * Math.sin(t + phase);
        const rr = 1 + dr * Math.cos(t + phase);
        return to([rr * Math.cos(ang) - mu, rr * Math.sin(ang)]);
      };
      const tail = [];
      for (let m = 0; m <= 6; m++) tail.push(hsAt(time - 0.38 + (0.38 * m) / 6));
      out.push({ g: 2, r: false, open: true, opacity: 0.42, weight: 0.75, p: tail });
      out.push({ g: 2, dot: true, rad: 0.09, opacity: 0.9, p: [hsAt(time)] });
    }

    // Equilibrium markers L1..L5.
    for (const q of [l1, l2, l3]) out.push({ g: 3, dot: true, rad: 0.1, opacity: 0.65, weight: 0.7, p: [q] });
    for (const q of [l4, l5]) {
      out.push({ g: 3, dot: true, rad: 0.2, opacity: 0.7, weight: 0.75, p: [q] });
      out.push({ g: 3, dot: true, solid: true, rad: 0.06, opacity: 0.95, p: [q] });
    }

    // Primary star and secondary planet.
    out.push({ g: 4, dot: true, rad: 0.5, opacity: 0.35, weight: 0.75, p: [p1] });
    out.push({ g: 4, dot: true, solid: true, rad: 0.32, opacity: 1, p: [p1] });
    out.push({ g: 4, dot: true, rad: 0.28, opacity: 0.4, weight: 0.75, p: [p2] });
    out.push({ g: 4, dot: true, solid: true, rad: 0.16, opacity: 1, p: [p2] });

    return { mu, trojans, horseshoes, levels, tiltDeg: Math.round((rot * 180) / Math.PI) };
  },
};
