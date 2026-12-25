// Turns a design's faces into SVG: for the live cards, and as standalone files
// for export. No design-specific code lives here.
import { rng } from './geometry.js';
import { DEFAULT_FRAME, HEIGHT, WIDTH, makeFrame, normalizeFrame } from './frame.js';

export { DEFAULT_FRAME, HEIGHT, WIDTH };
// A loop lasts the design's own loopSeconds (10 by default) divided by speed.
export const loopMs = (design, speed = 1) => ((design.loopSeconds ?? 10) * 1000) / (speed || 1);
export const TAU = Math.PI * 2;
const PAD = 24;
const CORNER = 2.2;
// Frames sampled to fit a looping drawing. 16 keeps every frame within about
// 5 px of the padding (measured over 96 frames of every design), well
// inside the margin, at a third of the cost of 48.
const FIT_SAMPLES = 16;
const SVG_NS = 'http://www.w3.org/2000/svg';

// Every design uses the universal rectangular frame config; field designs
// (design.framed) also receive the ground-sampling frame object in draw().
export const frameConfig = (frameInput) => normalizeFrame(frameInput);
export const frameFor = (design, frameInput) => (design.framed ? makeFrame(frameInput) : null);

export function build(design, seed, detail, time = 0, frameInput) {
  const faces = [];
  const frame = frameFor(design, frameInput);
  // The seed is passed too, for designs that cache a slow simulation per seed.
  const facts = design.draw(faces, rng(seed), detail, time, seed, frame);
  return { faces, facts, frame };
}

// The card text always describes the still drawing (time 0).
export function describeDesign(design, facts, faceCount) {
  return faceCount ? design.describe(facts) : 'This seed and detail produced no shapes.';
}

// Compact numeric formatting: trims trailing ".0" and "-0" to keep SVGs leaner.
const fmt1 = (v) => {
  const s = v.toFixed(1);
  if (s === '-0.0' || s === '0.0') return '0';
  return s.endsWith('.0') ? s.slice(0, -2) : s;
};
const fmt2 = (v) => {
  const s = v.toFixed(2);
  if (s === '-0.00' || s === '0.00') return '0';
  return s.replace(/\.?0+$/, '');
};

export function facePath(points, rounded, open) {
  if (!rounded) return `M${points.map((q) => `${fmt1(q[0])} ${fmt1(q[1])}`).join('L')}${open ? '' : 'Z'}`;
  let d = '';
  points.forEach((c, i) => {
    const cut = (u) => {
      const dx = u[0] - c[0];
      const dy = u[1] - c[1];
      const len = Math.hypot(dx, dy) || 1;
      const m = Math.min(CORNER, len / 2.4) / len;
      return [c[0] + dx * m, c[1] + dy * m];
    };
    const a = cut(points[(i + points.length - 1) % points.length]);
    const b = cut(points[(i + 1) % points.length]);
    d += `${i ? 'L' : 'M'}${fmt1(a[0])} ${fmt1(a[1])}Q${fmt1(c[0])} ${fmt1(c[1])} ${fmt1(b[0])} ${fmt1(b[1])}`;
  });
  return `${d}Z`;
}

// Scale and offset that fit every given frame inside the target viewport.
// When `fill` is true, scales the pattern up (`Math.max`) to fill 100% of the
// frame edge-to-edge with zero padding; otherwise fits cleanly inside with pad.
export function fit(frames, frameOrConfig) {
  const cfg = normalizeFrame(frameOrConfig);
  const W = cfg.width;
  const H = cfg.height;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  if (frameOrConfig?.bounds) [minX, minY, maxX, maxY] = frameOrConfig.bounds;
  else for (const faces of frames) {
    for (const f of faces) {
      const pad = f.dot ? f.rad || 0 : 0;
      for (const [x, y] of f.p) {
        minX = Math.min(minX, x - pad);
        maxX = Math.max(maxX, x + pad);
        minY = Math.min(minY, y - pad);
        maxY = Math.max(maxY, y + pad);
      }
    }
  }
  if (minX === Infinity) return null;
  const inset = cfg.showBorder && cfg.borderWidth > 0 ? cfg.borderWidth : 0;
  const pad = cfg.fill ? 0 : Math.min(PAD, Math.min(W, H) * 0.1) + inset;
  const availW = Math.max(1, W - pad * 2);
  const availH = Math.max(1, H - pad * 2);
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;
  const baseK = cfg.fill ? Math.max(availW / spanX, availH / spanY) : Math.min(availW / spanX, availH / spanY);
  const k = baseK * cfg.zoom;
  return { k, ox: (W - spanX * k) / 2 - minX * k, oy: (H - spanY * k) / 2 - minY * k, width: W, height: H };
}

// The fit for a still drawing, or for every point in the loop when animated.
export function fitDesign(design, seed, detail, loop, frameInput) {
  const frame = frameFor(design, frameInput);
  if (frame?.bounds) return fit([], frame);
  const frames = loop
    ? Array.from({ length: FIT_SAMPLES }, (_, i) => build(design, seed, detail, (i / FIT_SAMPLES) * TAU, frameInput).faces)
    : [build(design, seed, detail, 0, frameInput).faces];
  return fit(frames, frameInput);
}

// A face can have holes (a ring, say): more outlines, wound the other way
// to the face, so the default nonzero fill leaves them open.
export const pathData = (f, { k, ox, oy }) => {
  const fitted = (points) => points.map((q) => [q[0] * k + ox, q[1] * k + oy]);
  const d = facePath(fitted(f.p), f.r, f.open);
  return f.holes ? d + f.holes.map((h) => facePath(fitted(h), f.r, false)).join('') : d;
};

// Fitted circle geometry for dot/particle faces.
export const dotData = (f, { k, ox, oy }) => ({
  cx: f.p[0][0] * k + ox,
  cy: f.p[0][1] * k + oy,
  r: Math.max(0.15, (f.rad ?? 0) * k),
});

// Paths for the live cards, styled by the card's stylesheet. Open lines have
// no fill, so they hide nothing behind them.
export function drawPaths(faces, box, stagger, staggerMs = 450) {
  const lastGroup = Math.max(1, faces.at(-1)?.g ?? 1);
  return faces
    .map((f) => {
      const style = stagger ? ` style="animation-delay:${Math.round((f.g / lastGroup) * staggerMs)}ms"` : '';
      if (f.dot) {
        const c = dotData(f, box);
        return `<circle${f.solid ? ' class="dot"' : ''}${style} cx="${fmt2(c.cx)}" cy="${fmt2(c.cy)}" r="${fmt2(c.r)}"/>`;
      }
      return `<path${f.open ? ' class="line"' : ''}${style} d="${pathData(f, box)}"/>`;
    })
    .join('');
}

// Stroke width for a face in SVG units.
const widthFor = (f, base) => {
  const w = (Number(base) || DEFAULT_STYLE.width) * (f.open ? 0.72 : 1) * (f.weight ?? 1);
  return fmt2(w);
};

// Per-face opacity attribute name: closed faces and hollow dots keep an opaque
// background fill so hidden lines stay occluded, fading only their stroke.
const opacityAttr = (f) => (f.open || (f.dot && f.solid) ? 'opacity' : 'stroke-opacity');

// For animation frames: reuse existing path/circle elements and only change
// attributes that moved, instead of parsing a whole new drawing each frame.
export function updatePaths(svg, faces, box, style) {
  const nodes = Array.from(svg.querySelectorAll(':scope > path, :scope > circle'));
  const baseWidth = style ? Number(style.width) || DEFAULT_STYLE.width : null;
  let i = 0;
  for (; i < faces.length; i++) {
    const f = faces[i];
    const tag = f.dot ? 'circle' : 'path';
    let el = nodes[i];
    if (!el || el.tagName.toLowerCase() !== tag) {
      const fresh = document.createElementNS(SVG_NS, tag);
      if (el) el.replaceWith(fresh);
      else svg.appendChild(fresh);
      el = fresh;
    }
    if (f.dot) {
      const c = dotData(f, box);
      const cx = fmt2(c.cx);
      const cy = fmt2(c.cy);
      const r = fmt2(c.r);
      if (el.getAttribute('cx') !== cx) el.setAttribute('cx', cx);
      if (el.getAttribute('cy') !== cy) el.setAttribute('cy', cy);
      if (el.getAttribute('r') !== r) el.setAttribute('r', r);
      if (style) {
        if (f.solid) {
          if (el.getAttribute('fill') !== style.line) el.setAttribute('fill', style.line);
          if (el.getAttribute('stroke') !== 'none') el.setAttribute('stroke', 'none');
        } else {
          if (el.hasAttribute('fill')) el.removeAttribute('fill');
          if (el.hasAttribute('stroke')) el.removeAttribute('stroke');
        }
      }
      if (el.classList.contains('dot') !== Boolean(f.solid)) el.classList.toggle('dot');
    } else {
      const d = pathData(f, box);
      if (el.getAttribute('d') !== d) el.setAttribute('d', d);
      if (el.classList.contains('line') !== Boolean(f.open)) el.classList.toggle('line');
    }
    if (style) {
      const wantWidth = (!f.dot || !f.solid) && (f.open || f.weight !== undefined) ? widthFor(f, baseWidth) : null;
      if (wantWidth !== null) {
        if (el.getAttribute('stroke-width') !== wantWidth) el.setAttribute('stroke-width', wantWidth);
      } else if (el.hasAttribute('stroke-width')) el.removeAttribute('stroke-width');
    }
    const wantDash = f.dash || null;
    if (wantDash) {
      if (el.getAttribute('stroke-dasharray') !== wantDash) el.setAttribute('stroke-dasharray', wantDash);
    } else if (el.hasAttribute('stroke-dasharray')) el.removeAttribute('stroke-dasharray');

    const wantOp = f.opacity !== undefined && f.opacity < 0.999 ? fmt2(Math.max(0, f.opacity)) : null;
    const opKey = opacityAttr(f);
    const otherKey = opKey === 'opacity' ? 'stroke-opacity' : 'opacity';
    if (el.hasAttribute(otherKey)) el.removeAttribute(otherKey);
    if (wantOp !== null) {
      if (el.getAttribute(opKey) !== wantOp) el.setAttribute(opKey, wantOp);
    } else if (el.hasAttribute(opKey)) el.removeAttribute(opKey);
  }
  for (; i < nodes.length; i++) nodes[i].remove();
}

// ---- Export ---------------------------------------------------------------

export const DEFAULT_STYLE = { line: '#d317b1', background: '#0e1011', transparent: false, width: 0.7 };

// Faces are always filled with the background colour, even when the file's
// background is transparent, because the fill is what hides the lines behind.
// A rounded/clipped frame wraps the drawing group in a <clipPath> and draws
// the optional border on top so lines never bleed over the frame stroke.
function svgFrame(style, label, frameInput) {
  const cfg = normalizeFrame(frameInput);
  const W = cfg.width;
  const H = cfg.height;
  const rx = Math.min(cfg.radius, Math.floor(Math.min(W, H) / 2));
  const width = Number(style.width) || DEFAULT_STYLE.width;
  const needsClip = rx > 0 || cfg.fill || cfg.zoom > 1;
  const rxAttr = rx > 0 ? ` rx="${rx}"` : '';
  const open = [
    `<svg xmlns="${SVG_NS}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${label}">`,
    needsClip ? `<defs><clipPath id="fig-frame"><rect width="${W}" height="${H}"${rxAttr}/></clipPath></defs>` : '',
    style.transparent ? '' : `<rect width="${W}" height="${H}"${rxAttr} fill="${style.background}"/>`,
    `<g${needsClip ? ' clip-path="url(#fig-frame)"' : ''} fill="${style.background}" stroke="${style.line}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round">`,
  ].join('');
  let borderEl = '';
  if (cfg.showBorder && cfg.borderWidth > 0 && cfg.border) {
    const bw = cfg.borderWidth;
    const brx = Math.max(0, rx - bw / 2);
    borderEl = `\n<rect x="${fmt2(bw / 2)}" y="${fmt2(bw / 2)}" width="${fmt2(W - bw)}" height="${fmt2(H - bw)}"${brx > 0 ? ` rx="${fmt2(brx)}"` : ''} fill="none" stroke="${cfg.border}" stroke-width="${fmt2(bw)}"/>`;
  }
  return { open, close: `</g>${borderEl}</svg>\n` };
}

function faceAttrs(f, style) {
  let attrs = '';
  if (f.dot) {
    if (f.solid) attrs += ` fill="${style.line}" stroke="none"`;
    else if (f.weight !== undefined) attrs += ` stroke-width="${widthFor(f, style.width)}"`;
  } else {
    if (f.open) attrs += ' fill="none"';
    if (f.open || f.weight !== undefined) attrs += ` stroke-width="${widthFor(f, style.width)}"`;
  }
  if (f.dash) attrs += ` stroke-dasharray="${f.dash}"`;
  if (f.opacity !== undefined && f.opacity < 0.999) {
    attrs += ` ${opacityAttr(f)}="${fmt2(Math.max(0, f.opacity))}"`;
  }
  return attrs;
}

function renderFaceEl(f, box, style, inner = '') {
  if (f.dot) {
    const c = dotData(f, box);
    return inner
      ? `<circle${faceAttrs(f, style)} cx="${fmt2(c.cx)}" cy="${fmt2(c.cy)}" r="${fmt2(c.r)}">${inner}</circle>`
      : `<circle${faceAttrs(f, style)} cx="${fmt2(c.cx)}" cy="${fmt2(c.cy)}" r="${fmt2(c.r)}"/>`;
  }
  const d = pathData(f, box);
  return inner ? `<path${faceAttrs(f, style)} d="${d}">${inner}</path>` : `<path${faceAttrs(f, style)} d="${d}"/>`;
}

export function exportSvg(design, seed, detail, style = DEFAULT_STYLE, frameInput) {
  const { faces, facts, frame } = build(design, seed, detail, 0, frameInput);
  const box = fit([faces], frame ?? frameInput);
  const label = `${design.name(facts)}, seed ${seed}`;
  const { open, close } = svgFrame(style, label, frameInput);
  const els = box ? faces.map((f) => renderFaceEl(f, box, style)).join('\n') : '';
  return `${open}\n${els}\n${close}`;
}

// An animated SVG that loops on its own with SMIL, no script needed. When every
// frame has the same faces with the same shape of path (or dot circles), each
// element animates smoothly between frames. Otherwise (cubes appearing and
// disappearing, say) whole frames are swapped in turn.
export function exportAnimatedSvg(design, seed, detail, style = DEFAULT_STYLE, { frames = 30, swapFrames = 24, speed = 1, frame: frameInput } = {}) {
  const { facts } = build(design, seed, detail, 0, frameInput);
  const box = fitDesign(design, seed, detail, true, frameInput);
  const label = `${design.name(facts)}, seed ${seed}, animated`;
  const dur = `${+(loopMs(design, speed) / 1000).toFixed(2)}s`;
  const { open, close } = svgFrame(style, label, frameInput);
  const shapeOf = (d) => d.replace(/-?[\d.]+/g, '#');
  const sample = (count) =>
    Array.from({ length: count }, (_, i) =>
      build(design, seed, detail, (i / count) * TAU, frameInput).faces.map((f) =>
        f.dot ? { f, dot: dotData(f, box) } : { f, d: pathData(f, box) },
      ),
    );

  // A design with simple, even motion can ask for fewer keyframes
  // (design.exportFrames), which keeps a file with many moving faces small.
  const morphFrames = sample(design.exportFrames ?? frames);
  const first = morphFrames[0];
  // A design that re-sorts its faces by depth each frame (design.resorts)
  // can't morph: a face that changes place in the order would fly across.
  const canMorph =
    box &&
    !design.resorts &&
    morphFrames.every(
      (frame) =>
        frame.length === first.length &&
        frame.every((p, i) => {
          const q = first[i];
          if (Boolean(p.f.dot) !== Boolean(q.f.dot)) return false;
          if (p.f.dot) return Boolean(p.f.solid) === Boolean(q.f.solid);
          return Boolean(p.f.open) === Boolean(q.f.open) && shapeOf(p.d) === shapeOf(q.d);
        }),
    );

  if (canMorph) {
    const animateAttr = (attr, vals, initial) => {
      if (vals.every((v) => v === initial)) return '';
      return `<animate attributeName="${attr}" dur="${dur}" repeatCount="indefinite" values="${[...vals, initial].join(';')}"/>`;
    };
    const els = first.map((p, i) => {
      let inner = '';
      if (p.f.dot) {
        const cxs = morphFrames.map((frame) => fmt2(frame[i].dot.cx));
        const cys = morphFrames.map((frame) => fmt2(frame[i].dot.cy));
        const rs = morphFrames.map((frame) => fmt2(frame[i].dot.r));
        inner += animateAttr('cx', cxs, cxs[0]);
        inner += animateAttr('cy', cys, cys[0]);
        inner += animateAttr('r', rs, rs[0]);
      } else {
        const ds = morphFrames.map((frame) => frame[i].d);
        inner += animateAttr('d', ds, p.d);
      }
      const opKey = opacityAttr(p.f);
      const ops = morphFrames.map((frame) => fmt2(Math.max(0, Math.min(1, frame[i].f.opacity ?? 1))));
      if (!ops.every((v) => v === ops[0])) {
        inner += `<animate attributeName="${opKey}" dur="${dur}" repeatCount="indefinite" values="${[...ops, ops[0]].join(';')}"/>`;
      }
      return renderFaceEl(p.f, box, style, inner);
    });
    return { svg: `${open}\n${els.join('\n')}\n${close}`, mode: 'morph' };
  }

  // A design whose faces re-sort can ask for more frames (design.swapFrames),
  // so its motion steps less.
  swapFrames = design.swapFrames ?? swapFrames;
  const swaps = box ? sample(swapFrames) : [];
  const groups = swaps.map((frame, i) => {
    const start = (i / swapFrames).toFixed(4);
    const end = ((i + 1) / swapFrames).toFixed(4);
    const show =
      i === 0
        ? `values="visible;hidden" keyTimes="0;${end}"`
        : i === swapFrames - 1
          ? `values="hidden;visible" keyTimes="0;${start}"`
          : `values="hidden;visible;hidden" keyTimes="0;${start};${end}"`;
    const els = frame.map((p) => renderFaceEl(p.f, box, style)).join('');
    return `<g visibility="${i === 0 ? 'visible' : 'hidden'}"><animate attributeName="visibility" calcMode="discrete" dur="${dur}" repeatCount="indefinite" ${show}/>${els}</g>`;
  });
  return { svg: `${open}\n${groups.join('\n')}\n${close}`, mode: 'frames' };
}

// The part of the export's frame a drawing covers, at time 0 or, with `loop`,
// at any point in its loop: [x, y, width, height], with room for the line width.
// Used to crop hero exports tightly to the drawing.
export function drawingBounds(design, seed, detail, loop = false, frameInput) {
  const cfg = normalizeFrame(frameInput);
  const box = fitDesign(design, seed, detail, loop, frameInput);
  if (!box) return [0, 0, cfg.width, cfg.height];
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < (loop ? 24 : 1); i++) {
    for (const f of build(design, seed, detail, (i / 24) * TAU, frameInput).faces) {
      const pad = f.dot ? (f.rad || 0) * box.k : 0;
      for (const [x, y] of f.p) {
        const X = x * box.k + box.ox;
        const Y = y * box.k + box.oy;
        [x0, y0, x1, y1] = [Math.min(x0, X - pad), Math.min(y0, Y - pad), Math.max(x1, X + pad), Math.max(y1, Y + pad)];
      }
    }
  }
  const m = 2;
  return [x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m].map((v) => +v.toFixed(1));
}
