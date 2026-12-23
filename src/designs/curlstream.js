// Streamline particle flow: particles ride closed iso-contours of a smooth
// divergence-free stream function ψ(x, y) (curl of seeded Perlin noise and
// dipoles), each carrying a fading velocity tail. Because the streamlines are
// closed loops cached per seed, motion is strictly divergence-free, fast, and
// returns seamlessly at 2π.
import { makeNoise, rng } from '../core/geometry.js';
import { contourLines, isClosed } from '../core/marching.js';
import { makeFrame } from '../core/frame.js';
import { plural } from '../core/text.js';

const TAU = Math.PI * 2;
const streamCache = new Map();

function buildStreams(seed, detail, w, h) {
  const key = `${seed}:${detail}:${w.toFixed(2)}:${h.toFixed(2)}`;
  if (streamCache.has(key)) return streamCache.get(key);

  const R = rng(seed ^ 0x9e3779b9);
  const noise = makeNoise(R);
  const freq = 0.2 + R() * 0.18;
  const dipoles = 2 + Math.floor(R() * 3);
  const poles = [];
  for (let i = 0; i < dipoles; i++) {
    poles.push({
      x: w * (0.2 + R() * 0.6),
      y: h * (0.2 + R() * 0.6),
      q: (R() < 0.5 ? -1 : 1) * (0.8 + R() * 1.1),
    });
  }
  const nx = 44;
  const ny = Math.round((nx * h) / w);
  const field = new Float32Array(nx * ny);
  let lo = Infinity;
  let hi = -Infinity;
  for (let j = 0; j < ny; j++) {
    const y = (j / (ny - 1)) * h;
    // Softly fall to 0 toward borders so interior streamlines close cleanly!
    const ey = Math.sin((j / (ny - 1)) * Math.PI);
    for (let i = 0; i < nx; i++) {
      const x = (i / (nx - 1)) * w;
      const ex = Math.sin((i / (nx - 1)) * Math.PI);
      const env = (ex * ey) ** 0.7;
      let v = noise(x * freq + 3.1, y * freq + 7.4) * 1.4;
      for (const p of poles) {
        const dx = x - p.x;
        const dy = y - p.y;
        v += p.q * Math.exp(-(dx * dx + dy * dy) / 14);
      }
      v *= env;
      field[j * nx + i] = v;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }

  const levels = 7 + Math.floor(detail * 0.9);
  const sx = w / (nx - 1);
  const sy = h / (ny - 1);
  const loops = [];
  for (let k = 1; k <= levels; k++) {
    const val = lo + ((hi - lo) * k) / (levels + 1);
    if (Math.abs(val) < 0.04) continue;
    for (const raw of contourLines(field, nx, ny, val)) {
      if (!isClosed(raw) || raw.length < 14) continue;
      // Compute cumulative arc length for even particle motion.
      const pts = raw.map(([x, y]) => [x * sx, y * sy]);
      const len = [0];
      for (let i = 1; i < pts.length; i++) {
        len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      }
      const total = len[len.length - 1];
      if (total < 3.5) continue;
      loops.push({ pts, len, total, dir: val > 0 ? 1 : -1 });
    }
  }

  const res = { loops, dipoles, freq };
  if (streamCache.size > 32) streamCache.clear();
  streamCache.set(key, res);
  return res;
}

function sampleLoop(loop, u) {
  const f = (((u % 1) + 1) % 1) * loop.total;
  const { pts, len } = loop;
  let lo = 0;
  let hi = len.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (len[mid] <= f) lo = mid;
    else hi = mid;
  }
  const seg = len[hi] - len[lo] || 1;
  const t = (f - len[lo]) / seg;
  return [pts[lo][0] + (pts[hi][0] - pts[lo][0]) * t, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t];
}

export default {
  id: 'curlstream',
  kind: 'particle',
  loopSeconds: 22,
  framed: true,

  name: () => 'Streamline particles',

  describe({ loops, particles, dipoles, freq, where }) {
    return `${plural(particles, 'particle')} drifting along ${plural(loops, 'closed curl streamline')} shaped by ${dipoles} Gaussian vortices and Perlin noise (frequency ${freq.toFixed(2)}), ${where}.`;
  },

  draw(out, R, detail, time = 0, seed = 0, frame = makeFrame()) {
    const { w, h } = frame;
    const { loops, dipoles, freq } = buildStreams(seed, detail, w, h);
    const uTime = time / TAU;
    const tailLen = 0.045 + R() * 0.055;
    const showTracks = R() < 0.65;
    const particlesPerUnit = 0.22 + detail * 0.045;

    let particles = 0;
    loops.forEach((loop, idx) => {
      if (showTracks) {
        frame.push(out, {
          g: 0,
          r: false,
          open: true,
          opacity: 0.14,
          weight: 0.6,
          p: loop.pts.map(([x, y]) => frame.to(x, y, 0)),
        });
      }
      const n = Math.max(2, Math.round(loop.total * particlesPerUnit * 0.45));
      const speed = 1; // Exact integer turns per loop for seamless closure.
      const radBase = 0.065 + (idx % 3) * 0.015;
      for (let k = 0; k < n; k++) {
        const u = k / n + loop.dir * speed * uTime;
        const head = sampleLoop(loop, u);
        // 3-segment fading tail behind the particle.
        const trail = [];
        for (let s = 0; s <= 4; s++) {
          const tu = u - loop.dir * tailLen * (1 - s / 4);
          const q = sampleLoop(loop, tu);
          trail.push(frame.to(q[0], q[1], 0));
        }
        frame.push(out, {
          g: 1,
          r: false,
          open: true,
          opacity: 0.48,
          weight: 0.85,
          p: trail,
        });
        out.push({
          g: 2,
          dot: true,
          solid: k % 4 !== 0,
          rad: radBase + (k % 4 === 0 ? 0.02 : 0),
          opacity: 0.92,
          p: [frame.to(head[0], head[1], 0)],
        });
        particles++;
      }
    });

    // Fallback: if a rare seed has no closed loops, emit concentric particle rings.
    if (!loops.length) {
      const rings = 5 + Math.floor(detail / 2);
      for (let r = 1; r <= rings; r++) {
        const rad = r * 0.8;
        const n = 8 + r * 4;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * TAU + (r % 2 ? 1 : -1) * time;
          out.push({
            g: 2,
            dot: true,
            solid: true,
            rad: 0.08,
            opacity: 0.8,
            p: [frame.to(w / 2 + Math.cos(a) * rad, h / 2 + Math.sin(a) * rad, 0)],
          });
          particles++;
        }
      }
    }

    return { loops: loops.length, particles, dipoles, freq, where: frame.where };
  },
};
