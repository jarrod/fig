// Doppler wavefronts & Mach cones: an emitter glides smoothly along a closed
// periodic path (circle, oval, figure-8, or Lissajous curve) releasing expanding
// circular wavefront rings at subsonic, sonic, or supersonic Mach numbers.
// Exact periodic emission phase keeps every wavefront aligned at the loop seam.

const TAU = Math.PI * 2;

const PATHS = [
  { id: 'circle', label: 'circular', fx: 1, fy: 1, ax: 1, ay: 1, ph: 0 },
  { id: 'oval', label: 'elliptical', fx: 1, fy: 1, ax: 1.32, ay: 0.72, ph: 0 },
  { id: 'figure8', label: 'figure-eight', fx: 1, fy: 2, ax: 1.28, ay: 0.68, ph: 0 },
  { id: 'lissajous', label: 'Lissajous (2:3)', fx: 2, fy: 3, ax: 1.12, ay: 0.82, ph: 0.72 },
];

function emitterPos(path, scale, rot, t) {
  const x0 = path.ax * scale * Math.cos(path.fx * t);
  const y0 = path.ay * scale * Math.sin(path.fy * t + path.ph);
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return [x0 * c - y0 * s, x0 * s + y0 * c];
}

function emitterVel(path, scale, rot, t) {
  const vx0 = -path.ax * scale * path.fx * Math.sin(path.fx * t);
  const vy0 = path.ay * scale * path.fy * Math.cos(path.fy * t + path.ph);
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return [vx0 * c - vy0 * s, vx0 * s + vy0 * c];
}

function meanSpeed(path, scale, rot) {
  let sum = 0;
  const samples = 96;
  for (let i = 0; i < samples; i++) {
    const [vx, vy] = emitterVel(path, scale, rot, (i / samples) * TAU);
    sum += Math.hypot(vx, vy);
  }
  return sum / samples;
}

function circlePoints(cx, cy, r, segs) {
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * TAU;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

export default {
  id: 'doppler',
  kind: 'particle',
  loopSeconds: 14,

  name: ({ regime }) =>
    regime === 'supersonic'
      ? 'Mach cone wake'
      : regime === 'sonic'
        ? 'Sonic shock front'
        : 'Doppler wavefronts',

  describe({ pathLabel, regime, mach, ringCount, tiltDeg, showCone }) {
    const cone = showCone ? ` Tangent shock rays trace the Mach angle μ = ${Math.round((Math.asin(1 / Math.max(1.01, mach)) * 180) / Math.PI)}° behind the nose.` : '';
    const angle = tiltDeg === 0 ? '' : ` tilted ${tiltDeg}°`;
    return `An emitter tracing a ${pathLabel} orbit${angle} at ${regime} speed (Mach ${mach.toFixed(2)}), releasing ${ringCount} expanding circular wavefront rings per cycle.${cone}`;
  },

  draw(out, R, detail, time = 0) {
    const path = PATHS[Math.floor(R() * PATHS.length)];
    const regimePick = R();
    const regime = regimePick < 0.3 ? 'subsonic' : regimePick < 0.56 ? 'sonic' : 'supersonic';
    const mach =
      regime === 'subsonic'
        ? 0.48 + R() * 0.32
        : regime === 'sonic'
          ? 0.96 + R() * 0.1
          : 1.2 + R() * 0.62;
    const scale = 2.4 + R() * 0.7;
    const rot = (R() - 0.5) * 1.1;
    const dir = R() < 0.5 ? 1 : -1;
    const showTrack = R() < 0.72;
    const showWake = R() < 0.62;
    const showCone = regime === 'supersonic' && R() < 0.88;

    // Keep ring spacing tight so outer ring handoff across emit boundaries is
    // smooth and seamless (step <= 6 px on screen).
    const ringCount = 28 + Math.min(10, Math.floor(detail * 0.8));
    const vMean = meanSpeed(path, scale, rot);
    const waveSpeed = vMean / mach;
    const lifeSpan = Math.min(1.65, 2.55 / Math.max(0.85, waveSpeed));
    const dtEmit = lifeSpan / ringCount;

    // Number of emissions per full loop must be an integer for exact loop seam.
    const emitsPerLoop = Math.max(12, Math.round(TAU / dtEmit));
    const actualDt = TAU / emitsPerLoop;
    const rawFrac = (time / TAU) * emitsPerLoop;
    const frac = Math.max(0, rawFrac - Math.floor(rawFrac + 1e-9));

    // Closed track (subtle dashed guide).
    if (showTrack) {
      const segs = 72;
      const track = [];
      for (let i = 0; i <= segs; i++) {
        track.push(emitterPos(path, scale, rot, (i / segs) * TAU));
      }
      out.push({
        g: 0,
        r: false,
        open: true,
        opacity: 0.18,
        dash: '2 3.5',
        weight: 0.6,
        p: track,
      });
    }

    // Expanding circular wavefront rings.
    const segs = 28 + Math.min(16, Math.floor(detail * 1.2));
    const tNow = dir * time;
    for (let j = ringCount - 1; j >= 0; j--) {
      const age = (j + frac) * actualDt;
      const tEmit = tNow - dir * age;
      const [cx, cy] = emitterPos(path, scale, rot, tEmit);
      const r = Math.max(0.03, waveSpeed * age);
      const life = Math.min(1, age / (ringCount * actualDt));
      const opacity = Math.pow(1 - life, 1.08) * (0.35 + 0.55 * (1 - life));
      out.push({
        g: 1,
        r: false,
        open: true,
        opacity: 0.08 + opacity * 0.78,
        weight: 0.58 + 0.55 * (1 - life),
        p: circlePoints(cx, cy, r, segs),
      });
    }

    // Current emitter position & velocity.
    const [ex, ey] = emitterPos(path, scale, rot, tNow);
    const [vx0, vy0] = emitterVel(path, scale, rot, tNow);
    const vx = vx0 * dir;
    const vy = vy0 * dir;
    const vMag = Math.hypot(vx, vy) || 1;
    const ux = vx / vMag;
    const uy = vy / vMag;

    // Optional wake trail dots along the recent path behind the emitter.
    if (showWake) {
      for (let w = 1; w <= 5; w++) {
        const [wx, wy] = emitterPos(path, scale, rot, tNow - dir * w * 0.085);
        out.push({
          g: 2,
          dot: true,
          solid: true,
          rad: 0.06 + 0.025 * (5 - w),
          opacity: 0.16 + 0.12 * (5 - w),
          p: [[wx, wy]],
        });
      }
    }

    // Instantaneous Mach cone tangent rays when local speed exceeds wave speed.
    if (showCone) {
      const localMach = vMag / waveSpeed;
      const mu = Math.asin(Math.min(0.96, 1 / Math.max(1.04, localMach)));
      const rayLen = 2.6 + Math.min(2.2, localMach * 1.1);
      for (const side of [-1, 1]) {
        const ang = Math.atan2(-uy, -ux) + side * mu;
        out.push({
          g: 2,
          r: false,
          open: true,
          opacity: 0.62,
          dash: '3 2',
          weight: 0.9,
          p: [
            [ex, ey],
            [ex + Math.cos(ang) * rayLen, ey + Math.sin(ang) * rayLen],
          ],
        });
      }
    }

    // Emitter halo + crisp solid core.
    out.push({
      g: 3,
      r: false,
      open: true,
      opacity: 0.52,
      weight: 0.72,
      p: circlePoints(ex, ey, 0.34, 24),
    });
    out.push({ g: 4, dot: true, solid: true, rad: 0.165, opacity: 1, p: [[ex, ey]] });

    return {
      pathLabel: path.label,
      regime,
      mach,
      ringCount,
      tiltDeg: Math.round((rot * 180) / Math.PI),
      showCone,
    };
  },
};
