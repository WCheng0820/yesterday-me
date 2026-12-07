// Background music, synthesised live with WebAudio (no audio files).
// One 8-bar song in A minor. The room starts with a pad and your melody; every echo you record (or that
// yesterday left you) adds a layer: bass, drums, arpeggio, counter-melody. So the song is literally your past
// selves playing along. The tape reacts too: undo/restart winds it back, a paradox stops it like a jammed
// cassette, and an echo on a rewind tile plays its layer backwards. Each art style has its own instruments.

let ac = null;
export function audioCtx() {
  ac ||= new (window.AudioContext || window.webkitAudioContext)();
  return ac;
}

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// ---- the song ----
const CHORDS = [[57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62]]; // Am F C/G G
const ROOTS = [45, 41, 48, 43];
const MELODY = [ // per bar: [16th step, midi note, length in 16ths]
  [[0, 76, 3], [4, 72, 2], [6, 74, 2], [8, 76, 4], [12, 69, 4]],
  [[0, 72, 3], [4, 69, 2], [6, 72, 2], [8, 74, 6], [14, 72, 2]],
  [[0, 76, 3], [4, 79, 2], [6, 76, 2], [8, 72, 4], [12, 74, 4]],
  [[0, 74, 6], [8, 71, 4], [12, 67, 4]],
  [[0, 76, 2], [2, 77, 2], [4, 76, 2], [6, 74, 2], [8, 72, 4], [12, 69, 4]],
  [[0, 69, 2], [2, 72, 2], [4, 77, 4], [8, 76, 4], [12, 74, 4]],
  [[0, 72, 4], [4, 76, 4], [8, 79, 6], [14, 77, 2]],
  [[0, 76, 4], [4, 74, 4], [8, 71, 8]],
];
const COUNTER = [[0, 64, 8], [8, 67, 8]]; // relative pattern, transposed to the chord's top note
const KICK = [0, 7, 8], SNARE = [4, 12], HAT = [0, 2, 4, 6, 8, 10, 12, 14];

// layers: 0 pad, 1 lead (you), 2 bass (echo 1), 3 drums (echo 2), 4 arpeggio (echo 3), 5 counter (echo 4)
const NL = 6;

// instruments per art style
const KITS = {
  toy: { // music box and wooden toys
    swing: 0.1, hiss: 0,
    pad: { type: 'sine', vol: 0.035, a: 0.4, r: 0.6 },
    lead: { type: 'triangle', vol: 0.11, a: 0.004, decay: 0.45, oct: 12, bell: true },
    bass: { type: 'triangle', vol: 0.13, a: 0.01, decay: 0.3 },
    arp: { type: 'sine', vol: 0.05, a: 0.003, decay: 0.18, oct: 24 },
    counter: { type: 'triangle', vol: 0.04, a: 0.05, decay: 0.8, oct: 12 },
    drum: { kick: 0.18, snare: 0.05, hat: 0.02, wood: true },
  },
  paper: { // lo-fi kalimba and soft keys, a little tape hiss
    swing: 0.16, hiss: 0.012,
    pad: { type: 'triangle', vol: 0.04, a: 0.6, r: 0.8, cut: 900 },
    lead: { type: 'sine', vol: 0.13, a: 0.003, decay: 0.7, oct: 0, harm: 0.3 },
    bass: { type: 'sine', vol: 0.16, a: 0.01, decay: 0.45 },
    arp: { type: 'triangle', vol: 0.04, a: 0.004, decay: 0.25, oct: 12, cut: 1600 },
    counter: { type: 'sine', vol: 0.05, a: 0.08, decay: 1.0, oct: 0 },
    drum: { kick: 0.2, snare: 0.06, hat: 0.018, lofi: true },
  },
  neon: { // synthwave
    swing: 0, hiss: 0,
    pad: { type: 'sawtooth', vol: 0.025, a: 0.5, r: 0.6, cut: 700, wide: true },
    lead: { type: 'sawtooth', vol: 0.06, a: 0.01, decay: 0.5, oct: 0, cut: 2400, hold: true },
    bass: { type: 'square', vol: 0.06, a: 0.005, decay: 0.2, cut: 700 },
    arp: { type: 'square', vol: 0.025, a: 0.003, decay: 0.12, oct: 12, cut: 2600 },
    counter: { type: 'sawtooth', vol: 0.03, a: 0.1, decay: 1.0, oct: 0, cut: 1400 },
    drum: { kick: 0.24, snare: 0.08, hat: 0.03 },
  },
};

// ---- engine state ----
let on = false, vol = 0.6, kit = KITS.toy, mode = 'level';
let bus, tape, comp, meter, warp, wowGain, layer = [], noiseBuf = null, hiss = null;
let echoN = 0, timer = 0, step = 0, nextT = 0, want = [1, 1, 0, 0, 0, 0], rev = [], stopped = false, duck = 1;

function build() {
  const c = audioCtx();
  comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
  tape = c.createBiquadFilter(); tape.type = 'lowpass'; tape.frequency.value = 9000;
  bus = c.createGain(); bus.gain.value = 0;
  bus.connect(tape).connect(comp).connect(c.destination);
  meter = c.createAnalyser(); meter.fftSize = 1024; comp.connect(meter);
  for (let i = 0; i < NL; i++) { const g = c.createGain(); g.gain.value = 0; g.connect(bus); layer.push(g); }
  // every note's pitch follows one shared "tape speed" (in cents) plus a slow wobble
  warp = c.createConstantSource(); warp.offset.value = 0; warp.start();
  const wow = c.createOscillator(); wow.frequency.value = 0.55; wowGain = c.createGain(); wowGain.gain.value = 5;
  wow.connect(wowGain); wow.start();
  noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend(); else if (on) ac.resume(); });
}

const bpm = () => (mode === 'menu' ? 72 : 92);
const sixteenth = () => 60 / bpm() / 4;

// follow the shared tape speed; let go of it when the note ends so finished notes can be freed
function tie(o, wobble) {
  warp.connect(o.detune); if (wobble) wowGain.connect(o.detune);
  o.onended = () => { try { warp.disconnect(o.detune); if (wobble) wowGain.disconnect(o.detune); } catch (e) { /* already gone */ } };
}

function voice(dest, p, f, t, dur, { reverse = false, gainMul = 1 } = {}) {
  const c = ac, o = c.createOscillator(), g = c.createGain();
  o.type = p.type; o.frequency.value = f;
  tie(o, true);
  let out = o;
  if (p.cut) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = p.cut; o.connect(fl); out = fl; }
  out.connect(g); g.connect(dest);
  const v = p.vol * gainMul, len = p.hold || p.r ? dur : Math.min(dur, p.decay || dur), end = t + len + (p.r || 0.05);
  if (reverse) { // swell up and cut off: the note played backwards
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + len * 0.95); g.gain.linearRampToValueAtTime(0, t + len);
  } else {
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + (p.a || 0.005));
    if (p.hold || p.r) { g.gain.setValueAtTime(v, t + Math.max(p.a || 0, len - 0.05)); g.gain.exponentialRampToValueAtTime(0.0001, end); }
    else g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  }
  o.start(t); o.stop(end + 0.05);
  if (p.wide) { const o2 = c.createOscillator(); o2.type = p.type; o2.frequency.value = f; o2.detune.value = 9; tie(o2); o2.connect(out === o ? g : out); o2.start(t); o2.stop(end + 0.05); }
  if (p.bell || p.harm) { // a quiet overtone: music-box ping or kalimba tine
    const h = c.createOscillator(), hg = c.createGain(); h.type = 'sine'; h.frequency.value = f * (p.bell ? 4 : 2);
    tie(h); h.connect(hg).connect(dest);
    const hv = v * (p.bell ? 0.25 : p.harm);
    hg.gain.setValueAtTime(0.0001, t); hg.gain.exponentialRampToValueAtTime(hv, t + 0.004); hg.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(len, 0.25));
    h.start(t); h.stop(t + 0.3);
  }
}

function noise(dest, t, dur, v, { type = 'highpass', f = 7000, reverse = false } = {}) {
  const c = ac, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseBuf; fl.type = type; fl.frequency.value = f;
  s.connect(fl).connect(g).connect(dest);
  if (reverse) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + dur * 0.95); g.gain.linearRampToValueAtTime(0, t + dur); }
  else { g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}

function kick(dest, t, v) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.frequency.setValueAtTime(kit.drum.wood ? 220 : 140, t); o.frequency.exponentialRampToValueAtTime(kit.drum.wood ? 90 : 45, t + 0.12);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  o.connect(g).connect(dest); o.start(t); o.stop(t + 0.25);
}

// a layer's 16th-step position; a rewinding echo's layer reads its bar backwards
const pos = (L, s) => (rev[L] ? 15 - s : s);

function schedule(n, t) {
  const bar = Math.floor(n / 16) % 8, s = n % 16, ch = CHORDS[bar % 4], root = ROOTS[bar % 4], sx = sixteenth();
  const at = t + (s % 2 ? kit.swing * sx : 0);
  const live = L => want[L] > 0 && !stopped;
  // 0 pad: the chord, held for the bar
  if (live(0) && s === 0) for (const m of ch) voice(layer[0], kit.pad, mtof(m), t, sx * 16);
  // 1 lead (you)
  if (live(1) && mode === 'level') for (const [st, m, len] of MELODY[bar]) if (st === pos(1, s)) voice(layer[1], kit.lead, mtof(m + (kit.lead.oct || 0)), at, sx * len, { reverse: rev[1] });
  // 2 bass
  if (live(2)) {
    const ps = pos(2, s), pat = { 0: [root, 6], 6: [root + 12, 2], 8: [root, 5], 14: [root + 7, 2] }[ps];
    if (pat) voice(layer[2], kit.bass, mtof(pat[0]), at, sx * pat[1], { reverse: rev[2] });
  }
  // 3 drums
  if (live(3)) {
    const ps = pos(3, s), d = kit.drum;
    if (KICK.includes(ps)) { if (rev[3]) noise(layer[3], at, sx * 2, d.kick * 0.5, { type: 'lowpass', f: 300, reverse: true }); else kick(layer[3], at, d.kick); }
    if (SNARE.includes(ps)) noise(layer[3], at, d.lofi ? 0.16 : 0.12, d.snare, { type: 'bandpass', f: d.wood ? 2400 : 1500, reverse: rev[3] });
    if (HAT.includes(ps)) noise(layer[3], at, 0.04, d.hat * (ps % 4 ? 0.6 : 1), { f: 8000 });
  }
  // 4 arpeggio
  if (live(4) && s % 2 === 0) {
    const ps = pos(4, s), tones = [...ch, ch[1] + 12], m = tones[(ps / 2) % 4];
    voice(layer[4], kit.arp, mtof(m + (kit.arp.oct || 0)), at, sx * 2, { reverse: rev[4] });
  }
  // 5 counter-melody
  if (live(5)) for (const [st, m, len] of COUNTER) if (st === pos(5, s)) voice(layer[5], kit.counter, mtof(ch[2] - 64 + m + (kit.counter.oct || 0)), at, sx * len, { reverse: rev[5] });
}

function tick() {
  if (!on || !ac || ac.state !== 'running') return;
  while (nextT < ac.currentTime + 0.15) { schedule(step, nextT); nextT += sixteenth(); step++; }
}

function fade() {
  if (!ac || !bus) return;
  const now = ac.currentTime;
  for (let i = 0; i < NL; i++) layer[i].gain.setTargetAtTime(want[i], now, 0.5);
  bus.gain.setTargetAtTime(on && !stopped ? vol * duck : 0, now, 0.3);
  if (hiss) hiss.g.gain.setTargetAtTime(on && !stopped ? kit.hiss * vol : 0, now, 0.3);
}

function startHiss() {
  if (hiss) { hiss.s.stop(); hiss = null; }
  if (!kit.hiss) return;
  const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; s.loop = true; fl.type = 'bandpass'; fl.frequency.value = 4000; fl.Q.value = 0.6; g.gain.value = 0;
  s.connect(fl).connect(g).connect(comp); s.start(); hiss = { s, g };
}

export const Music = {
  // call from a user gesture (browsers only allow audio after one)
  unlock() {
    if (!on) return;
    const c = audioCtx();
    if (!bus) { build(); startHiss(); }
    if (c.state !== 'running') c.resume();
    if (!timer) timer = setInterval(tick, 25);
    if (nextT < c.currentTime) nextT = c.currentTime + 0.1; // don't replay the notes missed while it was off
    fade();
  },
  set(enabled, volume) {
    on = enabled; vol = volume;
    if (on && ac) this.unlock(); else fade(); // before the first gesture, unlock() runs on it instead
  },
  theme(k) { kit = KITS[k] || KITS.toy; if (bus) { startHiss(); fade(); } },
  mode(m) {
    if (m === mode) return;
    mode = m; rev = [];
    want = m === 'menu' ? [1, 0, 0, 0, 0.6, 0] : [1, 1, 0, 0, 0, 0];
    if (m === 'level') for (let i = 2; i < NL; i++) want[i] = echoN >= i - 1 ? 1 : 0;
    step = Math.floor(step / 16) * 16 + 16; // start the new section on a fresh bar
    if (ac) nextT = Math.max(nextT, ac.currentTime + 0.1);
    fade();
  },
  // echoes in the room: each one adds a layer
  echoes(n) {
    echoN = n;
    if (mode !== 'level') return;
    for (let i = 2; i < NL; i++) want[i] = n >= i - 1 ? 1 : 0;
    fade();
  },
  // which echoes are playing their tapes backwards (layer i + 2 belongs to echo i)
  rewinding(flags) { rev = []; (flags || []).forEach((r, i) => { if (r) rev[i + 2] = true; }); },
  // for tests: what the engine is doing and how loud it is right now
  debug() {
    let rms = 0;
    if (meter) { const a = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(a); rms = Math.sqrt(a.reduce((x, v) => x + v * v, 0) / a.length); }
    return { on, mode, want: want.slice(), rev: rev.map(Boolean), state: ac ? ac.state : 'none', rms: +rms.toFixed(4) };
  },
  duck(d) { duck = d ? 0.35 : 1; fade(); },
  fx(kind) {
    if (!on || !ac || !bus) return;
    const now = ac.currentTime;
    if (kind === 'rewind') { // undo / restart: a quick wind back
      warp.offset.cancelScheduledValues(now); warp.offset.setValueAtTime(0, now);
      warp.offset.linearRampToValueAtTime(-700, now + 0.12); warp.offset.linearRampToValueAtTime(0, now + 0.4);
      noise(comp, now, 0.35, 0.05 * vol, { type: 'bandpass', f: 1800 });
    } else if (kind === 'stop') { // paradox: the cassette jams and grinds to a halt
      stopped = true;
      warp.offset.cancelScheduledValues(now); warp.offset.setValueAtTime(0, now); warp.offset.linearRampToValueAtTime(-2400, now + 0.8);
      tape.frequency.setTargetAtTime(500, now, 0.25);
      bus.gain.cancelScheduledValues(now); bus.gain.setValueAtTime(bus.gain.value, now); bus.gain.linearRampToValueAtTime(0, now + 0.9);
      setTimeout(() => {
        stopped = false; const t = ac.currentTime;
        warp.offset.cancelScheduledValues(t); warp.offset.setValueAtTime(0, t); tape.frequency.setTargetAtTime(9000, t, 0.2);
        step = 0; nextT = t + 0.1; fade();
      }, 1500);
    } else if (kind === 'rw') { // an echo stepped on a rewind tile: a reversed swell
      noise(comp, now, 0.7, 0.07 * vol, { type: 'bandpass', f: 1200, reverse: true });
    } else if (kind === 'win') { // a little cadence on your instrument
      [69, 72, 76, 81].forEach((m, i) => voice(comp, { ...kit.lead, vol: kit.lead.vol * vol * 1.3 }, mtof(m + (kit.lead.oct || 0)), now + 0.05 + i * 0.11, 0.5));
    }
  },
};
