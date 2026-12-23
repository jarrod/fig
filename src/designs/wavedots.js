// Isometric Gerstner wave lattice: particles arranged on a square, hexagonal
// or polar grid, each riding a small elliptical surface-wave orbit driven by
// interfering plane and radial waves. Dot size, opacity and optional subtle
// spring lines respond to elevation, evoking kinetic water sculptures.
import { project } from '../core/geometry.js';

const TAU = Math.PI * 2;

export default {
  id: 'wavedots',
  kind: 'particle',
  loopSeconds: 16,

  name: ({ layout }) => (layout === 'hex' ? 'Hex wave lattice' : layout === 'polar' ? 'Polar wave field' : 'Wave dot lattice'),

  describe({ layout, count, sources, amp, connected, orbitDeg }) {
    const src = sources === 1 ? 'a single radial wave source' : `${sources} interfering wave sources`;
    const link = connected ? ', linked along lattice rows into flexing ribbons' : '';
    return `${count} particles on a ${layout} isometric grid displaced by ${src} (amplitude ${amp.toFixed(2)}, tilt phase ${orbitDeg}°)${link}.`;
  },

  draw(out, R, detail, time = 0) {
    const layoutPick = R();
    const layout = layoutPick < 0.45 ? 'square' : layoutPick < 0.78 ? 'hex' : 'polar';
    const connected = R() < 0.55;
    const hollow = R() < 0.35;
    const sourceCount = 1 + Math.floor(R() * 3);
    const amp = 0.7 + R() * 0.85;
    const orbit = 0.16 + R() * 0.22;

    const sources = [];
    for (let s = 0; s < sourceCount; s++) {
      sources.push({
        x: 2 + R() * 8,
        y: 2 + R() * 8,
        k: 0.9 + R() * 0.95,
        dir: R() < 0.5 ? 1 : -1,
        ph: R() * TAU,
      });
    }

    const sampleAt = (x, y) => {
      let z = 0;
      let dx = 0;
      let dy = 0;
      for (const s of sources) {
        const vx = x - s.x;
        const vy = y - s.y;
        const d = Math.hypot(vx, vy) || 1;
        const arg = d * s.k - s.dir * time + s.ph;
        z += Math.sin(arg);
        const h = Math.cos(arg) * orbit;
        dx += (vx / d) * h;
        dy += (vy / d) * h;
      }
      const norm = 1 / sourceCount;
      return { z: z * norm, p: project(x + dx * norm, y + dy * norm, z * amp * norm) };
    };

    const gridRows = [];
    let count = 0;

    if (layout === 'polar') {
      const rings = 5 + Math.floor(detail * 0.8);
      for (let r = 1; r <= rings; r++) {
        const rad = (r / rings) * 5.8;
        const n = 6 * r;
        const row = [];
        for (let k = 0; k < n; k++) {
          const a = (k / n) * TAU;
          row.push(sampleAt(6 + Math.cos(a) * rad, 6 + Math.sin(a) * rad));
          count++;
        }
        gridRows.push({ closed: true, row });
      }
    } else {
      const n = 7 + detail;
      const step = 11 / (n - 1);
      for (let j = 0; j < n; j++) {
        const y = 0.5 + j * step;
        const xOff = layout === 'hex' && j % 2 ? step * 0.5 : 0;
        const row = [];
        for (let i = 0; i < n; i++) {
          const x = 0.5 + i * step + xOff;
          if (x > 11.8) continue;
          row.push(sampleAt(x, y));
          count++;
        }
        gridRows.push({ closed: false, row });
      }
    }

    // Subtle connecting lattice lines behind particles.
    if (connected) {
      gridRows.forEach(({ closed, row }) => {
        if (row.length < 2) return;
        const p = closed ? [...row.map((q) => q.p), row[0].p] : row.map((q) => q.p);
        out.push({ g: 0, r: false, open: true, opacity: 0.2, weight: 0.6, p });
      });
    }

    // Elevation-modulated particles.
    gridRows.forEach(({ row }, ri) => {
      row.forEach((pt, ci) => {
        const u = 0.5 + 0.5 * pt.z; // 0..1 crest brightness
        const rad = 0.09 + 0.17 * u;
        const solid = hollow ? (ri + ci) % 3 !== 0 : true;
        out.push({
          g: 1,
          dot: true,
          solid,
          rad,
          opacity: 0.25 + 0.72 * u,
          weight: solid ? undefined : 0.75,
          p: [pt.p],
        });
      });
    });

    return {
      layout,
      count,
      sources: sourceCount,
      amp,
      connected,
      orbitDeg: Math.round(orbit * 180),
    };
  },
};
