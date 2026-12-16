// The Journey (a fixed sequence of seeded puzzles that introduces one idea
// at a time), the daily puzzle, and the free-play option tables.
import { makeRng } from './rng.js';
import { PITCH, OVERHANG, NO_LINES, NO_OWLS } from './topology.js';

const sq = (w, h, extra) => ({ grid: 'square', w, h, ...extra });
const hex = (w, h, extra) => ({ grid: 'hex', w, h, ...extra });
const comb = (d, extra) => ({ grid: 'hex', w: d, h: d, shape: 'hexagon', ...extra });
const tri = (w, h, extra) => ({ grid: 'tri', w, h, ...extra });
const oct = (w, h, extra) => ({ grid: 'oct', w, h, ...extra });
const cairo = (w, h, extra) => ({ grid: 'cairo', w, h, ...extra });
const rhomb = (w, h, extra) => ({ grid: 'rhomb', w, h, ...extra });
const floret = (w, h, extra) => ({ grid: 'floret', w, h, ...extra });
const kagome = (w, h, extra) => ({ grid: 'kagome', w, h, ...extra });
const court = (w, h, extra) => ({ grid: 'court', w, h, ...extra });
const snub = (w, h, extra) => ({ grid: 'snub', w, h, ...extra });
const penrose = (w, h, extra) => ({ grid: 'penrose', w, h, ...extra });

// level: how deep the reasoning has to go (1 one clue, 2 two clues, 3 anything).
// Chapter titles and blurbs are in the language files, as chapter.<id> and chapter.<id>.blurb.
// Saved progress is keyed by level id (`<chapter>-<n>`), so a chapter is never renamed and its
// levels are never reordered; new chapters can go anywhere. A chapter opens once half of the
// chapter named in `after` is done (default: the one before it). Chapters added in an update
// name an `after`, and so does the chapter that used to follow that one, so no chapter a
// player has already opened closes again.
export const CHAPTERS = [
  { id: 'meadow', levels: [
    sq(5, 5, { mines: 3, level: 1, guided: true }),
    sq(6, 6, { mines: 5, level: 1, guided: true }),
    sq(8, 8, { mines: 9, level: 1 }),
    sq(9, 9, { mines: 10, level: 2 }),
    sq(10, 10, { mines: 16, level: 2 }),
  ] },
  { id: 'honeycomb', levels: [
    comb(7, { mines: 6, level: 1 }),
    hex(8, 8, { mines: 11, level: 2 }),
    comb(11, { mines: 17, level: 2 }),
    hex(12, 11, { shape: 'ponds', density: 0.17, level: 3 }),
  ] },
  { id: 'beds', levels: [
    sq(6, 6, { mines: 7, level: 1, rules: { color: 'counts' } }),
    sq(8, 8, { density: 0.19, level: 2, rules: { color: 'counts' } }),
    comb(9, { density: 0.2, level: 2, rules: { color: 'counts' } }),
    sq(11, 11, { shape: 'round', density: 0.2, level: 3, rules: { color: 'counts' } }),
  ] },
  { id: 'rows', levels: [
    sq(6, 6, { density: 0.22, level: 1, rules: { lines: 1 } }),
    sq(8, 8, { density: 0.22, level: 2, rules: { lines: 0.7 } }),
    comb(9, { density: 0.22, level: 2, rules: { lines: 0.6 } }),
    sq(12, 10, { density: 0.22, level: 3, rules: { lines: 0.5 } }),
  ] },
  { id: 'twotone', levels: [
    sq(6, 6, { density: 0.2, level: 1, rules: { color: 'split' } }),
    sq(9, 9, { density: 0.22, level: 2, rules: { color: 'split' } }),
    hex(10, 9, { density: 0.24, level: 2, rules: { color: 'split' } }),
    sq(12, 12, { shape: 'diamond', density: 0.22, level: 3, rules: { color: 'split' } }),
  ] },
  { id: 'trellis', levels: [
    tri(9, 5, { density: 0.11, level: 1 }),
    tri(13, 7, { density: 0.13, level: 2 }),
    tri(17, 9, { density: 0.14, level: 2 }),
    tri(21, 10, { shape: 'round', density: 0.15, level: 3 }),
  ] },
  // Added in 1.1.
  { id: 'parquet', after: 'trellis', levels: [
    oct(5, 5, { mines: 5, level: 1 }),
    oct(7, 7, { density: 0.13, level: 2 }),
    oct(8, 8, { density: 0.15, level: 2, rules: { lines: 0.6 } }),
    oct(10, 10, { shape: 'round', density: 0.16, level: 3 }),
  ] },
  { id: 'cobbles', after: 'parquet', levels: [
    cairo(6, 6, { mines: 7, level: 1 }),
    cairo(8, 8, { density: 0.14, level: 2 }),
    cairo(9, 9, { density: 0.16, level: 2, rules: { color: 'counts' } }),
    cairo(12, 10, { shape: 'ponds', density: 0.17, level: 3 }),
  ] },
  // Added in 1.2.
  { id: 'blocks', after: 'cobbles', levels: [
    rhomb(6, 6, { mines: 4, level: 1 }),
    rhomb(8, 8, { density: 0.13, level: 2 }),
    rhomb(9, 9, { density: 0.15, level: 2, rules: { color: 'counts' } }),
    rhomb(11, 10, { shape: 'round', density: 0.16, level: 3 }),
  ] },
  { id: 'blossoms', after: 'blocks', levels: [
    floret(6, 6, { mines: 5, level: 1 }),
    floret(8, 8, { density: 0.14, level: 2 }),
    floret(9, 9, { density: 0.15, level: 2, rules: { owls: 0.25 } }),
    floret(11, 10, { shape: 'ponds', density: 0.17, level: 3 }),
  ] },
  { id: 'stars', after: 'blossoms', levels: [
    kagome(6, 6, { mines: 4, level: 1 }),
    kagome(8, 8, { density: 0.13, level: 2 }),
    kagome(9, 9, { density: 0.15, level: 2, rules: { color: 'split' } }),
    kagome(11, 10, { shape: 'round', density: 0.16, level: 3 }),
  ] },
  { id: 'courtyard', after: 'stars', levels: [
    court(6, 6, { mines: 5, level: 1 }),
    court(8, 8, { density: 0.14, level: 2 }),
    court(9, 9, { density: 0.15, level: 2, rules: { color: 'counts' } }),
    court(11, 10, { shape: 'diamond', density: 0.17, level: 3 }),
  ] },
  { id: 'mosaic', after: 'courtyard', levels: [
    snub(6, 6, { mines: 4, level: 1 }),
    snub(8, 8, { density: 0.12, level: 2 }),
    snub(9, 9, { density: 0.14, level: 2, rules: { color: 'twins' } }),
    snub(11, 10, { shape: 'ring', density: 0.15, level: 3 }),
  ] },
  { id: 'endless', after: 'mosaic', levels: [
    penrose(6, 6, { mines: 5, level: 1 }),
    penrose(8, 8, { density: 0.14, level: 2 }),
    penrose(10, 9, { density: 0.15, level: 2, rules: { owls: 0.25 } }),
    penrose(12, 10, { shape: 'round', density: 0.17, level: 3 }),
  ] },
  { id: 'owls', after: 'trellis', levels: [
    sq(7, 7, { density: 0.14, level: 1, rules: { owls: 0.25 } }),
    sq(9, 9, { density: 0.16, level: 2, rules: { owls: 0.3 } }),
    hex(10, 10, { density: 0.17, level: 2, rules: { owls: 0.3 } }),
    sq(12, 12, { shape: 'ponds', density: 0.17, level: 3, rules: { owls: 0.3 } }),
  ] },
  { id: 'twins', after: 'owls', levels: [
    sq(7, 7, { density: 0.14, level: 1, rules: { color: 'twins' } }),
    sq(9, 9, { density: 0.16, level: 2, rules: { color: 'twins' } }),
    comb(11, { density: 0.17, level: 2, rules: { color: 'twins' } }),
    tri(15, 8, { density: 0.13, level: 3, rules: { color: 'twins' } }),
  ] },
  { id: 'wild', levels: [
    comb(13, { density: 0.2, level: 3, rules: { color: 'counts', lines: 0.4 } }),
    sq(14, 12, { shape: 'ring', density: 0.2, level: 3, rules: { color: 'split', owls: 0.25 } }),
    tri(21, 11, { density: 0.15, level: 3, rules: { color: 'counts', lines: 0.6 } }),
    sq(16, 16, { shape: 'ponds', density: 0.17, level: 3, rules: { color: 'twins', lines: 0.4, owls: 0.2 } }),
    hex(16, 14, { density: 0.22, level: 3, rules: { color: 'split', lines: 0.4 } }),
    sq(30, 16, { mines: 99, level: 3 }),
  ] },
  // Added in 1.2: the new tiles with the rules together. Opens from The Wild Garden, the chapter before it.
  { id: 'beyond', levels: [
    rhomb(13, 12, { shape: 'round', density: 0.17, level: 3, rules: { color: 'counts', owls: 0.25 } }),
    floret(12, 11, { shape: 'ring', density: 0.2, level: 3, rules: { color: 'split' } }),
    kagome(12, 11, { shape: 'ponds', density: 0.15, level: 3, rules: { color: 'twins' } }),
    court(15, 14, { shape: 'diamond', density: 0.19, level: 3, rules: { color: 'split' } }),
    snub(12, 11, { shape: 'round', density: 0.16, level: 3, rules: { color: 'counts' } }),
    penrose(18, 12, { density: 0.19, level: 3, rules: { color: 'split', owls: 0.2 } }),
  ] },
];

export const LEVELS = [];
CHAPTERS.forEach((ch, ci) => ch.levels.forEach((spec, li) => {
  spec.noGuess = true;
  spec.minTier = Math.min(spec.level, 2);
  const lv = { id: `${ch.id}-${li + 1}`, chapter: ci, index: li, number: LEVELS.length + 1, spec, seed: `journey:${ch.id}:${li + 1}` };
  ch.levels[li] = lv;
  LEVELS.push(lv);
}));

export function isUnlocked(level, progress) {
  if (level.index > 0) return !!progress[CHAPTERS[level.chapter].levels[level.index - 1].id];
  if (level.chapter === 0) return true;
  const ch = CHAPTERS[level.chapter];
  const prev = (ch.after ? CHAPTERS.find((c) => c.id === ch.after) : CHAPTERS[level.chapter - 1]).levels;
  return prev.filter((l) => progress[l.id]).length >= Math.ceil(prev.length / 2);
}

const DAILY = [
  sq(12, 12, { density: 0.17 }),
  comb(13, { density: 0.18 }),
  tri(19, 10, { density: 0.14 }),
  sq(11, 11, { density: 0.2, rules: { color: 'counts' } }),
  comb(11, { density: 0.21, rules: { color: 'counts', lines: 0.4 } }),
  sq(11, 11, { density: 0.22, rules: { color: 'split' } }),
  hex(12, 11, { density: 0.23, rules: { color: 'split' } }),
  sq(12, 11, { density: 0.2, rules: { lines: 0.6 } }),
  sq(11, 11, { shape: 'round', density: 0.17, rules: { owls: 0.3 } }),
  hex(12, 12, { shape: 'ponds', density: 0.17, rules: { owls: 0.3 } }),
  sq(11, 11, { density: 0.16, rules: { color: 'twins' } }),
  comb(13, { density: 0.17, rules: { color: 'twins', lines: 0.3 } }),
  sq(13, 13, { shape: 'diamond', density: 0.18, rules: { lines: 0.5, owls: 0.2 } }),
  tri(19, 10, { density: 0.14, rules: { color: 'counts' } }),
];
// Gardens added in 1.1. They join the draw only from this date on, so every earlier day
// keeps the garden it had (players can replay past days from Records).
export const DAILY_V2_FROM = '2026-12-14';
const DAILY_V2 = [
  oct(9, 9, { density: 0.15 }),
  oct(9, 9, { density: 0.16, rules: { lines: 0.5 } }),
  oct(10, 10, { shape: 'round', density: 0.16, rules: { color: 'split' } }),
  cairo(10, 10, { density: 0.16 }),
  cairo(10, 10, { density: 0.16, rules: { color: 'counts' } }),
  cairo(11, 10, { shape: 'ponds', density: 0.16, rules: { owls: 0.25 } }),
];
// Gardens added in 1.2, from this date on; it must not be earlier than the day 1.2 goes live.
export const DAILY_V3_FROM = '2026-12-16';
const DAILY_V3 = [
  rhomb(10, 10, { density: 0.16 }),
  floret(10, 10, { density: 0.16, rules: { color: 'counts' } }),
  kagome(10, 10, { density: 0.15 }),
  court(10, 10, { density: 0.16, rules: { color: 'split' } }),
  snub(10, 10, { density: 0.14 }),
  penrose(11, 10, { shape: 'round', density: 0.16 }),
];

export const dateKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function dailyPuzzle(key = dateKey()) {
  const rng = makeRng('daily:' + key);
  return { spec: { ...rng.pick(key >= DAILY_V3_FROM ? DAILY.concat(DAILY_V2, DAILY_V3) : key >= DAILY_V2_FROM ? DAILY.concat(DAILY_V2) : DAILY), noGuess: true, level: 3, minTier: 2 }, seed: 'daily:' + key };
}

// ---- Free play ----
export const SIZES = {
  square: { s: [9, 9], m: [16, 16], l: [30, 16] },
  hex: { s: [9, 9], m: [14, 13], l: [24, 15] },
  tri: { s: [13, 7], m: [21, 10], l: [33, 14] },
  oct: { s: [7, 7], m: [11, 11], l: [20, 12] },   // about 85, 220 and 450 tiles, octagons and squares together
  cairo: { s: [7, 7], m: [11, 11], l: [20, 12] }, // about 85, 220 and 450 pentagons
};
for (const g of Object.keys(PITCH)) SIZES[g] = { s: [9, 9], m: [14, 13], l: [22, 15] }; // w × h is about the tile count
const COMB = { s: 9, m: 13, l: 19 };
const DENSITY = {
  square: { calm: 0.1235, standard: 0.15625, tricky: 0.20625 },
  hex: { calm: 0.12, standard: 0.16, tricky: 0.2 },
  tri: { calm: 0.1, standard: 0.13, tricky: 0.16 },
  oct: { calm: 0.11, standard: 0.14, tricky: 0.18 },
  cairo: { calm: 0.12, standard: 0.15, tricky: 0.19 },
  rhomb: { calm: 0.11, standard: 0.14, tricky: 0.17 },
  floret: { calm: 0.12, standard: 0.15, tricky: 0.19 },
  kagome: { calm: 0.11, standard: 0.14, tricky: 0.17 },
  court: { calm: 0.12, standard: 0.15, tricky: 0.18 },
  snub: { calm: 0.1, standard: 0.13, tricky: 0.16 },
  penrose: { calm: 0.12, standard: 0.15, tricky: 0.18 },
};

export const FREE_DEFAULT = {
  grid: 'square', shape: 'rect', size: 's', density: 'calm', color: 'none',
  lines: false, owls: false, noGuess: true, lives: 3,
};

// The free-play choices; their labels are opt.<option> and opt.<option>.<value> in the language files.
// Every one of them can also be 'random', which is settled afresh for each new garden.
export const FREE_OPTS = {
  grid: ['square', 'hex', 'tri', 'oct', 'cairo', 'rhomb', 'floret', 'kagome', 'court', 'snub', 'penrose'],
  size: ['s', 'm', 'l'],
  density: ['calm', 'standard', 'tricky'],
  shape: ['rect', 'hexagon', 'round', 'diamond', 'ring', 'ponds'],
  color: ['none', 'counts', 'split', 'twins'],
};
export function resolveFree(cfg, rnd = Math.random) {
  const out = { ...cfg };
  for (const [k, vals] of Object.entries(FREE_OPTS)) {
    if (out[k] !== 'random') continue;
    const ok = vals.filter((v) => v !== 'hexagon' || out.grid === 'hex'); // grid is settled first
    out[k] = ok[Math.floor(rnd() * ok.length)];
  }
  return out;
}

export function freeSpec(cfg, portrait = false) {
  const spec = { grid: cfg.grid, shape: cfg.shape, noGuess: cfg.noGuess, level: 3, rules: {} };
  if (cfg.grid !== 'hex' && cfg.shape === 'hexagon') spec.shape = 'rect';
  if (spec.shape === 'hexagon') spec.w = spec.h = COMB[cfg.size];
  else {
    [spec.w, spec.h] = SIZES[cfg.grid][cfg.size];
    if (portrait && spec.w > spec.h) [spec.w, spec.h] = [spec.h, spec.w];
  }
  spec.density = DENSITY[cfg.grid][cfg.density];
  if (cfg.color !== 'none') { spec.rules.color = cfg.color; if (cfg.color === 'split') spec.density *= 1.15; }
  if (cfg.lines && !NO_LINES.has(cfg.grid)) spec.rules.lines = 0.6;
  if (cfg.owls && !NO_OWLS.has(cfg.grid)) spec.rules.owls = 0.3;
  return spec;
}

// ---- Fitting a board to the screen ----
// How much room a board takes, in board units, with the margin the view adds and,
// for line clues, the labels past the board's ends.
function extent(grid, w, h, shape, lines) {
  const S = Math.sqrt(3) / 2, m = 0.6 + (lines ? 1.8 : 0);
  if (grid === 'hex' && shape === 'hexagon') return [w + m, (w - 1) * S + 2 / Math.sqrt(3) + m];
  if (grid === 'hex') return [w + (h > 1 ? 0.5 : 0) + m, (h - 1) * S + 2 / Math.sqrt(3) + m];
  if (grid === 'tri') return [(w + 1) * 0.75 + m, h * 1.5 * S + (lines ? 0.6 : m)];
  if (grid === 'oct') return [w * 1.5 + m, h * 1.5 + m];
  if (grid === 'cairo') return [w * 1.35 + 0.6, h * 1.35 + 0.6]; // never has row clues
  if (PITCH[grid]) return [w * PITCH[grid] + OVERHANG + 0.6, h * PITCH[grid] + OVERHANG + 0.6]; // nor have these
  return [w + m, h + m];
}
const combTiles = (d) => { const r = (d - 1) >> 1; return 3 * r * (r + 1) + 1; };

// Journey and daily boards are designed for a roomy screen. When one does not fit the room
// (cols × rows board units, e.g. a phone held upright), it is reshaped to fit: about as many
// tiles, taller or wider. A honeycomb shrinks if that loses little, and otherwise becomes a
// plain hexagon board. A fixed sleeper count follows the tile count. Boards that fit come back unchanged.
export function fitSpec(spec, room) {
  const lines = !!(spec.rules && spec.rules.lines), comb = spec.shape === 'hexagon';
  const fits = (w, h, shape) => { const [x, y] = extent(spec.grid, w, h, shape, lines); return x <= room.cols && y <= room.rows; };
  if (!room || fits(spec.w, spec.h, spec.shape)) return spec;
  const area = comb ? combTiles(spec.w) : spec.w * spec.h, aspect = comb ? 1 : spec.w / spec.h;
  const miss = (tiles) => Math.abs(tiles - area) / area;
  let best = null;
  const offer = (w, h, shape, score) => { if (!best || score < best.score) best = { w, h, shape, score }; };
  if (comb) for (let d = spec.w - 2; d >= 5; d -= 2) if (fits(d, d, 'hexagon')) { offer(d, d, 'hexagon', miss(combTiles(d)) - 0.15); break; }
  const shape = comb ? 'rect' : spec.shape;
  for (let w = 3; w <= spec.w * 3; w++)
    for (let h = 3; h <= spec.h * 3 && fits(w, h, shape); h++)
      offer(w, h, shape, miss(w * h) + 0.15 * Math.abs(Math.log(w / h / aspect)));
  if (!best) return spec;
  const out = { ...spec, w: best.w, h: best.h, shape: best.shape };
  if (spec.mines) out.mines = Math.max(1, Math.round((spec.mines * (best.shape === 'hexagon' ? combTiles(best.w) : best.w * best.h)) / area));
  return out;
}

// Which "how it works" cards a puzzle needs, in teaching order.
export function rulesOf(spec) {
  const r = spec.rules || {}, out = ['basics'];
  if (spec.grid !== 'square') out.push(spec.grid);
  if (r.color === 'counts') out.push('counts');
  if (r.lines) out.push('lines');
  if (r.color === 'split') out.push('split');
  if (r.owls && !NO_OWLS.has(spec.grid)) out.push('owls');
  if (r.color === 'twins') out.push('twins');
  return out;
}
