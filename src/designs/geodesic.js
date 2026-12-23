// Geodesic & Hoberman breathing sphere: subdivided icosahedron (frequency 1–3
// by detail) rendered as a strut-and-hub dome, a hinged Hoberman scissor-truss
// sphere that folds tightly as it contracts, or a Goldberg pentagon-hexagon
// dual honeycomb. Flexes smoothly in and out radially with depth-faded edges
// and crisp hub dots.
const TAU = Math.PI * 2;
const deg = (r) => Math.round((r * 180) / Math.PI);

const norm3 = (v) => {
  const m = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / m, v[1] / m, v[2] / m];
};

// Build a subdivided icosahedron of frequency `freq` along with its edges and
// dual (Goldberg) polygons connecting face centroids across shared edges.
function buildGeodesic(freq) {
  const phi = (1 + Math.sqrt(5)) * 0.5;
  const baseVerts = [
    [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
    [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
    [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1],
  ].map(norm3);

  const baseFaces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];

  const verts = [];
  const vMap = new Map();
  const addVert = (p) => {
    const n = norm3(p);
    const key = `${Math.round(n[0] * 1e4)},${Math.round(n[1] * 1e4)},${Math.round(n[2] * 1e4)}`;
    if (vMap.has(key)) return vMap.get(key);
    const idx = verts.length;
    verts.push(n);
    vMap.set(key, idx);
    return idx;
  };

  const faces = [];
  const edgeMap = new Map();
  const addEdge = (a, b, fIdx) => {
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    if (!edgeMap.has(key)) edgeMap.set(key, { a: Math.min(a, b), b: Math.max(a, b), faces: [] });
    edgeMap.get(key).faces.push(fIdx);
  };

  for (const [i0, i1, i2] of baseFaces) {
    const A = baseVerts[i0];
    const B = baseVerts[i1];
    const C = baseVerts[i2];
    const grid = [];
    for (let i = 0; i <= freq; i++) {
      const row = [];
      for (let j = 0; j <= freq - i; j++) {
        const k = freq - i - j;
        row.push(
          addVert([
            A[0] * k + B[0] * i + C[0] * j,
            A[1] * k + B[1] * i + C[1] * j,
            A[2] * k + B[2] * i + C[2] * j,
          ]),
        );
      }
      grid.push(row);
    }
    for (let i = 0; i < freq; i++) {
      for (let j = 0; j < freq - i; j++) {
        const v0 = grid[i][j];
        const v1 = grid[i + 1][j];
        const v2 = grid[i][j + 1];
        const f1 = faces.length;
        faces.push([v0, v1, v2]);
        addEdge(v0, v1, f1);
        addEdge(v1, v2, f1);
        addEdge(v2, v0, f1);
        if (j + 1 < freq - i) {
          const v3 = grid[i + 1][j + 1];
          const f2 = faces.length;
          faces.push([v1, v3, v2]);
          addEdge(v1, v3, f2);
          addEdge(v3, v2, f2);
          addEdge(v2, v1, f2);
        }
      }
    }
  }

  const edges = [...edgeMap.values()].map((e) => {
    const u = verts[e.a];
    const v = verts[e.b];
    const len = Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]);
    const mid = norm3([u[0] + v[0], u[1] + v[1], u[2] + v[2]]);
    return { a: e.a, b: e.b, len, mid, faces: e.faces };
  });

  // Dual (Goldberg) edge list connecting adjacent face centroids.
  const centroids = faces.map(([a, b, c]) =>
    norm3([verts[a][0] + verts[b][0] + verts[c][0], verts[a][1] + verts[b][1] + verts[c][1], verts[a][2] + verts[b][2] + verts[c][2]]),
  );
  const dualEdges = edges.filter((e) => e.faces.length === 2).map((e) => [e.faces[0], e.faces[1]]);

  return { verts, edges, centroids, dualEdges, faceCount: faces.length };
}

const geoCache = new Map();
const getGeo = (freq) => {
  if (!geoCache.has(freq)) geoCache.set(freq, buildGeodesic(freq));
  return geoCache.get(freq);
};

const MODES = ['strut', 'hoberman', 'dual'];

export default {
  id: 'geodesic',
  kind: 'line',
  loopSeconds: 22,

  name: ({ mode, freq }) =>
    mode === 'hoberman' ? `Hoberman sphere (f${freq})` : mode === 'dual' ? `Goldberg dual dome (f${freq})` : `Geodesic sphere (f${freq})`,

  describe({ mode, freq, vertCount, edgeCount, breathePct, ripple, breatheFreq, elevDeg, azimDeg }) {
    const form =
      mode === 'hoberman'
        ? `a hinged Hoberman scissor sphere of ${edgeCount} crossing pairs`
        : mode === 'dual'
          ? `a Goldberg pentagon-hexagon dual honeycomb (${edgeCount} dual edges)`
          : `a strut-and-hub geodesic sphere (${vertCount} hubs, ${edgeCount} struts)`;
    const motion = ripple ? `rippling with a latitude wave` : `breathing uniformly`;
    const beats = breatheFreq === 2 ? 'twice per loop' : 'once per loop';
    return `Frequency-${freq} subdivided icosahedron built as ${form}, ${motion} by ±${breathePct}% ${beats}, viewed from ${elevDeg}° elevation and ${azimDeg}° azimuth.`;
  },

  draw(out, R, detail, time = 0) {
    const mode = MODES[Math.floor(R() * MODES.length)];
    // Hoberman scissors read best at freq 1 or 2; strut/dual scale up to freq 3.
    const freq = mode === 'hoberman' ? (detail <= 4 ? 1 : 2) : detail <= 2 ? 1 : detail <= 6 ? 2 : 3;
    const geo = getGeo(freq);

    const breatheAmp = mode === 'hoberman' ? 0.24 + R() * 0.14 : 0.1 + R() * 0.14;
    const breatheFreq = R() < 0.72 ? 1 : 2;
    const breathePhase = R() * TAU;
    const ripple = mode !== 'hoberman' && R() < 0.45;
    const rippleAmt = ripple ? 0.8 + R() * 1.1 : 0;
    const showPrimal = mode === 'dual' && R() < 0.6;
    const showRing = R() < 0.78;

    const elev0 = 0.22 + R() * 0.72;
    const elevWob = 0.08 + R() * 0.12;
    const azim0 = R() * TAU;
    const spin = R() < 0.5 ? 1 : -1;

    const elev = elev0 + elevWob * Math.sin(time);
    const azim = azim0 + spin * time;
    const ce = Math.cos(elev);
    const se = Math.sin(elev);
    const ca = Math.cos(azim);
    const sa = Math.sin(azim);
    const persp = 0.16;

    const rMid = 0.92;
    const rMax = rMid + breatheAmp;

    const projectVec = (v, r) => {
      const X = v[0] * r;
      const Y = v[1] * r;
      const Z = v[2] * r;
      const rx = ca * X - sa * Y;
      const ry = sa * X + ca * Y;
      const sy = -(ce * Z - se * ry);
      const depth = se * Z + ce * ry;
      const k = 1 / Math.max(0.5, 1 - persp * (depth / (rMax * 1.25)));
      return [rx * k * 4.5, sy * k * 4.5, depth];
    };

    const nearOf = (depth) => Math.max(0, Math.min(1, (depth + rMax) / (2 * rMax)));
    const radiusOf = (v) => rMid + breatheAmp * Math.sin(breatheFreq * time + breathePhase + (ripple ? rippleAmt * v[2] : 0));

    // Faint dashed maximum-expansion envelope ring so breathing reads visually.
    if (showRing) {
      const ringPts = [];
      const rn = 48;
      for (let i = 0; i <= rn; i++) {
        const a = (i / rn) * TAU;
        ringPts.push([Math.cos(a) * rMax * 4.65, Math.sin(a) * rMax * 4.65]);
      }
      out.push({ g: 0, r: false, open: true, dash: '2 3', opacity: 0.2, weight: 0.65, p: ringPts });
    }

    const vertRadii = geo.verts.map(radiusOf);
    const projVerts = geo.verts.map((v, i) => projectVec(v, vertRadii[i]));

    if (mode === 'hoberman') {
      // Exact scissor-truss kinematics: each edge between adjacent hubs splits into
      // two bent V-arms hinged above and below the chord midpoint.
      const maxLen = Math.max(...geo.edges.map((e) => e.len));
      const barHalf = maxLen * rMax * 0.56;
      const rGlobal = rMid + breatheAmp * Math.sin(breatheFreq * time + breathePhase);
      for (const e of geo.edges) {
        const u = geo.verts[e.a];
        const v = geo.verts[e.b];
        const pa = projVerts[e.a];
        const pb = projVerts[e.b];
        const halfChord = e.len * rGlobal * 0.5;
        const h = Math.sqrt(Math.max(0.002, barHalf * barHalf - halfChord * halfChord));
        const rMidPt = Math.sqrt(Math.max(0.01, rGlobal * rGlobal - halfChord * halfChord));
        const outer = projectVec(e.mid, rMidPt + h);
        const inner = projectVec(e.mid, Math.max(0.08, rMidPt - h));
        const near = nearOf((pa[2] + pb[2] + outer[2] + inner[2]) * 0.25);

        out.push({
          g: 1,
          r: false,
          open: true,
          opacity: 0.16 + 0.72 * near,
          weight: 0.55 + 0.68 * near,
          p: [
            [pa[0], pa[1]],
            [outer[0], outer[1]],
            [pb[0], pb[1]],
          ],
        });
        out.push({
          g: 2,
          r: false,
          open: true,
          opacity: 0.12 + 0.56 * near,
          weight: 0.48 + 0.52 * near,
          p: [
            [pa[0], pa[1]],
            [inner[0], inner[1]],
            [pb[0], pb[1]],
          ],
        });
        out.push({
          g: 3,
          dot: true,
          solid: true,
          rad: 0.032 + 0.025 * near,
          opacity: 0.24 + 0.66 * near,
          p: [[outer[0], outer[1]]],
        });
      }
      // Hub rings at icosahedral/geodesic vertices.
      for (const [x, y, z] of projVerts) {
        const near = nearOf(z);
        out.push({ g: 4, dot: true, rad: 0.075 + 0.05 * near, opacity: 0.28 + 0.64 * near, weight: 0.7, p: [[x, y]] });
        out.push({ g: 4, dot: true, solid: true, rad: 0.035 + 0.028 * near, opacity: 0.35 + 0.65 * near, p: [[x, y]] });
      }
    } else if (mode === 'dual') {
      // Optional faint primal triangulation beneath the Goldberg honeycomb.
      if (showPrimal) {
        for (const e of geo.edges) {
          const pa = projVerts[e.a];
          const pb = projVerts[e.b];
          const near = nearOf((pa[2] + pb[2]) * 0.5);
          out.push({
            g: 0,
            r: false,
            open: true,
            dash: '1.5 2',
            opacity: 0.08 + 0.22 * near,
            weight: 0.45,
            p: [
              [pa[0], pa[1]],
              [pb[0], pb[1]],
            ],
          });
        }
      }
      const projCent = geo.centroids.map((c) => projectVec(c, radiusOf(c)));
      for (const [f0, f1] of geo.dualEdges) {
        const a = projCent[f0];
        const b = projCent[f1];
        const near = nearOf((a[2] + b[2]) * 0.5);
        out.push({
          g: 2,
          r: false,
          open: true,
          opacity: 0.16 + 0.8 * near,
          weight: 0.55 + 0.85 * near,
          p: [
            [a[0], a[1]],
            [b[0], b[1]],
          ],
        });
      }
      for (const [x, y, z] of projCent) {
        const near = nearOf(z);
        out.push({
          g: 3,
          dot: true,
          solid: true,
          rad: (freq >= 3 ? 0.028 : 0.04) + 0.03 * near,
          opacity: 0.25 + 0.72 * near,
          p: [[x, y]],
        });
      }
    } else {
      // Classic geodesic strut-and-hub wireframe.
      for (const e of geo.edges) {
        const pa = projVerts[e.a];
        const pb = projVerts[e.b];
        const near = nearOf((pa[2] + pb[2]) * 0.5);
        out.push({
          g: 2,
          r: false,
          open: true,
          opacity: 0.15 + 0.8 * near,
          weight: 0.5 + 0.82 * near,
          p: [
            [pa[0], pa[1]],
            [pb[0], pb[1]],
          ],
        });
      }
      const hubBase = freq >= 3 ? 0.05 : 0.072;
      for (const [x, y, z] of projVerts) {
        const near = nearOf(z);
        out.push({ g: 3, dot: true, rad: hubBase * (0.65 + 0.6 * near), opacity: 0.28 + 0.65 * near, weight: 0.65, p: [[x, y]] });
        out.push({ g: 4, dot: true, solid: true, rad: hubBase * (0.3 + 0.34 * near), opacity: 0.34 + 0.66 * near, p: [[x, y]] });
      }
    }

    return {
      mode,
      freq,
      vertCount: geo.verts.length,
      edgeCount: mode === 'dual' ? geo.dualEdges.length : geo.edges.length,
      breathePct: Math.round((breatheAmp / rMid) * 100),
      ripple,
      breatheFreq,
      elevDeg: deg(elev0),
      azimDeg: deg(azim0),
    };
  },
};
