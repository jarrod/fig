// Non-orientable surfaces: Möbius strip (1 or 3 half-twists) and Klein bottle
// (figure-8 immersion). Rendered as ruled/grid/helical depth-faded lines with
// glowing solid particle dots gliding along the single-sided loop at double
// parametric speed (u → u + 4π), so every bead traverses both sides of the
// surface and returns seamlessly at 2π.
const TAU = Math.PI * 2;
const deg = (r) => Math.round((r * 180) / Math.PI);

const STYLES = ['ruled', 'grid', 'helical'];

export default {
  id: 'nonorientable',
  kind: 'line',
  loopSeconds: 30,

  name: ({ kind, twists }) => (kind === 'klein' ? 'Klein bottle (figure-8)' : twists === 3 ? 'Triple-twist Möbius strip' : 'Möbius strip'),

  describe({ kind, twists, style, major, width, rulings, loops, beads, elevDeg, azimDeg }) {
    const surf =
      kind === 'klein'
        ? `A figure-8 Klein bottle immersion (tube radius ratio ${major.toFixed(2)})`
        : `A Möbius strip with ${twists === 3 ? 'three half-twists' : 'one half-twist'} (radius ${major.toFixed(2)}, half-width ${width.toFixed(2)})`;
    return `${surf} drawn as a ${style} surface of ${rulings} cross-sections and ${loops} longitudinal curves. ${beads} luminous beads travel the single-sided 4π loop, seen from ${elevDeg}° elevation and ${azimDeg}° azimuth.`;
  },

  draw(out, R, detail, time = 0) {
    const kind = R() < 0.5 ? 'mobius' : 'klein';
    const twists = kind === 'mobius' && R() < 0.35 ? 3 : 1;
    const style = STYLES[Math.floor(R() * STYLES.length)];
    const major = kind === 'klein' ? 2.15 + R() * 0.85 : 2.1 + R() * 0.65;
    const width = kind === 'mobius' ? 0.68 + R() * 0.44 : 1.0;
    const stretchZ = kind === 'klein' ? 0.92 + R() * 0.38 : 1.0;
    const elev0 = 0.42 + R() * 0.58;
    const elevWob = 0.14 + R() * 0.14;
    const azim0 = R() * TAU;
    const spin = R() < 0.5 ? 1 : -1;
    const beadDir = -spin; // counters rotation slightly so screen velocity stays calm and graceful
    const beadCount = 3 + Math.floor(detail * 0.6) + Math.floor(R() * 2);

    const elev = elev0 + elevWob * Math.sin(time);
    const azim = azim0 + spin * time;
    const ce = Math.cos(elev);
    const se = Math.sin(elev);
    const ca = Math.cos(azim);
    const sa = Math.sin(azim);
    const persp = 0.14;

    // Parametric surface point in ℝ³.
    const surface = (u, v) => {
      if (kind === 'mobius') {
        const half = (twists * u) * 0.5;
        const r = major + v * Math.cos(half);
        return [r * Math.cos(u), r * Math.sin(u), v * Math.sin(half)];
      }
      // Classic figure-8 Klein bottle immersion.
      const hu = u * 0.5;
      const ch = Math.cos(hu);
      const sh = Math.sin(hu);
      const sv = Math.sin(v);
      const s2v = Math.sin(2 * v);
      const r = major + ch * sv - sh * s2v;
      return [r * Math.cos(u), r * Math.sin(u), (sh * sv + ch * s2v) * stretchZ];
    };

    const project = (u, v) => {
      const [X, Y, Z] = surface(u, v);
      const rx = ca * X - sa * Y;
      const ry = sa * X + ca * Y;
      const sy = -(ce * Z - se * ry);
      const depth = se * Z + ce * ry;
      const k = 1 / Math.max(0.5, 1 - persp * (depth / (major + 1.2)));
      return [rx * k * 2.2, sy * k * 2.2, depth];
    };

    const dSpan = major + (kind === 'mobius' ? width : 1.5);
    const nearOf = (depth) => Math.max(0, Math.min(1, (depth + dSpan) / (2 * dSpan)));

    const rulings = kind === 'mobius' ? 22 + detail * 4 : 18 + detail * 3;
    const crossSegs = kind === 'mobius' ? 2 : 14 + detail;
    let loops = 0;

    // Cross-sectional rulings / meridian rings.
    if (style === 'ruled' || style === 'grid') {
      const opBase = style === 'ruled' ? 1 : 0.72;
      for (let i = 0; i < rulings; i++) {
        const u = (i / rulings) * TAU;
        const pts = [];
        let dSum = 0;
        for (let j = 0; j <= crossSegs; j++) {
          const v = kind === 'mobius' ? -width + (2 * width * j) / crossSegs : (j / crossSegs) * TAU;
          const p = project(u, v);
          pts.push([p[0], p[1]]);
          dSum += p[2];
        }
        const near = nearOf(dSum / pts.length);
        out.push({
          g: 0,
          r: false,
          open: true,
          opacity: Math.max(0.12, (0.16 + 0.72 * near) * opBase),
          weight: (0.48 + 0.62 * near) * (style === 'ruled' ? 0.95 : 0.72),
          p: pts,
        });
      }
    }

    // Longitudinal curves (continuous single-sided 4π loops!).
    const longSegs = 40 + detail * 4;
    if (kind === 'mobius') {
      const vTracks = style === 'ruled' ? [width] : style === 'grid' ? [0, width * 0.55, width] : [width * 0.3, width * 0.68, width];
      loops = vTracks.length;
      const twistShift = style === 'helical' ? 1 : 0;
      const chunks = 4;
      const chunkLen = Math.ceil(longSegs / chunks);
      vTracks.forEach((vBase, idx) => {
        const isEdge = Math.abs(vBase - width) < 0.01;
        // Tracing u from 0 to 4π closes the single-sided boundary/loop continuously.
        for (let c = 0; c < chunks; c++) {
          const j0 = c * chunkLen;
          const j1 = Math.min(longSegs, (c + 1) * chunkLen);
          if (j1 <= j0) continue;
          const pts = [];
          let dSum = 0;
          for (let j = j0; j <= j1; j++) {
            const u = (j / longSegs) * (TAU * 2);
            const v = twistShift ? vBase * Math.cos(u * 0.5 + idx * 1.1) : vBase;
            const p = project(u, v);
            pts.push([p[0], p[1]]);
            dSum += p[2];
          }
          const near = nearOf(dSum / pts.length);
          out.push({
            g: isEdge ? 1 : 0,
            r: false,
            open: true,
            opacity: Math.max(0.14, isEdge ? 0.34 + 0.64 * near : 0.2 + 0.54 * near),
            weight: isEdge ? 0.9 + 0.6 * near : 0.6 + 0.42 * near,
            p: pts,
          });
        }
      });
    } else {
      // Klein bottle: continuous longitudinal ribbons u ∈ [0, 4π].
      const nLong = style === 'ruled' ? 4 : style === 'grid' ? 6 : 7;
      loops = nLong;
      const chunks = 4;
      const chunkLen = Math.ceil(longSegs / chunks);
      for (let k = 0; k < nLong; k++) {
        const v0 = (k / nLong) * Math.PI; // [0, π) pairs with [-v0] across the 2π flip!
        const isHero = k === 0;
        for (let c = 0; c < chunks; c++) {
          const j0 = c * chunkLen;
          const j1 = Math.min(longSegs, (c + 1) * chunkLen);
          if (j1 <= j0) continue;
          const pts = [];
          let dSum = 0;
          for (let j = j0; j <= j1; j++) {
            const u = (j / longSegs) * (TAU * 2);
            const v = style === 'helical' ? v0 + u * 0.5 : v0;
            const p = project(u, v);
            pts.push([p[0], p[1]]);
            dSum += p[2];
          }
          const near = nearOf(dSum / pts.length);
          out.push({
            g: isHero ? 1 : 0,
            r: false,
            open: true,
            opacity: Math.max(0.12, isHero ? 0.32 + 0.62 * near : 0.16 + 0.5 * near),
            weight: isHero ? 0.85 + 0.5 * near : 0.5 + 0.38 * near,
            p: pts,
          });
        }
      }
    }

    // Glowing solid particle dots gliding along the 4π non-orientable loop.
    // Advancing u by 2 * time means every bead completes one full 4π trip and
    // lands identically at (u0, v0) when time = 2π.
    const beadTrackV = kind === 'mobius' ? width * (R() < 0.55 ? 1 : 0.52) : 0.65 + R() * 0.7;
    for (let b = 0; b < beadCount; b++) {
      const u0 = (b / beadCount) * (TAU * 2);
      const u = u0 + beadDir * 2 * time;
      const v = kind === 'mobius' ? beadTrackV : beadTrackV + (style === 'helical' ? u * 0.5 : 0);
      const q = project(u, v);
      const near = nearOf(q[2]);

      // Short fading trail arc behind each bead.
      const trail = [];
      for (let m = 0; m <= 5; m++) {
        const tu = u - beadDir * (0.28 * (1 - m / 5));
        const tv = kind === 'mobius' ? beadTrackV : beadTrackV + (style === 'helical' ? tu * 0.5 : 0);
        const tp = project(tu, tv);
        trail.push([tp[0], tp[1]]);
      }
      out.push({
        g: 2,
        r: false,
        open: true,
        opacity: 0.25 + 0.62 * near,
        weight: 0.9 + 0.55 * near,
        p: trail,
      });

      // Outer halo ring + solid glowing bead core.
      out.push({
        g: 3,
        dot: true,
        rad: 0.22 + 0.14 * near,
        opacity: 0.25 + 0.5 * near,
        weight: 0.65,
        p: [[q[0], q[1]]],
      });
      out.push({
        g: 4,
        dot: true,
        solid: true,
        rad: 0.11 + 0.08 * near,
        opacity: 0.45 + 0.55 * near,
        p: [[q[0], q[1]]],
      });
    }

    return {
      kind,
      twists,
      style,
      major,
      width,
      rulings,
      loops,
      beads: beadCount,
      elevDeg: deg(elev0),
      azimDeg: deg(azim0),
    };
  },
};
