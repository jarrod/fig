// One flat geometric shape on the floor or a wall, growing straight out of
// its plane into a solid and sinking back flat. Higher detail lines up more
// of the same shape, each growing a little after the last.
import { OUTLINES, PLANES, SHAPES, drawShapes, growth, pick, place } from '../core/extrude.js';
import { pct } from '../core/text.js';

export default {
  id: 'grow',
  kind: 'shape',
  resorts: true,
  swapFrames: 48,

  describe: ({ name, count, plane, most }) =>
    `${count === 1 ? `A ${name}` : `${count} ${name}s in a row`} on ${plane}, growing straight out of it to ${pct(most)}% of ${
      count === 1 ? 'its' : 'their'
    } width, then sinking back flat.`,

  name: ({ name, count }) => `Growing ${name}${count > 1 ? 's' : ''}`,

  draw(out, R, detail, time = 0) {
    const kind = pick(R, SHAPES);
    const plane = pick(R, Object.keys(PLANES));
    const count = detail <= 5 ? 1 : detail - 4;
    const most = 0.3 + R() * 1.2;
    const turn = Math.floor(R() * 8) * (Math.PI / 4);
    const lag = 0.3 + R() * 0.6;
    const along = plane === 'right' ? [0, 1.6] : [1.6, 0];
    const shapes = Array.from({ length: count }, (_, i) =>
      place(kind, { plane, turn, depth: most * growth(time, i * lag), x: i * along[0], y: i * along[1] }),
    );
    drawShapes(out, shapes);
    return { name: OUTLINES[kind].name, count, plane: PLANES[plane].name, most };
  },
};
