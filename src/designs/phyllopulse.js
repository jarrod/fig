// Phyllotaxis particle wave: golden-angle Fibonacci seeds rendered as breathing
// particles (solid dots and hollow rings) swept by travelling radial and spiral
// interference waves. Radius and opacity rise and fall smoothly across the head
// while optional Fibonacci parastichy threads connect the spiral arms.
const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const FIB = [8, 13, 21, 34];

export default {
  id: 'phyllopulse',
  kind: 'particle',
  loopSeconds: 10,

  name: ({ spiralMode }) => (spiralMode ? 'Spiral phyllo wave' : 'Phyllotaxis pulse'),

  describe({ count, waveFreq, arms, angleDeg, threads, hollow }) {
    const mode = arms ? `and ${arms}-fold spiral phase` : 'in concentric ripples';
    const web = threads ? `, threaded along ${threads} Fibonacci parastichy spirals` : '';
    const style = hollow ? 'alternating solid and ringed particles' : 'size-modulated dots';
    return `${count} ${style} spaced ${angleDeg.toFixed(2)}° apart, pulsing with a radial wave of frequency ${waveFreq} ${mode}${web}.`;
  },

  draw(out, R, detail, time = 0) {
    const count = 90 + detail * 28;
    const waveFreq = 2 + Math.floor(R() * 4);
    const spiralArms = R() < 0.65 ? 1 + Math.floor(R() * 5) : 0;
    const angleOffset = (R() - 0.5) * 0.008;
    const alpha = GOLDEN + angleOffset;
    const turnDir = R() < 0.5 ? 1 : -1;
    const spin = R() < 0.4;
    const hollow = R() < 0.45;
    const showThreads = R() < 0.4;
    const fibStep = FIB[Math.min(FIB.length - 1, Math.floor(R() * 3))];
    const maxR = Math.sqrt(count);
    const tilt = R() < 0.35 ? 0.45 + R() * 0.35 : 0;
    const ct = Math.cos(tilt);

    const waveCycles = 2;
    const phaseOf = (n) => {
      const u = Math.sqrt(n) / maxR;
      const a = n * alpha;
      return u * waveFreq * TAU + spiralArms * a - turnDir * waveCycles * time;
    };

    const posAt = (n) => {
      const ph = phaseOf(n);
      const r = Math.sqrt(n) * (1 + 0.08 * Math.cos(ph));
      const a = n * alpha + (spin ? turnDir * time : 0.09 * Math.sin(ph));
      return [r * Math.cos(a), r * Math.sin(a) * ct];
    };

    // Optional faint Fibonacci spiral threads behind the particles.
    if (showThreads) {
      for (let s = 1; s <= fibStep; s++) {
        const line = [];
        for (let n = s; n <= count; n += fibStep) line.push(posAt(n));
        if (line.length > 1) {
          out.push({ g: 0, r: false, open: true, opacity: 0.16, weight: 0.6, p: line });
        }
      }
    }

    // Breathing golden-angle particles.
    for (let n = 1; n <= count; n++) {
      const u = Math.sqrt(n) / maxR;
      const phase = phaseOf(n);
      const wave = 0.5 + 0.5 * Math.sin(phase);
      const q = posAt(n);
      const rad = 0.11 + 0.34 * wave * (0.55 + 0.45 * u);
      const op = 0.18 + 0.82 * wave;
      const solid = hollow ? n % 3 !== 0 : true;
      out.push({
        g: 1,
        dot: true,
        solid,
        rad,
        opacity: op,
        weight: solid ? undefined : 0.75,
        p: [q],
      });
    }

    return {
      count,
      waveFreq,
      arms: spiralArms,
      spiralMode: spiralArms > 0,
      angleDeg: (alpha * 180) / Math.PI,
      threads: showThreads ? fibStep : 0,
      hollow,
    };
  },
};
