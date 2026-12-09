// Three.js view of a room. It only draws states the simulation hands it; it never decides anything.
import * as THREE from 'three';
import { buildPerson, getWorn, animate, react, setIdle, poke } from './wardrobe.js';

const lerp = (a, b, k) => a + (b - a) * k;
const FACE = { D: 0, U: Math.PI, R: Math.PI / 2, L: -Math.PI / 2 };

// floor marking for a rewind tile: two backward triangles in a ring
let rwTex = null;
function rewindTex() {
  if (rwTex) return rwTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.strokeStyle = '#9b6dff'; x.lineWidth = 9; x.beginPath(); x.arc(64, 64, 52, 0, 7); x.stroke();
  x.fillStyle = '#9b6dff';
  for (const o of [0, 30]) { x.beginPath(); x.moveTo(62 - o + 18, 38); x.lineTo(62 - o - 12, 64); x.lineTo(62 - o + 18, 90); x.closePath(); x.fill(); }
  return (rwTex = new THREE.CanvasTexture(c));
}

// floor marking for crumbling floor: dark cracks across the slab
let ckTex = null;
function crackTex() {
  if (ckTex) return ckTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); x.strokeStyle = 'rgba(40,30,20,.75)'; x.lineWidth = 5; x.lineCap = x.lineJoin = 'round';
  for (const l of [[[10, 30], [44, 52], [62, 40], [90, 70], [120, 62]], [[44, 52], [50, 96], [30, 120]], [[90, 70], [96, 110]], [[62, 40], [70, 8]]]) {
    x.beginPath(); l.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke();
  }
  return (ckTex = new THREE.CanvasTexture(c));
}

export class Renderer {
  constructor(host) {
    this.host = host;
    this.r = new THREE.WebGLRenderer({ antialias: true });
    this.r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.r.shadowMap.type = THREE.PCFSoftShadowMap;
    host.prepend(this.r.domElement);
    this.cam = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 200);
    this.clock = new THREE.Clock();
    this.shake = 0; this.fx = [];
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
    this.paused = false; // a paused renderer (the manual's, while it's closed) draws nothing
    const loop = () => { if (!this.paused) this.frame(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  // move the canvas into another element (the manual rebuilds its page on every flip)
  attach(host) {
    if (host === this.host) return;
    this.ro.unobserve(this.host); this.host = host;
    host.prepend(this.r.domElement); this.ro.observe(host); this.resize();
  }

  setTheme(th) { this.th = th; if (this.L) this.build(); }
  load(L) { this.L = L; this.build(); }

  dispose() {
    if (!this.scene) return;
    this.scene.traverse(o => { o.geometry?.dispose(); const m = o.material; (Array.isArray(m) ? m : m ? [m] : []).forEach(x => { x.map?.dispose(); x.dispose(); }); });
  }

  build() {
    const th = this.th, L = this.L;
    this.dispose();
    const sc = this.scene = new THREE.Scene();
    sc.background = new THREE.Color(th.bg);
    if (th.fog) sc.fog = new THREE.Fog(th.bg, 26, 46);
    this.r.shadowMap.enabled = th.shadow;
    sc.add(new THREE.HemisphereLight(th.hemi[0], th.hemi[1], th.hemi[2]));
    const sun = new THREE.DirectionalLight(0xffffff, th.sun);
    sun.position.set(L.w * 0.3 - 3, 16, L.h * 0.5 + 6); sun.target.position.set(L.w / 2, 0, L.h / 2);
    sun.castShadow = th.shadow; sun.shadow.mapSize.set(2048, 2048);
    const s = Math.max(L.w, L.h);
    Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 60 });
    sc.add(sun, sun.target);

    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const wob = () => (th.wobble ? (rnd() - 0.5) * 0.06 : 0);
    const add = (geo, mat, x, y, z, edge = true, parent = sc) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = th.shadow;
      if (th.wobble) m.rotation.y = wob();
      if (th.edges && edge) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({ color: th.edges, transparent: true, opacity: th.wobble ? 0.5 : 0.9 })));
      parent.add(m); return m;
    };
    const glow = th.glowAll;
    this.doors = []; this.plates = []; this.lasers = []; this.pits = {}; this.toggles = []; this.crumble = {};
    for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
      const t = L.tile[y][x];
      if (t === '#') {
        // only draw walls that touch the room, so the edge reads as a clean border
        let near = false;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const r = L.tile[y + dy]; if (r && r[x + dx] && r[x + dx] !== '#') near = true; }
        if (!near) continue;
        add(new THREE.BoxGeometry(0.98, 0.8, 0.98), th.mat(th.wall), x, 0.4, y);
        add(new THREE.BoxGeometry(0.98, 0.08, 0.98), th.mat(th.wallTop, { glow }), x, 0.84, y, false);
        continue;
      }
      if (t === '_') {
        add(new THREE.BoxGeometry(0.98, 0.1, 0.98), th.mat(th.pit), x, -0.55, y, false);
        const lid = add(new THREE.BoxGeometry(0.9, 0.2, 0.9), th.mat(th.crate), x, -0.1, y);
        lid.visible = false; this.pits[x + ',' + y] = lid;
        continue;
      }
      if (t === '=') {
        // a slab over a pit: it sags once stood on, then drops away; a box pushed in later shows as a lid
        add(new THREE.BoxGeometry(0.98, 0.1, 0.98), th.mat(th.pit), x, -0.55, y, false);
        const slab = add(new THREE.BoxGeometry(0.94, 0.2, 0.94), th.mat((x + y) % 2 ? th.floorA : th.floorB), x, -0.1, y, !!glow);
        const ck = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: crackTex(), transparent: true, depthWrite: false }));
        ck.rotation.x = -Math.PI / 2; ck.position.y = 0.101; slab.add(ck);
        const lid = add(new THREE.BoxGeometry(0.9, 0.2, 0.9), th.mat(th.crate), x, -0.1, y); lid.visible = false;
        this.crumble[x + ',' + y] = { slab, ck, lid };
        continue;
      }
      add(new THREE.BoxGeometry(0.98, 0.2, 0.98), th.mat((x + y) % 2 ? th.floorA : th.floorB), x, -0.1 + wob() * 0.3, y, !!glow);
      if (t >= '1' && t <= '4') {
        // toggle switch: a square pad with a lever that flips over each time someone steps on
        const k = 'abcd'[t - 1];
        add(new THREE.BoxGeometry(0.62, 0.06, 0.62), th.mat(th.plate, { glow: true, ei: 0.25 }), x, 0.03, y);
        const lever = new THREE.Group(); lever.position.set(x, 0.06, y); sc.add(lever);
        const stick = add(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 10), th.mat(th.wall), 0, 0.2, 0, false, lever);
        add(new THREE.SphereGeometry(0.1, 14, 10), th.mat(th.door, { glow: true, ei: 0.6 }), 0, 0.2, 0, false, stick);
        lever.rotation.z = 0.6; this.toggles.push({ k, lever });
      }
      if (t === '~') { const d = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.84), new THREE.MeshBasicMaterial({ map: rewindTex(), transparent: true, depthWrite: false })); d.rotation.x = -Math.PI / 2; d.position.set(x, 0.011, y); sc.add(d); }
      if (t >= 'a' && t <= 'd') this.plates.push({ k: t, m: add(new THREE.CylinderGeometry(0.36, 0.38, 0.08, 28), th.mat(th.plate, { glow: true, ei: 0.25 }), x, 0.04, y), x, y });
      if (t >= 'A' && t <= 'D') this.doors.push({ k: t.toLowerCase(), m: add(new THREE.BoxGeometry(0.9, 0.74, 0.9), th.mat(th.door, { glow: !!glow, transparent: true, opacity: 0.9 }), x, 0.37, y) });
      if (t === 'L') {
        const las = L.lasers.find(l => l.x === x && l.y === y);
        add(new THREE.BoxGeometry(0.9, 0.6, 0.9), th.mat(th.wall), x, 0.3, y);
        const nz = add(new THREE.CylinderGeometry(0.12, 0.16, 0.3, 14), th.mat(th.beam, { glow: true, ei: 1 }), x + las.d[0] * 0.5, 0.36, y + las.d[1] * 0.5, false);
        nz.rotation.set(las.d[1] ? Math.PI / 2 : 0, 0, las.d[0] ? Math.PI / 2 : 0);
        const beam = new THREE.Mesh(new THREE.BoxGeometry(1, 0.08, 0.08), new THREE.MeshBasicMaterial({ color: th.beam, transparent: true, opacity: 0.85 }));
        beam.position.y = 0.36; sc.add(beam);
        this.lasers.push({ las, beam });
      }
    }
    const ex = add(new THREE.TorusGeometry(0.32, 0.08, 12, 32), th.mat(th.exit, { glow: true, ei: 0.8 }), L.exit[0], 0.08, L.exit[1], false);
    ex.rotation.x = -Math.PI / 2; this.exit = ex;
    this.gem = L.gem ? add(new THREE.OctahedronGeometry(0.22), th.mat(th.gem, { glow: true, ei: 0.7 }), L.gem[0], 0.45, L.gem[1]) : null;
    this.boxes = L.boxes.map(([x, y]) => add(new THREE.BoxGeometry(0.74, 0.74, 0.74), th.mat(th.crate), x, 0.37, y));
    this.actors = []; this.dots = null; this.marks = []; this.eyes = null; this.guide = null;
    if (this.guideData) this.setGuide(this.guideData);
    this.resize();
  }

  // every echo wears your outfit (it is you, yesterday), but keeps its own see-through colour
  person(color, ghost) {
    const g = buildPerson(this.th, color, ghost, getWorn().look);
    this.scene.add(g); return g;
  }

  // echoes are drawn in their own colours, the newest actor (you) solid
  setActors(n) {
    for (const a of this.actors) this.scene.remove(a);
    this.actors = [];
    for (let i = 0; i < n; i++) this.actors.push(this.person(i === n - 1 ? getWorn().color ?? this.th.me : this.th.echoes[i % 4], i !== n - 1));
  }

  // faces and little moves: i < 0 counts from the end (-1 = you)
  react(i, r) { react(this.actors.at(i), r); }
  // stagger: seconds between one actor starting and the next, so a crowd doesn't move in lockstep
  reactAll(r) { this.actors.forEach((g, i) => { if (g.visible) react(g, { ...r, delay: (r.stagger || 0) * (this.actors.length - 1 - i) }); }); }
  poke(i) { return poke(this.actors.at(i)); }
  setIdle(i, face) { setIdle(this.actors.at(i), face); }
  // which actor is under a screen point, or -1
  pick(cx, cy) {
    if (!this.actors.length) return -1;
    const b = this.r.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((cx - b.left) / b.width * 2 - 1, -(cy - b.top) / b.height * 2 + 1), this.cam);
    const hit = ray.intersectObjects(this.actors.filter(g => g.visible), true)[0];
    if (!hit) return -1;
    let o = hit.object; while (o && !this.actors.includes(o)) o = o.parent;
    return this.actors.indexOf(o);
  }

  setState(st, snap = false) {
    this.st = st;
    st.actors.forEach((a, i) => {
      const g = this.actors[i]; if (!g) return;
      const tx = a.x, tz = a.y;
      if (snap) g.position.set(tx, 0, tz);
      const dx = tx - g.userData.tx, dz = tz - g.userData.tz;
      if (a.face) g.rotation.y = FACE[a.face]; // turns even when it only bumped
      else if (dx || dz) g.rotation.y = Math.atan2(dx, dz);
      Object.assign(g.userData, { tx, tz, alive: a.alive, fell: a.fell });
      if (a.blocked && !snap) this.mark(g);
      if (st.frozen && st.frozen[i] && !snap) this.mark(g, true); // paused because you were looking at it
      if (snap) { g.visible = true; g.scale.setScalar(1); }
    });
    st.boxes.forEach((b, i) => {
      const m = this.boxes[i]; if (!m) return;
      m.userData.tx = b.x; m.userData.tz = b.y; m.userData.gone = b.gone;
      if (snap) { m.position.set(b.x, 0.37, b.y); m.visible = !b.gone; }
    });
    for (const k in this.pits) this.pits[k].visible = st.filled.includes(k);
    for (const k in this.crumble) {
      const c = this.crumble[k], down = (st.broken || []).includes(k);
      c.lid.visible = st.filled.includes(k); c.down = down; c.worn = (st.worn || []).includes(k);
      if (snap) { c.slab.visible = !down; c.slab.position.y = -0.1; }
    }
    this.setSight(st.sight || []);
    if (this.gem) this.gem.visible = !st.gem;
  }

  // a bubble over an actor: "!" when it bumped into something, a blue pause sign when your gaze paused it
  mark(g, pause = false) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 32, 28, 0, 7); x.fill();
    if (pause) { x.fillStyle = '#2f7de1'; x.fillRect(20, 18, 9, 28); x.fillRect(35, 18, 9, 28); }
    else { x.fillStyle = '#e8344e'; x.font = 'bold 44px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('!', 32, 35); }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
    sp.scale.setScalar(0.45); sp.position.set(0, 1.15, 0); g.add(sp);
    this.fx.push({ t: 0, max: 0.8, done: () => { g.remove(sp); sp.material.map.dispose(); sp.material.dispose(); } });
  }

  // tutorial: a bouncing arrow over the goal and gold footprints along the suggested route
  setGuide(g) {
    this.guideData = g;
    if (!this.scene) return;
    if (this.guide) { this.scene.remove(this.guide); this.guide.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); this.guide = null; }
    if (!g || (!g.arrow && !(g.feet && g.feet.length))) return;
    const grp = this.guide = new THREE.Group(), gold = 0xffc400;
    if (g.arrow) {
      const a = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 20), new THREE.MeshBasicMaterial({ color: gold }));
      a.rotation.x = Math.PI; a.position.set(g.arrow[0], 1.25, g.arrow[1]); a.userData.arrow = true; grp.add(a);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.4, 32), new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0.8, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(g.arrow[0], 0.03, g.arrow[1]); ring.userData.ring = true; grp.add(ring);
    }
    const geo = new THREE.CircleGeometry(0.13, 16); geo.rotateX(-Math.PI / 2); geo.scale(1, 1, 1.35);
    let prev = null, j = 0;
    for (const [x, y] of g.feet || []) {
      if (prev && prev[0] === x && prev[1] === y) continue; // a wait: no new footprint
      const f = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: 0.6, depthWrite: false }));
      f.position.set(x, 0.025, y); f.userData.foot = j++; grp.add(f); prev = [x, y];
    }
    this.scene.add(grp);
  }

  // wary rooms: a glowing strip on the floor for what each echo is looking at
  setSight(lines) {
    if (this.eyes) { this.scene.remove(this.eyes); this.eyes.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); this.eyes = null; }
    if (!lines.some(c => c.length)) return;
    const grp = this.eyes = new THREE.Group();
    lines.forEach((cells, i) => {
      if (!cells.length) return;
      const [x0, y0] = cells[0], [x1, y1] = cells[cells.length - 1];
      const m = new THREE.Mesh(new THREE.PlaneGeometry(Math.abs(x1 - x0) + 0.8, Math.abs(y1 - y0) + 0.8),
        new THREE.MeshBasicMaterial({ color: this.th.echoes[i % 4], transparent: true, opacity: 0.32, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, 0.015, (y0 + y1) / 2); grp.add(m);
    });
    this.scene.add(grp);
  }

  // faint dots showing where each echo will walk if you stand still; gold dots for a hint
  setPaths(paths, hint) {
    if (this.dots) { this.scene.remove(this.dots); this.dots.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); }
    const grp = this.dots = new THREE.Group();
    const geo = new THREE.CircleGeometry(0.08, 12); geo.rotateX(-Math.PI / 2);
    const draw = (pts, color, op) => {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false });
      pts.forEach(([x, y], j) => { if (j && pts[j - 1][0] === x && pts[j - 1][1] === y) return; const d = new THREE.Mesh(geo, mat); d.position.set(x, 0.02, y); grp.add(d); });
    };
    paths.forEach((p, i) => draw(p, this.th.echoes[i % 4], 0.55));
    if (hint) draw(hint, 0xffc400, 0.95);
    this.scene.add(grp);
  }

  burst(kind) {
    if (kind === 'paradox' || kind === 'death') this.shake = 0.35;
    this.fx.push({ t: 0, max: 0.9, kind });
  }

  // pixels covered by the label at the top and the deck at the bottom; the room is fitted between them
  setInset(top, bottom) {
    if (this.inset && Math.abs(this.inset.top - top) < 2 && Math.abs(this.inset.bottom - bottom) < 2) return;
    this.inset = { top, bottom }; this.resize();
  }

  resize() {
    if (!this.L) return;
    const w = this.host.clientWidth, h = Math.max(1, this.host.clientHeight), L = this.L;
    const { top = 0, bottom = 0 } = this.inset || {};
    const avail = Math.max(h * 0.22, h - top - bottom), a = w / avail; // the free band between label and deck (or tutorial bubble)
    const cx = (L.w - 1) / 2, cz = (L.h - 1) / 2;
    const fit = Math.max((L.h + 1.6) * 0.37, (L.w + 0.6) / 2 / a) + 0.15; // half-height of the free band, in world units
    const halfH = fit * h / avail, perPx = 2 * halfH / h;
    const shift = (top - bottom) / 2 * perPx; // centre the room in that band
    this.view = { cx, cz, half: halfH };
    this.cam.left = -halfH * w / h; this.cam.right = halfH * w / h; this.cam.top = halfH + shift; this.cam.bottom = -halfH + shift;
    this.cam.position.set(cx, 18, cz + 12); this.cam.lookAt(cx, 0, cz + 0.4);
    this.cam.updateProjectionMatrix();
    this.r.setSize(w, h, false);
  }

  frame() {
    const dt = Math.min(0.05, this.clock.getDelta()), t = this.clock.elapsedTime;
    if (!this.scene) return;
    const k = 1 - Math.exp(-dt * 16), st = this.st;
    for (const g of this.actors) {
      const u = g.userData; if (u.tx == null) continue;
      const moving = Math.abs(g.position.x - u.tx) + Math.abs(g.position.z - u.tz) > 0.02;
      g.position.x = lerp(g.position.x, u.tx, k); g.position.z = lerp(g.position.z, u.tz, k);
      const target = u.alive ? (moving ? Math.abs(Math.sin(t * 18)) * 0.08 : 0) : u.fell ? -1.2 : 0;
      g.position.y = lerp(g.position.y, target, u.alive ? 0.5 : k * 0.5);
      if (!u.alive) { g.scale.setScalar(Math.max(0.01, g.scale.x - dt * 1.2)); if (g.scale.x < 0.05) g.visible = false; }
      animate(g, dt);
    }
    for (const m of this.boxes) {
      const u = m.userData; if (u.tx == null) continue;
      m.position.x = lerp(m.position.x, u.tx, k); m.position.z = lerp(m.position.z, u.tz, k);
      if (u.gone) { m.position.y = lerp(m.position.y, -0.2, k); if (Math.abs(m.position.y + 0.2) < 0.05) m.visible = false; }
    }
    if (st) {
      for (const d of this.doors) {
        const open = st.open[d.k];
        d.m.position.y = lerp(d.m.position.y, open ? -0.3 : 0.37, k); d.m.scale.y = lerp(d.m.scale.y, open ? 0.12 : 1, k);
      }
      for (const g of this.toggles) g.lever.rotation.z = lerp(g.lever.rotation.z, st.tog?.[g.k] ? -0.6 : 0.6, k);
      for (const key in this.crumble) {
        const c = this.crumble[key];
        if (c.down) { c.slab.position.y = lerp(c.slab.position.y, -1.4, k * 0.6); if (c.slab.position.y < -1.2) c.slab.visible = false; }
        else c.slab.position.y = lerp(c.slab.position.y, c.worn ? -0.14 : -0.1, k);
        c.ck.material.opacity = c.worn || c.down ? 1 : 0.45;
      }
      for (const p of this.plates) {
        const on = st.actors.some(a => a.alive && a.x === p.x && a.y === p.y) || st.boxes.some(b => !b.gone && b.x === p.x && b.y === p.y);
        p.m.position.y = lerp(p.m.position.y, on ? 0.0 : 0.04, k);
        if (p.m.material.emissiveIntensity != null) p.m.material.emissiveIntensity = lerp(p.m.material.emissiveIntensity, on ? 1.1 : 0.2, k);
      }
      st.beams.forEach((b, i) => {
        const l = this.lasers[i]; if (!l) return;
        const n = b.cells.length; l.beam.visible = n > 0;
        if (!n) return;
        const [ex, ey] = b.cells[n - 1], [fx, fy] = b.from, len = Math.abs(ex - fx) + Math.abs(ey - fy);
        l.beam.scale.x = len; l.beam.position.x = (ex + fx) / 2; l.beam.position.z = (ey + fy) / 2;
        l.beam.rotation.y = fy !== ey ? Math.PI / 2 : 0;
        l.beam.material.opacity = 0.7 + Math.sin(t * 20) * 0.15;
      });
    }
    if (this.guide) for (const o of this.guide.children) {
      if (o.userData.arrow) { o.position.y = 1.45 + Math.abs(Math.sin(t * 3.2)) * 0.3; o.rotation.y += dt * 2; }
      else if (o.userData.ring) o.material.opacity = 0.45 + Math.sin(t * 4) * 0.3;
      else o.material.opacity = 0.3 + 0.6 * Math.max(0, Math.sin(t * 4 - o.userData.foot * 0.7)); // a wave running along the path
    }
    if (this.gem) { this.gem.rotation.y += dt * 1.6; this.gem.position.y = 0.45 + Math.sin(t * 2.4) * 0.06; }
    if (this.exit) this.exit.rotation.z += dt * 0.8;
    this.fx = this.fx.filter(f => { f.t += dt; if (f.t >= f.max) { f.done?.(); return false; } return true; });
    const v = this.view; this.shake = Math.max(0, this.shake - dt);
    if (v) {
      const s = this.shake * 0.4;
      this.cam.position.set(v.cx + (Math.random() - 0.5) * s, 18, v.cz + 12 + (Math.random() - 0.5) * s);
    }
    this.r.render(this.scene, this.cam);
  }
}
