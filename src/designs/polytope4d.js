// 4D polytope projections: tesseract (8-cell), orthoplex (16-cell), 24-cell,
// and pentachoron (5-cell), rotating smoothly in two orthogonal 4D planes with
// integer frequencies so every loop closes exactly at 2π. Projected from 4D to
// 3D via stereographic perspective (optionally subdividing edges so straight
// 4D chords bow into curved arcs), then to 2D with depth-faded edges and crisp
// vertex dots.
const TAU = Math.PI * 2;

const deg = (r) => Math.round((r * 180) / Math.PI);

const norm4 = (v) => {
  const m = Math.hypot(v[0], v[1], v[2], v[3]) || 1;
  return [v[0] / m, v[1] / m, v[2] / m, v[3] / m];
};

const dot4 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];

function buildPolytope(key) {
  if (key === '5-cell') {
    const s = 1 / Math.sqrt(5);
    const verts = [
      norm4([1, 1, 1, -s]),
      norm4([1, -1, -1, -s]),
      norm4([-1, 1, -1, -s]),
      norm4([-1, -1, 1, -s]),
      norm4([0, 0, 0, 4 * s]),
    ];
    const edges = [];
    for (let i = 0; i < verts.length; i++) {
      for (let j = i + 1; j < verts.length; j++) edges.push([i, j]);
    }
    return { name: '5-cell (pentachoron)', verts, edges, dual: null };
  }

  if (key === '16-cell') {
    const verts = [];
    for (let a = 0; a < 4; a++) {
      for (const s of [-1, 1]) {
        const v = [0, 0, 0, 0];
        v[a] = s;
        verts.push(v);
      }
    }
    const edges = [];
    for (let i = 0; i < verts.length; i++) {
      for (let j = i + 1; j < verts.length; j++) {
        if (Math.abs(dot4(verts[i], verts[j])) < 0.01) edges.push([i, j]);
      }
    }
    return { name: '16-cell (orthoplex)', verts, edges, dual: '8-cell' };
  }

  if (key === '24-cell') {
    const verts = [];
    const r = Math.SQRT1_2;
    for (let a = 0; a < 4; a++) {
      for (let b = a + 1; b < 4; b++) {
        for (const sa of [-1, 1]) {
          for (const sb of [-1, 1]) {
            const v = [0, 0, 0, 0];
            v[a] = sa * r;
            v[b] = sb * r;
            verts.push(v);
          }
        }
      }
    }
    const edges = [];
    for (let i = 0; i < verts.length; i++) {
      for (let j = i + 1; j < verts.length; j++) {
        if (Math.abs(dot4(verts[i], verts[j]) - 0.5) < 0.01) edges.push([i, j]);
      }
    }
    return { name: '24-cell (icositetrachoron)', verts, edges, dual: null };
  }

  // Default: 8-cell (tesseract)
  const verts = [];
  for (const x of [-0.5, 0.5]) {
    for (const y of [-0.5, 0.5]) {
      for (const z of [-0.5, 0.5]) {
        for (const w of [-0.5, 0.5]) verts.push([x, y, z, w]);
      }
    }
  }
  const edges = [];
  for (let i = 0; i < verts.length; i++) {
    for (let j = i + 1; j < verts.length; j++) {
      if (Math.abs(dot4(verts[i], verts[j]) - 0.5) < 0.01) edges.push([i, j]);
    }
  }
  return { name: '8-cell (tesseract)', verts, edges, dual: '16-cell' };
}

const POLYTOPE_KEYS = ['8-cell', '16-cell', '24-cell', '5-cell'];
const cache = new Map();
const getPolytope = (key) => {
  if (!cache.has(key)) cache.set(key, buildPolytope(key));
  return cache.get(key);
};

const AXES = ['X', 'Y', 'Z', 'W'];
const PLANE_PAIRS = [
  [0, 3, 1, 2], // XW, YZ
  [1, 3, 0, 2], // YW, XZ
  [2, 3, 0, 1], // ZW, XY
  [0, 2, 1, 3], // XZ, YW
  [0, 1, 2, 3], // XY, ZW
];

export default {
  id: 'polytope4d',
  kind: 'line',
  loopSeconds: 28,

  name: ({ title }) => title,

  describe({ title, vertexCount, edgeCount, planeA, planeB, f1, f2, wDist, curved, extra, elevDeg, azimDeg }) {
    const mode = curved ? 'curved stereographic arcs' : 'straight perspective chords';
    const ratio = `${Math.abs(f1)}:${Math.abs(f2)}`;
    const add = extra === 'dual' ? ' with a dashed dual core' : extra === 'nested' ? ' around a nested inner shell' : '';
    return `A ${title} (${vertexCount} vertices, ${edgeCount} edges)${add} turning in the orthogonal ${planeA} and ${planeB} planes at a ${ratio} integer frequency ratio. Projected from 4D distance ${wDist.toFixed(2)} as ${mode}, viewed from ${elevDeg}° elevation and ${azimDeg}° azimuth.`;
  },

  draw(out, R, detail, time = 0) {
    const key = POLYTOPE_KEYS[Math.floor(R() * POLYTOPE_KEYS.length)];
    const poly = getPolytope(key);
    const pair = PLANE_PAIRS[Math.floor(R() * PLANE_PAIRS.length)];
    const f1 = (R() < 0.5 ? 1 : -1) * (key === '24-cell' ? 1 : R() < 0.72 ? 1 : 2);
    const f2 = (R() < 0.5 ? 1 : -1) * (key === '24-cell' ? 1 : R() < 0.65 ? 1 : 2);
    const phase1 = R() * TAU;
    const phase2 = R() * TAU;
    const tiltA = (R() - 0.5) * 1.1;
    const tiltB = (R() - 0.5) * 1.1;
    const wDist = key === '24-cell' ? 2.15 + R() * 0.85 : 1.9 + R() * 0.95;
    const curved = R() < (detail >= 3 ? 0.62 : 0.3);
    const extraPick = R();
    const extra =
      detail >= 2 && key !== '24-cell'
        ? poly.dual && extraPick < 0.38
          ? 'dual'
          : extraPick > 0.65
            ? 'nested'
            : 'none'
        : 'none';
    const nestedScale = 0.48 + R() * 0.14;
    const dualScale = key === '8-cell' ? 0.68 : 0.72;
    const elev = (R() - 0.5) * 0.95;
    const azim = R() * TAU;
    const persp = 0.16 + R() * 0.14;

    const a1 = phase1 + f1 * time;
    const a2 = phase2 + f2 * time;
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);
    const c2 = Math.cos(a2);
    const s2 = Math.sin(a2);
    const ctA = Math.cos(tiltA);
    const stA = Math.sin(tiltA);
    const ctB = Math.cos(tiltB);
    const stB = Math.sin(tiltB);
    const ce = Math.cos(elev);
    const se = Math.sin(elev);
    const cz = Math.cos(azim);
    const sz = Math.sin(azim);
    const [p0, p1, p2, p3] = pair;

    // Rotate a 4D point by fixed initial tilts then orthogonal double rotation,
    // stereographically project to 3D, and rotate to the camera view.
    const project4 = (raw, scale = 1) => {
      const v = [raw[0] * scale, raw[1] * scale, raw[2] * scale, raw[3] * scale];
      // Static 4D orientation tilt in (0,2) and (1,3) so no polytope looks flat
      let t0 = v[0] * ctA - v[2] * stA;
      let t2 = v[0] * stA + v[2] * ctA;
      let t1 = v[1] * ctB - v[3] * stB;
      let t3 = v[1] * stB + v[3] * ctB;
      v[0] = t0;
      v[1] = t1;
      v[2] = t2;
      v[3] = t3;
      // Double rotation in two strictly orthogonal 4D planes
      const u0 = v[p0] * c1 - v[p1] * s1;
      const u1 = v[p0] * s1 + v[p1] * c1;
      const u2 = v[p2] * c2 - v[p3] * s2;
      const u3 = v[p2] * s2 + v[p3] * c2;
      v[p0] = u0;
      v[p1] = u1;
      v[p2] = u2;
      v[p3] = u3;
      // Stereographic projection from (0, 0, 0, wDist)
      const kw = 1 / Math.max(0.35, wDist - v[3]);
      const X = v[0] * kw;
      const Y = v[1] * kw;
      const Z = v[2] * kw;
      // 3D camera rotation
      const rx = cz * X - sz * Y;
      const ry = sz * X + cz * Y;
      const sy = ce * Z - se * ry;
      const depth3 = se * Z + ce * ry;
      // Gentle 3D perspective
      const p3k = 1 / Math.max(0.45, 1 - persp * depth3);
      return [rx * p3k * 5.2, sy * p3k * 5.2, v[3], depth3];
    };

    const segs = curved ? Math.min(7, 3 + Math.floor(detail / 2)) : 1;
    const projVerts = poly.verts.map((v) => project4(v, 1));

    // Normalized depth in [0, 1], combining 4D w and 3D depth.
    const depthOf = (w4, z3) => {
      const n4 = (w4 + 1) * 0.5;
      const n3 = (z3 + 0.8) / 1.6;
      return Math.max(0, Math.min(1, 0.58 * n4 + 0.42 * n3));
    };

    const drawShell = (verts, edges, scale, groupBase, { dash, opScale = 1, wScale = 1, arcSegs = segs } = {}) => {
      const pvs = scale === 1 && verts === poly.verts ? projVerts : verts.map((v) => project4(v, scale));
      for (let i = 0; i < edges.length; i++) {
        const [a, b] = edges[i];
        const va = verts[a];
        const vb = verts[b];
        const pts = [];
        let wSum = 0;
        let zSum = 0;
        if (arcSegs === 1) {
          pts.push([pvs[a][0], pvs[a][1]], [pvs[b][0], pvs[b][1]]);
          wSum = pvs[a][2] + pvs[b][2];
          zSum = pvs[a][3] + pvs[b][3];
        } else {
          for (let s = 0; s <= arcSegs; s++) {
            const u = s / arcSegs;
            let q = [
              va[0] + (vb[0] - va[0]) * u,
              va[1] + (vb[1] - va[1]) * u,
              va[2] + (vb[2] - va[2]) * u,
              va[3] + (vb[3] - va[3]) * u,
            ];
            if (curved) {
              // Slerp-like normalization onto the unit 3-sphere gives true circular stereographic arcs
              const m = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
              q = [q[0] / m, q[1] / m, q[2] / m, q[3] / m];
            }
            const pq = project4(q, scale);
            pts.push([pq[0], pq[1]]);
            wSum += pq[2];
            zSum += pq[3];
          }
        }
        const denom = arcSegs === 1 ? 2 : arcSegs + 1;
        const near = depthOf(wSum / denom, zSum / denom);
        const face = {
          g: groupBase,
          r: false,
          open: true,
          opacity: Math.max(0.12, (0.18 + 0.78 * near) * opScale),
          weight: (0.55 + 0.85 * near) * wScale,
          p: pts,
        };
        if (dash) face.dash = dash;
        out.push(face);
      }
      return pvs;
    };

    // Optional inner dual or nested shell first (drawn behind the primary frame).
    if (extra === 'dual' && poly.dual) {
      const dualPoly = getPolytope(poly.dual);
      const dpvs = drawShell(dualPoly.verts, dualPoly.edges, dualScale, 0, {
        dash: '2 2.2',
        opScale: 0.58,
        wScale: 0.75,
        arcSegs: 1,
      });
      for (const [x, y, w4, z3] of dpvs) {
        const near = depthOf(w4, z3);
        out.push({ g: 0, dot: true, solid: true, rad: 0.03 + 0.025 * near, opacity: 0.25 + 0.45 * near, p: [[x, y]] });
      }
    } else if (extra === 'nested') {
      const innerPvs = drawShell(poly.verts, poly.edges, nestedScale, 0, {
        opScale: 0.5,
        wScale: 0.72,
        arcSegs: curved ? Math.min(4, segs) : 1,
      });
      // Radial struts tying outer vertices to the inner copy (tesseract-like nested prism).
      const step = key === '24-cell' ? 2 : 1;
      for (let i = 0; i < projVerts.length; i += step) {
        const a = projVerts[i];
        const b = innerPvs[i];
        const near = depthOf((a[2] + b[2]) * 0.5, (a[3] + b[3]) * 0.5);
        out.push({
          g: 1,
          r: false,
          open: true,
          dash: '1.6 2.2',
          opacity: 0.14 + 0.34 * near,
          weight: 0.58,
          p: [
            [a[0], a[1]],
            [b[0], b[1]],
          ],
        });
      }
    }

    // Primary polytope edges.
    drawShell(poly.verts, poly.edges, 1, 2);

    // Crisp vertex dots: outer halo ring + depth-scaled solid core.
    const ringBase = key === '24-cell' ? 0.068 : 0.088;
    for (const [x, y, w4, z3] of projVerts) {
      const near = depthOf(w4, z3);
      out.push({
        g: 3,
        dot: true,
        rad: ringBase * (0.68 + 0.58 * near),
        opacity: 0.28 + 0.65 * near,
        weight: 0.65 + 0.35 * near,
        p: [[x, y]],
      });
      out.push({
        g: 4,
        dot: true,
        solid: true,
        rad: ringBase * (0.34 + 0.32 * near),
        opacity: 0.32 + 0.68 * near,
        p: [[x, y]],
      });
    }

    return {
      title: poly.name,
      vertexCount: poly.verts.length,
      edgeCount: poly.edges.length,
      planeA: `${AXES[p0]}${AXES[p1]}`,
      planeB: `${AXES[p2]}${AXES[p3]}`,
      f1,
      f2,
      wDist,
      curved,
      extra,
      elevDeg: deg(elev),
      azimDeg: deg(azim),
    };
  },
};
