// Periodic gravitational N-body choreographies:
// - Chenciner–Montgomery figure-eight (3 equal masses chasing along one loop),
// - Lagrange rotating equilateral triangle (3 masses on co-rotating ellipses),
// - 4- or 5-body harmonic pursuit choreography.
// Real Newtonian RK4 solutions are computed once per mode and cached so every
// frame is crisp, fast, and closes seamlessly at 2π.

const TAU = Math.PI * 2;
const fig8Cache = new Map();

// Chenciner–Montgomery figure-8 exact initial conditions (G = 1, m = 1).
// Period T = 6.3259139829262...
function simulateFigure8(samples) {
  if (fig8Cache.has(samples)) return fig8Cache.get(samples);
  const x1 = 0.97000436;
  const y1 = -0.24308753;
  const vx3 = -0.93240737;
  const vy3 = -0.86473146;
  // State: [x0,y0, x1,y1, x2,y2, vx0,vy0, vx1,vy1, vx2,vy2]
  let s = [-x1, -y1, x1, y1, 0, 0, -vx3 / 2, -vy3 / 2, -vx3 / 2, -vy3 / 2, vx3, vy3];
  const T = 6.32591398;
  const sub = 10;
  const dt = T / (samples * sub);

  const deriv = (st) => {
    const d = new Array(12).fill(0);
    for (let i = 0; i < 3; i++) {
      d[i * 2] = st[6 + i * 2];
      d[i * 2 + 1] = st[6 + i * 2 + 1];
    }
    for (let i = 0; i < 3; i++) {
      let ax = 0;
      let ay = 0;
      for (let j = 0; j < 3; j++) {
        if (i === j) continue;
        const dx = st[j * 2] - st[i * 2];
        const dy = st[j * 2 + 1] - st[i * 2 + 1];
        const r2 = dx * dx + dy * dy + 1e-12;
        const inv = 1 / (r2 * Math.sqrt(r2));
        ax += dx * inv;
        ay += dy * inv;
      }
      d[6 + i * 2] = ax;
      d[6 + i * 2 + 1] = ay;
    }
    return d;
  };

  const track = [];
  for (let k = 0; k < samples; k++) {
    track.push([s[4], s[5]]);
    for (let m = 0; m < sub; m++) {
      const k1 = deriv(s);
      const s2 = s.map((v, i) => v + k1[i] * (dt / 2));
      const k2 = deriv(s2);
      const s3 = s.map((v, i) => v + k2[i] * (dt / 2));
      const k3 = deriv(s3);
      const s4 = s.map((v, i) => v + k3[i] * dt);
      const k4 = deriv(s4);
      s = s.map((v, i) => v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
    }
  }
  fig8Cache.set(samples, track);
  return track;
}

function sampleTrack(track, phase) {
  const n = track.length;
  const u = (((phase / TAU) % 1) + 1) % 1;
  const f = u * n;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const t = f - Math.floor(f);
  return [track[i0][0] + (track[i1][0] - track[i0][0]) * t, track[i0][1] + (track[i1][1] - track[i0][1]) * t];
}

function solveKepler(M, e) {
  let E = M;
  for (let i = 0; i < 6; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  return E;
}

export default {
  id: 'choreography',
  kind: 'orbit',
  loopSeconds: 20,

  name: ({ mode }) => (mode === 0 ? 'Figure-eight 3-body' : mode === 1 ? 'Lagrange triangle' : 'N-body rosette'),

  describe({ mode, bodies, tiltDeg, ecc, lobes }) {
    if (mode === 0) {
      return `Three equal masses chasing each other along the Chenciner–Montgomery figure-eight gravitational orbit, viewed at ${tiltDeg}° tilt. Dynamic chords link their instantaneous triangle while fading trails mark their speed.`;
    }
    if (mode === 1) {
      return `Three equal bodies locked in a Lagrange equilateral configuration, each travelling its own eccentric Keplerian ellipse (e = ${ecc.toFixed(2)}) tilted ${tiltDeg}°, keeping their connecting triangle equilateral at every instant.`;
    }
    return `${bodies} equal bodies pursuing one another along a single ${lobes}-lobed periodic choreography curve, tilted ${tiltDeg}°, linked into a breathing star polygon as they pass.`;
  },

  draw(out, R, detail, time = 0) {
    const modePick = R();
    const mode = modePick < 0.4 ? 0 : modePick < 0.72 ? 1 : 2;
    const rot = R() * TAU;
    const tilt = R() * 0.6;
    const ecc = 0.25 + R() * 0.4;
    const bodies = mode === 2 ? 3 + Math.floor(detail / 3) : 3;
    const lobes = 2 + Math.floor(R() * 4);
    const amp = 0.22 + R() * 0.22;
    const dir = R() < 0.5 ? 1 : -1;
    const scale = mode === 0 ? 4.4 : 4.2;

    const cr = Math.cos(rot);
    const sr = Math.sin(rot);
    const ct = Math.cos(tilt);
    const proj = ([x, y]) => {
      const rx = (x * cr - y * sr) * scale;
      const ry = (x * sr + y * cr) * scale * ct;
      return [rx, ry];
    };

    const segs = 120 + detail * 12;
    let track;
    let bodyTracks = null;

    if (mode === 0) {
      track = simulateFigure8(segs);
    } else if (mode === 1) {
      // Three identical ellipses rotated by 120°, exact Lagrange solution.
      bodyTracks = [0, 1, 2].map((b) => {
        const ang = (b * TAU) / 3;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const pts = [];
        for (let i = 0; i < segs; i++) {
          const E = solveKepler((i / segs) * TAU, ecc);
          const ox = Math.cos(E) - ecc;
          const oy = Math.sqrt(1 - ecc * ecc) * Math.sin(E);
          pts.push([ox * ca - oy * sa, ox * sa + oy * ca]);
        }
        return pts;
      });
    } else {
      // Single closed harmonic rosette track chased equally spaced.
      track = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * TAU;
        const r = 1 + amp * Math.cos(lobes * a);
        track.push([r * Math.cos(a) + 0.14 * Math.cos((lobes - 1) * a), r * Math.sin(a) - 0.14 * Math.sin((lobes - 1) * a)]);
      }
    }

    // Full path background trace(s).
    if (bodyTracks) {
      bodyTracks.forEach((tr) => {
        const p = [...tr, tr[0]].map(proj);
        out.push({ g: 0, r: false, open: true, opacity: 0.28, dash: '2 3', weight: 0.75, p });
      });
    } else {
      const p = [...track, track[0]].map(proj);
      out.push({ g: 0, r: false, open: true, opacity: 0.34, weight: 0.85, p });
    }

    // Current positions and fading trails.
    const pos = [];
    const tailLen = mode === 0 ? 0.14 : 0.12;
    for (let b = 0; b < bodies; b++) {
      const tr = bodyTracks ? bodyTracks[b] : track;
      const offset = bodyTracks ? 0 : (b * TAU) / bodies;
      const phase = dir * time + offset;
      pos.push(proj(sampleTrack(tr, phase)));

      // 4 fading trail segments.
      for (let s = 0; s < 4; s++) {
        const a0 = phase - dir * ((s + 1) * tailLen * TAU) / 4;
        const a1 = phase - dir * (s * tailLen * TAU) / 4;
        const arc = [];
        for (let k = 0; k <= 5; k++) arc.push(proj(sampleTrack(tr, a0 + ((a1 - a0) * k) / 5)));
        out.push({
          g: 1,
          r: false,
          open: true,
          opacity: 0.16 + 0.22 * (3 - s),
          weight: 0.8 + 0.22 * (3 - s),
          p: arc,
        });
      }
    }

    // Connecting polygon chords between the bodies.
    const poly = [...pos, pos[0]];
    out.push({ g: 2, r: false, open: true, opacity: 0.38, dash: '2 2.5', weight: 0.7, p: poly });

    // Subtle barycenter crosshair.
    const ch = 0.28;
    out.push({ g: 2, r: false, open: true, opacity: 0.28, weight: 0.65, p: [[-ch, 0], [ch, 0]] });
    out.push({ g: 2, r: false, open: true, opacity: 0.28, weight: 0.65, p: [[0, -ch], [0, ch]] });

    // Bodies as crisp solid dots with hollow outer halo rings.
    pos.forEach((q, b) => {
      out.push({ g: 3, dot: true, rad: b === 0 ? 0.32 : 0.26, opacity: 0.45, weight: 0.7, p: [q] });
      out.push({ g: 3, dot: true, solid: true, rad: b === 0 ? 0.18 : 0.15, opacity: 1, p: [q] });
    });

    return {
      mode,
      bodies,
      tiltDeg: Math.round((tilt * 180) / Math.PI),
      ecc,
      lobes,
    };
  },
};
