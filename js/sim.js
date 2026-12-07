// Deterministic grid simulation. Pure functions, no DOM: the same actions always give the same result,
// which is what lets an echo replay a round and what lets tests verify every level's solution.
//
// Map legend
//   #  wall            .  floor          @  start (every version of you starts here)
//   %  exit            *  gem            o  box (push it; it holds plates and blocks lasers)
//   _  pit (you fall in; a box pushed in fills it)
//   a-d  plate         A-D  door, open while every plate of its letter is held (by anyone or a box)
//   > < ^ v  laser emitter, firing in that direction; it kills whoever it hits and stops at walls,
//            closed doors and boxes

export const DIRS = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] };
const EMIT = { '>': [1, 0], '<': [-1, 0], '^': [0, -1], v: [0, 1] };
export const MAX_ECHOES = 4;

export function parse(level) {
  const rows = level.map, h = rows.length, w = Math.max(...rows.map(r => r.length));
  const L = { w, h, tile: [], start: null, exit: null, boxes: [], plates: {}, doors: {}, lasers: [], pits: [], gem: null, steps: level.steps };
  for (let y = 0; y < h; y++) {
    L.tile.push([]);
    for (let x = 0; x < w; x++) {
      const ch = rows[y][x] || '#';
      let t = '.';
      if (ch === '#') t = '#';
      else if (ch === '@') L.start = [x, y];
      else if (ch === '%') { L.exit = [x, y]; t = '%'; }
      else if (ch === '*') L.gem = [x, y];
      else if (ch === 'o') L.boxes.push([x, y]);
      else if (ch === '_') { L.pits.push([x, y]); t = '_'; }
      else if (ch >= 'a' && ch <= 'd') { (L.plates[ch] ||= []).push([x, y]); t = ch; }
      else if (ch >= 'A' && ch <= 'D') { (L.doors[ch.toLowerCase()] ||= []).push([x, y]); t = ch; }
      else if (EMIT[ch]) { L.lasers.push({ x, y, d: EMIT[ch], ch }); t = 'L'; }
      L.tile[y].push(t);
    }
  }
  if (!L.start || !L.exit) throw new Error('level needs @ and %');
  return L;
}

const key = (x, y) => x + ',' + y;
const tileAt = (L, x, y) => (x < 0 || y < 0 || x >= L.w || y >= L.h ? '#' : L.tile[y][x]);

export function init(L, nActors) {
  const st = {
    tick: 0,
    actors: Array.from({ length: nActors }, () => ({ x: L.start[0], y: L.start[1], alive: true, blocked: false, fell: false })),
    boxes: L.boxes.map(([x, y]) => ({ x, y, gone: false })),
    filled: [], open: {}, gem: false, beams: [], dead: null, win: false, pushes: 0,
  };
  st.open = doorsOpen(L, st, {});
  st.beams = beams(L, st);
  kill(L, st);
  return st;
}

function clone(st) {
  return {
    ...st,
    actors: st.actors.map(a => ({ ...a, blocked: false })),
    boxes: st.boxes.map(b => ({ ...b })),
    filled: st.filled.slice(), open: { ...st.open },
  };
}

function boxAt(st, x, y) { return st.boxes.find(b => !b.gone && b.x === x && b.y === y); }
function actorAt(st, x, y) { return st.actors.some(a => a.alive && a.x === x && a.y === y); }
function doorClosed(L, st, x, y) { const t = tileAt(L, x, y); return t >= 'A' && t <= 'D' && !st.open[t.toLowerCase()]; }
function solid(L, st, x, y) { const t = tileAt(L, x, y); return t === '#' || t === 'L' || doorClosed(L, st, x, y); }

function doorsOpen(L, st, prev) {
  const o = {};
  for (const k in L.doors) {
    const held = (L.plates[k] || []).every(([x, y]) => actorAt(st, x, y) || boxAt(st, x, y));
    // a door can't shut on someone or something standing in it
    const jammed = prev[k] && L.doors[k].some(([x, y]) => actorAt(st, x, y) || boxAt(st, x, y));
    o[k] = (L.plates[k] || []).length > 0 && held || !!jammed;
  }
  return o;
}

function beams(L, st) {
  const out = [];
  for (const las of L.lasers) {
    let x = las.x, y = las.y; const cells = [];
    for (;;) {
      x += las.d[0]; y += las.d[1];
      if (solid(L, st, x, y) || boxAt(st, x, y)) break;
      cells.push([x, y]);
      if (actorAt(st, x, y)) break; // the first one hit shields whoever is behind
    }
    out.push({ from: [las.x, las.y], cells });
  }
  return out;
}

function kill(L, st) {
  const hot = new Set();
  for (const b of st.beams) for (const [x, y] of b.cells) hot.add(key(x, y));
  st.actors.forEach((a, i) => {
    if (a.alive && hot.has(key(a.x, a.y))) { a.alive = false; st.dead ||= { who: i, why: 'laser' }; }
  });
}

// One tick for everyone. actions[i] is 'U' 'D' 'L' 'R' or 'W' for actor i (oldest echo first, you last).
export function step(L, prev, actions) {
  const st = clone(prev);
  st.tick++;
  st.actors.forEach((a, i) => {
    const act = actions[i] || 'W';
    if (!a.alive || act === 'W' || !DIRS[act]) return;
    const [dx, dy] = DIRS[act], tx = a.x + dx, ty = a.y + dy;
    if (solid(L, st, tx, ty)) { a.blocked = true; return; }
    const b = boxAt(st, tx, ty);
    if (b) {
      const bx = tx + dx, by = ty + dy;
      if (solid(L, st, bx, by) || boxAt(st, bx, by) || actorAt(st, bx, by)) { a.blocked = true; return; }
      if (tileAt(L, bx, by) === '_' && !st.filled.includes(key(bx, by))) { b.gone = true; b.x = bx; b.y = by; st.filled.push(key(bx, by)); }
      else { b.x = bx; b.y = by; }
      st.pushes++;
    }
    a.x = tx; a.y = ty;
    if (tileAt(L, tx, ty) === '_' && !st.filled.includes(key(tx, ty))) { a.alive = false; a.fell = true; st.dead ||= { who: i, why: 'pit' }; }
  });
  st.open = doorsOpen(L, st, prev.open);
  st.beams = beams(L, st);
  kill(L, st);
  if (L.gem && st.actors.some(a => a.alive && a.x === L.gem[0] && a.y === L.gem[1])) st.gem = true;
  const me = st.actors[st.actors.length - 1];
  st.win = !st.dead && me.alive && me.x === L.exit[0] && me.y === L.exit[1];
  return st;
}

// Play one whole round: echoes replay their recordings while you play `mine`. Returns every state.
export function runRound(L, echoes, mine) {
  let st = init(L, echoes.length + 1);
  const states = [st];
  for (let t = 0; t < mine.length && !st.dead && !st.win; t++) {
    st = step(L, st, [...echoes.map(r => r[t] || 'W'), mine[t]]);
    states.push(st);
  }
  return states;
}

// Mirror a level left-right (used for daily variety). Solutions swap L and R.
export function mirror(level) {
  const flip = { '>': '<', '<': '>' };
  const w = Math.max(...level.map.map(r => r.length));
  return {
    ...level,
    map: level.map.map(r => [...r.padEnd(w, '#')].reverse().map(c => flip[c] || c).join('')),
    sol: level.sol.map(s => [...s].map(c => (c === 'L' ? 'R' : c === 'R' ? 'L' : c)).join('')),
  };
}
