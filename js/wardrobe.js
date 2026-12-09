// The player's look: faces, hats, face extras, outfits and colours, all built from simple shapes.
// Also the little life every character has (breathing, blinking, reactions), shared by the room view,
// the manual's demos and the wardrobe mirror.
import * as THREE from 'three';

export const CATS = ['face', 'hat', 'acc', 'wear', 'color'];
export const DEFAULT_LOOK = { face: 'dot', hat: 'none', acc: 'none', wear: 'none', color: 'theme' };

// free when neither price nor need is set; need = an achievement that unlocks it without sand
export const ITEMS = {
  face: [{ id: 'dot' }, { id: 'smile' }, { id: 'happy', price: 40 }, { id: 'sleepy', price: 40 }, { id: 'wink', price: 60 }, { id: 'cat', price: 60 },
    { id: 'star', need: { kind: 'stars', n: 20 } }, { id: 'cool', need: { kind: 'paradox', n: 10 } }],
  hat: [{ id: 'none' }, { id: 'beanie', price: 60 }, { id: 'bow', price: 60 }, { id: 'ears', price: 80 }, { id: 'phones', price: 100 }, { id: 'chef', price: 100 },
    { id: 'prop', price: 120 }, { id: 'tophat', need: { kind: 'streak', n: 5 } }, { id: 'crown', need: { kind: 'stars', n: 60 } }, { id: 'halo', need: { kind: 'stars', n: 120 } }],
  acc: [{ id: 'none' }, { id: 'blush', price: 30 }, { id: 'stache', price: 50 }, { id: 'glasses', price: 60 }, { id: 'shades', price: 80 }, { id: 'monocle', price: 100 }],
  wear: [{ id: 'none' }, { id: 'bowtie', price: 50 }, { id: 'scarf', price: 60 }, { id: 'stripes', price: 80 }, { id: 'overalls', price: 100 }, { id: 'cape', price: 120 },
    { id: 'astro', need: { kind: 'chapter', n: 10 } }],
  color: [{ id: 'theme' }, { id: 'coral', c: 0xff7a6b, price: 30 }, { id: 'pink', c: 0xff9ecb, price: 30 }, { id: 'mint', c: 0x7fe0b5, price: 30 }, { id: 'sky', c: 0x7cc4ff, price: 30 },
    { id: 'lilac', c: 0xb79cff, price: 30 }, { id: 'snow', c: 0xf2f2ee, price: 30 }, { id: 'night', c: 0x4a4e69, price: 30 }],
};
export const item = (cat, id) => ITEMS[cat].find(x => x.id === id) || ITEMS[cat][0];
export const isFree = it => it.price == null && !it.need;
export const bodyColor = look => item('color', look.color).c ?? null; // null = the theme's own colour
// a saved look with anything unknown replaced by the default
export const cleanLook = l => Object.fromEntries(CATS.map(c => [c, ITEMS[c].some(x => x.id === (l || {})[c]) ? l[c] : DEFAULT_LOOK[c]]));

// what everyone (the room, the manual) dresses the player in
let worn = { look: DEFAULT_LOOK, color: null };
export const setWorn = (look, color) => { worn = { look, color }; };
export const getWorn = () => worn;

/* ---------- faces: drawn on a canvas wrapped round the front of the head ---------- */
const FACES = {
  dot: { e: 'dot', m: '' }, smile: { e: 'dot', m: 'smile' }, happy: { e: 'arc', m: 'open' }, sleepy: { e: 'line', m: 'o' },
  wink: { e: 'wink', m: 'tongue' }, cat: { e: 'dot', m: 'cat', blush: 1 }, star: { e: 'star', m: 'smile' }, cool: { e: 'dot', m: 'flat', brow: 1 },
  // reactions only
  joy: { e: 'arc', m: 'open' }, surprise: { e: 'O', m: 'O' }, dizzy: { e: 'spiral', m: 'wavy' }, shy: { e: 'arc', m: 'wavy', blush: 1 },
  think: { e: 'think', m: 'flat' }, pout: { e: 'x', m: 'wavy', brow: 1 }, yawn: { e: 'line', m: 'O' }, ouch: { e: 'x', m: 'flat' }, love: { e: 'heart', m: 'smile', blush: 1 },
};
const INK = '#1c1d21', FW = 256, FH = 180, EYES = [74, 182], EY = 62;
function drawFace(x, key, acc, blink) {
  const f = FACES[key] || FACES.dot;
  x.clearRect(0, 0, FW, FH); x.lineCap = x.lineJoin = 'round';
  const fill = c => { x.fillStyle = c; x.fill(); }, stroke = (w, c = INK) => { x.lineWidth = w; x.strokeStyle = c; x.stroke(); };
  if (f.blush || acc === 'blush') for (const cx of [46, 210]) { x.beginPath(); x.ellipse(cx, 100, 21, 11, 0, 0, 7); fill('rgba(255,105,135,.55)'); }
  let e = f.e;
  if (blink && ['dot', 'star', 'O', 'heart', 'think', 'wink'].includes(e)) e = 'closed';
  EYES.forEach((cx, i) => {
    const y = EY; x.beginPath();
    const kind = e === 'wink' ? (i ? 'arc' : 'dot') : e === 'think' ? (i ? 'line' : 'up') : e;
    switch (kind) {
      case 'dot': x.arc(cx, y, 12, 0, 7); fill(INK); x.beginPath(); x.arc(cx - 4, y - 4, 4, 0, 7); fill('#fff'); break;
      case 'up': x.arc(cx + 2, y - 5, 11, 0, 7); fill(INK); break;
      case 'closed': x.arc(cx, y - 6, 13, 0.2 * Math.PI, 0.8 * Math.PI); stroke(7); break;
      case 'arc': x.arc(cx, y + 9, 14, 1.15 * Math.PI, 1.85 * Math.PI); stroke(7); break;
      case 'line': x.moveTo(cx - 14, y + 2); x.lineTo(cx + 14, y + 2); stroke(7); break;
      case 'O': x.arc(cx, y, 15, 0, 7); fill('#fff'); stroke(5); x.beginPath(); x.arc(cx, y, 5, 0, 7); fill(INK); break;
      case 'x': { const s = i ? -1 : 1; x.moveTo(cx - 10 * s, y - 11); x.lineTo(cx + 9 * s, y); x.lineTo(cx - 10 * s, y + 11); stroke(6); break; }
      case 'spiral': for (let a = 0; a < 15; a += 0.3) { const r = a * 0.95; x.lineTo(cx + Math.cos(a) * r, y + Math.sin(a) * r); } stroke(4); break;
      case 'star': for (let k = 0; k < 10; k++) { const r = k % 2 ? 7 : 17, a = -Math.PI / 2 + k * Math.PI / 5; x.lineTo(cx + Math.cos(a) * r, y + Math.sin(a) * r); }
        x.closePath(); fill('#ffc400'); stroke(3); break;
      case 'heart': x.moveTo(cx, y + 13); x.bezierCurveTo(cx - 22, y - 2, cx - 10, y - 18, cx, y - 6); x.bezierCurveTo(cx + 10, y - 18, cx + 22, y - 2, cx, y + 13); fill('#ff4d6d'); break;
    }
  });
  if (f.brow) for (const [a, b] of [[[54, 36], [86, 46]], [[202, 36], [170, 46]]]) { x.beginPath(); x.moveTo(...a); x.lineTo(...b); stroke(6); }
  if (acc === 'stache') { x.beginPath(); x.ellipse(113, 101, 17, 7, -0.35, 0, 7); x.ellipse(143, 101, 17, 7, 0.35, 0, 7); fill('#3b2a1c'); }
  x.beginPath();
  switch (f.m) {
    case 'smile': x.arc(128, 100, 17, 0.2 * Math.PI, 0.8 * Math.PI); stroke(6); break;
    case 'open': x.arc(128, 106, 18, 0, Math.PI); x.closePath(); fill(INK); x.beginPath(); x.ellipse(128, 117, 9, 5, 0, 0, 7); fill('#ff7a8a'); break;
    case 'o': x.arc(128, 114, 7, 0, 7); stroke(5); break;
    case 'O': x.ellipse(128, 116, 11, 14, 0, 0, 7); fill(INK); break;
    case 'tongue': x.arc(128, 100, 17, 0.2 * Math.PI, 0.8 * Math.PI); stroke(6); x.beginPath(); x.ellipse(136, 120, 7, 8, 0, 0, 7); fill('#ff7a8a'); break;
    case 'cat': x.arc(118, 108, 10, 0, Math.PI); x.moveTo(148, 108); x.arc(138, 108, 10, 0, Math.PI); stroke(5); break;
    case 'flat': x.moveTo(114, 114); x.lineTo(142, 114); stroke(6); break;
    case 'wavy': for (let k = 0; k <= 20; k++) x.lineTo(108 + k * 2, 114 + Math.sin(k * 0.95) * 4); stroke(5); break;
  }
}
const faceCache = new Map();
function faceTex(key, acc, blink) {
  const a = acc === 'blush' || acc === 'stache' ? acc : '', k = key + '|' + a + '|' + (blink ? 1 : 0);
  let tx = faceCache.get(k);
  if (!tx) {
    const c = document.createElement('canvas'); c.width = FW; c.height = FH;
    drawFace(c.getContext('2d'), key, a, blink);
    tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; faceCache.set(k, tx);
  }
  return tx;
}
// a strip of cylinder just outside the head's front, 0.3 tall around the eyes and mouth
const faceGeo = () => new THREE.CylinderGeometry(0.227, 0.227, 0.3, 24, 1, true, -0.95, 1.9);

let stripeTex = null;
function stripes() {
  if (stripeTex) return stripeTex;
  const c = document.createElement('canvas'); c.width = 4; c.height = 64; const x = c.getContext('2d');
  for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#2f3a6b' : '#fbfbf6'; x.fillRect(0, i * 8, 4, 8); }
  stripeTex = new THREE.CanvasTexture(c); stripeTex.colorSpace = THREE.SRGBColorSpace; stripeTex.magFilter = THREE.NearestFilter;
  return stripeTex;
}
// the capsule body's outline, pushed out a little: clothes hug the body
const bodyR = y => (y < 0.26 ? Math.sqrt(Math.max(0, 0.0484 - (0.26 - y) ** 2)) : y > 0.58 ? Math.sqrt(Math.max(0, 0.0484 - (y - 0.58) ** 2)) : 0.22);
function shell(y0, y1, s = 1.05) {
  const pts = []; for (let k = 0; k <= 12; k++) { const y = y0 + (y1 - y0) * k / 12; pts.push(new THREE.Vector2(Math.max(0.01, bodyR(y) * s), y)); }
  return new THREE.LatheGeometry(pts, 28);
}

/* ---------- a whole person ---------- */
export function buildPerson(th, color, ghost, look = DEFAULT_LOOK) {
  const g = new THREE.Group(), pose = new THREE.Group(); g.add(pose);
  const glow = !!th.glowAll, D = THREE.DoubleSide;
  const mat = (c, o = {}) => th.mat(c, ghost ? { transparent: true, opacity: th.ghostOp, depthWrite: false, glow, ei: 0.5, ...o } : { glow, ei: 0.25, ...o });
  const m = mat(color);
  const add = (geo, mt, x, y, z, parent = pose) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, y, z); o.castShadow = th.shadow && !ghost; parent.add(o); return o; };
  const body = add(new THREE.CapsuleGeometry(0.22, 0.32, 6, 16), m, 0, 0.42, 0);
  if (ghost && (th.edges || th.dashed)) {
    const lm = th.dashed ? new THREE.LineDashedMaterial({ color: th.edges, dashSize: 0.05, gapSize: 0.04 }) : new THREE.LineBasicMaterial({ color });
    const l = new THREE.LineSegments(new THREE.EdgesGeometry(body.geometry, 25), lm); l.computeLineDistances(); body.add(l);
  }
  const face = new THREE.Mesh(faceGeo(), new THREE.MeshBasicMaterial({ map: faceTex(look.face, look.acc, false), transparent: true, depthWrite: false, opacity: ghost ? 0.75 : 1 }));
  face.position.y = 0.57; face.renderOrder = 2; pose.add(face);
  const fx = { base: look.face, react: null, until: 0, anim: null, t0: 0, dur: 1, blink: 1 + Math.random() * 3, idle: null, key: '', spin: null, halo: null, cape: null };
  const dark = 0x2b2d42;

  // hats
  switch (look.hat) {
    case 'beanie': case 'prop': {
      add(new THREE.SphereGeometry(0.236, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.36), mat(look.hat === 'beanie' ? 0xe85d5d : 0xff5d73), 0, 0.58, 0);
      if (look.hat === 'beanie') {
        add(new THREE.TorusGeometry(0.205, 0.035, 10, 28), mat(0xf4ede4), 0, 0.68, 0).rotation.x = Math.PI / 2;
        add(new THREE.SphereGeometry(0.065, 12, 10), mat(0xf4ede4), 0, 0.83, 0);
      } else {
        add(new THREE.SphereGeometry(0.237, 24, 6, 0, Math.PI * 2, Math.PI * 0.28, Math.PI * 0.08), mat(0x5fb36b), 0, 0.58, 0);
        add(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 8), mat(dark), 0, 0.85, 0);
        const blades = new THREE.Group(); blades.position.y = 0.9; pose.add(blades);
        for (const [c, r] of [[0x6fa8ff, 0], [0xffc93c, Math.PI]]) { const b = add(new THREE.BoxGeometry(0.15, 0.012, 0.055), mat(c), 0.08, 0, 0, blades); b.position.x = r ? -0.08 : 0.08; }
        fx.spin = blades;
      }
      break;
    }
    case 'bow': {
      const bow = new THREE.Group(); bow.position.set(0.12, 0.77, 0.02); bow.rotation.z = -0.45; pose.add(bow);
      const pk = mat(0xff6fa5);
      for (const s of [-1, 1]) { const c = add(new THREE.ConeGeometry(0.065, 0.13, 14), pk, s * 0.065, 0, 0, bow); c.rotation.z = s * Math.PI / 2; c.scale.z = 0.5; }
      add(new THREE.SphereGeometry(0.035, 10, 8), pk, 0, 0, 0, bow);
      break;
    }
    case 'ears':
      for (const s of [-1, 1]) {
        const ear = new THREE.Group(); ear.position.set(s * 0.12, 0.76, 0); ear.rotation.z = -s * 0.35; pose.add(ear);
        add(new THREE.ConeGeometry(0.075, 0.15, 4), m, 0, 0.04, 0, ear).rotation.y = Math.PI / 4;
        add(new THREE.ConeGeometry(0.04, 0.09, 4), mat(0xff9ecb), 0, 0.03, 0.03, ear).rotation.y = Math.PI / 4;
      }
      break;
    case 'phones': {
      add(new THREE.TorusGeometry(0.245, 0.022, 8, 28, Math.PI), mat(dark), 0, 0.58, 0);
      for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.075, 0.075, 0.07, 18), mat(0xff6b5b), s * 0.235, 0.57, 0).rotation.z = Math.PI / 2;
      break;
    }
    case 'chef': {
      const w = mat(0xfafaf7);
      add(new THREE.CylinderGeometry(0.17, 0.16, 0.16, 20), w, 0, 0.82, 0);
      for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; add(new THREE.SphereGeometry(0.1, 12, 10), w, Math.cos(a) * 0.11, 0.94, Math.sin(a) * 0.11); }
      add(new THREE.SphereGeometry(0.12, 12, 10), w, 0, 0.99, 0);
      break;
    }
    case 'tophat': {
      const hat = new THREE.Group(); hat.position.set(0.02, 0.79, 0); hat.rotation.z = -0.12; pose.add(hat);
      add(new THREE.CylinderGeometry(0.25, 0.25, 0.02, 28), mat(0x26262e), 0, 0, 0, hat);
      add(new THREE.CylinderGeometry(0.15, 0.15, 0.24, 24), mat(0x26262e), 0, 0.12, 0, hat);
      add(new THREE.CylinderGeometry(0.152, 0.152, 0.05, 24), mat(0xe8344e), 0, 0.04, 0, hat);
      break;
    }
    case 'crown': {
      const gold = mat(0xffcf3a, { glow: true, ei: 0.25 });
      add(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 24, 1, true), mat(0xffcf3a, { side: D }), 0, 0.8, 0);
      for (let k = 0; k < 5; k++) {
        const a = k / 5 * Math.PI * 2 + Math.PI / 2;
        add(new THREE.ConeGeometry(0.035, 0.09, 8), gold, Math.cos(a) * 0.15, 0.88, Math.sin(a) * 0.15);
        add(new THREE.SphereGeometry(0.02, 8, 6), mat(0xe8344e, { glow: true, ei: 0.4 }), Math.cos(a) * 0.162, 0.8, Math.sin(a) * 0.162);
      }
      break;
    }
    case 'halo':
      fx.halo = add(new THREE.TorusGeometry(0.15, 0.022, 10, 32), mat(0xffe27a, { glow: true, ei: 0.9 }), 0, 0.98, 0);
      fx.halo.rotation.x = Math.PI / 2;
      break;
  }

  // face extras (blush and moustache are drawn on the face itself)
  const lens = (geo, mt, s) => { const o = add(geo, mt, s * 0.09, 0.625, 0.205); o.rotation.y = s * 0.42; return o; };
  switch (look.acc) {
    case 'glasses': {
      const fr = mat(0x3b2a1c);
      for (const s of [-1, 1]) lens(new THREE.TorusGeometry(0.052, 0.011, 8, 24), fr, s);
      add(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 6), fr, 0, 0.635, 0.222).rotation.z = Math.PI / 2;
      break;
    }
    case 'shades': {
      const bl = mat(0x15161c);
      for (const s of [-1, 1]) lens(new THREE.CylinderGeometry(0.062, 0.062, 0.018, 20), bl, s).rotation.x = Math.PI / 2;
      add(new THREE.BoxGeometry(0.08, 0.014, 0.014), bl, 0, 0.64, 0.222);
      break;
    }
    case 'monocle': {
      const gd = mat(0xd9a81e, { glow: true, ei: 0.2 });
      lens(new THREE.TorusGeometry(0.055, 0.01, 8, 24), gd, 1);
      add(new THREE.CylinderGeometry(0.005, 0.005, 0.2, 6), gd, 0.15, 0.52, 0.17).rotation.z = 0.2;
      break;
    }
  }

  // outfits
  switch (look.wear) {
    case 'bowtie': {
      const r = mat(0xe8344e);
      for (const s of [-1, 1]) { const c = add(new THREE.ConeGeometry(0.05, 0.1, 12), r, s * 0.05, 0.45, 0.225); c.rotation.z = s * Math.PI / 2; c.scale.z = 0.5; }
      add(new THREE.SphereGeometry(0.026, 10, 8), r, 0, 0.45, 0.23);
      break;
    }
    case 'scarf': {
      const sc = mat(0x5fa8ff);
      add(new THREE.TorusGeometry(0.222, 0.042, 10, 28), sc, 0, 0.45, 0).rotation.x = Math.PI / 2;
      const tail = add(new THREE.BoxGeometry(0.075, 0.18, 0.035), sc, 0.1, 0.36, 0.215); tail.rotation.z = 0.25;
      add(new THREE.BoxGeometry(0.077, 0.03, 0.037), mat(0xffffff), 0.122, 0.285, 0.216).rotation.z = 0.25;
      break;
    }
    case 'stripes': add(shell(0.16, 0.48), mat(0xffffff, { map: stripes(), side: D }), 0, 0, 0); break;
    case 'overalls': {
      const dn = mat(0x4f74c8, { side: D });
      add(shell(0.05, 0.34, 1.06), dn, 0, 0, 0);
      add(new THREE.BoxGeometry(0.2, 0.13, 0.03), dn, 0, 0.38, 0.218);
      for (const s of [-1, 1]) {
        add(new THREE.BoxGeometry(0.035, 0.2, 0.02), dn, s * 0.075, 0.5, 0.21).rotation.x = -0.25;
        add(new THREE.SphereGeometry(0.018, 8, 6), mat(0xffc93c), s * 0.075, 0.42, 0.236);
      }
      break;
    }
    case 'cape': {
      // hangs from the shoulders (just under the mouth), so the collar never covers the face
      const cape = new THREE.Group(); cape.position.y = 0.45; pose.add(cape);
      const c = add(new THREE.CylinderGeometry(0.234, 0.34, 0.44, 18, 1, true, Math.PI * 0.62, Math.PI * 0.76), mat(0xd8434f, { side: D }), 0, -0.22, 0, cape);
      c.castShadow = false;
      add(new THREE.TorusGeometry(0.226, 0.026, 8, 28), mat(0xffc93c), 0, 0, 0, cape).rotation.x = Math.PI / 2;
      fx.cape = cape;
      break;
    }
    case 'astro': {
      add(new THREE.SphereGeometry(0.3, 28, 20), th.mat(0xcfe9ff, { transparent: true, opacity: ghost ? 0.12 : 0.22, depthWrite: false, side: D }), 0, 0.6, 0).castShadow = false;
      add(new THREE.TorusGeometry(0.24, 0.04, 10, 28), mat(0xf4f4f0), 0, 0.36, 0).rotation.x = Math.PI / 2;
      add(new THREE.BoxGeometry(0.26, 0.26, 0.12), mat(0xf4f4f0), 0, 0.42, -0.25);
      add(new THREE.BoxGeometry(0.1, 0.05, 0.02), mat(0xff6b5b, { glow: true, ei: 0.5 }), 0, 0.3, 0.23);
      break;
    }
  }

  g.userData = { mat: m, pose, face, look, fx, phase: Math.random() * 6 };
  return g;
}

/* ---------- life: breathing, blinks and reactions ---------- */
const now = () => performance.now() / 1000;
// r = { face, anim, dur, hold }: show a face for `hold` seconds while the body plays `anim` for `dur`
// loop: keep playing until the character is rebuilt (the win dance); delay: start a little later (so a crowd isn't in step)
export function react(g, r) {
  const fx = g?.userData?.fx; if (!fx) return;
  const t = now(), dur = r.dur ?? 0.9;
  if (r.face) { fx.react = r.face; fx.until = t + (r.hold ?? dur); }
  if (r.anim) { fx.anim = r.anim; fx.t0 = t + (r.delay || 0); fx.dur = dur; fx.loop = !!r.loop; }
}
export const setIdle = (g, face) => { if (g?.userData?.fx) g.userData.fx.idle = face; };
const ease = k => k * k * (3 - 2 * k);

export function animate(g, dt) {
  const u = g.userData, fx = u.fx; if (!fx) return;
  const t = now();
  if (fx.react && t >= fx.until) fx.react = null;
  const face = fx.react || fx.idle || fx.base;
  fx.blink -= dt;
  const blink = fx.blink < 0;
  if (fx.blink < -0.13) fx.blink = 2 + Math.random() * 3.5;
  const key = face + (blink ? '~' : '');
  if (key !== fx.key) { fx.key = key; u.face.material.map = faceTex(face, u.look.acc, blink); }
  let y = 0, ry = 0, rz = 0, sx = 1, sy = 1 + Math.sin(t * 2.3 + u.phase) * 0.014; // breathing
  if (fx.anim === 'party') {
    // the win dance: a spinning leap, then bouncing on the spot, squashing a little on each landing
    const e = t - fx.t0;
    if (e > 0 && e < 0.8) { const k = e / 0.8; ry = ease(k) * Math.PI * 2; y = Math.sin(Math.PI * k) * 0.42; }
    else if (e >= 0.8) {
      const q = ((e - 0.8) % 0.56) / 0.56, s = Math.sin(Math.PI * q);
      y = s * 0.3; sy *= q < 0.12 || q > 0.88 ? 0.86 : 1 + 0.1 * s; sx = q < 0.12 || q > 0.88 ? 1.08 : 1 - 0.04 * s;
      rz = Math.sin((e - 0.8) / 0.56 * Math.PI) * 0.08;
    }
  } else if (fx.anim) {
    const k = Math.min(1, Math.max(0, t - fx.t0) / fx.dur), s = Math.sin(Math.PI * k), d = 1 - k;
    switch (fx.anim) {
      case 'hop': y = s * 0.32; sy *= 1 + 0.12 * s; sx = 1 - 0.06 * s; break;
      case 'jump': y = s * 0.2; rz = Math.sin(k * Math.PI * 7) * 0.09 * d; break;
      case 'spin': ry = ease(k) * Math.PI * 2; y = s * 0.15; break;
      case 'squish': sy *= 1 - 0.22 * Math.sin(Math.PI * 2 * k) * d; sx = 1 + 0.12 * Math.sin(Math.PI * 2 * k) * d; break;
      case 'wiggle': rz = Math.sin(k * Math.PI * 6) * 0.22 * d; break;
      case 'puff': sx = 1 + 0.2 * s; sy *= 1 - 0.06 * s; break;
      case 'wobble': rz = Math.sin(k * Math.PI * 8) * 0.18 * (1 - k * 0.5); ry = Math.sin(k * Math.PI * 4) * 0.5; break;
      case 'nod': rz = s * 0.16; break;
      case 'shake': rz = Math.sin(k * Math.PI * 10) * 0.07 * d; break;
      case 'dress': {
        ry = (1 - (1 - k) ** 3) * Math.PI * 4;
        if (k < 0.3) sy *= 1 - 0.25 * (k / 0.3); else { const q = (k - 0.3) / 0.7; sy *= 0.75 + 0.25 * q + 0.15 * Math.sin(Math.PI * q); y = Math.sin(Math.PI * q) * 0.25; }
        break;
      }
    }
    if (k >= 1) fx.anim = null;
  }
  const p = u.pose; p.position.y = y; p.rotation.set(0, ry, rz); p.scale.set(sx, sy, sx);
  if (fx.spin) fx.spin.rotation.y += dt * 14;
  if (fx.halo) fx.halo.position.y = 0.98 + Math.sin(t * 2.2) * 0.025;
  if (fx.cape) fx.cape.rotation.x = -0.06 - Math.sin(t * 2.6 + u.phase) * 0.05;
}

// a tap on a character: something different each time, and dizzy after a flurry of taps.
// While dizzy it ignores taps (no face, no sound, not counted) until it has come round.
const POKES = [
  { face: 'joy', anim: 'hop', v: 'boing' }, { face: 'shy', anim: 'squish', v: 'giggle' }, { face: 'wink', anim: 'spin', v: 'whee' },
  { face: 'surprise', anim: 'jump', v: 'eep' }, { face: 'love', anim: 'wiggle', v: 'la' }, { face: 'pout', anim: 'puff', v: 'hmph' },
];
const DIZZY = { face: 'dizzy', anim: 'wobble', dur: 1.6, hold: 1.8, v: 'dizzy' };
let lastPoke = null;
// plays the reaction on g and returns it (for its voice), or null if g is still dizzy
export function poke(g) {
  const fx = g?.userData?.fx; if (!fx) return null;
  const t = now();
  if (t < (fx.dizzy || 0)) return null;
  fx.taps = (fx.taps || []).filter(x => t - x < 2.5); fx.taps.push(t);
  let r;
  if (fx.taps.length >= 5) { fx.taps = []; fx.dizzy = t + DIZZY.hold; r = DIZZY; }
  else { do r = POKES[Math.floor(Math.random() * POKES.length)]; while (r === lastPoke); lastPoke = r; r = { ...r, dur: 0.75, hold: 1.2 }; }
  react(g, r); return r;
}

/* ---------- the wardrobe mirror: one character on a turntable ---------- */
let starTex = null;
function sparkTex() {
  if (starTex) return starTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.beginPath(); for (let k = 0; k < 8; k++) { const r = k % 2 ? 9 : 30, a = k * Math.PI / 4; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } x.closePath();
  x.fillStyle = '#fff'; x.fill();
  return (starTex = new THREE.CanvasTexture(c));
}
const lights = sc => { sc.add(new THREE.HemisphereLight(0xffffff, 0xb9a88a, 2.1)); const d = new THREE.DirectionalLight(0xffffff, 2.0); d.position.set(-2, 4, 5); sc.add(d); };
const free = o => o.traverse(x => { x.geometry?.dispose(); const m = x.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(y => y.dispose()); });

export class Mannequin {
  constructor(host, onPoke) {
    this.host = host; this.onPoke = onPoke;
    this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    host.prepend(this.r.domElement);
    this.sc = new THREE.Scene(); lights(this.sc);
    this.cam = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
    this.turn = new THREE.Group(); this.sc.add(this.turn);
    this.base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.08, 40), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }));
    this.base.position.y = -0.04; this.turn.add(this.base);
    this.sparks = []; this.on = false; this.spinV = 0; this.last = performance.now();
    let down = null;
    const el = this.r.domElement;
    el.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, moved: 0 }; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', e => {
      if (!down) return;
      const dx = e.clientX - down.x; down.moved += Math.abs(dx) + Math.abs(e.clientY - down.y); down.x = e.clientX; down.y = e.clientY;
      this.turn.rotation.y += dx * 0.012; this.spinV = dx * 0.012 / 0.016;
    });
    el.addEventListener('pointerup', e => {
      const d = down; down = null; if (!d || d.moved > 8) return;
      if (this.hit(e.clientX, e.clientY)) this.onPoke?.();
    });
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
    const loop = () => { if (this.on) this.frame(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  hit(cx, cy) {
    if (!this.person) return false;
    const b = this.r.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((cx - b.left) / b.width * 2 - 1, -(cy - b.top) / b.height * 2 + 1), this.cam);
    return ray.intersectObject(this.person, true).length > 0;
  }
  resize() {
    const w = this.host.clientWidth, h = Math.max(1, this.host.clientHeight);
    this.cam.aspect = w / h;
    const dist = 3.7 / Math.min(1, w / h * 1.1); // keep the whole figure and its stand in view on tall, narrow screens
    this.cam.position.set(0, 1.25, dist); this.cam.lookAt(0, 0.42, 0);
    this.cam.updateProjectionMatrix(); this.r.setSize(w, h, false);
  }
  show(th, color, look, change) {
    this.base.material.color.set(th.floorA);
    if (this.person) { this.turn.remove(this.person); free(this.person); }
    this.person = buildPerson(th, color, false, look); this.turn.add(this.person);
    if (change) {
      react(this.person, { face: 'joy', anim: 'dress', dur: 0.75, hold: 1.1 });
      const col = new THREE.Color(th.exit);
      for (let k = 0; k < 16; k++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex(), color: k % 2 ? col : new THREE.Color(0xffffff), transparent: true, depthWrite: false }));
        const a = Math.random() * Math.PI * 2, up = 0.3 + Math.random() * 0.6;
        s.position.set(0, 0.45, 0); s.scale.setScalar(0.12 + Math.random() * 0.08);
        s.userData = { v: new THREE.Vector3(Math.cos(a) * 1.3, up * 1.6, Math.sin(a) * 1.3), life: 0 };
        this.sc.add(s); this.sparks.push(s);
      }
    }
  }
  react(r) { react(this.person, r); }
  poke() { return poke(this.person); }
  start() { this.on = true; this.last = performance.now(); this.resize(); }
  stop() { this.on = false; }
  frame() {
    const t = performance.now(), dt = Math.min(0.05, (t - this.last) / 1000); this.last = t;
    // let go and it coasts, then turns slowly back to face you
    this.spinV *= Math.exp(-dt * 4);
    this.turn.rotation.y += this.spinV * dt;
    if (Math.abs(this.spinV) < 0.3) { const r = this.turn.rotation.y, home = Math.round(r / (Math.PI * 2)) * Math.PI * 2; this.turn.rotation.y += (home - r) * (1 - Math.exp(-dt * 2.5)); }
    if (this.person) animate(this.person, dt);
    this.sparks = this.sparks.filter(s => {
      const u = s.userData; u.life += dt; u.v.y -= dt * 3; s.position.addScaledVector(u.v, dt);
      s.material.opacity = Math.max(0, 1 - u.life / 0.8); s.material.rotation += dt * 5;
      if (u.life < 0.8) return true;
      this.sc.remove(s); s.material.dispose(); return false;
    });
    this.r.render(this.sc, this.cam);
  }
}

// small pictures for the wardrobe grid, rendered once per theme and colour and cached
let thumbR = null, thumbSc = null, thumbCam = null;
const thumbs = new Map();
export function thumb(th, themeKey, color, look, cat) {
  // cat 'all' = the whole outfit, full length
  const key = [themeKey, color, cat, cat === 'all' ? CATS.map(c => look[c]).join(',') : look[cat]].join('|');
  if (thumbs.has(key)) return thumbs.get(key);
  if (!thumbR) {
    thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    thumbR.setSize(128, 128, false); thumbSc = new THREE.Scene(); lights(thumbSc);
    thumbCam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  }
  if (cat === 'face' || cat === 'acc') { thumbCam.position.set(0, 0.68, 1.0); thumbCam.lookAt(0, 0.58, 0); }
  else if (cat === 'hat') { thumbCam.position.set(0, 0.85, 1.35); thumbCam.lookAt(0, 0.72, 0); }
  else if (cat === 'all') { thumbCam.position.set(0, 0.8, 2.3); thumbCam.lookAt(0, 0.52, 0); }
  else { thumbCam.position.set(0, 0.7, 1.85); thumbCam.lookAt(0, 0.45, 0); }
  const p = buildPerson(th, color, false, look); p.userData.face.material.map = faceTex(look.face, look.acc, false);
  thumbSc.add(p); thumbR.render(thumbSc, thumbCam);
  const url = thumbR.domElement.toDataURL('image/png');
  thumbSc.remove(p); free(p);
  thumbs.set(key, url); return url;
}
