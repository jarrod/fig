// Normal modes of coupled springs: 1D mass-spring chains (transverse or
// longitudinal) and 2D isometric spring lattices oscillating in exact
// analytical standing-wave eigenmode superpositions. Integer harmonic
// frequencies create crisp beating envelopes and strictly seamless loops.
import { project } from '../core/geometry.js';

const TAU = Math.PI * 2;

// Build a helical zigzag spring polyline between two 2D points (x0, y0) and (x1, y1).
function springPts(x0, y0, x1, y1, coils, amp) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const lead = Math.min(0.18, len * 0.16);
  const inner = Math.max(0.05, len - lead * 2);
  const pts = [[x0, y0], [x0 + ux * lead, y0 + uy * lead]];
  const zig = coils * 2;
  for (let i = 1; i < zig; i++) {
    const f = i / zig;
    const s = lead + f * inner;
    const off = (i % 2 === 1 ? 1 : -1) * amp;
    pts.push([x0 + ux * s + nx * off, y0 + uy * s + ny * off]);
  }
  pts.push([x1 - ux * lead, y1 - uy * lead], [x1, y1]);
  return pts;
}

export default {
  id: 'normalmodes',
  kind: 'particle',
  loopSeconds: 14,

  name: ({ layout, modesLabel }) =>
    layout === '2d'
      ? `2D normal modes (${modesLabel})`
      : layout === 'longitudinal'
        ? `Longitudinal spring chain (${modesLabel})`
        : `Coupled normal modes (${modesLabel})`,

  describe({ layout, masses, modesLabel, ratioLabel, mix, coils }) {
    if (layout === '2d') {
      return `A ${masses}-mass isometric spring lattice beating between standing-wave eigenmodes ${modesLabel} (frequency ratio ${ratioLabel}, blend ${Math.round(mix * 100)}%).`;
    }
    const kind = layout === 'longitudinal' ? 'longitudinal compression waves' : 'transverse standing waves';
    return `${masses} coupled masses linked by ${coils}-coil springs executing ${kind}, superposing modes ${modesLabel} (ratio ${ratioLabel}, blend ${Math.round(mix * 100)}%).`;
  },

  draw(out, R, detail, time = 0) {
    const pick = R();
    const layout = pick < 0.36 ? 'transverse' : pick < 0.66 ? 'longitudinal' : '2d';
    const mix = 0.25 + R() * 0.5;
    const ph1 = R() * TAU;
    const ph2 = R() * TAU;
    const showEq = R() < 0.72;

    if (layout === '2d') {
      const nx = 6 + Math.min(5, Math.floor(detail * 0.55));
      const ny = nx;
      const m1 = 1 + Math.floor(R() * 2);
      const n1 = 1 + Math.floor(R() * 2);
      const m2 = m1 === 1 && n1 === 1 ? 2 : 1 + Math.floor(R() * 3);
      const n2 = m2 === m1 ? Math.min(3, n1 + 1) : 1 + Math.floor(R() * 2);
      const f1 = 1 + Math.floor(R() * 2);
      const f2 = f1 + 1 + Math.floor(R() * 2);
      const amp = 1.55 + R() * 0.85;
      const side = 10.6;

      // Subtle dashed equilibrium boundary frame.
      if (showEq) {
        const frame = [
          project(0, 0, 0),
          project(side, 0, 0),
          project(side, side, 0),
          project(0, side, 0),
          project(0, 0, 0),
        ];
        out.push({ g: 0, r: false, open: true, opacity: 0.16, dash: '2 3', weight: 0.6, p: frame });
      }

      const nodes = [];
      for (let j = 0; j < ny; j++) {
        const row = [];
        const uy = j / (ny - 1);
        for (let i = 0; i < nx; i++) {
          const ux = i / (nx - 1);
          const s1 = Math.sin(m1 * Math.PI * ux) * Math.sin(n1 * Math.PI * uy) * Math.cos(f1 * time + ph1);
          const s2 = Math.sin(m2 * Math.PI * ux) * Math.sin(n2 * Math.PI * uy) * Math.cos(f2 * time + ph2);
          const z = amp * ((1 - mix) * s1 + mix * s2);
          row.push({ z, p: project(ux * side, uy * side, z) });
        }
        nodes.push(row);
      }

      // Row and column taut spring links.
      for (let j = 0; j < ny; j++) {
        out.push({
          g: 1,
          r: false,
          open: true,
          opacity: 0.34,
          weight: 0.68,
          p: nodes[j].map((q) => q.p),
        });
      }
      for (let i = 0; i < nx; i++) {
        const col = [];
        for (let j = 0; j < ny; j++) col.push(nodes[j][i].p);
        out.push({
          g: 1,
          r: false,
          open: true,
          opacity: 0.3,
          weight: 0.64,
          p: col,
        });
      }

      // Mass dots modulated by displacement magnitude.
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const q = nodes[j][i];
          const edge = i === 0 || j === 0 || i === nx - 1 || j === ny - 1;
          const u = Math.min(1, Math.abs(q.z) / amp);
          out.push({
            g: 2,
            dot: true,
            solid: true,
            rad: edge ? 0.08 : 0.11 + 0.11 * u,
            opacity: edge ? 0.45 : 0.42 + 0.56 * u,
            p: [q.p],
          });
        }
      }

      return {
        layout,
        masses: nx * ny,
        modesLabel: `${m1},${n1}+${m2},${n2}`,
        ratioLabel: `${f1}:${f2}`,
        mix,
        coils: 0,
      };
    }

    // 1D stacked chains: show the two pure eigenmodes subtly above/below OR
    // the rich beating superposition in the center (for crisp comparison).
    const massCount = 7 + Math.min(7, Math.floor(detail * 0.7));
    const n1 = 1 + Math.floor(R() * 2);
    const n2 = n1 + 1 + Math.floor(R() * 2);
    const f1 = 1 + Math.floor(R() * 2);
    const f2 = f1 + 1 + Math.floor(R() * 2);
    const coils = 3 + Math.floor(R() * 2);
    const amp = layout === 'transverse' ? 1.15 + R() * 0.45 : 0.52 + R() * 0.22;
    const span = 11.4;
    const tilt = (R() - 0.5) * 0.28;
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    const xf = (x, y) => [x * ct - y * st, x * st + y * ct];

    const rows =
      detail >= 4
        ? [
            { y: -2.55, a1: 1, a2: 0, opacity: 0.46, scale: 0.72, weight: 0.68 },
            { y: 0, a1: 1 - mix, a2: mix, opacity: 0.96, scale: 1.0, weight: 0.95 },
            { y: 2.55, a1: 0, a2: 1, opacity: 0.46, scale: 0.72, weight: 0.68 },
          ]
        : [{ y: 0, a1: 1 - mix, a2: mix, opacity: 0.96, scale: 1.0, weight: 0.95 }];

    const stepX = span / (massCount + 1);
    const xLeft = -span / 2;

    rows.forEach((row) => {
      const yBase = row.y;
      const pts = [];
      for (let i = 0; i <= massCount + 1; i++) {
        const u = i / (massCount + 1);
        const ex = xLeft + i * stepX;
        const m1v = Math.sin(n1 * Math.PI * u) * Math.cos(f1 * time + ph1);
        const m2v = Math.sin(n2 * Math.PI * u) * Math.cos(f2 * time + ph2);
        const disp = amp * row.scale * (row.a1 * m1v + row.a2 * m2v);
        if (layout === 'longitudinal') {
          pts.push({ x: ex + disp, y: yBase, d: Math.abs(disp) });
        } else {
          pts.push({ x: ex, y: yBase + disp, d: Math.abs(disp) });
        }
      }

      // Dashed equilibrium axis.
      if (showEq) {
        out.push({
          g: 0,
          r: false,
          open: true,
          opacity: 0.16 * row.opacity,
          dash: '2 3',
          weight: 0.55,
          p: [xf(xLeft, yBase), xf(xLeft + span, yBase)],
        });
      }

      // Fixed end-wall brackets.
      for (const wallX of [xLeft, xLeft + span]) {
        const wh = 0.55 * row.scale;
        out.push({
          g: 0,
          r: false,
          open: true,
          opacity: 0.6 * row.opacity,
          weight: 1.15,
          p: [xf(wallX, yBase - wh), xf(wallX, yBase + wh)],
        });
      }

      // Helical zigzag springs connecting every adjacent pair.
      const springAmp = (layout === 'longitudinal' ? 0.22 : 0.14) * row.scale;
      for (let i = 0; i <= massCount; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        const stretch = Math.min(1.5, Math.max(0.55, dist / stepX));
        const coilPts = springPts(a.x, a.y, b.x, b.y, coils, springAmp / Math.sqrt(stretch)).map(([x, y]) => xf(x, y));
        out.push({
          g: 1,
          r: false,
          open: true,
          opacity: row.opacity * (layout === 'longitudinal' ? 0.45 + 0.45 * (1 / stretch) : 0.72),
          weight: row.weight * 0.85,
          p: coilPts,
        });
      }

      // Solid mass dots.
      for (let i = 1; i <= massCount; i++) {
        const q = pts[i];
        const u = Math.min(1, q.d / Math.max(0.01, amp * row.scale));
        out.push({
          g: 2,
          dot: true,
          solid: true,
          rad: (0.13 + 0.08 * u) * row.scale,
          opacity: Math.min(1, row.opacity * (0.62 + 0.38 * u)),
          p: [xf(q.x, q.y)],
        });
      }
    });

    return {
      layout,
      masses: massCount,
      modesLabel: `n=${n1}+${n2}`,
      ratioLabel: `${f1}:${f2}`,
      mix,
      coils,
    };
  },
};
