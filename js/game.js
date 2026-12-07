// Yesterday Me: rounds, recording, progress, daily systems and the panels.
import { t, lang, onLang, LANGS, setLang } from './i18n.js';
import { parse, init, step, runRound, mirror, MAX_ECHOES } from './sim.js';
import { LEVELS, CHAPTERS, ORDER, chapterOf } from './levels.js';
import { THEMES, THEME_ORDER, UNLOCK } from './themes.js';
import { Renderer } from './render.js';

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
  daily: null, stats: { clears: 0, paradox: 0, pushes: 0, echoes: 0 }, sound: true, seen: Date.now(), last: '1-1' });
let S = fresh();
let changed = () => {}, dailyCb = null;
const mark = () => { changed(); badges(); };

/* ---------- sound ---------- */
let ac = null;
function sfx(kind) {
  if (!S.sound) return;
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)();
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
}
function applyTheme(k) {
  if (!themeOpen(k)) k = 'toy';
  S.theme = k;
  const th = THEMES[k], root = document.documentElement;
  for (const v in th.css) root.style.setProperty(v, th.css[v]);
  root.dataset.look = k;
  renderer.setTheme(th);
  if (P) { renderer.setActors(P.echoes.length + 1); renderer.setState(last(), true); paths(); }
}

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
const maxEchoes = () => (P.mod === 'tight' ? P.def.par : MAX_ECHOES);
const levelOpen = id => { const i = ORDER.indexOf(id); return i <= 0 || !!S.stars[ORDER[i - 1]]; };

function startLevel(id, daily) {
  const pick = daily ? dailyPick(S.daily.date) : null;
  const def = pick ? pick.def : LEVELS[id];
  P = { id: pick ? pick.id : id, def, L: parse(def), echoes: [], mine: '', states: null, daily: !!pick, mod: pick ? pick.mod : 'none', mir: pick && pick.mir, hint: null, busy: false };
  if (!daily) S.last = id;
  renderer.load(P.L);
  closeSheet(); $('#modal').hidden = true; hideBanner();
  resetRound();
  const tip = daily ? modText() : t('tip.' + id);
  showTip(tip);
  mark();
}
function modText() {
  const m = P.mod === 'tight' ? t('mod.tight', { n: P.def.par }) : t('mod.' + P.mod);
  return t('dailyT') + ' · ' + m + (P.mir ? ' ' + t('mirrored') : '');
}
function resetRound() {
  P.mine = '';
  P.states = [init(P.L, P.echoes.length + 1)];
  renderer.setActors(P.echoes.length + 1);
  renderer.setState(last(), true);
  paths(); hud();
}
function paths() {
  const n = P.echoes.length;
  const st = runRound(P.L, P.echoes, 'W'.repeat(P.def.steps));
  const ps = P.echoes.map((_, i) => st.map(s => [s.actors[i].x, s.actors[i].y]));
  renderer.setPaths(ps, P.hint && P.hint.i === n ? P.hint.pts : null);
}

function act(a) {
  if (!P || P.busy || !$('#modal').hidden || !$('#sheet').hidden) return;
  if (P.mine.length >= P.def.steps) return;
  const prev = last();
  const next = step(P.L, prev, [...P.echoes.map(r => r[prev.tick] || 'W'), a]);
  P.states.push(next); P.mine += a;
  renderer.setState(next);
  const me = next.actors[next.actors.length - 1];
  const doorMoved = Object.keys(next.open).some(k => next.open[k] !== prev.open[k]);
  sfx(next.pushes > prev.pushes ? 'push' : doorMoved ? 'door' : a === 'W' ? 'wait' : me.blocked ? 'bump' : 'step');
  if (next.pushes > prev.pushes) { S.stats.pushes += next.pushes - prev.pushes; bump('push', next.pushes - prev.pushes); }
  $('#tip').hidden = true;
  if (next.dead) {
    P.busy = true;
    const echo = next.dead.who < P.echoes.length, why = next.dead.why;
    if (echo) { S.stats.paradox++; bump('paradox'); renderer.burst('paradox'); sfx('paradox'); banner(t('paradox'), t(why === 'pit' ? 'paradoxPit' : 'paradoxLaser')); }
    else { renderer.burst('death'); sfx('death'); banner(t('youDied'), t(why === 'pit' ? 'diedPit' : 'diedLaser')); }
    setTimeout(() => { P.busy = false; hideBanner(); resetRound(); }, 1600);
    hud(); return;
  }
  if (next.win) {
    if (P.mod === 'gemrun' && !next.gem) toast(t('needGem'));
    else { win(next); return; }
  }
  if (P.mine.length >= P.def.steps) record(true);
  hud();
}
function undo() {
  if (!P || P.busy || !P.mine.length) return;
  P.mine = P.mine.slice(0, -1); P.states.pop();
  renderer.setActors(P.echoes.length + 1); renderer.setState(last(), true); sfx('ui'); hud();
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
}
function dropEcho() { if (!P || P.busy || !P.echoes.length) return; P.echoes.pop(); sfx('ui'); resetRound(); }
function restartLevel() { if (!P || P.busy) return; P.echoes = []; P.hint = null; resetRound(); }
function hint() {
  if (!P || P.busy) return;
  if (P.hint && P.hint.i === P.echoes.length) { toast(t('hintShown')); return; }
  if (S.sand < HINT_COST) { toast(t('hintNoSand', { n: HINT_COST })); return; }
  const sol = P.def.sol, i = Math.min(P.echoes.length, sol.length - 1);
  const st = runRound(P.L, sol.slice(0, i), sol[i]);
  P.hint = { i: P.echoes.length, pts: st.map(s => { const a = s.actors[s.actors.length - 1]; return [a.x, a.y]; }) };
  S.sand -= HINT_COST; paths(); mark();
  toast(t('hintShown'), i > 0 ? t('hintWarn') : '');
}

function win(st) {
  P.busy = true; sfx('win'); renderer.burst('win');
  const ech = P.echoes.length, steps = P.mine.length, stars = 1 + (ech <= P.def.par ? 1 : 0) + (st.gem ? 1 : 0);
  let gain = 0, rank = '';
  if (P.daily) {
    const score = ech * 100 + steps, d = S.daily;
    if (!d.best || score < d.best.score) d.best = { score, ech, steps };
    if (!d.done) { d.done = true; gain = 30; bump('daily'); }
    dailyCb && dailyCb({ date: d.date, score: d.best.score, ech: d.best.ech, steps: d.best.steps });
    rank = t('best', { e: d.best.ech, s: d.best.steps });
  } else {
    const old = S.stars[P.id] || 0;
    if (stars > old) { gain = (stars - old) * 10; S.stars[P.id] = stars; }
    S.stats.clears++; bump('clear'); bump('stars', stars);
    if (ech === P.def.par) bump('par');
  }
  S.sand += gain;
  checkUnlocks(); mark();
  const nextId = ORDER[ORDER.indexOf(P.id) + 1];
  const star = on => `<svg class="star${on ? ' on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2 6.3 20.3l1.2-6.4L2.8 9.5l6.4-.8z"/></svg>`;
  const m = $('#modal');
  m.innerHTML = `<div class="card"><h2>${t(P.daily ? 'dailyClear' : 'clear')}</h2>
    <div class="stars">${[1, 2, 3].map(i => star(i <= stars)).join('')}</div>
    <ul class="res"><li>${t('echoUsed', { n: ech, m: P.def.par })}</li><li>${t(st.gem ? 'gemGot' : 'gemMiss')}</li>
    ${gain ? `<li class="gain">${t('sandN', { n: '+' + gain })}</li>` : ''}${rank ? `<li>${rank}</li>` : ''}</ul>
    <div class="row">${P.daily ? '' : nextId ? `<button class="pri" data-m="next">${t('next')}</button>` : `<p>${t('allDone')}</p>`}
    <button data-m="retry">${t('retry')}</button><button data-m="${P.daily ? 'today' : 'levels'}">${t(P.daily ? 'tab.today' : 'toLevels')}</button></div></div>`;
  m.hidden = false; m.querySelector('button')?.focus({ preventScroll: true });
  m.onclick = e => {
    const b = e.target.closest('button[data-m]'); if (!b) return;
    m.hidden = true; P.busy = false;
    if (b.dataset.m === 'next') startLevel(nextId);
    else if (b.dataset.m === 'retry') startLevel(P.id, P.daily);
    else { restartLevel(); openSheet(b.dataset.m); }
  };
}

/* ---------- HUD ---------- */
function hud() {
  if (!P) return;
  const ch = chapterOf(P.id);
  $('#lvName').textContent = P.daily ? t('dailyT') : P.id + ' · ' + t(ch.key);
  $('#roundC').textContent = t('round', { n: P.echoes.length + 1 });
  $('#echoC').textContent = t('echoes', { n: P.echoes.length, m: maxEchoes() });
  $('#stepT').textContent = t('steps', { n: P.mine.length, m: P.def.steps });
  $('#stepBar').style.width = (P.mine.length / P.def.steps * 100) + '%';
  $('#parC').textContent = t('par', { n: P.def.par });
  const col = n => '#' + THEMES[S.theme].echoes[n % 4].toString(16).padStart(6, '0');
  $('#echoList').innerHTML = P.echoes.map((_, i) => `<span class="ech" style="--c:${col(i)}">${i + 1}</span>`).join('')
    + (P.echoes.length ? `<button class="mini" id="bDrop" title="${esc(t('dropEcho'))}">${esc(t('dropEcho'))}</button>` : '');
  $('#bHint').textContent = t('hint', { n: HINT_COST });
  $('#bUndo').disabled = !P.mine.length;
  $('#bRecord').disabled = !P.mine.length;
}
function showTip(s) { const el = $('#tip'); el.textContent = s || ''; el.hidden = !s; }

/* ---------- panels ---------- */
let sheet = '';
function openSheet(k) { sheet = k; $('#sheet').hidden = false; renderSheet(); $('#panelX').focus({ preventScroll: true }); sfx('ui'); }
function closeSheet() { sheet = ''; $('#sheet').hidden = true; }
function renderSheet() {
  if (!sheet) return;
  $('#panelT').textContent = t(sheet === 'levels' ? 'levelsT' : sheet === 'today' ? 'tab.today' : 'settings');
  $('#pane').hidden = sheet === 'settings'; $('#settings').hidden = sheet !== 'settings';
  if (sheet === 'levels') $('#pane').innerHTML = levelsHTML();
  else if (sheet === 'today') $('#pane').innerHTML = todayHTML();
  else settingsRender();
  updCD();
}

function levelsHTML() {
  const d = dailyPick(S.daily.date);
  return `<button class="dailycard" data-a="daily"><b>${t('dailyT')}</b><span>${d.id}${d.mir ? ' ↔' : ''} · ${d.mod === 'tight' ? t('mod.tight', { n: d.def.par }) : t('mod.' + d.mod)}</span>
    <em>${S.daily.best ? t('best', { e: S.daily.best.ech, s: S.daily.best.steps }) : t('play')}</em></button>`
    + CHAPTERS.map(c => {
      const got = c.levels.reduce((s, id) => s + (S.stars[id] || 0), 0);
      return `<h3>${t('chapter', { n: c.id })} · ${t(c.key)} <small>${got}/${c.levels.length * 3} ★</small></h3><div class="lvgrid">`
        + c.levels.map(id => {
          const open = levelOpen(id), s = S.stars[id] || 0;
          return `<button class="lv${P && P.id === id && !P.daily ? ' cur' : ''}" data-a="lv" data-id="${id}" ${open ? '' : 'disabled'}>
            <b>${id}</b><span class="st">${open ? '★'.repeat(s) + '☆'.repeat(3 - s) : t('locked')}</span></button>`;
        }).join('') + '</div>';
    }).join('');
}

function todayHTML() {
  const d = S.daily, idx = (S.login.streak - 1) % 7, claimed = S.login.claimed === d.date, got = d.q.filter(q => q.got).length;
  const pk = dailyPick(d.date);
  const board = boardRows === null ? `<p class="muted">${t('boardLogin')}</p>`
    : !boardRows.length ? `<p class="muted">${t('boardEmpty')}</p>`
    : `<ol class="board">${boardRows.map((r, i) => `<li class="${r.me ? 'me' : ''}"><span>${i + 1}</span><b>${esc(r.name)}${r.me ? ' · ' + t('you') : ''}</b><em>${t('boardRow', { e: r.ech, s: r.steps })}</em></li>`).join('')}</ol>`;
  return `<div class="dailybox"><div><b>${t('dailyT')}</b><p>${pk.id}${pk.mir ? ' ' + t('mirrored') : ''}<br>${pk.mod === 'tight' ? t('mod.tight', { n: pk.def.par }) : t('mod.' + pk.mod)}</p>
      ${d.best ? `<p class="muted">${t('best', { e: d.best.ech, s: d.best.steps })}</p>` : ''}</div>
      <button class="pri" data-a="daily">${t('play')}</button></div>
    <h3>${t('board')}</h3>${board}
    <h3>${t('streak')} <small>${t('streakN', { n: S.login.streak })}</small></h3>
    <div class="week">${LOGIN.map((r, i) => `<div class="day${i < idx || (i === idx && claimed) ? ' got' : ''}${i === idx ? ' now' : ''}"><small>${t('day', { n: i + 1 })}</small><span>${r}</span></div>`).join('')}</div>
    <p class="muted">${themeOpen('neon') ? '' : t('neonAt', { n: Math.min(7, S.maxStreak) })}</p>
    <button class="${claimed ? '' : 'pri '}wide" data-a="login" ${claimed ? 'disabled' : ''}>${t(claimed ? 'claimed' : 'claimLogin')}</button>
    <h3>${t('quests')} <small>${t('rerollLeft', { n: d.rr })}</small></h3>
    ${d.q.map((q, i) => `<div class="q${q.got ? ' got' : ''}"><p>${qText(q)}</p><div class="pb"><i style="width:${q.p / q.n * 100}%"></i></div>
      <div class="qr"><span>${q.p}/${q.n} · ${t('sandN', { n: QR[q.tier] })}</span>
      ${q.got ? `<em>${t('got')}</em>` : q.done ? `<button class="pri" data-a="claim" data-i="${i}">${t('claim')}</button>` : d.rr > 0 ? `<button data-a="reroll" data-i="${i}">${t('reroll')}</button>` : ''}</div></div>`).join('')}
    ${d.chest ? `<div class="chest">${t('chestDone', { n: d.chest })}</div>` : got === 3 ? `<div class="chest ready"><button class="pri" data-a="chest">${t('chestOpen')}</button></div>` : `<div class="chest">${t('chestWait', { n: got })}</div>`}
    <p class="muted" id="cd"></p>`;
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
      <i class="sw"></i><b>${t('th.' + k)}</b><small>${open ? t(S.theme === k ? 'thUsing' : 'thUse') : lock}</small></button>`;
  }).join('');
  $('#soundBtn').setAttribute('aria-checked', S.sound ? 'true' : 'false');
}

$('#pane').addEventListener('click', e => {
  const b = e.target.closest('button[data-a]'); if (!b || b.disabled) return;
  const a = b.dataset.a, d = S.daily, i = +b.dataset.i;
  sfx('ui');
  if (a === 'lv') { startLevel(b.dataset.id); return; }
  if (a === 'daily') { startLevel(null, true); return; }
  if (a === 'login' && S.login.claimed !== d.date) {
    const r = LOGIN[(S.login.streak - 1) % 7]; S.sand += r; S.login.claimed = d.date;
    S.maxStreak = Math.max(S.maxStreak, S.login.streak); toast(t('claimLogin'), t('sandN', { n: '+' + r })); checkUnlocks();
  } else if (a === 'claim' && d.q[i].done && !d.q[i].got) { d.q[i].got = true; S.sand += QR[d.q[i].tier]; }
  else if (a === 'reroll' && d.rr > 0) {
    const used = d.q.map(q => q.k), keys = Object.keys(QN).filter(k => !used.includes(k));
    d.q[i] = mkQuest(keys[Math.floor(Math.random() * keys.length)], Math.floor(Math.random() * 3)); d.rr--;
  } else if (a === 'chest' && !d.chest) { d.chest = 40 + Math.floor(Math.random() * 41); S.sand += d.chest; toast(t('chestOpen'), t('sandN', { n: '+' + d.chest })); }
  mark(); renderSheet();
});
$('#themes').addEventListener('click', e => {
  const b = e.target.closest('button[data-th]'); if (!b || b.disabled) return;
  applyTheme(b.dataset.th); sfx('ui'); mark(); settingsRender();
});
$('#langSel').addEventListener('change', e => setLang(e.target.value));
$('#soundBtn').addEventListener('click', () => { S.sound = !S.sound; sfx('ui'); mark(); settingsRender(); });
$('#panelX').addEventListener('click', closeSheet);
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
for (const b of document.querySelectorAll('[data-open]')) b.addEventListener('click', () => openSheet(b.dataset.open));

function badges() {
  if (!S.daily) return;
  const d = S.daily, n = (S.login.claimed !== d.date ? 1 : 0) + d.q.filter(q => q.done && !q.got).length + (!d.done ? 1 : 0);
  const el = $('#bdg-today'); el.hidden = !n; el.textContent = n;
  $('#sandN').textContent = S.sand;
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
  if (e.target.closest('input,select,textarea') || !$('#auth').hidden) return;
  if (e.key === 'Escape') { if (!$('#sheet').hidden) closeSheet(); return; }
  if (e.repeat) { if (KEYS[e.key]) e.preventDefault(); return; }
  if (KEYS[e.key]) { e.preventDefault(); press(KEYS[e.key]); }
  else if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') { e.preventDefault(); undo(); }
  else if (e.key === 'Enter' && $('#modal').hidden) { e.preventDefault(); record(false); }
  else if (e.key === 'r' || e.key === 'R') resetRound();
});
window.addEventListener('keyup', e => { if (KEYS[e.key]) release(); });
window.addEventListener('blur', release);

// swipe on the room
const stage = $('#stage');
let sw = null;
stage.addEventListener('pointerdown', e => { if (e.target.closest('button,.hud,.modal')) return; sw = { x: e.clientX, y: e.clientY }; });
stage.addEventListener('pointerup', e => {
  if (!sw) return;
  const dx = e.clientX - sw.x, dy = e.clientY - sw.y; sw = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
  act(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U'));
});
for (const b of document.querySelectorAll('[data-dir]')) {
  b.addEventListener('pointerdown', e => { e.preventDefault(); press(b.dataset.dir); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, release);
}
$('#bUndo').addEventListener('click', undo);
$('#bRecord').addEventListener('click', () => record(false));
$('#bRound').addEventListener('click', () => { if (P && !P.busy) { resetRound(); sfx('ui'); } });
$('#bRestart').addEventListener('click', () => { restartLevel(); sfx('ui'); });
$('#bHint').addEventListener('click', hint);
$('#echoList').addEventListener('click', e => { if (e.target.id === 'bDrop') dropEcho(); });

/* ---------- leaderboard hook ---------- */
let boardRows = null; // null = not signed in, [] = empty

/* ---------- public API ---------- */
function normalise(d) {
  const s = Object.assign(fresh(), d || {});
  s.login = Object.assign(fresh().login, (d && d.login) || {});
  s.stats = Object.assign(fresh().stats, (d && d.stats) || {});
  s.themes = Object.assign({ toy: 1 }, (d && d.themes) || {});
  return s;
}

export const Game = {
  start(saved) {
    S = normalise(saved);
    rollDay();
    applyTheme(S.theme);
    startLevel(ORDER.find(id => !S.stars[id]) || S.last || '1-1'); // pick up at the first room not yet beaten
    setInterval(() => { if (rollDay()) renderSheet(); updCD(); }, 1000);
    onLang(() => { hud(); renderSheet(); if (P && !$('#tip').hidden) showTip(P.daily ? modText() : t('tip.' + P.id)); });
    window.claude?.hot?.snapshot?.(() => S);
    badges();
  },
  state: () => S,
  adopt(d) { S = normalise(d); rollDay(); checkUnlocks(); applyTheme(S.theme); mark(); renderSheet(); hud(); },
  onChange(f) { changed = f; },
  onDaily(f) { dailyCb = f; },
  dailyBest: () => (S.daily && S.daily.best ? { date: S.daily.date, ...S.daily.best } : null),
  setBoard(rows) { boardRows = rows; if (sheet === 'today') renderSheet(); },
  toast,
};
