// Mechanical linkages & Reuleaux rotors: seed picks one of four classic
// planar mechanisms — Peaucellier–Lipkin exact straight-line linkage, Theo
// Jansen Strandbeest walking leg, Geneva intermittent Maltese-cross drive, or
// a Reuleaux triangle/pentagon/heptagon rolling flush inside a square chamber.
// Rendered with structural bars, dashed coupler loci, pivot ring dots, and
// solid joint markers.
const TAU = Math.PI * 2;
const deg = (r) => Math.round((r * 180) / Math.PI);

// Circle-circle intersection: picks the +1 (left) or -1 (right) side of p1→p2.
function intersect(p1, r1, p2, r2, side) {
  const dx = p2[0] - p1[0];
  const dy = p2[1] - p1[1];
  const dist = Math.hypot(dx, dy) || 1e-6;
  const clamped = Math.max(Math.abs(r1 - r2) + 1e-6, Math.min(r1 + r2 - 1e-6, dist));
  const a = (r1 * r1 - r2 * r2 + clamped * clamped) / (2 * clamped);
  const h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
  const mx = p1[0] + (a * dx) / dist;
  const my = p1[1] + (a * dy) / dist;
  return [mx + (side * h * -dy) / dist, my + (side * h * dx) / dist];
}

const circle = (cx, cy, r, n = 48) =>
  Array.from({ length: n + 1 }, (_, i) => [cx + r * Math.cos((i / n) * TAU), cy + r * Math.sin((i / n) * TAU)]);

const rotFn = (ang, flip = 1) => {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return ([x, y]) => {
    const fx = x * flip;
    return [fx * c - y * s, fx * s + y * c];
  };
};

// Reuleaux k-gon exact support function h(α) in the rotor's body frame.
function reuleauxSupport(alpha, k, w, Rp) {
  const step = TAU / k;
  const norm = ((alpha % step) + step) % step;
  const d = norm > step * 0.5 ? norm - step : norm;
  if (Math.abs(d) <= Math.PI / (2 * k)) return Rp * Math.cos(d);
  const a2 = (((alpha + Math.PI) % step) + step) % step;
  const d2 = a2 > step * 0.5 ? a2 - step : a2;
  return w - Rp * Math.cos(d2);
}

const MECHS = ['peaucellier', 'jansen', 'geneva', 'reuleaux'];

export default {
  id: 'linkages',
  kind: 'orbit',
  loopSeconds: 18,

  name: ({ mech, slots, sides }) => {
    if (mech === 'peaucellier') return 'Peaucellier–Lipkin linkage';
    if (mech === 'jansen') return 'Strandbeest leg';
    if (mech === 'geneva') return `${slots}-slot Geneva drive`;
    return sides === 3 ? 'Reuleaux triangle rotor' : sides === 5 ? 'Reuleaux pentagon rotor' : 'Reuleaux heptagon rotor';
  },

  describe({ mech, rotDeg, crankR, longL, sideS, sweepDeg, legs, slots, sides, widthPct, power }) {
    if (mech === 'peaucellier') {
      return `A Peaucellier–Lipkin inversor (crank ${crankR.toFixed(2)}, long arms ${longL.toFixed(2)}, rhombus side ${sideS.toFixed(2)}, power ${power.toFixed(2)}) sweeping ±${sweepDeg}° to trace an exact straight line, tilted ${rotDeg}°.`;
    }
    if (mech === 'jansen') {
      return `Theo Jansen's Strandbeest walking linkage (${legs === 2 ? 'twin legs 180° out of phase' : 'single leg'}) driven by its 15-unit crank, tracing its flat-bottomed D-curve stride at ${rotDeg}° orientation.`;
    }
    if (mech === 'geneva') {
      return `An intermittent ${slots}-slot Geneva drive (Maltese cross) advancing one slot per revolution of the crank pin, with locking crescent clearance and dashed pitch circles, rotated ${rotDeg}°.`;
    }
    return `A constant-width Reuleaux ${sides}-gon (width ratio ${widthPct}%) rolling flush against all four walls of its square chamber while its center traces a rounded square, turned ${rotDeg}°.`;
  },

  draw(out, R, detail, time = 0) {
    const mech = MECHS[Math.floor(R() * MECHS.length)];
    const rot = R() * TAU;
    const flip = R() < 0.5 ? 1 : -1;
    const phase = R() * TAU;
    const to = rotFn(rot, 1);

    const drawPivot = (pt, rRing = 0.22, rCore = 0.085, g = 4) => {
      out.push({ g, dot: true, rad: rRing, opacity: 0.78, weight: 0.75, p: [pt] });
      out.push({ g, dot: true, solid: true, rad: rCore, opacity: 0.96, p: [pt] });
    };

    const drawBar = (a, b, weight = 1.15, opacity = 0.9, g = 2) => {
      out.push({ g, r: false, open: true, weight, opacity, p: [a, b] });
    };

    if (mech === 'peaucellier') {
      const d = 1.15 + R() * 0.28;
      const L = 3.25 + R() * 0.65;
      const s = 1.45 + R() * 0.35;
      const sweep = 0.85 + R() * 0.45;
      const power = L * L - s * s;
      const ex = power / (2 * d);

      const solve = (th) => {
        const C = [d + d * Math.cos(th), d * Math.sin(th)];
        const u = Math.hypot(C[0], C[1]);
        const exU = C[0] / u;
        const eyU = C[1] / u;
        const xBD = (power + u * u) / (2 * u);
        const hBD = Math.sqrt(Math.max(0.01, L * L - xBD * xBD));
        const B = [xBD * exU - hBD * eyU, xBD * eyU + hBD * exU];
        const D = [xBD * exU + hBD * eyU, xBD * eyU - hBD * exU];
        const eDist = power / u;
        const E = [eDist * exU, eDist * eyU];
        return { O: [0, 0], A: [d, 0], B, C, D, E };
      };

      const th = sweep * Math.sin(time + phase);
      const pts = solve(th);
      const loE = solve(-sweep).E;
      const hiE = solve(sweep).E;
      const O = to(pts.O);
      const A = to(pts.A);
      const B = to(pts.B);
      const C = to(pts.C);
      const D = to(pts.D);
      const E = to(pts.E);

      // Reference crank circle and exact straight-line output guide.
      out.push({ g: 0, r: false, open: true, dash: '2 2.5', opacity: 0.3, weight: 0.65, p: circle(A[0], A[1], d, 32 + detail * 2) });
      out.push({ g: 0, r: false, open: true, dash: '3 2.5', opacity: 0.42, weight: 0.8, p: [to([ex, loE[1] - 0.35]), to([ex, hiE[1] + 0.35])] });
      // Ground base strut between fixed pivots O and A.
      out.push({ g: 0, r: false, open: true, opacity: 0.4, dash: '1.5 2', weight: 0.85, p: [O, A] });

      // Ghost trace ticks along the straight line.
      const ticks = 4 + Math.floor(detail * 0.6);
      for (let i = 0; i <= ticks; i++) {
        const y = loE[1] + ((hiE[1] - loE[1]) * i) / ticks;
        out.push({ g: 1, r: false, open: true, opacity: 0.28, weight: 0.65, p: [to([ex - 0.14, y]), to([ex + 0.14, y])] });
      }

      // Main linkage bars: long arms, crank, and rhombus.
      drawBar(O, B, 1.15, 0.88, 2);
      drawBar(O, D, 1.15, 0.88, 2);
      drawBar(A, C, 1.25, 0.94, 2);
      out.push({ g: 3, r: false, open: false, opacity: 0.95, weight: 1.1, p: [B, C, D, E] });

      // Fixed ground pivots (double-ring) and moving joints.
      drawPivot(O, 0.26, 0.1, 4);
      drawPivot(A, 0.26, 0.1, 4);
      for (const j of [B, C, D]) {
        out.push({ g: 4, dot: true, rad: 0.14, opacity: 0.82, weight: 0.75, p: [j] });
        out.push({ g: 4, dot: true, solid: true, rad: 0.06, opacity: 0.95, p: [j] });
      }
      // Hero tracing pen at E.
      out.push({ g: 4, dot: true, rad: 0.24, opacity: 0.55, weight: 0.8, p: [E] });
      out.push({ g: 4, dot: true, solid: true, rad: 0.13, opacity: 1, p: [E] });

      return { mech, rotDeg: deg(rot), crankR: d, longL: L, sideS: s, sweepDeg: deg(sweep), power };
    }

    if (mech === 'jansen') {
      // Exact Theo Jansen Strandbeest "holy numbers", scaled down nicely.
      const sc = 0.088;
      const tilt = (R() - 0.5) * 0.24;
      const tr = rotFn(tilt, flip);
      const P = [-38, -7.8];
      const m = 15.0;
      const solveLeg = (th) => {
        const C = [m * Math.cos(th), m * Math.sin(th)];
        const B = intersect(P, 41.5, C, 50.0, 1);
        const D = intersect(P, 39.3, C, 61.9, -1);
        const E = intersect(P, 40.1, B, 55.8, 1);
        const F = intersect(E, 39.4, D, 36.7, -1);
        const H = intersect(F, 65.7, D, 49.0, -1);
        return { O: [0, 0], P, B, C, D, E, F, H };
      };
      const mapP = (q) => tr([q[0] * sc, q[1] * sc]);
      const legs = R() < 0.62 ? 2 : 1;

      // Exact dashed D-curve foot locus.
      const traceN = 48 + detail * 4;
      const locus = [];
      for (let i = 0; i <= traceN; i++) locus.push(mapP(solveLeg((i / traceN) * TAU).H));
      out.push({ g: 0, r: false, open: true, dash: '2.5 2.5', opacity: 0.42, weight: 0.78, p: locus });

      // Ground line and crank circle.
      const gY = -92.6 * sc;
      out.push({ g: 0, r: false, open: true, opacity: 0.26, dash: '1.5 2.5', weight: 0.65, p: [mapP([-84, gY / sc]), mapP([14, gY / sc])] });
      const oc = mapP([0, 0]);
      out.push({ g: 0, r: false, open: true, dash: '2 2.2', opacity: 0.28, weight: 0.65, p: circle(oc[0], oc[1], m * sc, 36) });

      // Draw rear leg first if twin pair, then primary leg.
      for (let lIdx = legs - 1; lIdx >= 0; lIdx--) {
        const ang = time + phase + lIdx * Math.PI;
        const j = solveLeg(ang);
        const O = mapP(j.O);
        const pP = mapP(j.P);
        const B = mapP(j.B);
        const C = mapP(j.C);
        const D = mapP(j.D);
        const E = mapP(j.E);
        const F = mapP(j.F);
        const H = mapP(j.H);
        const op = lIdx === 0 ? 0.94 : 0.42;
        const w = lIdx === 0 ? 1.1 : 0.78;
        const g = lIdx === 0 ? 2 : 1;

        drawBar(O, C, w * 1.15, op, g);
        drawBar(C, B, w, op, g);
        drawBar(C, D, w, op, g);
        drawBar(pP, B, w, op, g);
        drawBar(pP, D, w, op, g);
        drawBar(pP, E, w, op, g);
        drawBar(B, E, w, op, g);
        drawBar(E, F, w, op, g);
        drawBar(D, F, w, op, g);
        drawBar(D, H, w, op, g);
        drawBar(F, H, w, op, g);

        if (lIdx === 0) {
          for (const pt of [B, C, D, E, F]) {
            out.push({ g: 4, dot: true, rad: 0.14, opacity: 0.85, weight: 0.7, p: [pt] });
            out.push({ g: 4, dot: true, solid: true, rad: 0.06, opacity: 0.95, p: [pt] });
          }
          // Hero foot dot.
          out.push({ g: 4, dot: true, rad: 0.24, opacity: 0.52, weight: 0.75, p: [H] });
          out.push({ g: 4, dot: true, solid: true, rad: 0.13, opacity: 1, p: [H] });
        } else {
          out.push({ g: 1, dot: true, solid: true, rad: 0.09, opacity: 0.48, p: [H] });
        }
      }

      // Fixed frame chassis bar and ground pivots.
      const pO = mapP([0, 0]);
      const pP = mapP(P);
      out.push({ g: 0, r: false, open: true, dash: '1.5 2', opacity: 0.48, weight: 0.85, p: [pO, pP] });
      drawPivot(pO, 0.26, 0.1, 4);
      drawPivot(pP, 0.26, 0.1, 4);

      return { mech, rotDeg: deg(tilt), legs };
    }

    if (mech === 'geneva') {
      const slotChoices = [4, 5, 6];
      const slots = slotChoices[Math.floor(R() * slotChoices.length)];
      const alpha = Math.PI / slots;
      const dist = 3.2;
      const rPin = dist * Math.sin(alpha);
      const rWheel = dist * Math.cos(alpha);
      const slotHalf = 0.22;
      const slotDepth = rWheel - dist + rPin + 0.18;
      const engage = Math.PI * 0.5 - alpha; // half-angle of crank engagement

      // Place driven Maltese cross at (-dist/2, 0), driver crank at (+dist/2, 0).
      const wC = [-dist * 0.5, 0];
      const dC = [dist * 0.5, 0];

      // One full loop advances the drive crank exactly 1 revolution (symmetric cross
      // lands cleanly on the next slot with 0.000 px set seam).
      const raw = ((time + phase) % TAU + TAU) % TAU;
      const theta = raw > Math.PI ? raw - TAU : raw; // [-π, π]
      const engaged = Math.abs(theta) < engage;
      // Smooth exact driven wheel angle β ∈ [-α, +α].
      let beta = theta >= engage ? alpha : -alpha;
      if (engaged) {
        beta = Math.atan2(rPin * Math.sin(theta), dist - rPin * Math.cos(theta));
      }

      const pin = to([dC[0] - rPin * Math.cos(theta), dC[1] + rPin * Math.sin(theta)]);
      const wCenter = to(wC);
      const dCenter = to(dC);

      // Dashed pitch circles & center-to-center datum.
      out.push({ g: 0, r: false, open: true, dash: '2 2.5', opacity: 0.28, weight: 0.65, p: circle(wCenter[0], wCenter[1], rWheel, 40 + detail * 2) });
      out.push({ g: 0, r: false, open: true, dash: '2 2.5', opacity: 0.28, weight: 0.65, p: circle(dCenter[0], dCenter[1], rPin, 36 + detail * 2) });
      out.push({ g: 0, r: false, open: true, dash: '1.5 2.5', opacity: 0.34, weight: 0.65, p: [wCenter, dCenter] });

      // Build the symmetric Maltese cross silhouette as a single closed path!
      const crossPts = [];
      const arcSegs = 6 + Math.floor(detail * 0.6);
      const scallopR = rPin * 0.64;
      for (let i = 0; i < slots; i++) {
        const baseA = beta + i * (TAU / slots);
        // Slot walls (pointing toward +x when baseA = 0).
        const ca = Math.cos(baseA);
        const sa = Math.sin(baseA);
        const addLocal = (lx, ly) => crossPts.push(to([wC[0] + lx * ca - ly * sa, wC[1] + lx * sa + ly * ca]));
        const innerX = Math.max(0.42, rWheel - slotDepth);
        addLocal(rWheel, -slotHalf);
        addLocal(innerX, -slotHalf);
        addLocal(innerX, slotHalf);
        addLocal(rWheel, slotHalf);
        // Concave locking scallop between this slot and the next.
        for (let s = 0; s <= arcSegs; s++) {
          const u = s / arcSegs;
          const rimA = baseA + 0.09 + u * (TAU / slots - 0.18);
          const dent = Math.sin(u * Math.PI);
          const rr = rWheel - dent * Math.min(0.48, scallopR * 0.24);
          crossPts.push(to([wC[0] + rr * Math.cos(rimA), wC[1] + rr * Math.sin(rimA)]));
        }
      }
      out.push({ g: 2, r: false, open: false, opacity: 0.94, weight: 1.15, p: crossPts });

      // Driver crank arm & locking disc arc.
      out.push({ g: 3, r: false, open: true, weight: 1.35, opacity: 0.92, p: [dCenter, pin] });
      const lockR = Math.max(0.5, dist - rWheel - 0.06);
      const lockPts = [];
      for (let i = 0; i <= 20; i++) {
        const a = Math.PI - theta + (-Math.PI + 0.55) + (i / 20) * (TAU - 1.1);
        lockPts.push(to([dC[0] - lockR * Math.cos(a), dC[1] + lockR * Math.sin(a)]));
      }
      out.push({ g: 1, r: false, open: true, opacity: 0.56, weight: 0.9, p: lockPts });

      // Fixed shafts and moving drive pin.
      drawPivot(wCenter, 0.34, 0.12, 4);
      drawPivot(dCenter, 0.28, 0.11, 4);
      out.push({ g: 4, dot: true, rad: 0.2, opacity: engaged ? 0.92 : 0.65, weight: 0.8, p: [pin] });
      out.push({ g: 4, dot: true, solid: true, rad: 0.11, opacity: 1, p: [pin] });

      return { mech, rotDeg: deg(rot), slots };
    }

    // Reuleaux constant-width k-gon (k = 3, 5, 7) rolling inside a square chamber.
    const sides = [3, 3, 5, 7][Math.floor(R() * 4)];
    const w = 4.6 + R() * 0.7;
    const Rp = w / (2 * Math.cos(Math.PI / (2 * sides)));
    const tilt = (R() - 0.5) * 0.45;
    const tr = rotFn(tilt, 1);

    const centerAt = (ang) => {
      const h0 = reuleauxSupport(-ang, sides, w, Rp);
      const hp = reuleauxSupport(Math.PI - ang, sides, w, Rp);
      const h1 = reuleauxSupport(Math.PI * 0.5 - ang, sides, w, Rp);
      const h2 = reuleauxSupport(Math.PI * 1.5 - ang, sides, w, Rp);
      return [(hp - h0) * 0.5, (h2 - h1) * 0.5];
    };

    const theta = time + phase;
    const [cx, cy] = centerAt(theta);
    const ct = Math.cos(theta);
    const st = Math.sin(theta);

    // Square chamber frame + crisp corner guide ticks.
    const hw = w * 0.5;
    const boxPts = [tr([-hw, -hw]), tr([hw, -hw]), tr([hw, hw]), tr([-hw, hw])];
    out.push({ g: 0, r: false, open: false, opacity: 0.82, weight: 1.05, p: boxPts });
    const midTick = 0.22;
    for (const [ax, ay, bx, by] of [
      [-hw, 0, -hw - midTick, 0],
      [hw, 0, hw + midTick, 0],
      [0, -hw, 0, -hw - midTick],
      [0, hw, 0, hw + midTick],
    ]) {
      out.push({ g: 0, r: false, open: true, opacity: 0.36, weight: 0.75, p: [tr([ax, ay]), tr([bx, by])] });
    }

    // Dashed rounded-square locus traced by the Reuleaux center.
    const locusN = 48 + detail * 4;
    const locus = [];
    for (let i = 0; i <= locusN; i++) locus.push(tr(centerAt((i / locusN) * TAU)));
    out.push({ g: 1, r: false, open: true, dash: '2 2.2', opacity: 0.48, weight: 0.8, p: locus });

    // Reuleaux rotor outer boundary (k circular arcs of radius w).
    const perArc = 8 + Math.floor(detail * 0.8);
    const verts = Array.from({ length: sides }, (_, j) => {
      const a = (j / sides) * TAU;
      return [Rp * Math.cos(a), Rp * Math.sin(a), a];
    });
    const rotorPts = [];
    for (let j = 0; j < sides; j++) {
      const [vx, vy, va] = verts[j];
      const start = va + Math.PI - Math.PI / (2 * sides);
      const span = Math.PI / sides;
      for (let i = 0; i < perArc; i++) {
        const ang = start + (i / perArc) * span;
        const px = vx + w * Math.cos(ang);
        const py = vy + w * Math.sin(ang);
        rotorPts.push(tr([cx + px * ct - py * st, cy + px * st + py * ct]));
      }
    }
    out.push({ g: 2, r: false, open: false, opacity: 0.96, weight: 1.25, p: rotorPts });

    // Inscribed regular polygon & radial spokes from rotor center to vertices.
    const worldVerts = verts.map(([vx, vy]) => tr([cx + vx * ct - vy * st, cy + vx * st + vy * ct]));
    out.push({ g: 3, r: false, open: false, dash: '1.8 2', opacity: 0.42, weight: 0.72, p: worldVerts });
    const cWorld = tr([cx, cy]);
    for (const v of worldVerts) {
      drawBar(cWorld, v, 0.78, 0.56, 3);
      out.push({ g: 4, dot: true, rad: 0.13, opacity: 0.85, weight: 0.7, p: [v] });
      out.push({ g: 4, dot: true, solid: true, rad: 0.055, opacity: 0.96, p: [v] });
    }
    // Center dot riding the rounded-square locus.
    drawPivot(cWorld, 0.24, 0.11, 4);

    return { mech, rotDeg: deg(tilt), sides, widthPct: Math.round((w / (2 * Rp)) * 100) };
  },
};
