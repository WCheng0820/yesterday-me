// New-player guide: an interactive coach (spotlight + speech bubble, advanced by doing the thing)
// and a paged "owner's manual" styled like an old VCR booklet.
import { t, onLang } from './i18n.js';
import { Renderer } from './render.js';
import { DEMOS, playTake } from './demos.js';
import { sees } from './sim.js';

const $ = s => document.querySelector(s);
let api = null; // { state, save, levelOpen, sfx, theme } from game.js

/* ---------- coach ---------- */
// Each script runs the first time its room starts. A step either waits for "next" or for a game event:
// move, plate (you stepped on a plate), record, cutOn, splice, cutOff, freeze, seen, rewind, win.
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
  '8-1': { key: 't8', steps: [
    { text: 'g.8a', next: true },
    { text: 'g.8b', until: 'record', soft: true },
    { text: 'g.8c', until: 'win', soft: true },
  ] },
  '9-1': { key: 't9', steps: [
    { text: 'g.9a', next: true },
    { text: 'g.9b', until: 'rewind', soft: true },
    { text: 'g.9c', target: '#tracks .trk.rw', next: true },
    { text: 'g.9d', until: 'win', soft: true },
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
// Each page plays a little scripted room in real 3D, like a demo tape in the VCR (see demos.js).
const PAGES = [{ k: 1 }, { k: 2 }, { k: 3 }, { k: 4 }, { k: 5 }, { k: 6 }, { k: 7 }, { k: 8, lock: '5-1' }, { k: 9, lock: '6-1' },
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
