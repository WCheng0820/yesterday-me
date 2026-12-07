// New-player guide: an interactive coach (spotlight + speech bubble, advanced by doing the thing)
// and a paged "owner's manual" styled like an old VCR booklet.
import { t, onLang } from './i18n.js';

const $ = s => document.querySelector(s);
let api = null; // { state, save, levelOpen, sfx } from game.js

/* ---------- coach ---------- */
// Each script runs the first time its room starts. A step either waits for "next" or for a game event:
// move, plate (you stepped on a plate), record, cutOn, splice, cutOff, freeze, win.
// soft steps don't dim the screen, so the player can play while reading.
const SCRIPTS = {
  '1-1': { key: 't1', steps: [
    { text: 'g.1a', next: true },
    { text: 'g.1b', target: '.dpad', until: 'move', soft: true },
    { text: 'g.1c', target: '#tracks .trk.me', next: true },
    { text: 'g.1d', target: '#lcd', next: true },
    { text: 'g.1e', until: 'win', soft: true },
  ] },
  '1-2': { key: 't2', steps: [
    { text: 'g.2a', until: 'plate', soft: true },
    { text: 'g.2b', target: '#bRecord', until: 'record' },
    { text: 'g.2c', target: '#tracks .trk:first-child', next: true },
    { text: 'g.2d', target: '#bUndo', next: true },
    { text: 'g.2e', until: 'win', soft: true },
  ] },
  '5-1': { key: 't5', steps: [
    { text: 'g.5a', target: '#tracks .trk.lk', next: true },
    { text: 'g.5b', target: '#bCut', until: 'cutOn' },
    { text: 'g.5c', target: '#cutbar', until: 'splice' },
    { text: 'g.5d', target: '#cutDone', until: 'cutOff' },
    { text: 'g.5e', until: 'win', soft: true },
  ] },
  '6-1': { key: 't6', steps: [
    { text: 'g.6a', next: true },
    { text: 'g.6b', until: 'freeze', soft: true },
    { text: 'g.6c', target: '#tracks .trk.eye', next: true },
    { text: 'g.6d', until: 'win', soft: true },
  ] },
};

let run = null, raf = 0; // { script, i }

const visible = el => el && !el.hidden && el.offsetParent !== null && el.getBoundingClientRect().width > 0;

function place() {
  if (!run) return;
  const step = run.script.steps[run.i], hole = $('#coachHole'), bub = $('#coachBubble');
  const el = step.target ? document.querySelector(step.target) : null;
  const r = visible(el) ? el.getBoundingClientRect() : null;
  $('#coach').classList.toggle('soft', !!step.soft);
  $('#coach').classList.toggle('lit', !!r);
  if (r) Object.assign(hole.style, { left: r.left - 6 + 'px', top: r.top - 6 + 'px', width: r.width + 12 + 'px', height: r.height + 12 + 'px' });
  // bubble: above a target in the lower half, below one in the upper half, otherwise under the label sticker
  const bw = bub.offsetWidth, bh = bub.offsetHeight, W = innerWidth, H = innerHeight;
  let x, y;
  if (r) {
    x = Math.min(W - bw - 12, Math.max(12, r.left + r.width / 2 - bw / 2));
    y = r.top > H / 2 ? r.top - bh - 18 : r.bottom + 18;
  } else { x = (W - bw) / 2; y = step.soft ? Math.max(90, H * 0.12) : H * 0.32; }
  bub.style.left = x + 'px'; bub.style.top = Math.max(12, Math.min(H - bh - 12, y)) + 'px';
  raf = requestAnimationFrame(place); // targets move when the deck re-renders
}

function show() {
  const step = run.script.steps[run.i], n = run.script.steps.length;
  $('#coach').hidden = false;
  $('#coachText').textContent = t(step.text);
  $('#coachN').textContent = run.i + 1 + ' / ' + n;
  $('#coachNext').hidden = !step.next;
  $('#coachNext').textContent = t(run.i === n - 1 ? 'gDone' : 'gNext');
  cancelAnimationFrame(raf); place();
}

function finish(done) {
  if (run && done) { api.state().tut[run.script.key] = 1; api.save(); }
  run = null; cancelAnimationFrame(raf); $('#coach').hidden = true;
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
    onLang(() => { if (run) show(); if (!$('#manual').hidden) renderPage(); });
    Manual.wire();
  },
  // called whenever a room starts
  level(id) {
    if (run) finish(false);
    const s = SCRIPTS[id];
    if (s && !api.state().tut[s.key]) { run = { script: s, i: 0 }; setTimeout(() => run && show(), 400); }
  },
  emit(ev) {
    if (!run) return;
    const step = run.script.steps[run.i];
    if (ev === 'win') { finish(true); return; }
    if (step.until === ev) advance();
  },
  active: () => !!run,
  reset() { api.state().tut = {}; api.save(); },
  replay(id) { finish(false); Guide.level(id); },
};

/* ---------- manual ---------- */
// Little map diagrams: # wall, . floor, @ you, e echo, a plate, A closed door, O open door, o box, _ pit,
// > laser (beam fills - cells), * gem, % exit, : footprints, ! bump/paradox mark, p pause mark.
function grid(rows) {
  const S = 26, w = Math.max(...rows.map(r => r.length)) * S, h = rows.length * S;
  let g = '';
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    const X = x * S, Y = y * S, cx = X + S / 2, cy = Y + S / 2;
    g += c === '#' ? `<rect class="wall" x="${X}" y="${Y}" width="${S}" height="${S}"/>` : `<rect class="floor" x="${X}" y="${Y}" width="${S}" height="${S}"/>`;
    const draw = {
      '@': `<circle class="me" cx="${cx}" cy="${cy}" r="8"/>`,
      e: `<circle class="echo" cx="${cx}" cy="${cy}" r="8"/>`,
      a: `<circle class="plate" cx="${cx}" cy="${cy}" r="9"/>`,
      A: `<rect class="door" x="${X + 3}" y="${Y + 3}" width="${S - 6}" height="${S - 6}" rx="2"/>`,
      O: `<rect class="door open" x="${X + 3}" y="${Y + 3}" width="${S - 6}" height="${S - 6}" rx="2"/>`,
      o: `<rect class="box" x="${X + 4}" y="${Y + 4}" width="${S - 8}" height="${S - 8}" rx="2"/>`,
      _: `<rect class="pit" x="${X + 2}" y="${Y + 2}" width="${S - 4}" height="${S - 4}" rx="3"/>`,
      '>': `<path class="laser" d="M${X + 5} ${Y + 6}L${X + S - 5} ${cy}L${X + 5} ${Y + S - 6}z"/>`,
      '-': `<rect class="beam" x="${X}" y="${cy - 2}" width="${S}" height="4"/>`,
      '*': `<path class="gem" d="M${cx} ${Y + 5}L${X + S - 6} ${cy}L${cx} ${Y + S - 5}L${X + 6} ${cy}z"/>`,
      '%': `<circle class="exit" cx="${cx}" cy="${cy}" r="8"/>`,
      ':': `<circle class="foot" cx="${cx}" cy="${cy}" r="2.5"/>`,
      '!': `<circle class="echo" cx="${cx}" cy="${cy}" r="8"/><text class="mk bad" x="${cx}" y="${cy - 10}">!</text>`,
      p: `<circle class="echo" cx="${cx}" cy="${cy}" r="8"/><text class="mk pz" x="${cx}" y="${cy - 10}">II</text>`,
    }[c];
    if (draw) g += draw;
  }));
  return `<svg class="ill" viewBox="0 -12 ${w} ${h + 12}" role="img" aria-hidden="true">${g}</svg>`;
}
// a strip of tape cells, like the deck's tracks; marks: {cut: idx} draws scissors, {now: idx} highlights
function tape(cells, { now = -1, cut = -1, label = '1' } = {}) {
  const S = 22, A = { U: '↑', D: '↓', L: '←', R: '→', W: '·' };
  let g = `<rect class="tlab" x="0" y="0" width="30" height="${S}" rx="4"/><text class="tl" x="15" y="15">${label}</text>`;
  [...cells].forEach((c, i) => {
    const X = 36 + i * (S + 3);
    g += `<rect class="tcell${i === now ? ' now' : ''}${i === cut ? ' cut' : ''}" x="${X}" y="0" width="${S}" height="${S}" rx="3"/><text class="tc" x="${X + S / 2}" y="15">${A[c] || ''}</text>`;
    if (i === cut) g += `<text class="sc" x="${X + S / 2}" y="${S + 16}">✂</text>`;
  });
  return `<svg class="ill tape" viewBox="0 0 ${36 + cells.length * (S + 3)} ${cut >= 0 ? S + 22 : S + 4}" aria-hidden="true">${g}</svg>`;
}
const stars = `<svg class="ill" viewBox="0 0 150 44" aria-hidden="true">${[0, 1, 2].map(i => `<path class="gem" transform="translate(${8 + i * 48} 2)" d="M18 2l5 10 11 1.5-8 7.5 2 11L18 27 8 32l2-11-8-7.5L13 12z"/>`).join('')}</svg>`;

const PAGES = [
  { k: 1, fig: () => grid(['########', '#@::::%#', '########']) },
  { k: 2, fig: () => grid(['#######', '#e:::a#', '#.#####', '#@::A%#', '#######']) },
  { k: 3, fig: () => tape('RRRDWWR', { now: 3 }) + tape('RRD', { now: 3, label: 'ME' }) },
  { k: 4, fig: () => grid(['#######', '#....e#', '#.###a#', '#@::O%#', '#######']) },
  { k: 5, fig: () => grid(['########', '#@:o_.%#', '#>--o..#', '########']) },
  { k: 6, fig: () => grid(['######', '#.!_.#', '#@...#', '######']) },
  { k: 7, fig: () => stars },
  { k: 8, lock: '5-1', fig: () => tape('RRRWR', { cut: 4, label: 'Y1' }) },
  { k: 9, lock: '6-1', fig: () => grid(['########', '#@...p.#', '########', '#@.#.e.#', '########']) },
  { k: 10, fig: () => `<svg class="ill" viewBox="0 0 160 70" aria-hidden="true"><rect class="wall" x="10" y="10" width="140" height="52" rx="6"/>${[0, 1, 2, 3, 4, 5, 6].map(i => `<rect class="${i < 4 ? 'plate' : 'floor'}" x="${18 + i * 19}" y="30" width="15" height="22" rx="3"/>`).join('')}<rect class="door" x="10" y="10" width="140" height="12" rx="6"/></svg>` },
];

let page = 0;
function renderPage() {
  const p = PAGES[page], locked = p.lock && !api.levelOpen(p.lock);
  $('#manPage').innerHTML = `<div class="pg-num">P.${String(page + 1).padStart(2, '0')}</div>
    <h2 id="manT">${t('m.' + p.k + '.t')}</h2>
    ${locked ? `<div class="pg-lock"><span>🔒</span><p>${t('m.lock', { n: p.lock })}</p></div>`
      : `<figure class="pg-fig">${p.fig()}</figure><ul class="pg-txt">${t('m.' + p.k + '.b').split('|').map(s => `<li>${s}</li>`).join('')}</ul>`}`;
  $('#manDots').innerHTML = PAGES.map((q, i) => `<button type="button" class="dot${i === page ? ' on' : ''}" data-p="${i}" aria-label="P.${i + 1}">${i + 1}</button>`).join('');
  $('#manPrev').disabled = page === 0; $('#manNext').disabled = page === PAGES.length - 1;
}

export const Manual = {
  open(p = page) { page = p; $('#manual').hidden = false; renderPage(); api.sfx('ui'); $('#manX').focus({ preventScroll: true }); },
  close() { $('#manual').hidden = true; },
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
      e.stopPropagation();
    });
  },
};
