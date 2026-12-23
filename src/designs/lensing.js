// Gravitational lensing & Einstein rings: a bundle of parallel photon rays
// bends smoothly around one or two moving point masses using softened
// weak-field Newtonian deflection (RK2 integration with Plummer softening to
// prevent singularity jumps). Dashed Einstein-ring markers track each mass
// while evenly spaced photon packets stream continuously along the rays.
import { plural } from '../core/text.js';

const TAU = Math.PI * 2;

function accel(x, y, lenses) {
  let ax = 0;
  let ay = 0;
  for (let i = 0; i < lenses.length; i++) {
    const l = lenses[i];
    const dx = l.x - x;
    const dy = l.y - y;
    const r2 = dx * dx + dy * dy + l.eps2;
    const inv = l.k / (r2 * Math.sqrt(r2));
    ax += dx * inv;
    ay += dy * inv;
  }
  return [ax, ay];
}

function traceRay(y0, halfSpan, steps, lenses) {
  const ds = (halfSpan * 2) / steps;
  let x = -halfSpan;
  let y = y0;
  let vx = 1;
  let vy = 0;
  const pts = [[x, y]];
  for (let i = 0; i < steps; i++) {
    // Midpoint (RK2) integration normalized to constant light speed c = 1.
    const [ax1, ay1] = accel(x, y, lenses);
    const xm = x + vx * ds * 0.5;
    const ym = y + vy * ds * 0.5;
    const vxm = vx + ax1 * ds * 0.5;
    const vym = vy + ay1 * ds * 0.5;
    const [ax2, ay2] = accel(xm, ym, lenses);
    vx += ax2 * ds;
    vy += ay2 * ds;
    const vm = Math.hypot(vx, vy) || 1;
    vx /= vm;
    vy /= vm;
    x += vxm * ds;
    y += vym * ds;
    pts.push([x, y]);
  }
  return pts;
}

function circleRing(cx, cy, rad, segs = 40) {
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * TAU;
    pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
  }
  return pts;
}

export default {
  id: 'lensing',
  kind: 'orbit',
  loopSeconds: 20,

  name: ({ lensCount }) =>
    lensCount === 1 ? 'Einstein ring' : lensCount === 2 ? 'Binary gravitational lens' : 'Cluster lens',

  describe({ lensCount, rayCount, einsteinR, angleDeg, massRatio, photons, soften }) {
    const body =
      lensCount === 1
        ? `a single drifting point mass (Einstein radius ${einsteinR.toFixed(2)})`
        : lensCount === 2
          ? `an orbiting binary lens (mass ratio ${massRatio.toFixed(2)}, primary R_E = ${einsteinR.toFixed(2)})`
          : `${plural(lensCount, 'orbiting lens mass')} (primary R_E = ${einsteinR.toFixed(2)})`;
    const tilt = angleDeg === 0 ? '' : `, rotated ${angleDeg}°`;
    const stream = photons ? ' Photon packets stream continuously along the bent geodesics.' : '';
    return `${plural(rayCount, 'parallel light ray')} deflected through ${body} with Plummer softening ε = ${soften.toFixed(2)}${tilt}.${stream}`;
  },

  draw(out, R, detail, time = 0) {
    const modePick = R();
    const lensCount = modePick < 0.42 ? 1 : modePick < 0.85 ? 2 : 3;
    const rayCount = 12 + detail * 2;
    const halfSpan = 6.6;
    const raySpread = 3.9 + R() * 0.9;
    const rot = (R() - 0.5) * 0.9;
    const cr = Math.cos(rot);
    const sr = Math.sin(rot);
    const baseK = 0.62 + R() * 0.36;
    const eps = 0.88 + R() * 0.24;
    const eps2 = eps * eps;
    const showPhotons = R() < 0.88;
    const photonCount = 4;
    const photonSpeed = R() < 0.5 ? 2 : 3; // integer spacings per loop
    const showReference = R() < 0.55;
    const orbitFreq = 1;
    const phase0 = R() * TAU;

    const rotPt = (x, y) => [x * cr - y * sr, x * sr + y * cr];

    // Lens mass trajectories (strictly periodic integer frequencies).
    const lenses = [];
    if (lensCount === 1) {
      const rx = 0.25 + R() * 0.85;
      const ry = 0.75 + R() * 1.15;
      const f2 = R() < 0.5 ? 1 : 2;
      lenses.push({
        x: rx * Math.cos(time + phase0),
        y: ry * Math.sin(f2 * time + phase0),
        k: baseK,
        eps2,
        re: Math.sqrt(baseK * 2.15),
        rad: 0.24 + 0.08 * baseK,
      });
    } else if (lensCount === 2) {
      const sep = 1.2 + R() * 0.95;
      const ratio = 0.45 + R() * 0.55;
      const k1 = baseK * (1 / (1 + ratio * 0.65));
      const k2 = k1 * ratio;
      const ang = orbitFreq * time + phase0;
      const r1 = sep * (ratio / (1 + ratio));
      const r2 = sep * (1 / (1 + ratio));
      const squash = 0.72 + R() * 0.28;
      lenses.push({
        x: Math.cos(ang) * r1 * squash,
        y: Math.sin(ang) * r1,
        k: k1,
        eps2,
        re: Math.sqrt(k1 * 2.2),
        rad: 0.2 + 0.08 * k1,
      });
      lenses.push({
        x: -Math.cos(ang) * r2 * squash,
        y: -Math.sin(ang) * r2,
        k: k2,
        eps2,
        re: Math.sqrt(k2 * 2.2),
        rad: 0.16 + 0.08 * k2,
      });
    } else {
      const radOrb = 1.35 + R() * 0.65;
      const subK = baseK * 0.46;
      for (let i = 0; i < 3; i++) {
        const ang = orbitFreq * time + phase0 + (i / 3) * TAU;
        const ki = subK * (0.8 + 0.3 * (i === 0 ? 1 : 0));
        lenses.push({
          x: Math.cos(ang) * radOrb * 0.75,
          y: Math.sin(ang) * radOrb,
          k: ki,
          eps2,
          re: Math.sqrt(ki * 2.1),
          rad: 0.16 + 0.07 * ki,
        });
      }
    }

    // Subtle incoming undeflected reference rays.
    if (showReference) {
      for (let i = 0; i < rayCount; i += 3) {
        const y0 = -raySpread + (i / (rayCount - 1)) * raySpread * 2;
        out.push({
          g: 0,
          r: false,
          open: true,
          opacity: 0.11,
          dash: '2 4',
          weight: 0.5,
          p: [rotPt(-halfSpan, y0), rotPt(halfSpan, y0)],
        });
      }
    }

    // Subtle binary/cluster connecting axis.
    if (lensCount >= 2) {
      const axis = lenses.map((l) => rotPt(l.x, l.y));
      if (lensCount === 3) axis.push(axis[0]);
      out.push({
        g: 0,
        r: false,
        open: true,
        opacity: 0.22,
        dash: '1.5 2.5',
        weight: 0.6,
        p: axis,
      });
    }

    // Deflected photon rays.
    const steps = 42 + Math.floor(detail * 1.8);
    const photonDots = [];
    const frac = ((time / TAU) * photonSpeed) % 1;

    for (let i = 0; i < rayCount; i++) {
      const uRay = i / (rayCount - 1);
      const y0 = -raySpread + uRay * raySpread * 2;
      const pts = traceRay(y0, halfSpan, steps, lenses);
      // Soft clamp extreme vertical spread so the frame stays balanced.
      const clamped = pts.map(([x, y]) => rotPt(x, Math.max(-5.2, Math.min(5.2, y))));

      // Rays passing closest to the lens center glow brighter.
      let minDist = Infinity;
      for (const l of lenses) minDist = Math.min(minDist, Math.abs(y0 - l.y));
      const prox = Math.exp(-minDist * minDist * 0.28);

      out.push({
        g: 1,
        r: false,
        open: true,
        opacity: 0.26 + 0.52 * prox,
        weight: 0.62 + 0.4 * prox,
        p: clamped,
      });

      if (showPhotons && i % 2 === 0) {
        const rayOffset = (i * 0.17) % 1;
        for (let m = 0; m < photonCount; m++) {
          const u = ((m + frac + rayOffset) % photonCount) / photonCount;
          const idxF = u * (clamped.length - 1);
          const idx0 = Math.floor(idxF);
          const idx1 = Math.min(clamped.length - 1, idx0 + 1);
          const t = idxF - idx0;
          const px = clamped[idx0][0] + (clamped[idx1][0] - clamped[idx0][0]) * t;
          const py = clamped[idx0][1] + (clamped[idx1][1] - clamped[idx0][1]) * t;
          const fade = Math.sin(u * Math.PI);
          photonDots.push({
            p: [px, py],
            rad: 0.065 + 0.05 * prox * fade,
            opacity: (0.2 + 0.72 * prox) * (0.25 + 0.75 * fade),
          });
        }
      }
    }

    // Einstein ring dashed markers & core lens dots.
    lenses.forEach((l) => {
      const [cx, cy] = rotPt(l.x, l.y);
      out.push({
        g: 2,
        r: false,
        open: true,
        opacity: 0.46,
        dash: '2.5 2.5',
        weight: 0.78,
        p: circleRing(cx, cy, l.re, 42),
      });
      // Soft halo ring (open polyline so it doesn't occlude rays).
      out.push({
        g: 2,
        r: false,
        open: true,
        opacity: 0.3,
        weight: 0.65,
        p: circleRing(cx, cy, l.rad * 1.9, 24),
      });
    });

    // Photon packets riding the rays.
    for (const d of photonDots) {
      out.push({ g: 3, dot: true, solid: true, rad: d.rad, opacity: d.opacity, p: [d.p] });
    }

    // Solid lens masses on top.
    lenses.forEach((l) => {
      out.push({ g: 4, dot: true, solid: true, rad: l.rad, opacity: 1, p: [rotPt(l.x, l.y)] });
    });

    return {
      lensCount,
      rayCount,
      einsteinR: lenses[0].re,
      angleDeg: Math.round((rot * 180) / Math.PI),
      massRatio: lensCount === 2 ? lenses[1].k / lenses[0].k : 1,
      photons: showPhotons,
      soften: eps,
    };
  },
};
