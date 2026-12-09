// New-player guide: an interactive coach (spotlight + speech bubble, advanced by doing the thing)
// and a paged "owner's manual" styled like an old VCR booklet.
import { t, onLang } from './i18n.js';
import { Renderer } from './render.js';
import { DEMOS, playTake } from './demos.js';
import { sees } from './sim.js';

const $ = s => document.querySelector(s);
let api = null; // { state, save, levelOpen, sfx, theme, duck, play, simulate, guide3d, refit } from game.js

/* ---------- coach ---------- */
// Each script runs the first time its room starts. The bubble sits just above the deck (the room is fitted
// above it, so nothing is covered), and the room itself shows where to go: a bouncing arrow over the goal
// and glowing footprints along the room's reference solution, with the key for the next step lit.
//
// Step fields
//   text    i18n key of the explanation
//   next    wait for the "next" button          until   wait for a game event: move, record, cutOn, splice,
//                                                       cutOff, freeze, rewind, drop, win, or 'goal' (you reach
//                                                       the goal; goal 'end' = the end of the route)
//   goal    arrow over: exit | plate | gem | rw (rewind tile) | switch | crumble | echo | end
//   route   footprints along this round's reference solution, up to the goal, and the next key lit
//   target  a deck element to ring (string or function of the room)      tap   add a tapping hand on it
//   read    an explanation step: the deck dims around the target (the room stays bright)
const cutCell = P => { const [i, , c] = P.def.edits[0]; return `#tracks .trk[data-e="${i}"] i[data-c="${c}"]`; };
const SCRIPTS = {
  '1-1': { key: 't1', steps: [
    { text: 'g.1a', goal: 'exit', next: true, read: true },
    { text: 'g.1b', route: true, goal: 'exit', until: 'move' },
    { text: 'g.1c', target: '#tracks .trk.me', next: true, read: true },
    { text: 'g.1d', target: '#lcd', next: true, read: true },
    { text: 'g.1e', route: true, goal: 'exit', until: 'win' },
  ] },
  '1-2': { key: 't2', steps: [
    { text: 'g.2a', route: true, goal: 'plate', until: 'goal' },
    { text: 'g.2b', target: '#bRecord', tap: true, until: 'record' },
    { text: 'g.2c', target: '#tracks .trk:first-child', next: true, read: true },
    { text: 'g.2d', target: '#bUndo', next: true, read: true },
    { text: 'g.2e', route: true, goal: 'exit', until: 'win' },
  ] },
  '1-5': { key: 't15', steps: [
    { text: 'g.15a', goal: 'gem', next: true, read: true },
  ] },
  '2-4': { key: 't24', steps: [
    { text: 'g.24a', goal: 'switch', next: true, read: true },
    { text: 'g.24b', route: true, goal: 'exit', until: 'win' },
  ] },
  '2-5': { key: 't25', steps: [
    { text: 'g.25a', goal: 'crumble', next: true, read: true },
    { text: 'g.25b', route: true, goal: 'plate', until: 'goal' },
    { text: 'g.8d', target: '#bRecord', tap: true, until: 'record' },
    { text: 'g.25c', route: true, goal: 'exit', until: 'win' },
  ] },
  '5-1': { key: 't5', steps: [
    { text: 'g.5a', target: '#tracks .trk.lk', next: true, read: true },
    { text: 'g.5b', target: '#bCut', tap: true, until: 'cutOn' },
    { text: 'g.5c', target: cutCell, tap: true, until: 'splice' },
    { text: 'g.5d', target: '#cutDone', tap: true, until: 'cutOff' },
    { text: 'g.5e', route: true, goal: 'exit', until: 'win' },
  ] },
  '6-1': { key: 't6', steps: [
    { text: 'g.6a', goal: 'echo', next: true, read: true },
    { text: 'g.6b', route: true, until: 'freeze' },
    { text: 'g.6c', target: '#tracks .trk.eye', next: true, read: true },
    { text: 'g.6d', route: true, goal: 'exit', until: 'win' },
  ] },
  '8-1': { key: 't8', steps: [
    { text: 'g.8a', goal: 'plate', next: true, read: true },
    { text: 'g.8b', route: true, goal: 'end', until: 'goal' },
    { text: 'g.8d', target: '#bRecord', tap: true, until: 'record' },
    { text: 'g.8c', route: true, goal: 'exit', until: 'win' },
  ] },
  '9-1': { key: 't9', steps: [
    { text: 'g.9a', goal: 'rw', next: true, read: true },
    { text: 'g.9b', goal: 'rw', until: 'record' },
    { text: 'g.9h', until: 'rewind' },
    { text: 'g.9c', target: '#tracks .trk.rw', next: true, read: true },
    { text: 'g.9e', target: '#bDrop', tap: true, until: 'drop' },
    { text: 'g.9d', route: true, goal: 'end', until: 'goal' },
    { text: 'g.8d', target: '#bRecord', tap: true, until: 'record' },
    { text: 'g.9g', route: true, goal: 'exit', until: 'win' },
  ] },
};

let run = null, raf = 0; // { script, i }
let plan = null;          // this step's route: { cells, next, n, m, off, at }
const KEYCAP = { U: '↑', D: '↓', L: '←', R: '→', W: '␣' };
const touch = () => matchMedia('(pointer: coarse)').matches;
const visible = el => el && !el.hidden && el.offsetParent !== null && el.getBoundingClientRect().width > 0;
const step = () => run.script.steps[run.i];

// where the arrow goes, in room cells
function goalCell(g, P, st) {
  const L = P.L;
  if (g === 'exit') return L.exit;
  if (g === 'gem') return L.gem;
  if (g === 'plate') { const k = Object.keys(L.plates)[0]; return k ? L.plates[k][0] : null; }
  if (g === 'echo') { const a = st.actors[0]; return st.actors.length > 1 ? [a.x, a.y] : null; }
  if (g === 'switch') { const k = Object.keys(L.toggles)[0]; return k ? L.toggles[k][0] : null; }
  if (g === 'crumble') return L.crumble[0] || null;
  if (g === 'rw') { for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) if (L.tile[y][x] === '~') return [x, y]; }
  return null;
}

// follow this round's reference solution from where you are; off = you left it (undo gets you back)
function makePlan(s, P) {
  // the coach follows the room's tutorial route when it has one (the reference solution may be the cleverer star route)
  const sol = (P.def.tut || P.def.sol)[P.echoes.length - P.locked];
  if (!s.route || !sol) return null;
  if (!sol.startsWith(P.mine)) return { off: true };
  const states = api.simulate(sol), me = i => { const a = states[Math.min(i, states.length - 1)].actors.at(-1); return [a.x, a.y]; };
  let m = sol.length;
  const gc = s.goal && s.goal !== 'end' ? goalCell(s.goal, P, states[0]) : null;
  if (gc) for (let i = 1; i < states.length; i++) { const [x, y] = me(i); if (x === gc[0] && y === gc[1]) { m = i; break; } }
  const k = P.mine.length, cells = [];
  for (let i = k + 1; i <= m; i++) cells.push(me(i));
  return { cells, next: k < m ? sol[k] : null, n: Math.min(k, m), m, done: k >= m };
}

function refresh() {
  if (!run) return;
  const s = step(), P = api.play(); if (!P) return;
  plan = makePlan(s, P);
  const st = P.states[P.states.length - 1];
  const arrow = plan && plan.off ? null : s.goal === 'end' ? (plan && plan.cells.length ? plan.cells[plan.cells.length - 1] : null) : s.goal ? goalCell(s.goal, P, st) : null;
  api.guide3d({ arrow, feet: plan && !plan.off ? plan.cells : [] });
  // the action line under the explanation: which key next, how far along, or how to get back on the path
  const act = $('#coachAct'), keys = $('#coachKeys');
  let line = '';
  if (plan && plan.off) line = t('ga.off');
  else if (plan && plan.next) line = t('ga.step', { k: KEYCAP[plan.next] }) + (plan.m > 1 ? ` (${plan.n}/${plan.m})` : '') + (touch() ? '' : ' · ' + t('ga.keys')); // on touch the lit D-pad button says it
  act.textContent = line; act.hidden = !line; act.classList.toggle('off', !!(plan && plan.off));
  keys.hidden = !(plan && plan.next) || touch();
  act.parentNode.hidden = act.hidden && keys.hidden;
  keys.querySelectorAll('[data-k]').forEach(b => b.classList.toggle('on', plan && b.dataset.k === plan.next));
  document.querySelectorAll('.dpad .gl').forEach(b => b.classList.remove('gl'));
  if (plan && plan.next) document.querySelector(`.dpad [data-dir="${plan.next}"]`)?.classList.add('gl');
  // reaching the goal (or the end of the route) moves on by itself
  if (s.until === 'goal') {
    const me = st.actors[st.actors.length - 1], gc = s.goal === 'end' ? null : goalCell(s.goal, P, st);
    if ((gc && me.x === gc[0] && me.y === gc[1]) || (s.goal === 'end' && plan && plan.done)) { setTimeout(() => run && step() === s && advance(), 250); }
  }
  api.refit();
}

function place() {
  if (!run) return;
  const s = step(), dim = $('#coachDim'), hole = $('#coachHole'), hand = $('#coachHand'), bub = $('#coachBubble');
  const sel = plan && plan.off ? '#bUndo' : typeof s.target === 'function' ? s.target(api.play()) : s.target;
  const el = sel ? document.querySelector(sel) : null, r = visible(el) ? el.getBoundingClientRect() : null;
  const dock = $('#dock').getBoundingClientRect();
  // the bubble rides just above the deck
  bub.style.left = Math.max(12, Math.min(innerWidth - bub.offsetWidth - 12, dock.left + dock.width / 2 - bub.offsetWidth / 2)) + 'px';
  // on touch screens the D-pad floats above the deck: sit above it too
  const pad = document.querySelector('.dpad'), base = visible(pad) ? Math.min(dock.top, pad.getBoundingClientRect().top) : dock.top;
  const top = Math.max(8, base - bub.offsetHeight - 10);
  if (top !== place.top) { place.top = top; bub.style.top = top + 'px'; api.refit(); } // keep the room fitted above it
  // reading steps dim only the deck, around the target; the room is never covered
  dim.hidden = !s.read;
  if (s.read) Object.assign(dim.style, { left: dock.left + 'px', top: dock.top + 'px', width: dock.width + 'px', height: dock.height + 'px' });
  hole.hidden = !r;
  if (r) {
    const ox = s.read ? dock.left : 0, oy = s.read ? dock.top : 0;
    const host = s.read ? dim : $('#coach'); if (hole.parentNode !== host) host.append(hole);
    Object.assign(hole.style, { position: s.read ? 'absolute' : 'fixed', left: r.left - ox - 5 + 'px', top: r.top - oy - 5 + 'px', width: r.width + 10 + 'px', height: r.height + 10 + 'px' });
    hole.classList.toggle('shade', !!s.read);
  }
  hand.hidden = !(r && (s.tap || (plan && plan.off)));
  if (!hand.hidden) Object.assign(hand.style, { left: r.left + r.width / 2 - 6 + 'px', top: r.top + r.height / 2 + 'px' });
  raf = requestAnimationFrame(place); // targets move when the deck re-renders
}

function show() {
  const s = step(), n = run.script.steps.length;
  $('#coach').hidden = false; document.body.classList.add('coaching');
  $('#coachText').textContent = t(s.text);
  $('#coachN').textContent = run.i + 1 + ' / ' + n;
  $('#coachNext').hidden = !s.next;
  $('#coachNext').textContent = t(run.i === n - 1 ? 'gDone' : 'gNext');
  refresh();
  cancelAnimationFrame(raf); place();
}

function finish(done) {
  if (run && done) { api.state().tut[run.script.key] = 1; api.save(); }
  run = null; plan = null; cancelAnimationFrame(raf);
  $('#coach').hidden = true; document.body.classList.remove('coaching');
  document.querySelectorAll('.dpad .gl').forEach(b => b.classList.remove('gl'));
  api?.guide3d({ arrow: null, feet: [] }); api?.refit();
}

function advance() {
  run.i++;
  if (run.i >= run.script.steps.length) finish(true); else { api.sfx('ui'); show(); }
}

export const Guide = {
  init(a) {
    api = a;
    $('#coachNext').addEventListener('click', () => run && advance());
    $('#coachSkip').addEventListener('click', () => { if (run) { api.sfx('ui'); finish(true); } });
    $('#coachKeys').innerHTML = ['U', 'L', 'W', 'R', 'D'].map(k => `<b data-k="${k}" class="k${k}">${KEYCAP[k]}</b>`).join('');
    onLang(() => { if (run) show(); if (!$('#manual').hidden) renderPage(); });
    Manual.wire();
  },
  // called whenever a room starts
  level(id) {
    if (run) finish(false);
    const s = SCRIPTS[id];
    if (s && !api.state().tut[s.key]) { run = { script: s, i: 0 }; setTimeout(() => run && show(), 400); }
  },
  // game events; 'refresh' = the round changed (move, undo, reset), so redraw the route
  emit(ev) {
    if (!run) return;
    if (ev === 'win') { finish(true); return; }
    if (step().until === ev) { advance(); return; }
    refresh();
  },
  active: () => !!run,
  reset() { api.state().tut = {}; api.save(); },
  replay(id) { finish(false); Guide.level(id); },
};

/* ---------- manual ---------- */
// Each page plays a little scripted room in real 3D, like a demo tape in the VCR (see demos.js).
const PAGES = [{ k: 1 }, { k: 2 }, { k: 3 }, { k: 4 }, { k: 5 }, { k: 6 }, { k: 7 }, { k: 15, lock: '1-5' }, { k: 13, lock: '2-4' }, { k: 14, lock: '2-5' },
  { k: 8, lock: '5-1' }, { k: 9, lock: '6-1' },
  { k: 11, lock: '8-1' }, { k: 12, lock: '9-1' }, { k: 10 }];
const ARW = { U: '↑', D: '↓', L: '←', R: '→', W: '·' };
const TICK = 480, HOLD = 4; // ms per step; steps to hold the last frame before the next take
const hex = n => '#' + n.toString(16).padStart(6, '0');
const pad2 = n => String(n).padStart(2, '0');

let view = null; // the manual's own renderer, made on first open
let vid = null;  // { takes, ti, cur: playTake result, tick, hold, playing, timer, mapKey }

function tv() {
  if (!view) { view = new Renderer(document.createElement('div')); view.paused = true; }
  return view;
}

function loadTake(ti) {
  const tk = vid.takes[ti], r = tv(), th = api.theme();
  vid.ti = ti; vid.cur = playTake(tk); vid.tick = 0; vid.hold = 0;
  const key = tk.map.join('/');
  if (r.th !== th) { r.th = th; vid.mapKey = null; }
  if (vid.mapKey !== key) { r.load(vid.cur.L); vid.mapKey = key; }
  r.setActors(vid.cur.echoes.length + 1);
  r.setState(vid.cur.states[0], true);
  osd();
}

function stepVid() {
  const c = vid.cur;
  if (vid.tick < c.states.length - 1) { vid.tick++; view.setState(c.states[vid.tick]); }
  else if (++vid.hold > HOLD) { loadTake((vid.ti + 1) % vid.takes.length); return; }
  osd();
}

function play(on) {
  vid.playing = on; clearInterval(vid.timer);
  if (on) vid.timer = setInterval(stepVid, TICK);
  const b = $('#vPlay');
  b.textContent = on ? '❚❚' : '▶'; b.setAttribute('aria-label', t(on ? 'v.pause' : 'v.play'));
  $('#vMode').textContent = on ? '▶ PLAY' : '❚❚ PAUSE';
  $('#vTv').classList.toggle('still', !on);
}

function stopVid() { if (vid) clearInterval(vid.timer); vid = null; if (view) view.paused = true; }

// the overlay on the picture: timecode, take caption, end card, star lamps, tape tracks
function osd() {
  const tk = vid.takes[vid.ti], c = vid.cur, st = c.states[vid.tick], last = vid.tick === c.states.length - 1;
  $('#vTc').textContent = 'SP 0:00:' + pad2(vid.tick);
  $('#vTake').textContent = tk.label ? t(tk.label) : '';
  $('#vBar').style.width = (vid.tick / (c.states.length - 1)) * 100 + '%';
  const end = last && c.how !== 'end' ? c.how : '';
  $('#vEnd').textContent = end ? t('v.' + end) : '';
  $('#vEnd').className = 'vend' + (end ? ' on ' + end : '');
  if (tk.stars) {
    const lit = [last && st.win, last && st.win && vid.tick <= tk.stars, st.gem];
    $('#vStars').innerHTML = ['v.s1', 'v.s2', 'v.s3'].map((k, i) => `<span class="${lit[i] ? 'on' : ''}"><b>★</b>${t(k, { n: tk.stars })}</span>`).join('');
  }
  if (tk.strip) strip(tk, c, st);
}

function strip(tk, c, st) {
  const N = tk.me.length, cols = api.theme().echoes, live = vid.tick < c.states.length - 1;
  const rows = c.echoes.map((tape, i) => {
    const done = new Set(), bk = new Set();
    for (let s = 1; s <= vid.tick; s++) { const p = c.states[s].played[i]; if (p >= 0) { done.add(p); if (c.states[s].actors[i].blocked) bk.add(p); } }
    const eye = c.L.observe && live && sees(c.L, st, st.actors[i]), lk = !!tk.cut, rw = st.rev[i];
    const now = rw ? st.ptr[i] - 1 : st.ptr[i];
    const cells = Array.from({ length: N }, (_, j) => `<i class="${done.has(j) ? 'p' : ''}${live && j === now ? ' now' : ''}${bk.has(j) ? ' bk' : ''}${lk && tk.cut[0] === i && tk.cut[1] === j ? ' cutat' : ''}">${ARW[tape[j]] || ''}</i>`).join('');
    return `<div class="trk${lk ? ' lk' : ''}${eye ? ' eye' : ''}${rw ? ' rw' : ''}" style="--c:${hex(cols[i % 4])}"><span class="th">${eye ? '⏸' : rw ? '⏪' : lk ? t('trkY', { n: i + 1 }) : i + 1}</span><div class="cells">${cells}</div></div>`;
  }).join('');
  const me = Array.from({ length: N }, (_, j) => `<i class="${j < vid.tick ? 'p' : ''}${live && j === vid.tick ? ' now' : ''}">${ARW[tk.me[j]] || ''}</i>`).join('');
  const box = $('#vTracks');
  box.style.setProperty('--n', N);
  box.innerHTML = rows + `<div class="trk me"><span class="th">${t('trkYou')}</span><div class="cells">${me}</div></div>`;
}

let page = 0;
function renderPage() {
  const p = PAGES[page], locked = p.lock && !api.levelOpen(p.lock), takes = DEMOS[p.k];
  stopVid();
  $('#manPage').innerHTML = `<div class="pg-num">P.${String(page + 1).padStart(2, '0')}</div>
    <h2 id="manT">${t('m.' + p.k + '.t')}</h2>
    ${locked ? `<div class="pg-lock"><span>🔒</span><p>${t('m.lock', { n: p.lock })}</p></div>`
      : `<figure class="pg-fig vcr">
          <div class="vtv" id="vTv">
            <div class="vosd"><span id="vMode">▶ PLAY</span><span id="vTc">SP 0:00:00</span></div>
            <span class="vtake" id="vTake"></span><div class="vend" id="vEnd"></div>
            ${takes[0].stars ? '<div class="vstars" id="vStars"></div>' : ''}
          </div>
          <div class="vctl">
            <button type="button" id="vPlay" class="vbtn"></button>
            <button type="button" id="vRe" class="vbtn" aria-label="${t('v.replay')}" title="${t('v.replay')}">⟲</button>
            <div class="vprog"><i id="vBar"></i></div>
          </div>
          ${takes.some(x => x.strip) ? '<div class="vtracks" id="vTracks"></div>' : ''}
        </figure><ul class="pg-txt">${t('m.' + p.k + '.b').split('|').map(s => `<li>${s}</li>`).join('')}</ul>`}`;
  $('#manDots').innerHTML = PAGES.map((q, i) => `<button type="button" class="dot${i === page ? ' on' : ''}" data-p="${i}" aria-label="P.${i + 1}">${i + 1}</button>`).join('');
  $('#manPrev').disabled = page === 0; $('#manNext').disabled = page === PAGES.length - 1;
  if (locked || $('#manual').hidden) return;
  const r = tv(); r.attach($('#vTv')); r.paused = false;
  vid = { takes, ti: 0, mapKey: null };
  loadTake(0); play(true);
  $('#vPlay').addEventListener('click', () => play(!vid.playing));
  $('#vRe').addEventListener('click', () => { loadTake(0); play(true); });
}

export const Manual = {
  open(p = page) { page = p; $('#manual').hidden = false; api.duck?.(true); renderPage(); api.sfx('ui'); $('#manX').focus({ preventScroll: true }); },
  close() { $('#manual').hidden = true; stopVid(); api.duck?.(false); },
  isOpen: () => !$('#manual').hidden,
  wire() {
    $('#manX').addEventListener('click', () => Manual.close());
    $('#manual').addEventListener('click', e => { if (e.target.id === 'manual') Manual.close(); });
    $('#manPrev').addEventListener('click', () => { if (page > 0) { page--; api.sfx('ui'); renderPage(); } });
    $('#manNext').addEventListener('click', () => { if (page < PAGES.length - 1) { page++; api.sfx('ui'); renderPage(); } });
    $('#manDots').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) { page = +b.dataset.p; api.sfx('ui'); renderPage(); } });
    $('#manual').addEventListener('keydown', e => {
      if (e.key === 'Escape') Manual.close();
      if (e.key === 'ArrowLeft') $('#manPrev').click();
      if (e.key === 'ArrowRight') $('#manNext').click();
      if (e.key === ' ' && vid && e.target.tagName !== 'BUTTON') { e.preventDefault(); play(!vid.playing); }
      e.stopPropagation();
    });
  },
};
