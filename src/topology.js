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

// Grids added in 1.2. They are not built row by row: each one fills a rectangle of about
// w x h tiles (PITCH is the side of a square holding one tile on average, in board units)
// and keeps the tiles whose centre lies inside it. None of them has rows, so no row clues;
// on those whose tiles touch twelve, owls would see far too much, so no owls either.
const R3 = Math.sqrt(3);
const RHOMB = 1.2, KAGOME = 1.3, COURT = 1.1, SNUB = 1.3, FLORET = 1.15, PENROSE = 1.25; // edge lengths
const PHI = (1 + Math.sqrt(5)) / 2;
export const PITCH = {
  rhomb: Math.sqrt(RHOMB * RHOMB * S),
  kagome: Math.sqrt((2 * R3 * KAGOME * KAGOME) / 3),
  court: Math.sqrt((COURT * COURT * (R3 + 1) ** 2 * S) / 6),
  snub: Math.sqrt((SNUB * SNUB * (2 + R3)) / 6),
  floret: Math.sqrt((7 * FLORET * FLORET * S) / 6),
  penrose: Math.sqrt((PENROSE * PENROSE * (PHI * Math.sin((2 * Math.PI) / 5) + Math.sin(Math.PI / 5))) / (PHI + 1)),
};
// Tiles poke out past that rectangle; a board is at most this much wider and taller than it.
export const OVERHANG = 2;
export const NO_LINES = new Set(['cairo', 'rhomb', 'kagome', 'court', 'snub', 'floret', 'penrose']);
export const NO_OWLS = new Set(['tri', 'kagome', 'court', 'snub']);

const centre = (pts) => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
const round6 = (v) => Math.round(v * 1e6) / 1e6;
function regular([cx, cy], n, r, a0) {
  const pts = [];
  for (let k = 0; k < n; k++) pts.push([cx + r * Math.cos(a0 + (2 * Math.PI * k) / n), cy + r * Math.sin(a0 + (2 * Math.PI * k) / n)]);
  return pts;
}
// The regular n-gon that has p-q as one side and lies on the far side of it from `inner`.
function onEdge(p, q, n, inner) {
  const a = Math.hypot(q[0] - p[0], q[1] - p[1]), m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  let nx = (p[1] - q[1]) / a, ny = (q[0] - p[0]) / a;
  if ((m[0] - inner[0]) * nx + (m[1] - inner[1]) * ny < 0) { nx = -nx; ny = -ny; }
  const ap = a / (2 * Math.tan(Math.PI / n)), c = [m[0] + nx * ap, m[1] + ny * ap];
  return regular(c, n, a / (2 * Math.sin(Math.PI / n)), Math.atan2(p[1] - c[1], p[0] - c[0]));
}
// Repeat a patch of tiles over a lattice that covers W x H; tiles that come up twice are kept once.
function tileLattice(v1, v2, patch, W, H) {
  const out = new Map(), R = Math.ceil((W + H) / Math.min(Math.hypot(...v1), Math.hypot(...v2))) + 3;
  for (let i = -R; i <= R; i++)
    for (let j = -R; j <= R; j++) {
      const o = [i * v1[0] + j * v2[0], i * v1[1] + j * v2[1]];
      if (o[0] < -4 || o[0] > W + 4 || o[1] < -4 || o[1] > H + 4) continue;
      for (const poly of patch(o)) {
        const pts = poly.map(([x, y]) => [round6(x), round6(y)]), [x, y] = centre(pts);
        out.set(vkey(x, y), pts);
      }
    }
  return [...out.values()];
}
// The dual of a tiling: one tile for every corner where whole tiles meet all round, its corners
// at the centres of those tiles. Turns the snub hexagonal tiling into florets.
function dual(polys) {
  const at = new Map();
  for (const pts of polys) {
    const c = centre(pts), n = pts.length;
    pts.forEach((p, k) => {
      const a = pts[(k + n - 1) % n], b = pts[(k + 1) % n];
      const ux = a[0] - p[0], uy = a[1] - p[1], vx = b[0] - p[0], vy = b[1] - p[1];
      const kk = vkey(...p);
      if (!at.has(kk)) at.set(kk, { p, faces: [], turn: 0 });
      const e = at.get(kk);
      e.faces.push(c);
      e.turn += Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy));
    });
  }
  const out = [];
  for (const { p, faces, turn } of at.values()) {
    if (Math.abs(turn - 2 * Math.PI) > 1e-6) continue;
    faces.sort((u, v) => Math.atan2(u[1] - p[1], u[0] - p[0]) - Math.atan2(v[1] - p[1], v[0] - p[0]));
    out.push(faces.map(([x, y]) => [round6(x), round6(y)]));
  }
  return out;
}

const PATTERNS = {
  // Rhombille: every hexagon cut into three diamonds, which read as stacked cubes.
  rhomb(W, H) {
    const a = RHOMB;
    return tileLattice([R3 * a, 0], [(R3 * a) / 2, 1.5 * a], (o) => {
      const h = regular(o, 6, a, -Math.PI / 2);
      return [[o, h[0], h[1], h[2]], [o, h[2], h[3], h[4]], [o, h[4], h[5], h[0]]];
    }, W, H);
  },
  // Trihexagonal (kagome): hexagons meeting at their corners, triangles in the gaps.
  kagome(W, H) {
    const a = KAGOME;
    return tileLattice([2 * a, 0], [a, R3 * a], (o) => {
      const h = regular(o, 6, a, 0), out = [h];
      for (let k = 0; k < 6; k++) {
        const t = (Math.PI / 3) * (k + 2);
        out.push(onEdge(h[k], [h[k][0] + a * Math.cos(t), h[k][1] + a * Math.sin(t)], 3, o));
      }
      return out;
    }, W, H);
  },
  // Rhombitrihexagonal: a square on every side of a hexagon, a triangle at every corner.
  court(W, H) {
    const a = COURT, d = a * (R3 + 1);
    return tileLattice([d * S, d / 2], [0, d], (o) => {
      const h = regular(o, 6, a, 0), out = [h];
      const sq = h.map((p, k) => onEdge(p, h[(k + 1) % 6], 4, o));
      out.push(...sq);
      // The triangle at hex corner c: c and the outer corner next to c on each of its two squares.
      const outer = (q, c) => q.find((p) => Math.abs(Math.hypot(p[0] - c[0], p[1] - c[1]) - a) < 1e-6 && Math.hypot(p[0] - o[0], p[1] - o[1]) > a + 1e-6);
      for (let k = 0; k < 6; k++) {
        const c = h[(k + 1) % 6];
        out.push([c, outer(sq[k], c), outer(sq[(k + 1) % 6], c)]);
      }
      return out;
    }, W, H);
  },
  // Snub square: squares turned one way and the other, every side met by a triangle.
  snub(W, H) {
    const a = SNUB, s = a * Math.sqrt(2 + R3), r = a / Math.SQRT2;
    return tileLattice([s, 0], [0, s], (o) => {
      const c2 = [o[0] + s / 2, o[1] + s / 2];
      const q1 = regular(o, 4, r, Math.PI / 3), q2 = regular(c2, 4, r, Math.PI / 6), out = [q1, q2];
      for (const [q, c] of [[q1, o], [q2, c2]]) for (let k = 0; k < 4; k++) out.push(onEdge(q[k], q[(k + 1) % 4], 3, c));
      return out;
    }, W, H);
  },
  // Floret pentagonal: six pentagons round a point, like the petals of a flower. Built as the
  // dual of the snub hexagonal tiling: triangles on a lattice, with one point in seven the
  // centre of a hexagon instead.
  floret(W, H) {
    const a = FLORET, P = (i, j) => [round6(i * a + (j * a) / 2), round6((j * R3 * a) / 2)];
    const hub = (i, j) => (((i - 2 * j) % 7) + 7) % 7 === 0;
    const N = Math.ceil((W + H) / a) + 8, polys = [];
    for (let j = -N; j <= N; j++)
      for (let i = -N; i <= N; i++) {
        const [x, y] = P(i, j);
        if (x < -6 || x > W + 6 || y < -6 || y > H + 6) continue;
        if (hub(i, j)) polys.push([P(i + 1, j), P(i, j + 1), P(i - 1, j + 1), P(i - 1, j), P(i, j - 1), P(i + 1, j - 1)]);
        for (const t of [[[i, j], [i + 1, j], [i, j + 1]], [[i + 1, j], [i + 1, j + 1], [i, j + 1]]])
          if (!t.some(([u, v]) => hub(u, v))) polys.push(t.map(([u, v]) => P(u, v)));
      }
    return dual(polys);
  },
  // Penrose rhombs, from de Bruijn's pentagrid: five sets of parallel lines, one rhomb where
  // two lines cross. The pattern never repeats; the offsets come from the board's seed.
  penrose(W, H, rng) {
    const a = PENROSE, e = [0, 1, 2, 3, 4].map((j) => [Math.cos((2 * Math.PI * j) / 5), Math.sin((2 * Math.PI * j) / 5)]);
    const g = e.map(() => rng.next() - 0.5), mean = g.reduce((s, v) => s + v, 0) / 5;
    for (let j = 0; j < 5; j++) g[j] -= mean; // offsets that add up to 0 give a true Penrose tiling
    // A rhomb sits at about 5/2 times the crossing point it comes from. Shift by up to 20 units
    // in each direction, so every board shows a different part of the plane.
    const tx = W / 2 + (rng.next() - 0.5) * 40, ty = H / 2 + (rng.next() - 0.5) * 40;
    const M = Math.ceil((Math.hypot(W, H) / 2 + 30) / (2.5 * a)) + 3;
    const at = (K) => {
      let x = 0, y = 0;
      for (let j = 0; j < 5; j++) { x += K[j] * e[j][0]; y += K[j] * e[j][1]; }
      return [round6(x * a + tx), round6(y * a + ty)];
    };
    const out = [];
    for (let r = 0; r < 5; r++)
      for (let s = r + 1; s < 5; s++) {
        const det = e[r][0] * e[s][1] - e[r][1] * e[s][0];
        for (let kr = -M; kr <= M; kr++)
          for (let ks = -M; ks <= M; ks++) {
            const b1 = kr - g[r], b2 = ks - g[s];
            const z = [(b1 * e[s][1] - b2 * e[r][1]) / det, (e[r][0] * b2 - e[s][0] * b1) / det];
            const zx = 2.5 * z[0] * a + tx, zy = 2.5 * z[1] * a + ty;
            if (zx < -3 || zx > W + 3 || zy < -3 || zy > H + 3) continue;
            const K = e.map(([ex, ey], j) => Math.ceil(z[0] * ex + z[1] * ey + g[j]));
            const corner = (dr, ds) => { const k = K.slice(); k[r] = kr + dr; k[s] = ks + ds; return at(k); };
            out.push([corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)]);
          }
      }
    return out;
  },
};

function rawCells(grid, w, h, shape, rng) {
  const raw = [];
  if (PATTERNS[grid]) {
    const W = w * PITCH[grid], H = h * PITCH[grid];
    for (const pts of PATTERNS[grid](W, H, rng)) {
      const [x, y] = centre(pts);
      if (x >= 0 && x <= W && y >= 0 && y <= H) raw.push({ pts, L: [], O: [] });
    }
  } else if (grid === 'hex') {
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
  let raw = applyShape(rawCells(grid, w, h, shape, rng), shape, rng);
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
  (STEPS[grid] || []).forEach((step, d) => {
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
