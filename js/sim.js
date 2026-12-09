// Deterministic grid simulation. Pure functions, no DOM: the same actions always give the same result,
// which is what lets an echo replay a round and what lets tests verify every level's solution.
//
// Map legend
//   #  wall            .  floor          @  start (every version of you starts here)
//   %  exit            *  gem            o  box (push it; it holds plates and blocks lasers)
//   _  pit (you fall in; a box pushed in fills it)
//   1-4  toggle switch: whoever (or whatever box) steps onto it flips door group a-d open/closed
//   =  crumbling floor: once someone or a box has stood on it, it falls in as soon as it is empty again
//   ~  rewind tile: an echo that steps onto it starts playing its tape backwards (each key reversed),
//      walking its moves back; stepping onto another one flips it forward again. Only echoes are affected.
//   a-d  plate         A-D  door, open while every plate of its letter is held (by anyone or a box)
//   > < ^ v  laser emitter, firing in that direction; it kills whoever it hits and stops at walls,
//            closed doors and boxes
//
// Level flags
//   observe: true  an echo you can see (same row or column, nothing solid or boxed in between, not on your
//                  own cell) is paused for that tick: its tape doesn't advance, so everything after it runs a
//                  tick later. Only the live you looks; echoes don't watch each other.
//   rule: 'all'   you only win when every echo is standing on the exit with you
//   rule: 'gem'   you only win once the gem has been picked up
//   wary: true     the reverse: each echo looks straight ahead (the way it last tried to move) until a wall,
//                  closed door or box. If the live you is in that line at the end of a tick, yesterday's you has
//                  seen today's you: a paradox. Bumping into a wall is how an echo turns without moving.

export const DIRS = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] };
const EMIT = { '>': [1, 0], '<': [-1, 0], '^': [0, -1], v: [0, 1] };
export const MAX_ECHOES = 4;

export function parse(level) {
  const rows = level.map, h = rows.length, w = Math.max(...rows.map(r => r.length));
  const L = { w, h, tile: [], start: null, exit: null, boxes: [], plates: {}, doors: {}, lasers: [], pits: [], gem: null, steps: level.steps, observe: !!level.observe, wary: !!level.wary,
    toggles: {}, crumble: [], rule: level.rule || null };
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
      else if (ch === '~') t = '~';
      else if (ch >= '1' && ch <= '4') { const k = 'abcd'[ch - 1]; (L.toggles[k] ||= []).push([x, y]); t = ch; }
      else if (ch === '=') { L.crumble.push([x, y]); t = '='; }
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
    actors: Array.from({ length: nActors }, () => ({ x: L.start[0], y: L.start[1], alive: true, blocked: false, fell: false, face: null })),
    boxes: L.boxes.map(([x, y]) => ({ x, y, gone: false })),
    filled: [], open: {}, gem: false, beams: [], dead: null, win: false, pushes: 0,
    // per echo: next tape cell to play, whether it was paused this tick, and which cell it just played (-1 = none)
    ptr: Array(nActors - 1).fill(0), frozen: Array(nActors - 1).fill(false), played: Array(nActors - 1).fill(-1),
    rev: Array(nActors - 1).fill(false), // playing backwards since a rewind tile
    sight: [], // wary rooms: the cells each echo is looking at
    tog: {},    // toggle-switch state per door group
    worn: [],   // crumbling cells someone has stood on
    broken: [], // crumbling cells that have fallen in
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
    ptr: st.ptr.slice(), frozen: st.frozen.map(() => false), played: st.played.map(() => -1),
    rev: st.rev.slice(), sight: [],
    tog: { ...st.tog }, worn: st.worn.slice(), broken: st.broken.slice(),
  };
}

function boxAt(st, x, y) { return st.boxes.find(b => !b.gone && b.x === x && b.y === y); }
function actorAt(st, x, y) { return st.actors.some(a => a.alive && a.x === x && a.y === y); }
function doorClosed(L, st, x, y) { const t = tileAt(L, x, y); return t >= 'A' && t <= 'D' && !st.open[t.toLowerCase()]; }
// an open hole: a pit, or crumbled floor, that no box has filled
function hole(L, st, x, y) {
  const k = key(x, y);
  return (tileAt(L, x, y) === '_' || st.broken.includes(k)) && !st.filled.includes(k);
}
function solid(L, st, x, y) { const t = tileAt(L, x, y); return t === '#' || t === 'L' || doorClosed(L, st, x, y); }

function doorsOpen(L, st, prev) {
  const o = {};
  for (const k in L.doors) {
    const held = (L.plates[k] || []).every(([x, y]) => actorAt(st, x, y) || boxAt(st, x, y));
    // a door can't shut on someone or something standing in it
    const jammed = prev[k] && L.doors[k].some(([x, y]) => actorAt(st, x, y) || boxAt(st, x, y));
    o[k] = (L.plates[k] || []).length > 0 && held || !!st.tog[k] || !!jammed;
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
    a.face = act; // you look where you try to go, even into a wall
    const [dx, dy] = DIRS[act], tx = a.x + dx, ty = a.y + dy;
    if (solid(L, st, tx, ty)) { a.blocked = true; return; }
    const b = boxAt(st, tx, ty);
    if (b) {
      const bx = tx + dx, by = ty + dy;
      if (solid(L, st, bx, by) || boxAt(st, bx, by) || actorAt(st, bx, by)) { a.blocked = true; return; }
      if (hole(L, st, bx, by)) { b.gone = true; b.x = bx; b.y = by; st.filled.push(key(bx, by)); }
      else { b.x = bx; b.y = by; }
      st.pushes++;
    }
    a.x = tx; a.y = ty;
    if (hole(L, st, tx, ty)) { a.alive = false; a.fell = true; st.dead ||= { who: i, why: 'pit' }; }
  });
  // toggle switches flip when someone or a box arrives on them
  const flip = (x, y) => { const t = tileAt(L, x, y); if (t >= '1' && t <= '4') { const k = 'abcd'[t - 1]; st.tog[k] = !st.tog[k]; } };
  st.actors.forEach((a, i) => { const b = prev.actors[i]; if (a.alive && (a.x !== b.x || a.y !== b.y)) flip(a.x, a.y); });
  st.boxes.forEach((b, i) => { const p = prev.boxes[i]; if (!b.gone && (b.x !== p.x || b.y !== p.y)) flip(b.x, b.y); });
  // crumbling floor: remember who stood where, and drop every worn cell that is empty now
  if (L.crumble.length) {
    const on = (x, y) => st.actors.some(a => a.alive && a.x === x && a.y === y) || boxAt(st, x, y);
    for (const [x, y] of L.crumble) {
      const k = key(x, y);
      if (st.broken.includes(k)) continue;
      if (on(x, y)) { if (!st.worn.includes(k)) st.worn.push(k); }
      else if (st.worn.includes(k)) st.broken.push(k);
    }
  }
  st.open = doorsOpen(L, st, prev.open);
  st.beams = beams(L, st);
  kill(L, st);
  if (L.wary) {
    const me = st.actors[st.actors.length - 1];
    for (let i = 0; i < st.actors.length - 1; i++) {
      const cells = sight(L, st, i); st.sight.push(cells);
      if (me.alive && cells.some(([x, y]) => x === me.x && y === me.y)) st.dead ||= { who: i, why: 'seen' };
    }
  }
  const me = st.actors[st.actors.length - 1];
  // only the live you can pick up the gem; echoes walk over it
  if (L.gem && me.alive && me.x === L.gem[0] && me.y === L.gem[1]) st.gem = true;
  st.win = !st.dead && me.alive && me.x === L.exit[0] && me.y === L.exit[1]
    && (L.rule !== 'gem' || st.gem)
    && (L.rule !== 'all' || st.actors.every(a => a.alive && a.x === L.exit[0] && a.y === L.exit[1]));
  return st;
}

// Can the live you (last actor) see actor a? Same row or column, a different cell, and nothing solid or a box in between.
export function sees(L, st, a) {
  const me = st.actors[st.actors.length - 1];
  if (!a.alive || !me.alive || (a.x === me.x && a.y === me.y)) return false;
  if (a.x !== me.x && a.y !== me.y) return false;
  const dx = Math.sign(a.x - me.x), dy = Math.sign(a.y - me.y);
  for (let x = me.x + dx, y = me.y + dy; x !== a.x || y !== a.y; x += dx, y += dy) if (solid(L, st, x, y) || boxAt(st, x, y)) return false;
  return true;
}

// What echo i is looking at: the cells straight ahead of it, up to a wall, closed door or box.
export function sight(L, st, i) {
  const a = st.actors[i], cells = [];
  if (!a.alive || !a.face) return cells;
  const [dx, dy] = DIRS[a.face];
  for (let x = a.x + dx, y = a.y + dy; !solid(L, st, x, y) && !boxAt(st, x, y); x += dx, y += dy) cells.push([x, y]);
  return cells;
}

const INV = { U: 'D', D: 'U', L: 'R', R: 'L', W: 'W' };

// One tick with echoes reading their tapes. Each echo plays the cell under its own tape pointer;
// in observe rooms an echo you can see at the start of the tick is paused instead.
export function advance(L, prev, echoes, mine) {
  const acts = [], ptr = prev.ptr.slice(), rev = prev.rev.slice(), frozen = [], played = [];
  echoes.forEach((tape, i) => {
    const hold = L.observe && sees(L, prev, prev.actors[i]);
    frozen.push(hold);
    if (hold) { acts.push('W'); played.push(-1); return; }
    if (rev[i]) { // rewinding: undo the previous cell
      if (ptr[i] > 0) { ptr[i]--; acts.push(INV[tape[ptr[i]]] || 'W'); played.push(ptr[i] < tape.length ? ptr[i] : -1); }
      else { acts.push('W'); played.push(-1); }
      return;
    }
    acts.push(tape[ptr[i]] || 'W'); played.push(ptr[i] < tape.length ? ptr[i] : -1); ptr[i]++;
  });
  const st = step(L, prev, [...acts, mine]);
  // an echo that just stepped onto a rewind tile turns its tape around
  echoes.forEach((_, i) => {
    const a = st.actors[i], b = prev.actors[i];
    if (a.alive && (a.x !== b.x || a.y !== b.y) && tileAt(L, a.x, a.y) === '~') rev[i] = !rev[i];
  });
  st.ptr = ptr; st.rev = rev; st.frozen = frozen; st.played = played;
  return st;
}

// Play one whole round: echoes replay their recordings while you play `mine`. Returns every state.
export function runRound(L, echoes, mine) {
  let st = init(L, echoes.length + 1);
  const states = [st];
  for (let t = 0; t < mine.length && !st.dead && !st.win; t++) {
    st = advance(L, st, echoes, mine[t]);
    states.push(st);
  }
  return states;
}

// Tape splicing. 'x' cuts the cell at pos (later cells move a tick earlier); 'w' inserts a wait at pos
// (later cells move a tick later; the last cell drops off the end). Tapes keep their length.
export function splice(tape, kind, pos) {
  return kind === 'x' ? tape.slice(0, pos) + tape.slice(pos + 1) + 'W' : (tape.slice(0, pos) + 'W' + tape.slice(pos)).slice(0, tape.length);
}

// The locked tapes a level starts with ("yesterday's tapes"), padded to the round length.
// withEdits applies the level's reference splices (sol.edits: [echo, 'x'|'w', cell]) as the solution uses them.
export function levelTapes(level, withEdits) {
  const t = (level.tapes || []).map(s => s.padEnd(level.steps, 'W'));
  if (withEdits) for (const [i, k, p] of level.edits || []) t[i] = splice(t[i], k, p);
  return t;
}

// Mirror a level left-right (used for daily variety). Solutions swap L and R.
export function mirror(level) {
  const flip = { '>': '<', '<': '>' };
  const w = Math.max(...level.map.map(r => r.length));
  const lr = s => [...s].map(c => (c === 'L' ? 'R' : c === 'R' ? 'L' : c)).join('');
  return {
    ...level,
    map: level.map.map(r => [...r.padEnd(w, '#')].reverse().map(c => flip[c] || c).join('')),
    sol: level.sol.map(lr),
    ...(level.tapes ? { tapes: level.tapes.map(lr) } : {}),
    ...(level.tut ? { tut: level.tut.map(lr) } : {}),
  };
}
