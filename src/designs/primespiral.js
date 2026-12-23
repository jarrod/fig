// Sacks / Ulam prime spiral wave: real Sieve of Eratosthenes primes arranged
// on either a Sacks Archimedean spiral (highlighting Euler quadratic curves)
// or an Ulam square spiral (highlighting diagonal prime streaks). Primes glow
// as crisp solid dots with subtle halo rings while swept by smooth radial and
// quadratic-diagonal phase waves.
import { rng } from '../core/geometry.js';
import { plural } from '../core/text.js';

const TAU = Math.PI * 2;
const spiralCache = new Map();

function sieve(limit) {
  const isPrime = new Uint8Array(limit + 1);
  if (limit >= 2) isPrime.fill(1, 2);
  const stop = Math.floor(Math.sqrt(limit));
  for (let p = 2; p <= stop; p++) {
    if (!isPrime[p]) continue;
    for (let m = p * p; m <= limit; m += p) isPrime[m] = 0;
  }
  return isPrime;
}

function ulamCoords(n) {
  if (n === 0) return [0, 0];
  const k = Math.ceil((Math.sqrt(n + 1) - 1) / 2);
  const t = 2 * k + 1;
  const m = t * t - 1;
  const s = t - 1;
  if (n >= m - s) return [k - (m - n), -k];
  const m1 = m - s;
  if (n >= m1 - s) return [-k, -k + (m1 - n)];
  const m2 = m1 - s;
  if (n >= m2 - s) return [-k + (m2 - n), k];
  const m3 = m2 - s;
  return [k, k - (m3 - n)];
}

function buildSpiral(seed, detail) {
  const key = `${seed}:${detail}`;
  if (spiralCache.has(key)) return spiralCache.get(key);

  const R = rng(seed ^ 0x9e3779b1);
  const isSacks = R() < 0.56;
  const limit = Math.round(160 + detail * 68 + R() * 80);
  const isPrime = sieve(limit);
  const rot = isSacks ? R() * TAU : Math.floor(R() * 4) * (Math.PI / 2);
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);
  const maxR = isSacks ? Math.sqrt(limit) : Math.ceil((Math.sqrt(limit + 1) - 1) / 2) * Math.SQRT2;
  const scale = 5.6 / maxR;

  const nodes = [];
  let primes = 0;
  let twins = 0;
  const eulerSet = new Set();

  // Compute the prime-rich Euler quadratic n = k^2 + k + 41 (and c = 17, 11).
  const eulerC = [41, 17, 11][Math.floor(R() * 3)];
  const eulerCurve = [];
  for (let k = 0; k * k + k + eulerC <= limit; k++) {
    const val = k * k + k + eulerC;
    eulerSet.add(val);
    if (isSacks) {
      const sr = Math.sqrt(val);
      const a = sr * TAU + rot;
      eulerCurve.push([Math.cos(a) * sr * scale, Math.sin(a) * sr * scale]);
    }
  }

  for (let n = 1; n <= limit; n++) {
    let lx;
    let ly;
    let rNorm;
    let diagPhase;
    if (isSacks) {
      const sr = Math.sqrt(n);
      const a = sr * TAU + rot;
      lx = Math.cos(a) * sr * scale;
      ly = Math.sin(a) * sr * scale;
      rNorm = sr / maxR;
      // Fractional offset from nearest square tracks Sacks quadratic arms.
      diagPhase = (sr - Math.round(sr)) * 2;
    } else {
      const [ux, uy] = ulamCoords(n);
      const rx = ux * cosR - uy * sinR;
      const ry = ux * sinR + uy * cosR;
      lx = rx * scale;
      ly = ry * scale;
      rNorm = Math.hypot(ux, uy) / maxR;
      diagPhase = (ux - uy) / (maxR * 1.4);
    }

    const prime = isPrime[n] === 1;
    const isTwin = prime && ((n > 2 && isPrime[n - 2] === 1) || (n + 2 <= limit && isPrime[n + 2] === 1));
    if (prime) primes++;
    if (prime && n + 2 <= limit && isPrime[n + 2] === 1) twins++;

    nodes.push({
      n,
      x: lx,
      y: ly,
      rNorm,
      diagPhase,
      prime,
      isTwin,
      onEuler: eulerSet.has(n),
    });
  }

  const res = { isSacks, limit, primes, twins, eulerC, eulerCurve, nodes, maxR, scale };
  if (spiralCache.size > 32) spiralCache.clear();
  spiralCache.set(key, res);
  return res;
}

export default {
  id: 'primespiral',
  kind: 'particle',
  loopSeconds: 18,

  name: ({ isSacks }) => (isSacks ? 'Sacks prime spiral' : 'Ulam prime spiral'),

  describe({ isSacks, limit, primes, twins, eulerC, radialFreq, diagFreq }) {
    const pct = ((primes / limit) * 100).toFixed(1);
    const kind = isSacks ? `Sacks spiral highlighting n²+n+${eulerC}` : 'Ulam square spiral';
    return `${plural(primes, 'prime')} (${pct}%) and ${plural(twins, 'twin prime pair')} among integers 1–${limit} on a ${kind}, swept by radial (k=${radialFreq}) and diagonal (k=${diagFreq}) waves.`;
  },

  draw(out, R, detail, time = 0, seed = 0) {
    // Fixed R consumption keeps determinism invariant across cache hits.
    const radialFreq = 1 + Math.floor(R() * 3);
    const diagFreq = 1 + Math.floor(R() * 3);
    const dir = R() < 0.5 ? 1 : -1;
    const showGuide = R() < 0.72;
    const data = buildSpiral(seed, detail);
    const { isSacks, limit, primes, twins, eulerC, eulerCurve, nodes, scale } = data;

    // Layer 0: Subtle Euler quadratic arm on Sacks spiral, or diagonal axes on Ulam.
    if (showGuide) {
      if (isSacks && eulerCurve.length >= 2) {
        out.push({
          g: 0,
          r: false,
          open: true,
          opacity: 0.22,
          weight: 0.7,
          dash: '1.8 2.4',
          p: eulerCurve,
        });
      } else if (!isSacks) {
        const d = 5.4;
        out.push({
          g: 0,
          r: false,
          open: true,
          opacity: 0.14,
          weight: 0.65,
          dash: '2 3',
          p: [
            [-d, -d],
            [d, d],
          ],
        });
        out.push({
          g: 0,
          r: false,
          open: true,
          opacity: 0.14,
          weight: 0.65,
          dash: '2 3',
          p: [
            [-d, d],
            [d, -d],
          ],
        });
      }
    }

    // Base dot scale proportional to spiral spacing so dots never crowd.
    const basePrime = Math.max(0.068, Math.min(0.145, scale * (isSacks ? 0.36 : 0.34)));
    const baseComp = basePrime * 0.28;

    // Layer 1: Faint composite dots (subtle static fabric).
    for (let i = 0; i < nodes.length; i++) {
      const p = nodes[i];
      if (p.prime) continue;
      out.push({
        g: 1,
        dot: true,
        solid: true,
        rad: baseComp,
        opacity: 0.17,
        p: [[p.x, p.y]],
      });
    }

    // Layer 2: Primes pulsed smoothly by radial & quadratic-diagonal phase waves.
    for (let i = 0; i < nodes.length; i++) {
      const p = nodes[i];
      if (!p.prime) continue;
      const wRadial = Math.cos(p.rNorm * radialFreq * TAU - dir * time);
      const wDiag = Math.cos(p.diagPhase * diagFreq * TAU + dir * time);
      const wave = 0.5 + 0.5 * (0.58 * wRadial + 0.42 * wDiag);
      const rad = basePrime * (0.68 + 0.62 * wave);
      const opacity = 0.36 + 0.6 * wave;

      out.push({
        g: 2,
        dot: true,
        solid: true,
        rad,
        opacity,
        p: [[p.x, p.y]],
      });

      // Subtle halo ring on Euler quadratic primes or cresting twin primes.
      if (p.onEuler || (p.isTwin && i % 5 === 0)) {
        out.push({
          g: 2,
          dot: true,
          solid: false,
          rad: rad * 1.95,
          opacity: 0.12 + 0.28 * wave,
          weight: 0.6,
          p: [[p.x, p.y]],
        });
      }
    }

    return { isSacks, limit, primes, twins, eulerC, radialFreq, diagFreq };
  },
};
