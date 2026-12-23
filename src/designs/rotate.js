// One flat geometric shape standing a little out of the floor or a wall,
// turning within its own plane: smoothly, or a quarter at a time. Higher
// detail lines up more of the same shape, each a little behind the last.
import { OUTLINES, PLANES, TAU, TURNING, drawShapes, pick, place, steps } from '../core/extrude.js';
import { pct } from '../core/text.js';

export default {
  id: 'rotate',
  kind: 'shape',
  resorts: true,
  swapFrames: 48,

  describe: ({ name, count, plane, depth, stepped, dir }) =>
    `${count === 1 ? `A ${name}` : `${count} ${name}s in a row`} on ${plane}, standing out ${pct(depth)}% of ${
      count === 1 ? 'its' : 'their'
    } width and turning ${dir} within it, ${stepped ? 'a quarter at a time' : 'smoothly, once round'}.`,

  name: ({ name, count }) => `Turning ${name}${count > 1 ? 's' : ''}`,

  draw(out, R, detail, time = 0) {
    const kind = pick(R, TURNING);
    const plane = pick(R, Object.keys(PLANES));
    const count = detail <= 5 ? 1 : detail - 4;
    const depth = 0.12 + R() * 0.5;
    const stepped = R() < 0.5;
    const dir = R() < 0.5 ? 1 : -1;
    const hold = 0.3 + R() * 0.3;
    const start = R() * (Math.PI / 2);
    const lag = 0.04 + R() * 0.08;
    // A row runs along its plane, so the shapes stay side by side.
    const along = plane === 'right' ? [0, 1.6] : [1.6, 0];
    const shapes = Array.from({ length: count }, (_, i) => {
      const turn = start + dir * (stepped ? steps(time, 4, hold, i * lag) * (Math.PI / 2) : time - i * lag * TAU);
      return place(kind, { plane, turn, depth, x: i * along[0], y: i * along[1] });
    });
    drawShapes(out, shapes);
    return { name: OUTLINES[kind].name, count, plane: PLANES[plane].name, depth, stepped, dir: dir > 0 ? 'anticlockwise' : 'clockwise' };
  },
};
