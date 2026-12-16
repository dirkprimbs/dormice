import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../src/rng.js';
import { buildBoard } from '../src/topology.js';
import { generate } from '../src/generator.js';
import { simulate } from '../src/solver.js';
import { Game, getHint, OPEN, LEAF, COVERED } from '../src/game.js';
import { LEVELS, CHAPTERS, isUnlocked, dailyPuzzle, freeSpec, FREE_DEFAULT, FREE_OPTS, resolveFree, fitSpec, SIZES } from '../src/levels.js';
import { layoutPuzzle } from '../src/puzzle.js';

const count = (m) => m.reduce((a, b) => a + b, 0);

test('neighbour counts per grid', () => {
  const inner = (grid, w, h) => Math.max(...buildBoard({ grid, w, h }, makeRng(1)).cells.map((c) => c.nb.length));
  assert.equal(inner('square', 5, 5), 8);
  assert.equal(inner('hex', 5, 5), 6);
  assert.equal(inner('tri', 9, 5), 12);
  assert.equal(inner('oct', 5, 5), 8);
  assert.equal(inner('cairo', 6, 6), 7);
  const oct = buildBoard({ grid: 'oct', w: 5, h: 5 }, makeRng(1));
  assert.equal(oct.cells.length, 25 + 16);
  assert.ok(oct.cells.filter((c) => c.pts.length === 4).every((c) => c.nb.length === 4), 'a small square touches its four octagons');
  assert.equal(oct.lines.length, 10, 'rows and columns of octagons only');
  assert.equal(buildBoard({ grid: 'cairo', w: 6, h: 6 }, makeRng(1)).cells.length, 2 * 5 * 6);
  assert.equal(buildBoard({ grid: 'hex', w: 7, shape: 'hexagon' }, makeRng(1)).cells.length, 37);
});

// Added in 1.2: how many tiles a tile touches in the middle of a board, by its number of corners.
const NEW_GRIDS = { rhomb: { 4: [10] }, floret: { 5: [8] }, kagome: { 6: [12], 3: [6] }, court: { 6: [12], 4: [8], 3: [6] }, snub: { 4: [12], 3: [9] }, penrose: { 4: [7, 8, 9, 10, 11] } };
test('new grids: neighbour counts, no overlaps, about w × h tiles', () => {
  for (const [grid, want] of Object.entries(NEW_GRIDS))
    for (const [w, h] of [[10, 10], [8, 13], [16, 9]]) {
      const b = buildBoard({ grid, w, h }, makeRng(grid + w));
      assert.ok(Math.abs(b.cells.length - w * h) / (w * h) < 0.2, `${grid} ${w}x${h}: ${b.cells.length} tiles`);
      const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2, seen = new Set();
      for (const c of b.cells) {
        if (Math.hypot(c.x - cx, c.y - cy) > 2.5) continue;
        seen.add(c.pts.length);
        assert.ok(want[c.pts.length]?.includes(c.nb.length), `${grid}: a ${c.pts.length}-gon touching ${c.nb.length}`);
      }
      assert.deepEqual([...seen].sort(), Object.keys(want).map(Number).sort(), grid);
      // Tiles that overlap or leave gaps would break the shared-corner rule; the areas must add up.
      const area = (pts) => Math.abs(pts.reduce((s, [x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; return s + x * v - u * y; }, 0)) / 2;
      const inner = b.cells.filter((c) => Math.hypot(c.x - cx, c.y - cy) < 2);
      for (const c of inner) {
        // Every corner of an inner tile is ringed all round by its neighbours: their angles there add up to a full turn.
        for (const [px, py] of c.pts) {
          let turn = 0;
          for (const t of [c, ...c.nb.map((i) => b.cells[i])]) {
            const k = t.pts.findIndex(([x, y]) => Math.abs(x - px) < 1e-3 && Math.abs(y - py) < 1e-3);
            if (k < 0) continue;
            const n = t.pts.length, a = t.pts[(k + n - 1) % n], d = t.pts[(k + 1) % n];
            const ux = a[0] - px, uy = a[1] - py, vx = d[0] - px, vy = d[1] - py;
            turn += Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy));
          }
          assert.ok(Math.abs(turn - 2 * Math.PI) < 1e-6, `${grid}: corner of tile ${c.id} turns ${turn}`);
        }
        assert.ok(area(c.pts) > 0.3, `${grid}: tile ${c.id} is too small`);
      }
    }
});

test('a Penrose board differs from seed to seed', () => {
  const a = buildBoard({ grid: 'penrose', w: 8, h: 8 }, makeRng('a')), b = buildBoard({ grid: 'penrose', w: 8, h: 8 }, makeRng('b'));
  assert.notDeepEqual(a.cells.map((c) => c.nb.length), b.cells.map((c) => c.nb.length));
});

test('shaped boards stay in one piece', () => {
  for (const shape of ['round', 'ring', 'diamond', 'ponds'])
    for (const grid of FREE_OPTS.grid) {
      const b = buildBoard({ grid, w: 14, h: 12, shape }, makeRng(shape + grid));
      const seen = new Set([0]), stack = [0];
      while (stack.length) for (const x of b.cells[stack.pop()].nb) if (!seen.has(x)) { seen.add(x); stack.push(x); }
      assert.equal(seen.size, b.cells.length, `${grid}/${shape}`);
      assert.ok(b.cells.length > 30);
    }
});

test('classic boards keep their exact sleeper counts', () => {
  for (const [w, h, m] of [[9, 9, 10], [16, 16, 40], [30, 16, 99]]) {
    const p = generate({ grid: 'square', w, h, mines: m, noGuess: true, level: 3 }, `classic${w}`);
    assert.equal(count(p.mines), m);
    assert.ok(simulate(p, p.start, 3).solved);
  }
});

test('every journey level is solvable at its stated depth, deterministically', () => {
  for (const lv of LEVELS) {
    const p = generate(lv.spec, lv.seed);
    assert.ok(simulate(p, p.start, lv.spec.level).solved, lv.id);
    assert.deepEqual(generate(lv.spec, lv.seed).mines, p.mines, lv.id);
    const wanted = p.mineCount, got = count(p.mines);
    assert.ok(got >= wanted * 0.8, `${lv.id} thinned too far: ${got}/${wanted}`);
    assert.equal(p.mines[p.start], 0);
  }
});

test('free play: every option combination generates and solves', () => {
  for (const grid of FREE_OPTS.grid)
    for (const color of ['none', 'counts', 'split', 'twins'])
      for (const shape of ['rect', 'round', 'diamond', 'ring', 'ponds', 'hexagon'])
        for (const extras of [0, 1]) {
          const cfg = { ...FREE_DEFAULT, grid, color, shape, size: 'm', density: 'tricky', lines: !!extras, owls: !!extras };
          const spec = freeSpec(cfg);
          const p = generate(spec, 'combo', null);
          assert.ok(simulate(p, p.start, 3).solved, JSON.stringify(cfg));
        }
});

test('first click anywhere is safe and opens an area', () => {
  const spec = { grid: 'square', w: 9, h: 9, mines: 10, noGuess: true, level: 3 };
  for (const start of [0, 8, 40, 80]) {
    const p = generate(spec, 'click', start);
    const g = new Game(p);
    const r = g.reveal(start);
    assert.ok(r.changed.length > 1);
    assert.equal(r.hit.length, 0);
  }
});

test('a game can be won by following hints alone', () => {
  for (const lv of LEVELS.filter((_, i) => i % 3 === 0)) {
    const g = new Game(generate(lv.spec, lv.seed));
    g.reveal(g.p.start);
    for (let i = 0; i < 5000 && !g.over; i++) {
      const h = getHint(g);
      assert.ok(h && h.kind !== 'wrong', lv.id);
      assert.notEqual(h.msg, 'gift', `${lv.id} needed a gift`);
      for (const c of h.cells) h.kind === 'mine' ? g.toggleLeaf(c) : g.reveal(c);
    }
    assert.equal(g.status, 'won', lv.id);
    assert.equal(g.mistakes, 0);
    assert.equal(g.remaining(), 0);
  }
});

test('hearts, waking and chords', () => {
  const p = generate({ grid: 'square', w: 9, h: 9, mines: 10, noGuess: true, level: 3 }, 'hearts');
  const g = new Game(p, { lives: 2 });
  g.reveal(p.start);
  const mines = [...p.mines.keys()].filter((c) => p.mines[c]);
  assert.equal(g.reveal(mines[0]).hit.length, 1);
  assert.equal(g.lives, 1);
  assert.equal(g.status, 'playing');
  g.toggleLeaf(mines[1]);
  assert.equal(g.state[mines[1]], LEAF);
  assert.equal(g.reveal(mines[1]).changed.length, 0, 'a leafed tile cannot be turned');
  g.toggleLeaf(mines[1]);
  assert.equal(g.state[mines[1]], COVERED);
  assert.ok(g.reveal(mines[1]).lost);

  // chord: leaf everything correctly, then every open clue can clear its surroundings
  const g2 = new Game(p);
  g2.reveal(p.start);
  mines.forEach((c) => g2.toggleLeaf(c));
  for (let pass = 0; pass < 50 && !g2.over; pass++)
    for (let c = 0; c < p.n; c++) if (g2.state[c] === OPEN) g2.chord(c);
  assert.equal(g2.status, 'won');
});

test('unlocking and daily', () => {
  assert.ok(isUnlocked(LEVELS[0], {}));
  assert.ok(!isUnlocked(LEVELS[1], {}));
  assert.ok(isUnlocked(LEVELS[1], { [LEVELS[0].id]: { stars: 1 } }));
  const ch2 = CHAPTERS[1].levels[0];
  assert.ok(!isUnlocked(ch2, { 'meadow-1': {}, 'meadow-2': {} }));
  assert.ok(isUnlocked(ch2, { 'meadow-1': {}, 'meadow-2': {}, 'meadow-3': {} }));
  for (let d = 1; d <= 28; d++) {
    const { spec, seed } = dailyPuzzle(`2026-02-${String(d).padStart(2, '0')}`);
    const p = generate(spec, seed);
    assert.ok(simulate(p, p.start, 3).solved);
  }
  assert.ok(SIZES.square.l[0] === 30);
});

// Progress is saved by level id. An update may add chapters, but must keep every id, every
// board and every chapter a player has already opened.
const V1_IDS = ['meadow', 5, 'honeycomb', 4, 'beds', 4, 'rows', 4, 'twotone', 4, 'trellis', 4, 'owls', 4, 'twins', 4, 'wild', 6];
test('an update keeps 1.0 progress: same levels, same boards, nothing closes again', () => {
  const v1 = [];
  for (let i = 0; i < V1_IDS.length; i += 2) {
    const ch = [];
    for (let n = 1; n <= V1_IDS[i + 1]; n++) ch.push(`${V1_IDS[i]}-${n}`);
    v1.push(ch);
  }
  for (const ch of v1) for (const id of ch) {
    const lv = LEVELS.find((l) => l.id === id);
    assert.ok(lv, `${id} still exists`);
    assert.equal(lv.seed, `journey:${id.replace(/-(\d+)$/, ':$1')}`, id);
  }
  // The 1.0 rule: a level opens after the one before it; a chapter after half of the chapter before.
  const v1Open = (ci, li, pr) => (li > 0 ? !!pr[v1[ci][li - 1]] : ci === 0 || v1[ci - 1].filter((id) => pr[id]).length >= Math.ceil(v1[ci - 1].length / 2));
  const rng = makeRng('progress');
  for (let k = 0; k < 400; k++) {
    const pr = {}, p = rng.next();
    for (const ch of v1) for (const id of ch) if (rng.next() < p) pr[id] = { stars: 1, best: 60 };
    v1.forEach((ch, ci) => ch.forEach((id, li) => {
      if (v1Open(ci, li, pr)) assert.ok(isUnlocked(LEVELS.find((l) => l.id === id), pr), `${id} closed again with ${Object.keys(pr)}`);
    }));
  }
});

test('days before the new daily gardens keep the garden they had', () => {
  const was = { '2026-01-01': 'square 11x11 split', '2026-06-15': 'hex 13x13 twins', '2026-11-30': 'square 11x11 counts', '2026-12-13': 'hex 13x13' };
  for (const [day, garden] of Object.entries(was)) {
    const s = dailyPuzzle(day).spec;
    assert.equal(`${s.grid} ${s.w}x${s.h} ${s.rules?.color || ''}`.trim(), garden, day);
  }
  const grids = new Set();
  for (let d = 1; d <= 60; d++) {
    const day = new Date(2027, 0, d);
    const { spec, seed } = dailyPuzzle(`${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`);
    grids.add(spec.grid);
    if (spec.grid === 'oct' || spec.grid === 'cairo') { const p = generate(spec, seed); assert.ok(simulate(p, p.start, 3).solved, seed); }
  }
  assert.ok(grids.has('oct') && grids.has('cairo'), 'new gardens turn up after the switch');
});

test('days before the 1.2 daily gardens keep the garden they had in 1.1', () => {
  const was = { '2026-12-14': 'square 12x11', '2026-12-15': 'hex 12x11 split' };
  for (const [day, garden] of Object.entries(was)) {
    const s = dailyPuzzle(day).spec;
    assert.equal(`${s.grid} ${s.w}x${s.h} ${s.rules?.color || ''}`.trim(), garden, day);
  }
  const grids = new Set();
  for (let d = 1; d <= 90; d++) {
    const day = new Date(2027, 0, d);
    const { spec, seed } = dailyPuzzle(`${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`);
    grids.add(spec.grid);
    if (NEW_GRIDS[spec.grid]) { const p = generate(spec, seed); assert.ok(simulate(p, p.start, 3).solved, seed); }
  }
  for (const g of Object.keys(NEW_GRIDS)) assert.ok(grids.has(g), `${g} turns up in the daily draw`);
});

test('row clues are needed on every journey level that has them', () => {
  const withLines = LEVELS.filter((l) => l.spec.rules?.lines);
  assert.ok(withLines.length >= 4);
  for (const lv of withLines) assert.ok(generate(lv.spec, lv.seed).linesNeeded, lv.id);
});

test('a row clue clears its row once its leaves add up', () => {
  const lv = LEVELS.find((l) => l.id === 'rows-2');
  const p = generate(lv.spec, lv.seed);
  const zero = p.lines.findIndex((l) => l.sum === 0), some = p.lines.findIndex((l) => l.sum > 0);
  for (const i of [zero, some]) {
    if (i < 0) continue;
    const g = new Game(p);
    g.reveal(p.start);
    const line = p.lines[i];
    if (line.sum > 0 && line.cells.some((c) => g.state[c] === COVERED)) assert.equal(g.chordLine(i).changed.length, 0, 'nothing happens before the leaves are laid');
    for (const c of line.cells) if (p.mines[c]) g.toggleLeaf(c);
    const r = g.chordLine(i);
    assert.equal(r.hit.length, 0);
    assert.ok(line.cells.every((c) => g.state[c] !== COVERED));
  }
  assert.ok(some >= 0);
});

// The board's size as the view draws it (see BoardView.build), in board units.
function drawnSize(spec, seed) {
  const p = layoutPuzzle(spec, seed), b = p.board;
  let x0 = b.minX, y0 = b.minY, x1 = b.maxX, y1 = b.maxY;
  for (const l of p.lines) {
    x0 = Math.min(x0, l.pos[0] - 0.4); x1 = Math.max(x1, l.pos[0] + 0.4);
    y0 = Math.min(y0, l.pos[1] - 0.4); y1 = Math.max(y1, l.pos[1] + 0.4);
  }
  return [x1 - x0 + 0.6, y1 - y0 + 0.6];
}
const PHONES = { upright: { cols: 11, rows: 17 }, sideways: { cols: 20, rows: 9 }, small: { cols: 9, rows: 14 } };

test('journey and daily boards fit a phone screen, and still solve at their depth', () => {
  const days = Array.from({ length: 40 }, (_, i) => { const k = `2027-01-${String((i % 28) + 1).padStart(2, '0')}`; return { id: 'daily ' + k, ...dailyPuzzle(k) }; });
  for (const [name, room] of Object.entries(PHONES))
    for (const lv of [...LEVELS, ...days]) {
      const spec = fitSpec(lv.spec, room), [w, h] = drawnSize(spec, lv.seed);
      assert.ok(w <= room.cols + 0.01 && h <= room.rows + 0.01, `${name} ${lv.id}: ${w.toFixed(1)} x ${h.toFixed(1)}`);
      if (spec === lv.spec || name === 'small') continue;
      const p = generate(spec, lv.seed);
      assert.ok(simulate(p, p.start, spec.level).solved, `${name} ${lv.id}`);
      if (lv.spec.mines) assert.ok(spec.mines <= lv.spec.mines, `${name} ${lv.id} mines`);
    }
});

test('a board that fits is left alone; a reshaped one keeps about its tile count', () => {
  const room = { cols: 40, rows: 40 };
  for (const lv of LEVELS) assert.equal(fitSpec(lv.spec, room), lv.spec);
  assert.equal(fitSpec(LEVELS[0].spec, null), LEVELS[0].spec);
  const big = fitSpec({ grid: 'square', w: 12, h: 12, mines: 30 }, PHONES.upright);
  assert.ok(Math.abs(big.w * big.h - 144) <= 12 && big.w <= 10, `${big.w}x${big.h}`);
  assert.equal(big.mines, Math.round((30 * big.w * big.h) / 144));
});

test('free play: Random settles every choice to a real one', () => {
  const cfg = { ...FREE_DEFAULT, grid: 'random', size: 'random', density: 'random', shape: 'random', color: 'random' };
  const seen = {};
  let n = 0;
  const rnd = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 300; i++) {
    const r = resolveFree(cfg, rnd);
    for (const k of Object.keys(FREE_OPTS)) { assert.ok(FREE_OPTS[k].includes(r[k]), `${k}=${r[k]}`); (seen[k] ??= new Set()).add(r[k]); }
    if (r.shape === 'hexagon') assert.equal(r.grid, 'hex');
  }
  for (const k of Object.keys(FREE_OPTS)) assert.equal(seen[k].size, FREE_OPTS[k].length, k);
  assert.deepEqual(resolveFree(FREE_DEFAULT), FREE_DEFAULT);
});
