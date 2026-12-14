// Board geometry. A board is just a set of polygon cells; two cells are
// neighbours when they share a corner. That one rule gives 8 neighbours on
// squares, 6 on hexagons and 12 on triangles, so the rest of the game never
// needs to know which grid it is playing on.
const S = Math.sqrt(3) / 2;
export const TRI = 1.5; // triangle side length, in board units
export const OCT = 1.5; // octagon width, in board units
const OCT_SIDE = 0.2; // an octagon's top side, as a share of its width; the rest goes to the cut corners
export const CAIRO = 1.35; // size of the square grid a Cairo pavement is drawn on, in board units
const CAIRO_BAR = 0.55; // bar length as a share of a square; about 0.55 makes every side the same length

const vkey = (x, y) => Math.round(x * 1000) + ',' + Math.round(y * 1000);

function rawCells(grid, w, h, shape) {
  const raw = [];
  if (grid === 'hex') {
    const a = 1 / Math.sqrt(3);
    const push = (q, r) => {
      const x = q + r / 2, y = r * S, pts = [];
      for (let k = 0; k < 6; k++) {
        const t = (Math.PI / 180) * (60 * k - 90);
        pts.push([x + a * Math.cos(t), y + a * Math.sin(t)]);
      }
      raw.push({ pts, L: [r, q, q + r], O: [q, r, r] });
    };
    if (shape === 'hexagon') {
      const R = (w - 1) >> 1;
      for (let r = -R; r <= R; r++)
        for (let q = -R; q <= R; q++) if (Math.abs(q + r) <= R) push(q, r);
    } else {
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) push(c - (r >> 1), r);
    }
  } else if (grid === 'tri') {
    const H = TRI * S;
    for (let r = 0; r < h; r++)
      for (let c = 0; c < w; c++) {
        const x = (c * TRI) / 2, y = r * H, up = (r + c) % 2 === 0;
        const pts = up
          ? [[x, y], [x + TRI / 2, y + H], [x - TRI / 2, y + H]]
          : [[x - TRI / 2, y], [x + TRI / 2, y], [x, y + H]];
        raw.push({ pts, L: [r], O: [c] });
      }
  } else if (grid === 'oct') {
    // Octagons on a square lattice, with a small square (a diamond) in every gap
    // between four of them. The cut corners are deeper than on a regular octagon so
    // the squares are big enough to carry a number. Only octagons form rows.
    const P = OCT * OCT_SIDE, d = (OCT - P) / 2;
    for (let r = 0; r < h; r++)
      for (let c = 0; c < w; c++) {
        const x = c * OCT, y = r * OCT, a = OCT / 2, b = P / 2;
        raw.push({
          pts: [[x - b, y - a], [x + b, y - a], [x + a, y - b], [x + a, y + b], [x + b, y + a], [x - b, y + a], [x - a, y + b], [x - a, y - b]],
          L: [r, c], O: [c, r],
        });
      }
    for (let r = 0; r < h - 1; r++)
      for (let c = 0; c < w - 1; c++) {
        const x = (c + 0.5) * OCT, y = (r + 0.5) * OCT;
        raw.push({ pts: [[x, y - d], [x + d, y], [x, y + d], [x - d, y]], L: [null, null], O: [0, 0] });
      }
  } else if (grid === 'cairo') {
    // Cairo pavement: one pentagon for every inner edge of a w × h square grid. Each square
    // holds a short bar, lying in checkerboard squares and standing in the others; a pentagon
    // runs from the bar on one side of its edge to the bar on the other. No rows here.
    const C = CAIRO, t = CAIRO_BAR, tip = (0.5 - t / 2) * C, half = (t / 2) * C;
    for (let j = 0; j < h; j++)
      for (let i = 1; i < w; i++) {
        // Vertical edge x = i between squares (i-1, j) and (i, j); the lying-bar square holds the tip.
        const x = i * C, y = j * C, cy = y + C / 2, left = (i - 1 + j) % 2 === 0;
        const xt = left ? x - tip : x + tip, xb = left ? x + C / 2 : x - C / 2;
        raw.push({ pts: [[x, y], [xb, cy - half], [xb, cy + half], [x, y + C], [xt, cy]], L: [], O: [] });
      }
    for (let j = 1; j < h; j++)
      for (let i = 0; i < w; i++) {
        // Horizontal edge y = j between squares (i, j-1) and (i, j); the standing-bar square holds the tip.
        const x = i * C, y = j * C, cx = x + C / 2, above = (i + j - 1) % 2 === 1;
        const yt = above ? y - tip : y + tip, yb = above ? y + C / 2 : y - C / 2;
        raw.push({ pts: [[x, y], [cx - half, yb], [cx + half, yb], [x + C, y], [cx, yt]], L: [], O: [] });
      }
  } else {
    for (let r = 0; r < h; r++)
      for (let c = 0; c < w; c++)
        raw.push({
          pts: [[c - 0.5, r - 0.5], [c + 0.5, r - 0.5], [c + 0.5, r + 0.5], [c - 0.5, r + 0.5]],
          L: [r, c], O: [c, r],
        });
  }
  for (const c of raw) {
    c.x = c.pts.reduce((s, p) => s + p[0], 0) / c.pts.length;
    c.y = c.pts.reduce((s, p) => s + p[1], 0) / c.pts.length;
  }
  return raw;
}

const STEPS = {
  square: [[1, 0], [0, 1]],
  hex: [[1, 0], [0.5, S], [-0.5, S]],
  tri: [[TRI * 0.8, 0]],
  oct: [[OCT * 0.9, 0], [0, OCT * 0.9]],
  cairo: [],
};

function applyShape(raw, shape, rng) {
  if (shape === 'rect' || shape === 'hexagon' || !shape) return raw;
  const xs = raw.map((c) => c.x), ys = raw.map((c) => c.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const hw = (x1 - x0) / 2 + 0.3, hh = (y1 - y0) / 2 + 0.3;
  if (shape === 'ponds') {
    const count = 2 + Math.floor(raw.length / 110);
    const ponds = [];
    for (let i = 0; i < count; i++) {
      const c = rng.pick(raw);
      ponds.push([c.x, c.y, 0.9 + rng.next() * 0.9]);
    }
    return raw.filter((c) => !ponds.some(([px, py, pr]) => Math.hypot(c.x - px, c.y - py) < pr));
  }
  return raw.filter((c) => {
    const u = (c.x - cx) / hw, v = (c.y - cy) / hh, d = u * u + v * v;
    if (shape === 'round') return d <= 1;
    if (shape === 'ring') return d <= 1 && d >= 0.1;
    if (shape === 'diamond') return Math.abs(u) + Math.abs(v) <= 1.04;
    return true;
  });
}

function link(cells) {
  const byVertex = new Map();
  cells.forEach((c, i) => {
    for (const [x, y] of c.pts) {
      const k = vkey(x, y);
      if (!byVertex.has(k)) byVertex.set(k, []);
      byVertex.get(k).push(i);
    }
  });
  const sets = cells.map(() => new Set());
  for (const group of byVertex.values())
    for (const a of group) for (const b of group) if (a !== b) sets[a].add(b);
  return sets.map((s) => [...s].sort((a, b) => a - b));
}

export function buildBoard({ grid = 'square', w = 9, h = 9, shape = 'rect' }, rng) {
  let raw = applyShape(rawCells(grid, w, h, shape), shape, rng);
  // Keep only the largest connected piece so no island is cut off.
  let nb = link(raw);
  const comp = new Int32Array(raw.length).fill(-1);
  let best = -1, bestSize = 0;
  for (let i = 0; i < raw.length; i++) {
    if (comp[i] !== -1) continue;
    const stack = [i];
    comp[i] = i;
    let size = 0;
    while (stack.length) {
      const c = stack.pop();
      size++;
      for (const x of nb[c]) if (comp[x] === -1) { comp[x] = i; stack.push(x); }
    }
    if (size > bestSize) { bestSize = size; best = i; }
  }
  if (bestSize !== raw.length) {
    raw = raw.filter((_, i) => comp[i] === best);
    nb = link(raw);
  }
  const cells = raw.map((c, id) => ({ id, x: c.x, y: c.y, pts: c.pts, nb: nb[id], L: c.L, O: c.O }));

  const lines = [];
  STEPS[grid].forEach((step, d) => {
    const groups = new Map();
    for (const c of cells) {
      if (c.L[d] == null) continue; // a tile outside every row, like the small squares between octagons
      if (!groups.has(c.L[d])) groups.set(c.L[d], []);
      groups.get(c.L[d]).push(c);
    }
    for (const g of groups.values()) {
      if (g.length < 3) continue;
      g.sort((a, b) => a.O[d] - b.O[d]);
      const first = g[0], last = g[g.length - 1];
      lines.push({
        cells: g.map((c) => c.id),
        ends: [[first.x - step[0], first.y - step[1]], [last.x + step[0], last.y + step[1]]],
      });
    }
  });

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of cells)
    for (const [x, y] of c.pts) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
  return { grid, cells, lines, minX, minY, maxX, maxY };
}
