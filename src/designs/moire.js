// Moiré interference: two or three regular geometric gratings (concentric
// rings, radial spokes, or parallel line grids) gently drifting and rotating
// over one another to produce emergent optical bands and caustic curves.
const TAU = Math.PI * 2;

export default {
  id: 'moire',
  kind: 'line',
  loopSeconds: 20,

  name: ({ pattern }) =>
    pattern === 'rings' ? 'Moiré rings' : pattern === 'radial' ? 'Moiré starburst' : 'Moiré grid',

  describe({ pattern, layers, count, shift, tiltDeg }) {
    const noun = pattern === 'rings' ? 'concentric circles' : pattern === 'radial' ? 'radial spokes' : 'parallel lines';
    const motion =
      pattern === 'rings'
        ? `offsetting ${shift.toFixed(2)} units round a loop`
        : `turning ${tiltDeg}° against each other`;
    return `${layers} overlapping sets of ${count} ${noun}, ${motion} to form shifting optical interference bands.`;
  },

  draw(out, R, detail, time = 0) {
    const pick = R();
    const pattern = pick < 0.48 ? 'rings' : pick < 0.78 ? 'radial' : 'grid';
    const layers = R() < 0.35 ? 3 : 2;
    const shift = 0.65 + R() * 1.1;
    const tiltDeg = 8 + Math.floor(R() * 20);
    const tiltRad = (tiltDeg * Math.PI) / 180;
    const baseAngle = R() * Math.PI;
    let count = 0;

    if (pattern === 'rings') {
      const rings = 10 + detail * 2;
      const segs = 56;
      const maxR = 5.4;
      count = rings;
      for (let l = 0; l < layers; l++) {
        const ph = (l * TAU) / layers;
        const cx = l === 0 && layers === 2 ? -shift * 0.45 * Math.cos(time) : shift * Math.cos(time + ph);
        const cy = l === 0 && layers === 2 ? -shift * 0.45 * Math.sin(time) : shift * Math.sin(time + ph);
        for (let i = 1; i <= rings; i++) {
          const r = (i / rings) * maxR;
          const p = [];
          for (let s = 0; s <= segs; s++) {
            const a = (s / segs) * TAU;
            p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
          }
          out.push({
            g: l,
            r: false,
            open: true,
            opacity: l === 0 ? 0.62 : 0.48,
            weight: 0.78,
            p,
          });
        }
      }
    } else if (pattern === 'radial') {
      const spokes = 24 + detail * 5;
      const rIn = 0.55 + R() * 0.65;
      const rOut = 5.6;
      count = spokes;
      for (let l = 0; l < layers; l++) {
        const dir = l % 2 === 0 ? 1 : -1;
        const ph = (l * TAU) / layers;
        const rot = dir * tiltRad * 0.5 * Math.sin(time);
        const cx = shift * 0.32 * Math.cos(time + ph);
        const cy = shift * 0.32 * Math.sin(time + ph);
        for (let i = 0; i < spokes; i++) {
          const a = baseAngle + rot + (i / spokes) * TAU;
          out.push({
            g: l,
            r: false,
            open: true,
            opacity: l === 0 ? 0.62 : 0.46,
            weight: 0.75,
            p: [
              [cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn],
              [cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut],
            ],
          });
        }
      }
    } else {
      const lines = 16 + detail * 3;
      const half = 5.2;
      count = lines;
      for (let l = 0; l < layers; l++) {
        const dir = l % 2 === 0 ? 1 : -1;
        const ang = baseAngle + l * (tiltRad * 0.65) + dir * tiltRad * 0.5 * Math.sin(time);
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const slide = 0.4 * Math.sin(time + l * 1.4);
        for (let i = 0; i < lines; i++) {
          const off = (-1 + (2 * i) / (lines - 1)) * half * 0.92 + slide;
          out.push({
            g: l,
            r: false,
            open: true,
            opacity: l === 0 ? 0.62 : 0.46,
            weight: 0.78,
            p: [
              [off * ca - half * sa, off * sa + half * ca],
              [off * ca + half * sa, off * sa - half * ca],
            ],
          });
        }
      }
    }

    return { pattern, layers, count, shift, tiltDeg };
  },
};
