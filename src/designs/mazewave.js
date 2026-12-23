// Maze wavefront: seeded recursive-backtracker labyrinth with precomputed BFS
// distances from entrance to exit. Collinear walls are merged for crisp, lean
// lines; wavefront dots pulse smoothly along the expanding BFS frontier while
// the optimal shortest path shines back across the maze.
import { rng } from '../core/geometry.js';
import { plural } from '../core/text.js';

const TAU = Math.PI * 2;
const mazeCache = new Map();

const DIRS = [
  { dc: 0, dr: -1, bit: 1, opp: 4 }, // N
  { dc: 1, dr: 0, bit: 2, opp: 8 }, // E
  { dc: 0, dr: 1, bit: 4, opp: 1 }, // S
  { dc: -1, dr: 0, bit: 8, opp: 2 }, // W
];

function buildMaze(seed, detail) {
  const key = `${seed}:${detail}`;
  if (mazeCache.has(key)) return mazeCache.get(key);

  const R = rng(seed ^ 0x85ebca6b);
  const cols = 6 + Math.round(detail * 1.15) + Math.floor(R() * 2);
  const rows = Math.max(4, Math.round(cols * 0.72));
  const total = cols * rows;
  const idx = (c, r) => r * cols + c;

  // Bitmask of OPEN passages for each cell (1=N, 2=E, 4=S, 8=W).
  const open = new Uint8Array(total);
  const visited = new Uint8Array(total);

  // Iterative recursive-backtracker DFS starting from a seeded corner/edge cell.
  const startCorner = Math.floor(R() * 2);
  const startC = startCorner === 0 ? 0 : 0;
  const startR = startCorner === 0 ? 0 : Math.floor(rows / 2);
  const startIdx = idx(startC, startR);
  const stack = [startIdx];
  visited[startIdx] = 1;

  while (stack.length) {
    const cur = stack[stack.length - 1];
    const c = cur % cols;
    const r = Math.floor(cur / cols);
    const choices = [];
    for (const d of DIRS) {
      const nc = c + d.dc;
      const nr = r + d.dr;
      if (nc >= 0 && nc < cols && nr >= 0 && nr < rows && !visited[idx(nc, nr)]) {
        choices.push(d);
      }
    }
    if (!choices.length) {
      stack.pop();
      continue;
    }
    const pick = choices[Math.floor(R() * choices.length)];
    const nxt = idx(c + pick.dc, r + pick.dr);
    open[cur] |= pick.bit;
    open[nxt] |= pick.opp;
    visited[nxt] = 1;
    stack.push(nxt);
  }

  // Optional tiny braid openings on ~10% of seeds create alternate loops.
  const braidCount = R() < 0.25 ? Math.max(1, Math.floor(total * 0.04)) : 0;
  let braids = 0;
  for (let b = 0; b < braidCount; b++) {
    const c = Math.floor(R() * (cols - 1));
    const r = Math.floor(R() * (rows - 1));
    const a = idx(c, r);
    const e = idx(c + 1, r);
    if (!(open[a] & 2)) {
      open[a] |= 2;
      open[e] |= 8;
      braids++;
    }
  }

  // BFS from start cell to compute exact distances & parent pointers.
  const dist = new Int32Array(total).fill(-1);
  const parent = new Int32Array(total).fill(-1);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  dist[startIdx] = 0;
  queue[tail++] = startIdx;
  let maxDist = 0;
  let farthest = startIdx;

  while (head < tail) {
    const cur = queue[head++];
    const c = cur % cols;
    const r = Math.floor(cur / cols);
    const dNow = dist[cur];
    if (dNow > maxDist) {
      maxDist = dNow;
      farthest = cur;
    }
    for (const d of DIRS) {
      if (!(open[cur] & d.bit)) continue;
      const nxt = idx(c + d.dc, r + d.dr);
      if (dist[nxt] !== -1) continue;
      dist[nxt] = dNow + 1;
      parent[nxt] = cur;
      queue[tail++] = nxt;
    }
  }

  // Choose exit: farthest reachable cell (deepest BFS frontier).
  const exitIdx = farthest;
  const path = [];
  for (let cur = exitIdx; cur !== -1; cur = parent[cur]) path.push(cur);
  path.reverse();
  const pathSet = new Uint8Array(total);
  for (const p of path) pathSet[p] = 1;

  // Merge collinear wall segments into crisp long horizontal & vertical lines.
  const cellSize = Math.min(12 / cols, 8.8 / rows);
  const ox = (12 - cols * cellSize) * 0.5;
  const oy = (9.2 - rows * cellSize) * 0.5;
  const wx = (c) => ox + c * cellSize;
  const wy = (r) => oy + r * cellSize;
  const walls = [];

  for (let r = 0; r <= rows; r++) {
    let runStart = -1;
    for (let c = 0; c <= cols; c++) {
      const hasWall =
        c < cols &&
        (r === 0 ? true : r === rows ? true : !(open[idx(c, r - 1)] & 4));
      if (hasWall && runStart === -1) runStart = c;
      if (!hasWall && runStart !== -1) {
        walls.push([
          [wx(runStart), wy(r)],
          [wx(c), wy(r)],
        ]);
        runStart = -1;
      }
    }
  }

  for (let c = 0; c <= cols; c++) {
    let runStart = -1;
    for (let r = 0; r <= rows; r++) {
      const hasWall =
        r < rows &&
        (c === 0 ? true : c === cols ? true : !(open[idx(c - 1, r)] & 2));
      if (hasWall && runStart === -1) runStart = r;
      if (!hasWall && runStart !== -1) {
        walls.push([
          [wx(c), wy(runStart)],
          [wx(c), wy(r)],
        ]);
        runStart = -1;
      }
    }
  }

  // Cell centers and path coordinates.
  const cx = (c) => ox + (c + 0.5) * cellSize;
  const cy = (r) => oy + (r + 0.5) * cellSize;
  const pathPts = path.map((id) => [cx(id % cols), cy(Math.floor(id / cols))]);

  const res = {
    cols,
    rows,
    total,
    cellSize,
    ox,
    oy,
    startIdx,
    exitIdx,
    dist,
    maxDist,
    path,
    pathSet,
    pathPts,
    walls,
    braids,
    cx,
    cy,
  };
  if (mazeCache.size > 32) mazeCache.clear();
  mazeCache.set(key, res);
  return res;
}

export default {
  id: 'mazewave',
  kind: 'line',
  loopSeconds: 18,

  name: ({ braids }) => (braids ? 'Braided maze wavefront' : 'Maze BFS wavefront'),

  describe({ cols, rows, maxDist, pathLen, braids }) {
    const kind = braids ? `braided with ${plural(braids, 'extra loop')}` : 'perfect spanning tree';
    return `A ${cols}×${rows} recursive-backtracker maze (${kind}) swept by a breadth-first wavefront to depth ${maxDist}, lighting the ${pathLen}-step shortest path.`;
  },

  draw(out, R, detail, time = 0, seed = 0) {
    // Fixed R consumption keeps determinism invariant across cache hits.
    const bandWidth = 0.14 + R() * 0.08;
    const hollowWave = R() < 0.35;
    const data = buildMaze(seed, detail);
    const { cols, rows, total, cellSize, startIdx, exitIdx, dist, maxDist, pathPts, pathSet, walls, braids, cx, cy } = data;

    // Periodic advancing BFS wavefront sweeping smoothly from start to exit.
    const uTime = time / TAU;
    const wavePos = (uTime + 0.34) % 1;

    // Layer 0: Maze walls (merged collinear polylines).
    for (const seg of walls) {
      out.push({
        g: 0,
        r: false,
        open: true,
        opacity: 0.72,
        weight: 0.95,
        p: seg,
      });
    }

    // Layer 1: Expanding BFS wavefront markers on every cell.
    const maxRad = cellSize * 0.25;
    const minRad = cellSize * 0.055;
    const normMax = Math.max(1, maxDist);

    for (let id = 0; id < total; id++) {
      if (dist[id] < 0) continue;
      const u = dist[id] / normMax;
      // Smooth periodic pulse traveling outward from u = 0 to u = 1.
      const wrap = ((wavePos - u * 0.85) % 1 + 1) % 1;
      const crest = Math.exp(-(((wrap - 0.08) / bandWidth) ** 2));
      const wake = Math.exp(-wrap * 3.8) * 0.45;
      const energy = Math.min(1, crest + wake);
      const onPath = pathSet[id] === 1;
      const c = id % cols;
      const r = Math.floor(id / cols);
      const rad = minRad + (maxRad - minRad) * (onPath ? Math.max(energy, 0.32) : energy);
      const opacity = (onPath ? 0.28 : 0.12) + energy * (onPath ? 0.65 : 0.56);

      out.push({
        g: 1,
        dot: true,
        solid: !(hollowWave && !onPath),
        rad,
        opacity: Math.min(0.95, opacity),
        weight: 0.65,
        p: [[cx(c), cy(r)]],
      });
    }

    // Layer 2: Optimal shortest path polyline.
    if (pathPts.length >= 2) {
      out.push({
        g: 2,
        r: false,
        open: true,
        opacity: 0.36 + 0.32 * (0.5 + 0.5 * Math.sin(time)),
        weight: 1.55,
        p: pathPts,
      });
    }

    // Layer 3: Start & Exit anchor rings.
    const sx = cx(startIdx % cols);
    const sy = cy(Math.floor(startIdx / cols));
    const ex = cx(exitIdx % cols);
    const ey = cy(Math.floor(exitIdx / cols));

    out.push({
      g: 3,
      dot: true,
      solid: true,
      rad: cellSize * 0.27,
      opacity: 0.95,
      p: [[sx, sy]],
    });
    out.push({
      g: 3,
      dot: true,
      solid: false,
      rad: cellSize * 0.34,
      opacity: 0.95,
      weight: 1.25,
      p: [[ex, ey]],
    });
    out.push({
      g: 3,
      dot: true,
      solid: true,
      rad: cellSize * 0.14,
      opacity: 0.95,
      p: [[ex, ey]],
    });

    return { cols, rows, maxDist, pathLen: pathPts.length, braids };
  },
};
