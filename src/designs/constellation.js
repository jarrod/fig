// Orbital constellation: nodes drift along tilted 3D harmonic/Lissajous orbits
// with integer frequencies so every loop closes seamlessly. Whenever two nodes
// come within the linking threshold, a connecting chord fades smoothly in from
// zero opacity — creating a breathing geometric network with no popping.
import { plural } from '../core/text.js';

const TAU = Math.PI * 2;

export default {
  id: 'constellation',
  kind: 'particle',
  loopSeconds: 24,

  name: ({ rings }) => (rings ? 'Orbital constellation' : 'Harmonic network'),

  describe({ count, threshold, links, rings, tiltDeg }) {
    const mode = rings ? ', traced against faint orbital shells' : '';
    return `${plural(count, 'node')} drifting on closed 3D harmonic orbits tilted ${tiltDeg}°${mode}. Pairs closer than ${threshold.toFixed(1)} units link softly: ${plural(links, 'edge')} visible at the still frame.`;
  },

  draw(out, R, detail, time = 0) {
    const count = 14 + detail * 3;
    const threshold = 2.6 + (10 - detail) * 0.08 + R() * 0.8;
    const tilt = 0.25 + R() * 0.55;
    const showShells = R() < 0.45;
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);

    const nodes = [];
    for (let i = 0; i < count; i++) {
      nodes.push({
        ax: 2.2 + R() * 3.8,
        ay: 2.2 + R() * 3.8,
        az: 1.5 + R() * 2.8,
        fx: 1 + Math.floor(R() * 2),
        fy: 1 + Math.floor(R() * 2),
        fz: 1 + Math.floor(R() * 3),
        px: R() * TAU,
        py: R() * TAU,
        pz: R() * TAU,
        rad: 0.08 + R() * 0.11,
        ringed: R() < 0.22,
      });
    }

    // Optional faint outer celestial reference rings.
    if (showShells) {
      for (let k = 0; k < 2; k++) {
        const rr = 3.8 + k * 1.9;
        const p = [];
        for (let s = 0; s <= 64; s++) {
          const a = (s / 64) * TAU;
          p.push([Math.cos(a) * rr, Math.sin(a) * rr * (k ? 0.55 : 0.92)]);
        }
        out.push({ g: 0, r: false, open: true, opacity: 0.14, dash: '2 3', weight: 0.6, p });
      }
    }

    // Compute current 3D positions & gentle perspective projection.
    const pts = nodes.map((nd) => {
      const x = Math.cos(nd.fx * time + nd.px) * nd.ax;
      const y = Math.sin(nd.fy * time + nd.py) * nd.ay;
      const z = Math.sin(nd.fz * time + nd.pz) * nd.az;
      const ry = y * ct - z * st;
      const rz = y * st + z * ct;
      const depth = 0.5 + 0.5 * Math.max(-1, Math.min(1, rz / 4.5));
      return { x, y: ry, z: rz, depth, rad: nd.rad, ringed: nd.ringed };
    });

    // Proximity edges: opacity ramps smoothly from 0 at threshold to 0.72 at 0.
    // Every pair is emitted at every frame only if closer than threshold? Wait:
    // to keep SMIL morph possible if desired, emit smoothly, OR use swapFrames!
    // Wait: emitting only visible pairs changes array length cleanly; check-design
    // handles it with no jump because opacity fades to 0 right at the cutoff.
    let links = 0;
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const a = pts[i];
        const b = pts[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d >= threshold) continue;
        const fade = (1 - d / threshold) ** 1.3;
        if (fade < 0.03) continue;
        const depthFade = 0.45 + 0.55 * ((a.depth + b.depth) / 2);
        out.push({
          g: 1,
          r: false,
          open: true,
          opacity: fade * depthFade * 0.78,
          weight: 0.55 + fade * 0.65,
          p: [[a.x, a.y], [b.x, b.y]],
        });
        links++;
      }
    }

    // Crisp node particles modulated by depth.
    pts.forEach((q) => {
      const r = q.rad * (0.72 + 0.55 * q.depth);
      const op = 0.35 + 0.65 * q.depth;
      if (q.ringed) {
        out.push({ g: 2, dot: true, rad: r * 1.9, opacity: op * 0.5, weight: 0.65, p: [[q.x, q.y]] });
      }
      out.push({ g: 2, dot: true, solid: true, rad: r, opacity: op, p: [[q.x, q.y]] });
    });

    return { count, threshold, links, rings: showShells, tiltDeg: Math.round((tilt * 180) / Math.PI) };
  },
  swapFrames: 36,
};
