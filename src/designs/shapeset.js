// A loose set of flat geometric shapes, spaced out like a print, each on the
// floor or a wall. Some turn within their plane, a quarter at a time; the
// rest grow straight out of it and sink back.
import { OUTLINES, PLANES, SHAPES, TURNING, drawShapes, growth, pick, place, steps } from '../core/extrude.js';
import { plural } from '../core/text.js';

export default {
  id: 'shapeset',
  kind: 'shape',
  resorts: true,
  swapFrames: 48,

  describe: ({ count, cols, rows, turning, growing, walls, largest }) =>
    `${plural(count, 'shape')} spaced over a ${cols}×${rows} grid, ${walls ? `${walls} on the walls` : 'all on the floor'}: ${turning} turning, ${growing} growing. The deepest is a ${largest}.`,

  name: () => 'Shape set',

  draw(out, R, detail, time = 0) {
    const count = 2 + Math.floor(detail / 2);
    const cols = Math.ceil(Math.sqrt(count));
    const rows = Math.ceil(count / cols);
    const hold = 0.3 + R() * 0.3;
    const pitch = 2.1;
    let turning = 0;
    let walls = 0;
    let deepest = { depth: 0, name: '' };
    const shapes = [];
    for (let i = 0; i < count; i++) {
      const turns = R() < 0.5;
      const kind = pick(R, turns ? TURNING : SHAPES);
      const plane = pick(R, Object.keys(PLANES));
      const depth = turns ? 0.15 + R() * 0.4 : 0.3 + R() * 0.9;
      const phase = R();
      const start = Math.floor(R() * 4) * (Math.PI / 2);
      if (turns) turning++;
      if (plane !== 'floor') walls++;
      if (depth > deepest.depth) deepest = { depth, name: OUTLINES[kind].name };
      shapes.push(
        place(kind, {
          plane,
          x: (i % cols) * pitch,
          y: Math.floor(i / cols) * pitch,
          turn: start + (turns ? steps(time, 4, hold, phase) * (Math.PI / 2) : 0),
          depth: turns ? depth : depth * growth(time, phase * Math.PI * 2),
        }),
      );
    }
    drawShapes(out, shapes);
    return { count, cols, rows, turning, growing: count - turning, walls, largest: deepest.name };
  },
};
