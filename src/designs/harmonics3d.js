// Spherical harmonics Y_l^m(θ, φ): vibrating 3D shells computed from real
// associated Legendre polynomials P_l^m(cos θ) cos(m φ), optionally superposed
// with a second mode. Rendered as a depth-faded latitude/longitude wireframe,
// a stippled particle cloud, or a hybrid of both, pulsing smoothly in amplitude
// and rotating cleanly over 2π.
const TAU = Math.PI * 2;
const deg = (r) => Math.round((r * 180) / Math.PI);

// Real associated Legendre polynomial P_l^m(x) for m >= 0, l >= m.
function assocLegendre(l, m, x) {
  let pmm = 1.0;
  if (m > 0) {
    const somx2 = Math.sqrt(Math.max(0, 1 - x * x));
    let fact = 1.0;
    for (let i = 1; i <= m; i++) {
      pmm *= -fact * somx2;
      fact += 2.0;
    }
  }
  if (l === m) return pmm;
  let pmmp1 = x * (2 * m + 1) * pmm;
  if (l === m + 1) return pmmp1;
  let pll = 0;
  for (let ll = m + 2; ll <= l; ll++) {
    pll = ((2 * ll - 1) * x * pmmp1 - (ll + m - 1) * pmm) / (ll - m);
    pmm = pmmp1;
    pmmp1 = pll;
  }
  return pll;
}

// Factorial-based normalization so every (l, m) has comparable peak magnitude.
const fact = (n) => {
  let f = 1;
  for (let i = 2; i <= n; i++) f *= i;
  return f;
};

const normFactor = (l, m) => Math.sqrt(((2 * l + 1) / (4 * Math.PI)) * (fact(l - m) / fact(l + m))) * (m > 0 ? Math.SQRT2 : 1);

const normCache = new Map();
function modeScale(l, m) {
  const key = `${l}:${m}`;
  if (normCache.has(key)) return normCache.get(key);
  const k = normFactor(l, m);
  let mx = 0;
  for (let i = 0; i <= 60; i++) {
    const th = (i / 60) * Math.PI;
    const v = Math.abs(k * assocLegendre(l, m, Math.cos(th)));
    if (v > mx) mx = v;
  }
  const s = mx > 1e-6 ? 1 / mx : 1;
  normCache.set(key, s);
  return s;
}

function evalRealY(l, m, cosT, phi) {
  const p = assocLegendre(l, m, cosT) * normFactor(l, m) * modeScale(l, m);
  return m === 0 ? p : p * Math.cos(m * phi);
}

const MODES = ['wireframe', 'stippled', 'hybrid'];

export default {
  id: 'harmonics3d',
  kind: 'line',
  loopSeconds: 26,

  name: ({ mixed, l, m, l2, m2 }) => (mixed ? `Harmonic Y${l}^${m} + Y${l2}^${m2}` : `Spherical harmonic Y${l}^${m}`),

  describe({ l, m, l2, m2, mixed, mix, style, absolute, basePct, ampPct, pulseFreq, elevDeg, azimDeg, counts }) {
    const harm = mixed ? `A superposition of Y(${l}, ${m}) and ${Math.round(mix * 100)}% Y(${l2}, ${m2})` : `The real spherical harmonic Y(${l}, ${m})`;
    const geom = absolute ? `folded orbital |Y| shell` : `radial breathing shell`;
    const render =
      style === 'wireframe'
        ? `${counts} latitude/longitude curves`
        : style === 'stippled'
          ? `${counts} stippled surface particles`
          : `a hybrid of wireframe parallels and antinode dots (${counts} elements)`;
    const pulse = pulseFreq === 2 ? 'double-beat pulsing' : 'steady pulsing';
    return `${harm} shaped as a ${geom} (base ${basePct}%, amplitude ${ampPct}%), rendered as ${render} with ${pulse}, seen from ${elevDeg}° elevation and ${azimDeg}° azimuth.`;
  },

  draw(out, R, detail, time = 0) {
    const l = 2 + Math.floor(R() * 6); // 2..7
    const m = Math.floor(R() * (l + 1)); // 0..l
    const mixed = R() < 0.42;
    const l2 = mixed ? 2 + Math.floor(R() * 6) : l;
    const m2 = mixed ? Math.floor(R() * (l2 + 1)) : 0;
    const mix = mixed ? 0.28 + R() * 0.42 : 0;
    const phiOff2 = R() * TAU;

    const style = MODES[Math.floor(R() * MODES.length)];
    const absolute = R() < 0.45;
    const base = absolute ? 0.14 + R() * 0.14 : 0.68 + R() * 0.22;
    const amp = absolute ? 0.72 + R() * 0.26 : 0.26 + R() * 0.2;
    const pulseFreq = R() < 0.65 ? 1 : 2;
    const pulsePhase = R() * TAU;
    const driftDir = R() < 0.5 ? 1 : -1;
    const hasPhaseDrift = m > 0 && R() < 0.55;
    const elev = 0.28 + R() * 0.78;
    const elevWob = 0.1 + R() * 0.14;
    const azim0 = R() * TAU;
    const spin = R() < 0.5 ? 1 : -1;

    const pulse = absolute
      ? 0.76 + 0.24 * Math.cos(pulseFreq * time + pulsePhase)
      : 0.35 + 0.65 * Math.cos(pulseFreq * time + pulsePhase);
    const phiShift = hasPhaseDrift ? driftDir * time : 0;

    const curElev = elev + elevWob * Math.sin(time);
    const curAzim = azim0 + spin * time * (style === 'stippled' ? 1 : 1);
    const ce = Math.cos(curElev);
    const se = Math.sin(curElev);
    const ca = Math.cos(curAzim);
    const sa = Math.sin(curAzim);

    const fieldVal = (cosT, phi) => {
      const y1 = evalRealY(l, m, cosT, phi + phiShift);
      if (!mixed) return y1;
      const y2 = evalRealY(l2, m2, cosT, phi - phiShift * 0.5 + phiOff2);
      return (y1 + mix * y2) / (1 + mix);
    };

    const project = (theta, phi) => {
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const yv = fieldVal(cosT, phi);
      const r = absolute ? base + amp * pulse * Math.abs(yv) : Math.max(0.18, base + amp * pulse * yv);
      const X = r * sinT * Math.cos(phi);
      const Y = r * sinT * Math.sin(phi);
      const Z = r * cosT;
      const rx = ca * X - sa * Y;
      const ry = szRot(sa, ca, X, Y);
      const sy = -(ce * Z - se * ry);
      const depth = se * Z + ce * ry;
      const k = 1 / Math.max(0.55, 1 - 0.14 * depth);
      return [rx * k * 4.5, sy * k * 4.5, depth, yv];
    };

    const szRot = (s, c, x, y) => s * x + c * y;

    const nearOf = (depth) => Math.max(0, Math.min(1, (depth + 1.15) / 2.3));
    let counts = 0;

    if (style === 'wireframe' || style === 'hybrid') {
      const nLat = style === 'hybrid' ? 7 + Math.floor(detail * 0.7) : 9 + Math.floor(detail * 1.1);
      const nLon = style === 'hybrid' ? 8 + Math.floor(detail * 0.6) : 10 + Math.floor(detail * 1.3);
      const latSegs = style === 'hybrid' ? 28 + detail * 2 : 30 + detail * 3;
      const lonSegs = style === 'hybrid' ? 20 + detail * 2 : 24 + detail * 2;
      const opBoost = style === 'hybrid' ? 0.58 : 1;

      // Latitude parallels split into two halves? Keep closed single rings with depth fade
      // based on mean depth, or 4 segments per parallel for accurate front/back depth shading.
      const latChunks = 4;
      const latStep = Math.ceil(latSegs / latChunks);
      for (let i = 1; i < nLat; i++) {
        const theta = (i / nLat) * Math.PI;
        for (let c = 0; c < latChunks; c++) {
          const j0 = c * latStep;
          const j1 = Math.min(latSegs, (c + 1) * latStep);
          if (j1 <= j0) continue;
          const pts = [];
          let dSum = 0;
          for (let j = j0; j <= j1; j++) {
            const p = project(theta, (j / latSegs) * TAU);
            pts.push([p[0], p[1]]);
            dSum += p[2];
          }
          const near = nearOf(dSum / pts.length);
          out.push({
            g: 0,
            r: false,
            open: true,
            opacity: Math.max(0.1, (0.14 + 0.78 * near) * opBoost),
            weight: (0.45 + 0.7 * near) * (style === 'hybrid' ? 0.75 : 0.9),
            p: pts,
          });
        }
        counts++;
      }

      if (style === 'wireframe') {
        const lonChunks = 2;
        const lonStep = Math.ceil(lonSegs / lonChunks);
        for (let j = 0; j < nLon; j++) {
          const phi = (j / nLon) * TAU;
          for (let c = 0; c < lonChunks; c++) {
            const i0 = c * lonStep;
            const i1 = Math.min(lonSegs, (c + 1) * lonStep);
            if (i1 <= i0) continue;
            const pts = [];
            let dSum = 0;
            for (let i = i0; i <= i1; i++) {
              const p = project((i / lonSegs) * Math.PI, phi);
              pts.push([p[0], p[1]]);
              dSum += p[2];
            }
            const near = nearOf(dSum / pts.length);
            out.push({
              g: 1,
              r: false,
              open: true,
              opacity: Math.max(0.1, 0.14 + 0.72 * near),
              weight: 0.45 + 0.65 * near,
              p: pts,
            });
          }
          counts++;
        }
      }
    }

    if (style === 'stippled' || style === 'hybrid') {
      // Fibonacci sphere distribution: uniform, seam-free, crisp on every harmonic.
      const total = style === 'stippled' ? 110 + detail * 30 : 75 + detail * 20;
      const golden = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < total; i++) {
        const y = 1 - (i / (total - 1)) * 2;
        const theta = Math.acos(Math.max(-1, Math.min(1, y)));
        const phi = golden * i;
        const p = project(theta, phi);
        const near = nearOf(p[2]);
        const strength = Math.min(1, Math.abs(p[3]));
        const rad = (style === 'stippled' ? 0.036 : 0.042) + 0.068 * strength * (0.55 + 0.65 * near);
        const solid = style === 'hybrid' ? strength > 0.35 : p[3] >= 0;
        out.push({
          g: solid ? 2 : 3,
          dot: true,
          solid,
          rad,
          opacity: Math.max(0.14, (0.18 + 0.78 * near) * (0.4 + 0.6 * strength)),
          weight: 0.55 + 0.4 * near,
          p: [[p[0], p[1]]],
        });
      }
      counts += total;
    }

    // Subtle polar axis guide line for orientation clarity.
    const poleTop = project(0.001, 0);
    const poleBot = project(Math.PI - 0.001, 0);
    out.push({
      g: 4,
      r: false,
      open: true,
      dash: '2 3',
      opacity: 0.24,
      weight: 0.6,
      p: [
        [poleTop[0] * 1.16, poleTop[1] * 1.16],
        [poleBot[0] * 1.16, poleBot[1] * 1.16],
      ],
    });

    return {
      l,
      m,
      l2,
      m2,
      mixed,
      mix,
      style,
      absolute,
      basePct: Math.round(base * 100),
      ampPct: Math.round(amp * 100),
      pulseFreq,
      elevDeg: deg(elev),
      azimDeg: deg(azim0),
      counts,
    };
  },
};
