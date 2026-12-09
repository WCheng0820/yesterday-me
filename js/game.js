// Yesterday Me: rounds, recording, progress, daily systems and the panels.
import { t, lang, onLang, LANGS, setLang } from './i18n.js';
import { parse, init, advance, runRound, mirror, splice, levelTapes, sees, MAX_ECHOES } from './sim.js';
import { LEVELS, CHAPTERS, ORDER, chapterOf } from './levels.js';
import { THEMES, THEME_ORDER, UNLOCK } from './themes.js';
import { Renderer } from './render.js';
import { Guide, Manual } from './guide.js';
import { Music, audioCtx } from './music.js';
import { CATS, ITEMS, DEFAULT_LOOK, item, isFree, bodyColor, cleanLook, setWorn, Mannequin, thumb } from './wardrobe.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const dk = (d = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
function rng(seed) { let s = 7; for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) % 2147483647; s = s || 1; return () => (s = s * 16807 % 2147483647) / 2147483647; }

const HINT_COST = 20;
const LOGIN = [10, 15, 20, 25, 30, 40, 60];
const QN = { clear: [1, 2, 3], stars: [2, 4, 6], daily: [1, 1, 1], paradox: [1, 1, 2], par: [1, 2, 3], push: [5, 10, 20], echo: [3, 6, 10] };
const QR = [15, 25, 40];
const MODS = ['none', 'tight', 'gemrun'];

const fresh = () => ({ stars: {}, sand: 30, theme: 'toy', themes: { toy: 1 }, login: { last: '', streak: 0, claimed: '' }, maxStreak: 0,
  daily: null, stats: { clears: 0, paradox: 0, pushes: 0, echoes: 0 }, sound: true, music: true, musicVol: 0.6, seen: Date.now(), last: '1-1', tut: {}, sandLog: [],
  look: { ...DEFAULT_LOOK }, owned: {}, draft: {} });
let S = fresh();
let changed = () => {}, dailyCb = null;
const mark = () => { changed(); badges(); };

/* ---------- time sand ---------- */
// every gain and spend goes through addSand: it keeps the last few changes and shows "+N reason" at the counter
let sandShown = null, sandRaf = 0;
function addSand(n, why, vars) {
  if (!n) return;
  const from = S.sand; S.sand += n;
  S.sandLog = [{ n, r: why, v: vars || null, at: Date.now() }, ...(S.sandLog || [])].slice(0, 10);
  sandFx(from, n, t('sr.' + why, vars || {}));
}
function sandFx(from, n, label) {
  const t0 = performance.now();
  cancelAnimationFrame(sandRaf); sandShown = from;
  const roll = now => {
    const k = Math.min(1, (now - t0) / 700); sandShown = Math.round(from + n * (1 - (1 - k) ** 3));
    for (const el of document.querySelectorAll('.sandN')) el.textContent = sandShown;
    if (k < 1) sandRaf = requestAnimationFrame(roll); else sandShown = null;
  };
  sandRaf = requestAnimationFrame(roll);
  for (const chip of document.querySelectorAll('.sandchip')) {
    if (!chip.offsetParent) continue;
    chip.classList.remove('up', 'down'); void chip.offsetWidth; chip.classList.add(n > 0 ? 'up' : 'down');
    const f = document.createElement('span'); f.className = 'sandfx ' + (n > 0 ? 'up' : 'down');
    const b = document.createElement('b'); b.textContent = (n > 0 ? '+' : '−') + Math.abs(n);
    const s = document.createElement('small'); s.textContent = label;
    f.append(b, s); chip.append(f); setTimeout(() => f.remove(), 2000);
  }
}
const sandOpen = () => !$('#sandDlg').hidden;
function openSand() {
  const two = v => String(v).padStart(2, '0'), today = new Date().toDateString();
  const when = at => { const d = new Date(at); return (d.toDateString() === today ? '' : (d.getMonth() + 1) + '/' + d.getDate() + ' ') + two(d.getHours()) + ':' + two(d.getMinutes()); };
  const log = S.sandLog || [];
  $('#sandDlg').innerHTML = `<div class="card sandcard">
    <h2 id="sandT"><i class="hg" aria-hidden="true"></i>${esc(t('sand'))} <b>${S.sand}</b></h2>
    <h3>${esc(t('sd.earn'))}</h3><ul class="sd-rules">${['star', 'daily', 'login', 'quest', 'chest'].map(k => `<li>${esc(t('sd.' + k))}</li>`).join('')}</ul>
    <h3>${esc(t('sd.spend'))}</h3><ul class="sd-rules"><li>${esc(t('sd.hint', { n: HINT_COST }))}</li><li>${esc(t('sd.buy'))}</li></ul>
    <h3>${esc(t('sd.log'))}</h3>${log.length ? `<ol class="sd-log">${log.map(e => `<li><span>${esc(t('sr.' + e.r, e.v || {}))}</span><time>${when(e.at)}</time><b class="${e.n > 0 ? 'up' : 'down'}">${e.n > 0 ? '+' : '−'}${Math.abs(e.n)}</b></li>`).join('')}</ol>` : `<p class="muted">${esc(t('sd.none'))}</p>`}
    <div class="row"><button type="button" class="pri" data-x>${esc(t('gDone'))}</button></div></div>`;
  $('#sandDlg').hidden = false; sfx('ui'); $('#sandDlg [data-x]').focus({ preventScroll: true });
}
function closeSand() { $('#sandDlg').hidden = true; }

/* ---------- sound ---------- */
let ac = null;
function sfx(kind) {
  if (!S.sound) return;
  try {
    ac ||= audioCtx(); // shared with the music
    if (ac.state !== 'running') ac.resume();
    const notes = { step: [520, 0.05], wait: [300, 0.05], bump: [160, 0.08], push: [220, 0.09], door: [660, 0.12], record: [880, 0.18],
      paradox: [140, 0.5], death: [110, 0.4], win: [988, 0.35], ui: [740, 0.04] }[kind];
    if (!notes) return;
    const o = ac.createOscillator(), g = ac.createGain(), now = ac.currentTime;
    o.type = THEMES[S.theme].wave; o.frequency.setValueAtTime(notes[0], now);
    if (kind === 'win' || kind === 'record') o.frequency.exponentialRampToValueAtTime(notes[0] * 1.5, now + notes[1]);
    if (kind === 'paradox' || kind === 'death') o.frequency.exponentialRampToValueAtTime(notes[0] * 0.5, now + notes[1]);
    g.gain.setValueAtTime(0.12, now); g.gain.exponentialRampToValueAtTime(0.0001, now + notes[1]);
    o.connect(g).connect(ac.destination); o.start(now); o.stop(now + notes[1] + 0.02);
  } catch (e) { /* audio blocked */ }
}
// the character's little voice: a few sliding notes, [from Hz, to Hz, length, start]
const VOICE = {
  boing: [[280, 720, 0.09, 0], [720, 360, 0.16, 0.09]], giggle: [[900, 1100, 0.06, 0], [960, 1180, 0.06, 0.08], [1020, 1260, 0.08, 0.16]],
  whee: [[420, 1300, 0.35, 0]], eep: [[1200, 1600, 0.07, 0], [1300, 1750, 0.07, 0.09]], la: [[660, 660, 0.12, 0], [880, 880, 0.18, 0.13]],
  hmph: [[260, 170, 0.18, 0]], dizzy: [[600, 420, 0.15, 0], [520, 700, 0.15, 0.15], [640, 380, 0.2, 0.3]], yawn: [[420, 240, 0.7, 0]],
  pop: [[500, 1100, 0.08, 0], [1320, 1320, 0.07, 0.1], [1568, 1568, 0.07, 0.17], [1976, 1976, 0.12, 0.24]],
  yay: [[784, 784, 0.1, 0], [988, 988, 0.1, 0.1], [1175, 1568, 0.25, 0.2]], wink: [[880, 1320, 0.08, 0]],
};
function voice(kind) {
  if (!S.sound || !VOICE[kind]) return;
  try {
    ac ||= audioCtx(); if (ac.state !== 'running') ac.resume();
    const t0 = ac.currentTime;
    for (const [f0, f1, d, at] of VOICE[kind]) {
      const o = ac.createOscillator(), g = ac.createGain(), s = t0 + at;
      o.type = kind === 'yawn' ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f1, s + d);
      g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.11, s + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, s + d);
      o.connect(g).connect(ac.destination); o.start(s); o.stop(s + d + 0.02);
    }
  } catch (e) { /* audio blocked */ }
}

/* ---------- toasts & banner ---------- */
function toast(title, sub) {
  const el = document.createElement('div'); el.className = 'toast';
  const b = document.createElement('b'); b.textContent = title; el.append(b);
  if (sub) { const s = document.createElement('span'); s.textContent = sub; el.append(s); }
  $('#toasts').append(el); setTimeout(() => el.remove(), 3400);
  while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove();
}
function banner(title, sub) { const b = $('#banner'); b.querySelector('b').textContent = title; b.querySelector('span').textContent = sub || ''; b.hidden = false; }
const hideBanner = () => { $('#banner').hidden = true; };

/* ---------- themes ---------- */
const renderer = new Renderer($('#stage'));
function themeOpen(k) {
  if (k === 'toy' || S.themes[k]) return true;
  const u = UNLOCK[k];
  if (u.kind === 'chapter') return CHAPTERS[u.n - 1].levels.every(id => S.stars[id]);
  if (u.kind === 'streak') return S.maxStreak >= u.n;
  return false;
}
function checkUnlocks() {
  for (const k of THEME_ORDER) if (!S.themes[k] && themeOpen(k)) { S.themes[k] = 1; toast(t('themeNew', { n: t('th.' + k) }), t('themeNewD')); }
  for (const c of CATS) for (const it of ITEMS[c]) if (it.need && !S.owned[c + ':' + it.id] && needHave(it.need) >= needGoal(it.need)) {
    S.owned[c + ':' + it.id] = 1; toast(t('lookNew', { n: itemName(c, it.id) }), t('lookNewD'));
  }
}
function applyTheme(k) {
  if (!themeOpen(k)) k = 'toy';
  S.theme = k;
  const th = THEMES[k], root = document.documentElement;
  for (const v in th.css) root.style.setProperty(v, th.css[v]);
  root.dataset.look = k;
  renderer.setTheme(th); Music.theme(k);
  if (P) { renderer.setActors(P.echoes.length + 1); renderer.setState(last(), true); paths(); }
}

/* ---------- wardrobe ---------- */
const starCount = () => Object.values(S.stars).reduce((a, b) => a + b, 0);
const needGoal = n => (n.kind === 'chapter' ? CHAPTERS[n.n - 1].levels.length : n.n);
function needHave(n) {
  if (n.kind === 'stars') return starCount();
  if (n.kind === 'paradox') return S.stats.paradox;
  if (n.kind === 'streak') return S.maxStreak;
  return CHAPTERS[n.n - 1].levels.filter(id => S.stars[id]).length;
}
const needText = n => t('need.' + n.kind, { n: n.n, h: Math.min(needHave(n), needGoal(n)), m: needGoal(n) });
const itemName = (c, id) => t('it.' + c + '.' + id);
const owns = (c, id) => isFree(item(c, id)) || !!S.owned[c + ':' + id];
// dress the room's characters (and the manual's) in the saved look
function wearLook() { setWorn(S.look, bodyColor(S.look)); if (P) { renderer.setActors(P.echoes.length + 1); renderer.setState(last(), true); } }

let mirrorView = null;
// Picks in the wardrobe: an owned item is worn at once; an unowned one goes into the draft (S.draft, { cat: id }),
// shown on the mirror on top of what you wear. The draft stays between visits until it is bought or cleared.
const cl = { cat: 'face' };
const draft = () => S.draft || (S.draft = {});
const shownLook = () => ({ ...S.look, ...draft() });
const draftItems = () => CATS.filter(c => draft()[c]).map(c => ({ cat: c, id: draft()[c], it: item(c, draft()[c]) }));
const draftCost = () => draftItems().reduce((n, d) => n + (d.it.price || 0), 0);
function closetOpen() {
  mirrorView ||= new Mannequin($('#clStage'), () => { const r = mirrorView.poke(); if (r) voice(r.v); });
  mirrorView.start();
  const L = shownLook(); mirrorView.show(THEMES[S.theme], bodyColor(L) ?? THEMES[S.theme].me, L, false);
}
function dressUp() { const L = shownLook(); mirrorView.show(THEMES[S.theme], bodyColor(L) ?? THEMES[S.theme].me, L, true); voice('pop'); }
function closetRender() {
  const th = THEMES[S.theme], L = shownLook(), col = bodyColor(L) ?? th.me, c = cl.cat;
  $('#clTabs').innerHTML = CATS.map(k => `<button type="button" role="tab" data-cat="${k}" aria-selected="${k === c}">${esc(t('cl.' + k))}${draft()[k] ? '<i class="cl-dot" aria-hidden="true"></i>' : ''}</button>`).join('');
  const base = { ...DEFAULT_LOOK, color: L.color };
  $('#clGrid').innerHTML = ITEMS[c].map(it => {
    const own = owns(c, it.id), picked = draft()[c] === it.id, on = !draft()[c] && S.look[c] === it.id;
    const pic = thumb(th, S.theme, c === 'color' ? it.c ?? th.me : col, { ...base, [c]: it.id }, c);
    const tag = own ? '' : `<span class="tag">${it.price ? '⏳' + it.price : '🔒'}</span>`;
    return `<button type="button" class="cl-item${on ? ' on' : ''}${picked ? ' try' : ''}${own ? '' : ' lock'}" data-id="${it.id}" aria-pressed="${on || picked}">`
      + `<img alt="" src="${pic}">${tag}<small>${esc(itemName(c, it.id))}</small></button>`;
  }).join('');
  closetBar();
}
function closetBar() {
  const d = draftItems(), buyable = d.filter(x => x.it.price);
  let h;
  if (d.length) {
    h = `<b>${esc(t('cl.draft', { n: d.length }))}</b><span class="muted">${buyable.length ? esc(t('cl.total', { n: draftCost() })) : '🔒 ' + esc(t('buy.lockOnly'))}</span>`
      + `<button type="button" class="pri" data-buy ${buyable.length ? '' : 'disabled'}>${esc(t('cl.buyAll'))}</button><button type="button" data-clear>${esc(t('cl.clear'))}</button>`;
  } else h = `<b>${esc(itemName(cl.cat, S.look[cl.cat]))}</b><span class="muted">${esc(t('cl.wearing'))}</span>`;
  $('#clBar').innerHTML = h + `<button type="button" data-shuffle>🎲 ${esc(t('cl.random'))}</button>`;
}
$('#clTabs').addEventListener('click', e => {
  const b = e.target.closest('[data-cat]'); if (!b) return;
  cl.cat = b.dataset.cat; sfx('ui'); closetRender();
});
$('#clGrid').addEventListener('click', e => {
  const b = e.target.closest('[data-id]'); if (!b) return;
  const c = cl.cat, id = b.dataset.id;
  if (owns(c, id)) {
    if (S.look[c] === id && !draft()[c]) { mirrorView.react({ face: 'joy', anim: 'hop', dur: 0.6 }); voice('boing'); return; }
    S.look = { ...S.look, [c]: id }; delete draft()[c]; wearLook();
  } else if (draft()[c] === id) delete draft()[c]; // tap a picked item again to take it off
  else draft()[c] = id;
  mark(); dressUp(); closetRender();
});
$('#clBar').addEventListener('click', e => {
  if (e.target.closest('[data-buy]')) openBuy();
  else if (e.target.closest('[data-clear]')) { S.draft = {}; mark(); dressUp(); closetRender(); }
  else if (e.target.closest('[data-shuffle]')) {
    const L = {};
    for (const c of CATS) { const mine = ITEMS[c].filter(it => owns(c, it.id)); L[c] = mine[Math.floor(Math.random() * mine.length)].id; }
    S.look = L; S.draft = {}; wearLook(); mark(); dressUp(); closetRender();
  }
});

// the purchase check: every part of the outfit, what is owned, what it costs, what can't be bought yet
const buyOpen = () => !$('#buyDlg').hidden;
function openBuy() {
  const th = THEMES[S.theme], L = shownLook(), d = draft(), cost = draftCost(), short = cost - S.sand;
  const rows = CATS.map(c => {
    const id = L[c], it = item(c, id), st = !d[c] ? `<em class="own">${esc(t('buy.owned'))}</em>`
      : it.price ? `<em class="cost">⏳${it.price}</em>` : `<em class="lock">🔒 ${esc(needText(it.need))}<br><small>${esc(t('buy.skip'))}</small></em>`;
    return `<li><span>${esc(t('cl.' + c))}</span><b>${esc(itemName(c, id))}</b>${st}</li>`;
  }).join('');
  $('#buyDlg').innerHTML = `<div class="card buycard">
    <h2 id="buyT">${esc(t('buy.t'))}</h2>
    <div class="buy-body"><img alt="" src="${thumb(th, S.theme, bodyColor(L) ?? th.me, L, 'all')}"><ul class="buy-list">${rows}</ul></div>
    <p class="buy-sum">${esc(t('buy.sum', { n: cost, m: S.sand }))}</p>
    <div class="row"><button type="button" data-x>${esc(t('buy.no'))}</button>
    <button type="button" class="pri" data-go ${short > 0 ? 'disabled' : ''}>${esc(short > 0 ? t('cl.short', { n: short }) : t('buy.go', { n: cost }))}</button></div></div>`;
  $('#buyDlg').hidden = false; sfx('ui');
  ($('#buyDlg [data-go]:not(:disabled)') || $('#buyDlg [data-x]')).focus({ preventScroll: true });
}
function closeBuy() { $('#buyDlg').hidden = true; }
$('#buyDlg').addEventListener('click', e => {
  if (e.target.id === 'buyDlg' || e.target.closest('[data-x]')) { closeBuy(); sfx('ui'); return; }
  if (!e.target.closest('[data-go]')) return;
  const buy = draftItems().filter(x => x.it.price), cost = draftCost();
  if (!buy.length || S.sand < cost) return;
  addSand(-cost, 'buy', { n: buy.map(x => itemName(x.cat, x.id)).join(t('buy.and')) });
  const look = { ...S.look };
  for (const x of buy) { S.owned[x.cat + ':' + x.id] = 1; look[x.cat] = x.id; }
  S.look = look; S.draft = {}; // anything still locked goes back to what you were wearing
  wearLook(); mark(); closeBuy();
  dressUp(); mirrorView.react({ face: 'love', anim: 'hop', dur: 0.7, hold: 1.4 }); voice('yay'); closetRender();
});

/* ---------- daily ---------- */
function dailyPick(date) {
  const r = rng(date + 'd'), pool = ORDER.filter(id => id !== '1-1');
  const id = pool[Math.floor(r() * pool.length)], mir = r() < 0.5, mod = MODS[Math.floor(r() * MODS.length)];
  return { id, mir, mod, def: mir ? mirror(LEVELS[id]) : LEVELS[id] };
}
function mkQuest(k, tier) { return { k, tier, n: QN[k][tier], p: 0, done: false, got: false }; }
function rollDay() {
  const d = dk();
  if (S.daily && S.daily.date === d) return false;
  const r = rng(d), keys = Object.keys(QN), q = [];
  while (q.length < 3) { const k = keys[Math.floor(r() * keys.length)]; if (!q.some(x => x.k === k)) q.push(mkQuest(k, Math.floor(r() * 3))); }
  S.daily = { date: d, q, rr: 1, chest: 0, done: false, best: null };
  if (S.login.last !== d) {
    S.login.streak = S.login.last === dk(new Date(Date.now() - 864e5)) ? S.login.streak + 1 : 1;
    S.login.last = d;
  }
  mark(); return true;
}
const qText = q => t('q.' + q.k, { n: q.n });
function bump(k, v = 1) {
  if (!S.daily) return;
  for (const q of S.daily.q) {
    if (q.done || q.k !== k) continue;
    q.p = Math.min(q.n, q.p + v);
    if (q.p >= q.n) { q.done = true; toast(t('taskDone'), qText(q)); }
  }
  mark();
}

/* ---------- play ---------- */
let P = null;
const last = () => P.states[P.states.length - 1];
// locked tapes (yesterday's) count toward the room's echo limit; the daily 'tight' rule allows only par of your own
const maxEchoes = () => (P.mod === 'tight' ? P.locked + P.def.par : P.def.max ?? MAX_ECHOES);
const cutsLeft = () => (P.def.cuts || 0) - P.edits.length;
// a room is open once the one before it is cleared; rooms cleared before new ones were added stay open
const levelOpen = id => { const i = ORDER.indexOf(id); return i <= 0 || !!S.stars[ORDER[i - 1]] || !!S.stars[id]; };

function startLevel(id, daily) {
  const pick = daily ? dailyPick(S.daily.date) : null;
  const def = pick ? pick.def : LEVELS[id];
  P = { id: pick ? pick.id : id, def, L: parse(def), echoes: levelTapes(def, false), mine: '', states: null, daily: !!pick, mod: pick ? pick.mod : 'none', mir: pick && pick.mir, hint: null, busy: false,
    edits: [], cut: false, tool: 'x' };
  P.locked = P.echoes.length;
  if (!daily) S.last = id;
  Music.mode('level');
  renderer.load(P.L);
  closeSheet(); $('#modal').hidden = true; hideBanner();
  resetRound();
  const tip = daily ? modText() : t('tip.' + id);
  showTip(tip);
  mark();
  Guide.level(daily ? null : id);
}
function modText() {
  const m = P.mod === 'tight' ? t('mod.tight', { n: P.def.par }) : t('mod.' + P.mod);
  return t('dailyT') + ' · ' + m + (P.mir ? ' ' + t('mirrored') : '');
}
function resetRound() {
  P.mine = '';
  P.states = [init(P.L, P.echoes.length + 1)];
  Music.echoes(P.echoes.length); Music.rewinding([]);
  renderer.setActors(P.echoes.length + 1);
  renderer.setState(last(), true);
  paths(); hud();
  Guide.emit('refresh');
}
function paths() {
  const n = P.echoes.length;
  // preview where each echo goes if you stay out of its sight (in observe rooms standing still would pause them,
  // in wary rooms it would see you and end the preview early)
  const st = runRound({ ...P.L, observe: false, wary: false }, P.echoes, 'W'.repeat(P.def.steps));
  const ps = P.echoes.map((_, i) => st.map(s => [s.actors[i].x, s.actors[i].y]));
  renderer.setPaths(ps, P.hint && P.hint.i === n ? P.hint.pts : null);
}

function act(a) {
  if (!P || P.busy || !$('#modal').hidden || !$('#shelf').hidden || Manual.isOpen() || sandOpen() || buyOpen()) return;
  if (P.cut) { toast(t('cutHelp')); return; }
  if (P.mine.length >= P.def.steps) return;
  const prev = last();
  const next = advance(P.L, prev, P.echoes, a);
  P.states.push(next); P.mine += a;
  renderer.setState(next);
  Music.rewinding(next.rev);
  if (next.rev.some((r, i) => r && !prev.rev[i])) Music.fx('rw');
  const me = next.actors[next.actors.length - 1];
  const doorMoved = Object.keys(next.open).some(k => next.open[k] !== prev.open[k]);
  sfx(next.pushes > prev.pushes ? 'push' : doorMoved ? 'door' : a === 'W' ? 'wait' : me.blocked ? 'bump' : 'step');
  if (me.blocked && a !== 'W') renderer.react(-1, { face: 'ouch', anim: 'shake', dur: 0.4, hold: 0.5 });
  if (next.pushes > prev.pushes) { S.stats.pushes += next.pushes - prev.pushes; bump('push', next.pushes - prev.pushes); }
  $('#tip').hidden = true;
  if (next.dead) {
    P.busy = true; Music.fx('stop');
    const echo = next.dead.who < P.echoes.length, why = next.dead.why;
    if (echo) { S.stats.paradox++; bump('paradox'); checkUnlocks(); renderer.burst('paradox'); sfx('paradox'); banner(t('paradox'), t(why === 'pit' ? 'paradoxPit' : why === 'seen' ? 'paradoxSeen' : 'paradoxLaser'));
      renderer.reactAll({ face: 'surprise', anim: 'jump', dur: 0.8, hold: 1.6 }); }
    else { renderer.burst('death'); sfx('death'); banner(t('youDied'), t(why === 'pit' ? 'diedPit' : 'diedLaser')); renderer.react(-1, { face: 'dizzy', anim: 'wobble', dur: 1.2, hold: 1.6 }); }
    setTimeout(() => { P.busy = false; hideBanner(); resetRound(); }, 1600);
    hud(); if (why === 'seen') Guide.emit('seen'); return;
  }
  if (next.win) {
    if (P.mod === 'gemrun' && !next.gem) toast(t('needGem'));
    else { hud(); win(next); return; }
  }
  // on the exit, but the room's rule isn't met yet
  if (P.L.rule && !next.win && me.alive && me.x === P.L.exit[0] && me.y === P.L.exit[1] && !(prev.actors.at(-1).x === me.x && prev.actors.at(-1).y === me.y)) toast(t('ruleNeed.' + P.L.rule));
  if (P.mine.length >= P.def.steps) record(true);
  hud();
  Guide.emit('move');
  if ('abcd'.includes(P.L.tile[me.y][me.x])) Guide.emit('plate');
  if (next.frozen.some(Boolean)) Guide.emit('freeze');
  if (next.rev.some((r, i) => r !== prev.rev[i])) Guide.emit('rewind');
}
function undo() {
  if (P && P.cut) { undoCut(); return; }
  if (!P || P.busy || !P.mine.length) return;
  P.mine = P.mine.slice(0, -1); P.states.pop();
  renderer.setActors(P.echoes.length + 1); renderer.setState(last(), true); sfx('ui'); hud();
  Music.rewinding(last().rev); Music.fx('rewind');
  Guide.emit('refresh');
}
function record(auto) {
  if (!P || P.busy) return;
  if (!P.mine.length) { toast(t('recEmpty')); return; }
  if (P.echoes.length >= maxEchoes()) {
    toast(t('echoFull', { n: maxEchoes() }));
    if (auto) { P.busy = true; setTimeout(() => { P.busy = false; resetRound(); }, 900); }
    return;
  }
  P.echoes.push(P.mine.padEnd(P.def.steps, 'W'));
  S.stats.echoes++; bump('echo'); sfx('record');
  toast(t('recorded', { n: P.echoes.length }));
  resetRound(); mark();
  renderer.react(P.echoes.length - 1, { face: 'wink', anim: 'hop', dur: 0.6, hold: 1.2 }); voice('wink'); // yesterday's you winks back
  Guide.emit('record');
}
function dropEcho() {
  if (!P || P.busy || !P.echoes.length) return;
  if (P.echoes.length <= P.locked) { toast(t('lockedTape')); return; }
  const i = P.echoes.length - 1;
  P.echoes.pop(); P.edits = P.edits.filter(e => e.i !== i); // splices on a dropped tape are refunded
  sfx('ui'); resetRound();
  Guide.emit('drop');
}
function restartLevel() { if (!P || P.busy) return; P.echoes = levelTapes(P.def, false); P.edits = []; P.cut = false; P.hint = null; resetRound(); }

/* ---------- splicing ---------- */
function setCut(on) {
  if (!P || P.busy) return;
  if (on && !P.echoes.length) { toast(t('cutNone')); return; }
  P.cut = on; sfx('ui'); hud();
  Guide.emit(on ? 'cutOn' : 'cutOff');
}
function spliceAt(i, c) {
  if (!P.cut || P.busy) return;
  if (cutsLeft() <= 0) { toast(t('noCuts')); return; }
  P.edits.push({ i, before: P.echoes[i] });
  P.echoes[i] = splice(P.echoes[i], P.tool, c);
  sfx('record'); toast(t('cutDone', { e: i + 1, c: c + 1, k: t('tool.' + P.tool) }), t('cutLeft', { n: cutsLeft() }));
  resetRound(); mark();
  Guide.emit('splice');
}
function undoCut() {
  if (!P.edits.length) { toast(t('cutNothing')); return; }
  const e = P.edits.pop(); P.echoes[e.i] = e.before; sfx('ui'); resetRound();
}

function hint() {
  if (!P || P.busy) return;
  if (P.hint && P.hint.i === P.echoes.length) { toast(t('hintShown')); return; }
  if (S.sand < HINT_COST) { toast(t('hintNoSand', { n: HINT_COST })); return; }
  // the reference solution: yesterday's tapes with its splices, then its own rounds
  const sol = P.def.sol, own = P.echoes.length - P.locked, i = Math.max(0, Math.min(own, sol.length - 1));
  const tapes = [...levelTapes(P.def, true), ...sol.slice(0, i)];
  const st = runRound(P.L, tapes, sol[i]);
  P.hint = { i: P.echoes.length, pts: st.map(s => { const a = s.actors[s.actors.length - 1]; return [a.x, a.y]; }) };
  addSand(-HINT_COST, 'hint'); paths(); mark();
  renderer.react(-1, { face: 'think', anim: 'nod', dur: 0.9, hold: 1.8 });
  const edits = (P.def.edits || []).map(([e, k, c]) => t('hintEdit', { e: e + 1, c: c + 1, k: t('tool.' + k) }));
  toast(t('hintShown'), edits.length ? edits.join('；') : i > 0 ? t('hintWarn') : '');
}

function win(st) {
  P.busy = true; sfx('win'); renderer.burst('win'); Music.fx('win');
  renderer.reactAll({ face: 'joy', anim: 'party', loop: true, hold: 600, stagger: 0.12 }); // everyone dances until the card is closed
  Guide.emit('win');
  // stars: 1 for clearing, +1 if the winning round took no more than the step goal, +1 for the gem
  const ech = P.echoes.length - P.locked, steps = P.mine.length, fast = steps <= P.def.goal, stars = 1 + (fast ? 1 : 0) + (st.gem ? 1 : 0);
  const gains = []; let rank = ''; // [sand, reason line] for the card
  if (P.daily) {
    const score = ech * 100 + steps, d = S.daily;
    if (!d.best || score < d.best.score) d.best = { score, ech, steps };
    if (!d.done) { d.done = true; addSand(30, 'daily'); gains.push([30, t('sr.daily')]); bump('daily'); }
    dailyCb && dailyCb({ date: d.date, score: d.best.score, ech: d.best.ech, steps: d.best.steps });
    rank = t('best', { e: d.best.ech, s: d.best.steps });
  } else {
    const old = S.stars[P.id] || 0;
    if (stars > old) { const k = stars - old; addSand(k * 10, 'star', { k }); gains.push([k * 10, t('sr.star', { k })]); S.stars[P.id] = stars; }
    S.stats.clears++; bump('clear'); bump('stars', stars);
    if (fast) bump('par');
  }
  checkUnlocks(); mark();
  const nextId = ORDER[ORDER.indexOf(P.id) + 1];
  const star = on => `<svg class="star${on ? ' on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2 6.3 20.3l1.2-6.4L2.8 9.5l6.4-.8z"/></svg>`;
  const m = $('#modal');
  m.innerHTML = `<div class="card"><h2>${t(P.daily ? 'dailyClear' : 'clear')}</h2>
    <div class="stars">${[1, 2, 3].map(i => star(i <= stars)).join('')}</div>
    <ul class="res">${P.daily ? `<li>${t('echoUsed', { n: ech, m: P.def.par })}</li>` : `<li>${t(fast ? 'stepOk' : 'stepMiss', { n: steps, m: P.def.goal })}</li>`}<li>${t(st.gem ? 'gemGot' : 'gemMiss')}</li>
    ${gains.map(([n, why]) => `<li class="gain">${esc(why)} ${t('sandN', { n: '+' + n })}</li>`).join('')}${rank ? `<li>${rank}</li>` : ''}</ul>
    <div class="row"><button data-m="${P.daily ? 'today' : 'levels'}">${t(P.daily ? 'tab.today' : 'toLevels')}</button><button data-m="retry">${t('retry')}</button>
    ${P.daily ? '' : nextId ? `<button class="pri" data-m="next">${t('next')}</button>` : `<p>${t('allDone')}</p>`}</div></div>`;
  m.hidden = false; (m.querySelector('[data-m="next"]') || m.querySelector('[data-m="retry"]'))?.focus({ preventScroll: true }); // Enter goes on to the next room
  m.onclick = e => {
    const b = e.target.closest('button[data-m]'); if (!b) return;
    m.hidden = true; P.busy = false;
    if (b.dataset.m === 'next') startLevel(nextId);
    else if (b.dataset.m === 'retry') startLevel(P.id, P.daily);
    else { restartLevel(); openSheet(b.dataset.m); }
  };
}

/* ---------- HUD ---------- */
const ARW = { U: '↑', D: '↓', L: '←', R: '→', W: '·' };
const hex = n => '#' + n.toString(16).padStart(6, '0');
const echoCol = n => hex(THEMES[S.theme].echoes[n % 4]);
function hud() {
  if (!P) return;
  const ch = chapterOf(P.id), N = P.def.steps, k = P.mine.length, n = P.echoes.length;
  $('#lvName').textContent = P.daily ? t('dailyT') : P.id + ' · ' + t(ch.key) + (P.def.rule ? ' · ' + t('rule.' + P.def.rule) : '');
  const seg = (l, v) => `<span><small>${esc(t(l))}</small><b>${v}</b></span>`;
  $('#lcd').innerHTML = seg('lcdR', n - P.locked + 1) + seg('lcdE', n + '/' + maxEchoes()) + (P.daily ? '' : seg('lcdP', '≤' + pad(P.def.goal)).replace('<span>', k > P.def.goal ? '<span class="over">' : '<span>')) + seg('lcdS', pad(k) + '/' + pad(N))
    + `<span class="recdot${k ? ' on' : ''}">REC</span>`;
  // one row per tape: each cell is a key press; an echo's own playhead ("now") is the cell it plays next.
  // Echoes have their own playheads because in observe rooms your gaze pauses them.
  const cur = last();
  const echoCells = i => {
    const done = new Set(), bk = new Set();
    for (let s = 1; s < P.states.length; s++) { const c = P.states[s].played[i]; if (c >= 0) { done.add(c); if (P.states[s].actors[i].blocked) bk.add(c); } }
    return Array.from({ length: N }, (_, j) => `<i data-c="${j}" class="${done.has(j) ? 'p' : ''}${j === (cur.rev[i] ? cur.ptr[i] - 1 : cur.ptr[i]) ? ' now' : ''}${bk.has(j) ? ' bk' : ''}">${ARW[P.echoes[i][j]] || ''}</i>`).join('');
  };
  const myCells = Array.from({ length: N }, (_, j) => `<i class="${j < k ? 'p' : ''}${j === k ? ' now' : ''}">${ARW[P.mine[j]] || ''}</i>`).join('');
  $('#tracks').style.setProperty('--n', N);
  $('#tracks').innerHTML = P.echoes.map((r, i) => {
    const watched = P.L.observe && sees(P.L, cur, cur.actors[i]); // paused next tick
    const label = i < P.locked ? t('trkY', { n: i + 1 }) : i + 1;
    return `<div class="trk${i < P.locked ? ' lk' : ''}${watched ? ' eye' : ''}${cur.rev[i] ? ' rw' : ''}" data-e="${i}" style="--c:${echoCol(i)}"><span class="th" title="${esc(i < P.locked ? t('lockedTape') : '')}">${watched ? '⏸' : cur.rev[i] ? '⏪' : esc(label)}</span><div class="cells">${echoCells(i)}</div>`
      + (i === n - 1 && i >= P.locked ? `<button type="button" class="erase" id="bDrop" title="${esc(t('erase'))}" aria-label="${esc(t('erase'))}">✕</button>` : '<span class="erase-sp"></span>') + '</div>';
  }).join('')
    + `<div class="trk me"><span class="th">${esc(t('trkYou'))}</span><div class="cells">${myCells}</div><span class="erase-sp"></span></div>`;
  // splice controls
  const canCut = (P.def.cuts || 0) > 0;
  $('#bCut').hidden = !canCut;
  $('#cutL').textContent = t('kCut') + ' ' + cutsLeft();
  $('#bCut').classList.toggle('on', P.cut);
  $('.deck').classList.toggle('cutting', P.cut);
  $('#cutbar').hidden = !P.cut;
  if (P.cut) {
    $('#cutN').textContent = t('cutLeft', { n: cutsLeft() });
    for (const b of document.querySelectorAll('#cutbar [data-tool]')) b.setAttribute('aria-pressed', b.dataset.tool === P.tool ? 'true' : 'false');
  }
  $('#hintL').textContent = t('kHint') + ' ' + HINT_COST;
  $('#bHint').title = t('hint', { n: HINT_COST });
  $('#bRecord').title = t('record'); $('#bRound').title = t('retryRound'); $('#bRestart').title = t('restart');
  $('#bUndo').disabled = P.cut ? !P.edits.length : !k;
  $('#bRecord').disabled = !k || P.cut;
  $('#bRestart').disabled = n === P.locked && !P.edits.length;
  fitView();
}
// keep the room inside the space between the label sticker and the deck
// the room is fitted between the label sticker and whatever sits on top of the deck (the tip or the tutorial bubble)
function fitView() {
  const h = innerHeight, top = $('#sticker').getBoundingClientRect().bottom + 8;
  let edge = $('#dock').getBoundingClientRect().top;
  for (const el of [$('#tip'), $('#coach').hidden ? null : $('#coachBubble')]) if (el && el.getClientRects().length) edge = Math.min(edge, el.getBoundingClientRect().top);
  renderer.setInset(Math.max(0, top), Math.max(0, h - edge + 8));
}
{ const ro = new ResizeObserver(() => fitView()); ro.observe($('#dock')); ro.observe($('#tip')); ro.observe($('#coachBubble')); }
function showTip(s) { const el = $('#tip'); el.textContent = s || ''; el.hidden = !s; fitView(); }

/* ---------- panels ---------- */
// one panel, three views: 'levels' = the tape shelf, 'today' = daily challenge + rewards, 'back' = settings (rear panel)
let sheet = '';
function openSheet(k) {
  sheet = k === 'settings' ? 'back' : k === 'today' || k === 'closet' ? k : 'levels';
  $('#shelf').hidden = false; $('#front').scrollTop = 0; $('#closet').scrollTop = 0; renderSheet(); sfx('ui'); Music.mode('menu');
  if (sheet === 'closet') closetOpen(); else mirrorView?.stop();
  $('#shelfX').focus({ preventScroll: true });
  if (sheet === 'levels') $('#front .tape.cur')?.scrollIntoView({ block: 'center' });
}
function closeSheet() { sheet = ''; closeBuy(); mirrorView?.stop(); $('#shelf').hidden = true; Music.mode('level'); }
function renderSheet() {
  if (!sheet) return;
  const back = sheet === 'back', closet = sheet === 'closet';
  $('#shelfT').textContent = t(back ? 'settings' : closet ? 'closet' : sheet === 'today' ? 'tab.today' : 'shelfT');
  $('#shelf').classList.toggle('flipped', back);
  $('#shelf .sandchip').style.display = sheet === 'levels' ? 'none' : ''; // the shelf is only for picking a room
  $('#front').hidden = back || closet; $('#back').hidden = !back; $('#closet').hidden = !closet;
  if (back) settingsRender();
  else if (closet) closetRender();
  else { const y = $('#front').scrollTop; $('#front').innerHTML = sheet === 'today' ? todayHTML() : shelvesHTML(); $('#front').scrollTop = y; }
  updCD();
}

const STAR = '★', NOSTAR = '☆';
function shelvesHTML() {
  return CHAPTERS.map((c, ci) => {
    const got = c.levels.reduce((s, id) => s + (S.stars[id] || 0), 0);
    return `<section class="shelfrow"><h3 class="sh-lab"><span>${t('chapter', { n: c.id })} · ${t(c.key)}</span><small>${got}/${c.levels.length * 3} ${STAR}</small></h3>
      <div class="tapes">${c.levels.map(id => {
        const open = levelOpen(id), s = S.stars[id] || 0, cur = P && P.id === id && !P.daily;
        return `<button class="tape${cur ? ' cur' : ''}" data-a="lv" data-id="${id}" ${open ? '' : 'disabled'} style="--tc:${echoCol(ci)}">
          <span class="t-band"></span><b class="t-id">${id}</b>
          <span class="t-st" aria-label="${s}/3">${open ? STAR.repeat(s) + NOSTAR.repeat(3 - s) : t('locked')}</span>
          <span class="t-reel"></span></button>`;
      }).join('')}</div><div class="plank"></div></section>`;
  }).join('');
}

function todayHTML() {
  const d = S.daily, idx = (S.login.streak - 1) % 7, claimed = S.login.claimed === d.date, got = d.q.filter(q => q.got).length;
  const pk = dailyPick(d.date);
  const board = boardRows === null ? `<p class="muted">${t('boardLogin')}</p>`
    : !boardRows.length ? `<p class="muted">${t('boardEmpty')}</p>`
    : `<ol class="board">${boardRows.map((r, i) => `<li class="${r.me ? 'me' : ''}"><span>${i + 1}</span><b>${esc(r.name)}${r.me ? ' · ' + t('you') : ''}</b><em>${t('boardRow', { e: r.ech, s: r.steps })}</em></li>`).join('')}</ol>`;
  return `<section class="shelfrow today" id="todayShelf"><h3 class="sh-lab only-cd"><small id="cd"></small></h3>
    <div class="today-grid"><div class="tcol">
    <button class="vhs" data-a="daily"><span class="v-win"><i></i><i></i></span>
      <span class="v-lab"><b>${t('dailyT')}</b><span>${pk.id}${pk.mir ? ' ' + t('mirrored') : ''}</span><span>${pk.mod === 'tight' ? t('mod.tight', { n: pk.def.par }) : t('mod.' + pk.mod)}</span>
      <em>${d.best ? t('best', { e: d.best.ech, s: d.best.steps }) : t('play') + ' ▶'}</em></span></button>
    <h3>${t('board')}</h3>${board}</div><div class="tcol">
    <h3>${t('streak')} <small>${t('streakN', { n: S.login.streak })}</small></h3>
    <div class="week">${LOGIN.map((r, i) => `<div class="day${i < idx || (i === idx && claimed) ? ' got' : ''}${i === idx ? ' now' : ''}"><small>${t('day', { n: i + 1 })}</small><span>${r}</span></div>`).join('')}</div>
    <p class="muted">${themeOpen('neon') ? '' : t('neonAt', { n: Math.min(7, S.maxStreak) })}</p>
    <button class="${claimed ? '' : 'pri '}wide" data-a="login" ${claimed ? 'disabled' : ''}>${t(claimed ? 'claimed' : 'claimLogin')}</button>
    <h3>${t('quests')} <small>${t('rerollLeft', { n: d.rr })}</small></h3>
    ${d.q.map((q, i) => `<div class="q${q.got ? ' got' : ''}"><p>${qText(q)}</p><div class="pb"><i style="width:${q.p / q.n * 100}%"></i></div>
      <div class="qr"><span>${q.p}/${q.n} · ${t('sandN', { n: QR[q.tier] })}</span>
      ${q.got ? `<em>${t('got')}</em>` : q.done ? `<button class="pri" data-a="claim" data-i="${i}">${t('claim')}</button>` : d.rr > 0 ? `<button data-a="reroll" data-i="${i}">${t('reroll')}</button>` : ''}</div></div>`).join('')}
    ${d.chest ? `<div class="chest">${t('chestDone', { n: d.chest })}</div>` : got === 3 ? `<div class="chest ready"><button class="pri" data-a="chest">${t('chestOpen')}</button></div>` : `<div class="chest">${t('chestWait', { n: got })}</div>`}
    </div></div><div class="plank"></div></section>`;
}

function settingsRender() {
  const sel = $('#langSel');
  if (!sel.options.length) for (const l of LANGS) sel.add(new Option(l.name, l.id));
  sel.value = lang();
  const ch1 = CHAPTERS[0].levels, n1 = ch1.filter(id => S.stars[id]).length;
  $('#themes').innerHTML = THEME_ORDER.map(k => {
    const open = themeOpen(k), th = THEMES[k].css;
    const lock = k === 'paper' ? t('lockCh', { n: n1, m: ch1.length }) : k === 'neon' ? t('lockStreak', { n: Math.min(7, S.maxStreak) }) : '';
    return `<button class="thcard${S.theme === k ? ' on' : ''}" data-th="${k}" ${open ? '' : 'disabled'} style="--a:${th['--bg']};--b:${th['--acc']};--c:${th['--acc2']}">
      <i class="swatch"></i><b>${t('th.' + k)}</b><small>${open ? t(S.theme === k ? 'thUsing' : 'thUse') : lock}</small></button>`;
  }).join('');
  $('#soundBtn').setAttribute('aria-checked', S.sound ? 'true' : 'false');
  $('#musicBtn').setAttribute('aria-checked', S.music ? 'true' : 'false');
  $('#musicVol').value = Math.round(S.musicVol * 100); $('#musicVol').disabled = !S.music;
}

$('#front').addEventListener('click', e => {
  const b = e.target.closest('button[data-a]'); if (!b || b.disabled) return;
  const a = b.dataset.a, d = S.daily, i = +b.dataset.i;
  sfx('ui');
  if (a === 'lv') { startLevel(b.dataset.id); return; }
  if (a === 'daily') { startLevel(null, true); return; }
  if (a === 'login' && S.login.claimed !== d.date) {
    const r = LOGIN[(S.login.streak - 1) % 7]; addSand(r, 'login', { d: (S.login.streak - 1) % 7 + 1 }); S.login.claimed = d.date;
    S.maxStreak = Math.max(S.maxStreak, S.login.streak); checkUnlocks();
  } else if (a === 'claim' && d.q[i].done && !d.q[i].got) { d.q[i].got = true; addSand(QR[d.q[i].tier], 'quest'); }
  else if (a === 'reroll' && d.rr > 0) {
    const used = d.q.map(q => q.k), keys = Object.keys(QN).filter(k => !used.includes(k));
    d.q[i] = mkQuest(keys[Math.floor(Math.random() * keys.length)], Math.floor(Math.random() * 3)); d.rr--;
  } else if (a === 'chest' && !d.chest) { d.chest = 40 + Math.floor(Math.random() * 41); addSand(d.chest, 'chest'); }
  mark(); renderSheet();
});
$('#themes').addEventListener('click', e => {
  const b = e.target.closest('button[data-th]'); if (!b || b.disabled) return;
  applyTheme(b.dataset.th); sfx('ui'); mark(); settingsRender();
});
$('#langSel').addEventListener('change', e => setLang(e.target.value));
$('#soundBtn').addEventListener('click', () => { S.sound = !S.sound; sfx('ui'); mark(); settingsRender(); });
$('#musicBtn').addEventListener('click', () => { S.music = !S.music; Music.set(S.music, S.musicVol); mark(); settingsRender(); });
$('#musicVol').addEventListener('input', e => { S.musicVol = +e.target.value / 100; Music.set(S.music, S.musicVol); });
$('#musicVol').addEventListener('change', () => mark());
// browsers only start audio after the player does something
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => Music.unlock(), true);
$('#shelfX').addEventListener('click', () => { closeSheet(); sfx('ui'); });
for (const b of document.querySelectorAll('[data-sand]')) b.addEventListener('click', openSand);
$('#sandDlg').addEventListener('click', e => { if (e.target.id === 'sandDlg' || e.target.closest('[data-x]')) { closeSand(); sfx('ui'); } });
for (const b of document.querySelectorAll('[data-open]')) b.addEventListener('click', () => openSheet(b.dataset.open));

function badges() {
  if (!S.daily) return;
  const d = S.daily, n = (S.login.claimed !== d.date ? 1 : 0) + d.q.filter(q => q.done && !q.got).length + (!d.done ? 1 : 0);
  const el = $('#bdg-today'); el.hidden = !n; el.textContent = n;
  if (sandShown === null) for (const el of document.querySelectorAll('.sandN')) el.textContent = S.sand; // not while it rolls
}
function updCD() {
  const el = $('#cd'); if (!el) return;
  const n = new Date(), s = Math.floor((new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n) / 1000);
  el.textContent = t('reset', { t: pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s / 60) % 60) + ':' + pad(s % 60) });
}

/* ---------- input ---------- */
const KEYS = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R', w: 'U', s: 'D', a: 'L', d: 'R', W: 'U', S: 'D', A: 'L', D: 'R', ' ': 'W' };
let hold = null;
function press(a) { act(a); clearInterval(hold); hold = setInterval(() => act(a), 160); }
const release = () => { clearInterval(hold); hold = null; };
window.addEventListener('keydown', e => {
  if (e.target.closest?.('input,select,textarea') || !$('#auth').hidden || Manual.isOpen()) return;
  if (sandOpen()) { if (e.key === 'Escape') closeSand(); return; }
  if (buyOpen()) { if (e.key === 'Escape') closeBuy(); return; }
  if (e.key === 'Escape') { if (!$('#shelf').hidden) closeSheet(); else if (P && P.cut) setCut(false); return; }
  if ((e.key === 'c' || e.key === 'C') && P && (P.def.cuts || 0) > 0 && $('#shelf').hidden) { setCut(!P.cut); return; }
  if (!$('#shelf').hidden) return;
  if ((e.key === 'o' || e.key === 'O') && $('#modal').hidden && !Manual.isOpen()) { openSheet('settings'); return; }
  if (e.repeat) { if (KEYS[e.key]) e.preventDefault(); return; }
  if (KEYS[e.key]) { e.preventDefault(); press(KEYS[e.key]); }
  else if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') { e.preventDefault(); undo(); }
  else if (e.key === 'Enter' && $('#modal').hidden) { e.preventDefault(); record(false); }
  else if ((e.key === 'r' || e.key === 'R') && P && !P.busy) { resetRound(); Music.fx('rewind'); }
});
window.addEventListener('keyup', e => { if (KEYS[e.key]) release(); });
window.addEventListener('blur', release);

// swipe on the room
const stage = $('#stage');
let sw = null;
stage.addEventListener('pointerdown', e => { if (e.target.closest('button,.dock,.sticker,.modal')) return; sw = { x: e.clientX, y: e.clientY }; });
stage.addEventListener('pointerup', e => {
  if (!sw) return;
  const dx = e.clientX - sw.x, dy = e.clientY - sw.y, far = Math.max(Math.abs(dx), Math.abs(dy)); sw = null;
  if (far < 10) { poke(e.clientX, e.clientY); return; }
  if (far < 24) return;
  act(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U'));
});
// a tap on a character (you or an echo) gets a reaction; it is not a move and never touches the tape
function poke(x, y) {
  if (!P || !$('#modal').hidden || !$('#shelf').hidden || Manual.isOpen() || sandOpen()) return;
  const i = renderer.pick(x, y); if (i < 0) return;
  const r = renderer.poke(i); if (r) voice(r.v); // null while it is still dizzy
}
let hov = 0;
stage.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || sw) return;
  const n = performance.now(); if (n - hov < 90) return; hov = n;
  stage.style.cursor = !e.target.closest('button,.dock,.sticker,.modal') && renderer.pick(e.clientX, e.clientY) >= 0 ? 'pointer' : '';
});
// left alone for a while, you yawn and get sleepy eyes until the next key or tap
let lastInput = performance.now(), dozing = false;
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { lastInput = performance.now(); if (dozing) { dozing = false; renderer.setIdle(-1, null); } }, true);
function doze() {
  if (dozing || !P || P.busy || !$('#shelf').hidden || !$('#modal').hidden || Manual.isOpen() || performance.now() - lastInput < 20000) return;
  dozing = true; renderer.react(-1, { face: 'yawn', anim: 'squish', dur: 1.2, hold: 1.6 }); renderer.setIdle(-1, 'sleepy');
}
for (const b of document.querySelectorAll('[data-dir]')) {
  b.addEventListener('pointerdown', e => { e.preventDefault(); press(b.dataset.dir); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, release);
}
$('#bUndo').addEventListener('click', undo);
$('#bRecord').addEventListener('click', () => record(false));
$('#bRound').addEventListener('click', () => { if (P && !P.busy) { resetRound(); sfx('ui'); Music.fx('rewind'); } });
$('#bRestart').addEventListener('click', () => { restartLevel(); sfx('ui'); Music.fx('rewind'); });
$('#bHint').addEventListener('click', hint);
$('#tracks').addEventListener('click', e => {
  if (e.target.closest('#bDrop')) { dropEcho(); return; }
  const cell = e.target.closest('.trk[data-e] i[data-c]');
  if (cell && P && P.cut) spliceAt(+cell.closest('.trk').dataset.e, +cell.dataset.c);
});
$('#bCut').addEventListener('click', () => setCut(!P.cut));
for (const id of ['#bManual', '#bManual3']) $(id).addEventListener('click', () => Manual.open());
$('#bTutReset').addEventListener('click', () => {
  Guide.reset(); sfx('ui'); closeSheet();
  toast(t('tutResetDone'));
  if (P && !P.daily) startLevel(P.id); // replays this room's guide if it has one
});
$('#cutbar').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.tool) { P.tool = b.dataset.tool; sfx('ui'); hud(); }
  else if (b.id === 'cutDone') setCut(false);
});

/* ---------- leaderboard hook ---------- */
let boardRows = null; // null = not signed in, [] = empty

/* ---------- public API ---------- */
function normalise(d) {
  const s = Object.assign(fresh(), d || {});
  s.login = Object.assign(fresh().login, (d && d.login) || {});
  s.stats = Object.assign(fresh().stats, (d && d.stats) || {});
  s.themes = Object.assign({ toy: 1 }, (d && d.themes) || {});
  s.tut = Object.assign({}, (d && d.tut) || {});
  s.look = cleanLook(d && d.look);
  s.owned = Object.assign({}, (d && d.owned) || {});
  s.draft = Object.fromEntries(Object.entries((d && d.draft) || {}).filter(([c, id]) => ITEMS[c] && ITEMS[c].some(x => x.id === id)));
  return s;
}

export const Game = {
  start(saved) {
    S = normalise(saved);
    Guide.init({ state: () => S, save: mark, levelOpen, sfx, theme: () => THEMES[S.theme], duck: d => Music.duck(d),
      play: () => P, simulate: sol => runRound(P.L, P.echoes, sol), guide3d: x => renderer.setGuide(x), refit: () => fitView() });
    Music.set(S.music, S.musicVol);
    rollDay();
    checkUnlocks();
    setWorn(S.look, bodyColor(S.look));
    applyTheme(S.theme);
    startLevel(ORDER.find(id => !S.stars[id]) || S.last || '1-1'); // pick up at the first room not yet beaten
    setInterval(() => { if (rollDay()) renderSheet(); updCD(); doze(); }, 1000);
    onLang(() => { hud(); renderSheet(); if (P && !$('#tip').hidden) showTip(P.daily ? modText() : t('tip.' + P.id)); });
    window.claude?.hot?.snapshot?.(() => S);
    badges();
  },
  state: () => S,
  adopt(d) { S = normalise(d); rollDay(); checkUnlocks(); setWorn(S.look, bodyColor(S.look)); applyTheme(S.theme); mark(); renderSheet(); hud(); },
  onChange(f) { changed = f; },
  onDaily(f) { dailyCb = f; },
  dailyBest: () => (S.daily && S.daily.best ? { date: S.daily.date, ...S.daily.best } : null),
  setBoard(rows) { boardRows = rows; if (sheet === 'front') renderSheet(); },
  toast,
};
