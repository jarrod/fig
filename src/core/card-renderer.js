// Draws gallery cards to canvas. It runs inside a Web Worker on an
// OffscreenCanvas each card hands over (see card-pool.js), or on the main
// thread with an ordinary canvas where OffscreenCanvas isn't available.
//
// Every face is drawn from the same path data as the downloadable SVG
// (Path2D takes SVG path strings), filled and stroked the same way, so the
// canvas shows exactly what the exported file contains.
import { DESIGN, DESIGNS } from '../designs/index.js';
import { HEIGHT, TAU, WIDTH, build, dotData, fitDesign, loopMs, pathData } from './render.js';

// The card's colours and line widths, in the drawing's own 320 × 270 units.
const LINE = '#55595d';
const LINE_RGB = [0x55, 0x59, 0x5d];
const ACTIVE_RGB = [0xd3, 0x17, 0xb1]; // #d317b1 brand magenta
const TINT_MS = 380;
const BACKGROUND = '#0e1011';
const FACE_WIDTH = 0.7;
const OPEN_WIDTH = 0.5;

const easeOutCubic = (u) => 1 - (1 - u) ** 3;
function blendLine(t) {
  if (t <= 0) return LINE;
  const r = Math.round(LINE_RGB[0] + (ACTIVE_RGB[0] - LINE_RGB[0]) * t);
  const g = Math.round(LINE_RGB[1] + (ACTIVE_RGB[1] - LINE_RGB[1]) * t);
  const b = Math.round(LINE_RGB[2] + (ACTIVE_RGB[2] - LINE_RGB[2]) * t);
  return `rgb(${r},${g},${b})`;
}

export function createRenderer(post) {
  const cards = new Map();

  // `style` (optional) restyles a drawing for places other than a card, such
  // as the home page's hero: `line` and `lineEnd` colour the lines (a
  // top-to-bottom gradient when both are given), `width` scales the line
  // widths, and `clear` makes closed faces cut a transparent hole instead of
  // filling with the card's background, so whatever is behind the canvas
  // shows through while hidden lines stay hidden.
  function draw(card, faces) {
    const { ctx, canvas, box } = card;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!box || !faces.length) return;
    // Scaled evenly and centred, so a canvas of any shape keeps the drawing's proportions.
    const k = Math.min(canvas.width / WIDTH, canvas.height / HEIGHT);
    ctx.setTransform(k, 0, 0, k, (canvas.width - WIDTH * k) / 2, (canvas.height - HEIGHT * k) / 2);
    const style = card.style ?? {};
    let line = style.line ?? blendLine(card.tint ?? 0);
    if (style.line && style.lineEnd) {
      line = ctx.createLinearGradient(0, 0, 0, HEIGHT);
      line.addColorStop(0, style.line);
      line.addColorStop(1, style.lineEnd);
    }
    const scale = style.width ?? 1;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = line;
    ctx.fillStyle = BACKGROUND;
    // Faces are painted in order: a closed face is filled to hide what is
    // behind it, then outlined. Dots use circles; optional opacity, weight and
    // dash modulate hierarchy (faint orbit guides, fading trails, bright bodies).
    const dashCache = new Map();
    const parseDash = (dash) => {
      if (!dashCache.has(dash)) dashCache.set(dash, dash.trim().split(/[\s,]+/).map(Number).filter((n) => Number.isFinite(n) && n >= 0));
      return dashCache.get(dash);
    };
    for (const f of faces) {
      const alpha = f.opacity !== undefined ? Math.max(0, Math.min(1, f.opacity)) : 1;
      const weight = f.weight ?? 1;
      if (f.dash) ctx.setLineDash(parseDash(f.dash));
      if (f.dot) {
        const c = dotData(f, box);
        ctx.beginPath();
        ctx.arc(c.cx, c.cy, c.r, 0, TAU);
        if (f.solid) {
          ctx.globalAlpha = alpha;
          ctx.fillStyle = line;
          ctx.fill();
          ctx.fillStyle = BACKGROUND;
          ctx.globalAlpha = 1;
        } else {
          if (style.clear) ctx.globalCompositeOperation = 'destination-out';
          ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = alpha;
          ctx.lineWidth = FACE_WIDTH * scale * weight;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        if (f.dash) ctx.setLineDash([]);
        continue;
      }
      const path = new Path2D(pathData(f, box));
      if (f.open) {
        ctx.globalAlpha = alpha;
        ctx.lineWidth = OPEN_WIDTH * scale * weight;
        ctx.stroke(path);
        ctx.globalAlpha = 1;
      } else {
        if (style.clear) ctx.globalCompositeOperation = 'destination-out';
        ctx.fill(path);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = alpha;
        ctx.lineWidth = FACE_WIDTH * scale * weight;
        ctx.stroke(path);
        ctx.globalAlpha = 1;
      }
      if (f.dash) ctx.setLineDash([]);
    }
  }

  // Each card keeps its own place in its loop: it starts from the still
  // drawing, pauses where it is, and carries on from there next time.
  const timeOf = (card, now) => {
    const ms = card.playing ? now - card.start : card.paused;
    return ((ms % card.loop) / card.loop) * TAU;
  };

  const handlers = {
    add({ id, canvas }) {
      cards.set(id, {
        canvas,
        ctx: canvas.getContext('2d'),
        box: null,
        faces: [],
        playing: false,
        paused: 0,
        start: 0,
        tint: 0,
        tintFrom: 0,
        tintTarget: 0,
        tintStart: 0,
      });
    },

    size({ id, width, height }) {
      const card = cards.get(id);
      if (!card || (card.canvas.width === width && card.canvas.height === height)) return;
      card.canvas.width = width;
      card.canvas.height = height;
      draw(card, card.faces);
    },

    // Build the still drawing, its text and its fit. The heavy part.
    init({ id, gen, form, seed, detail, speed, animate, style, now }) {
      const card = cards.get(id);
      if (!card) return;
      const design = DESIGN[form] ?? DESIGNS[0];
      const frame = { width: WIDTH, height: HEIGHT, radius: 0, borderWidth: 0, fill: Boolean(design.framed) };
      const { faces, facts } = build(design, seed, detail, 0, frame);
      Object.assign(card, {
        design,
        seed,
        detail,
        frame,
        animate,
        style,
        loop: loopMs(design, speed),
        box: faces.length ? fitDesign(design, seed, detail, animate, frame) : null,
        // A new drawing starts its loop from the beginning.
        paused: 0,
        start: now,
      });
      card.faces = faces;
      draw(card, card.faces);
      post({ type: 'ready', id, gen, name: design.name(facts) });
    },

    play({ id, now }) {
      const card = cards.get(id);
      if (!card || card.playing) return;
      card.playing = true;
      card.start = now - card.paused;
      card.tintFrom = card.tint;
      card.tintTarget = 1;
      card.tintStart = now;
    },

    pause({ id, now }) {
      const card = cards.get(id);
      if (!card?.playing) return;
      card.playing = false;
      card.paused = now - card.start;
      card.tintFrom = card.tint;
      card.tintTarget = 0;
      card.tintStart = now;
    },

    // One tick of the shared clock: redraw playing cards and any card still
    // easing its line colour back to grey after leaving hover.
    frame({ now, ids }) {
      for (const id of ids) {
        const card = cards.get(id);
        if (!card?.box) continue;
        const prevTint = card.tint;
        if (card.tint !== card.tintTarget) {
          const u = Math.min(1, Math.max(0, (now - card.tintStart) / TINT_MS));
          const k = easeOutCubic(u);
          card.tint = card.tintFrom + (card.tintTarget - card.tintFrom) * k;
          if (u >= 1) card.tint = card.tintTarget;
        }
        if (card.playing && card.animate) {
          card.faces = build(card.design, card.seed, card.detail, timeOf(card, now), card.frame).faces;
          draw(card, card.faces);
        } else if (card.tint !== prevTint) {
          draw(card, card.faces);
        }
      }
      post({ type: 'done' });
    },

    remove({ id }) {
      cards.delete(id);
    },
  };

  return { handle: (msg) => handlers[msg.type]?.(msg) };
}
