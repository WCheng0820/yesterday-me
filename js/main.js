// Boot: language, local save, then optional Firebase login + cloud save + daily leaderboard.
import { t, applyStatic, onLang } from './i18n.js';
import { Game } from './game.js';
import { firebaseConfig, USERNAME_DOMAIN } from './firebase-config.js';

const $ = s => document.querySelector(s);
const KEY = 'yesterday-save';
const SEEN = 'yesterday-auth-seen';

applyStatic();
let local = null;
try { local = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { local = null; }
Game.start(local);

/* ---------- saving ---------- */
let user = null, fb = null, acct = 'local', pushT = null;
const saveLocal = () => { try { localStorage.setItem(KEY, JSON.stringify(Game.state())); } catch { /* storage full or blocked */ } };
Game.onChange(() => {
  saveLocal();
  if (user && fb) { clearTimeout(pushT); pushT = setTimeout(pushCloud, 1500); }
});
window.addEventListener('pagehide', () => { saveLocal(); if (user && fb) pushCloud(); });

/* ---------- account line in settings ---------- */
const nameOf = u => u.displayName || (u.email || '').split('@')[0] || '?';
function acctUI() {
  const txt = $('#acctTxt'), btn = $('#acctBtn');
  if (!user) { txt.textContent = t('acct.local'); btn.textContent = t('acct.login'); return; }
  txt.textContent = t(acct === 'sync' ? 'acct.syncing' : acct === 'err' ? 'acct.err' : 'acct.cloud', { name: nameOf(user) });
  btn.textContent = t('acct.logout');
}
onLang(() => { acctUI(); segUI(); });
$('#acctBtn').addEventListener('click', async () => {
  if (user && fb) { await pushCloud(); await fb.signOut(fb.auth); return; }
  showAuth();
});

/* ---------- auth dialog ---------- */
let mode = 'in';
const configured = !!firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith('YOUR_');
function segUI() {
  for (const b of document.querySelectorAll('.seg button')) b.classList.toggle('on', b.dataset.m === mode);
  $('#uSubmit').textContent = t(mode === 'in' ? 'auth.in' : 'auth.up');
  $('#uPass').autocomplete = mode === 'in' ? 'current-password' : 'new-password';
}
function showAuth() {
  $('#auth').hidden = false; $('#uErr').textContent = '';
  $('#cfgNote').hidden = configured;
  for (const el of [$('#gBtn'), $('#uSubmit'), $('#uName'), $('#uPass')]) el.disabled = !configured;
  segUI();
  (configured ? $('#gBtn') : $('#guest')).focus();
}
const hideAuth = () => { $('#auth').hidden = true; localStorage.setItem(SEEN, '1'); };
$('#guest').addEventListener('click', hideAuth);
$('#auth').addEventListener('keydown', e => { if (e.key === 'Escape') hideAuth(); });
for (const b of document.querySelectorAll('.seg button')) b.addEventListener('click', () => { mode = b.dataset.m; $('#uErr').textContent = ''; segUI(); });

function errText(e) {
  const c = (e && e.code) || '';
  if (c === 'auth/email-already-in-use') return t('auth.e.taken');
  if (['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-login-credentials'].includes(c)) return t('auth.e.wrong');
  if (c === 'auth/network-request-failed') return t('auth.e.net');
  if (c === 'auth/unauthorized-domain') return t('auth.e.domain');
  if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return t('auth.e.popup');
  return t('auth.e.other', { c: c || (e && e.message) || '?' });
}

$('#gBtn').addEventListener('click', async () => {
  if (!fb) return;
  const p = new fb.GoogleAuthProvider();
  try { await fb.signInWithPopup(fb.auth, p); }
  catch (e) {
    if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') fb.signInWithRedirect(fb.auth, p);
    else $('#uErr').textContent = errText(e);
  }
});

$('#uForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (!fb) return;
  const name = $('#uName').value.trim(), pass = $('#uPass').value;
  if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) { $('#uErr').textContent = t('auth.e.name'); return; }
  if (pass.length < 6) { $('#uErr').textContent = t('auth.e.pass'); return; }
  const email = name.toLowerCase() + '@players.' + USERNAME_DOMAIN;
  $('#uSubmit').disabled = true; $('#uErr').textContent = '';
  try {
    if (mode === 'up') {
      const cred = await fb.createUserWithEmailAndPassword(fb.auth, email, pass);
      await fb.updateProfile(cred.user, { displayName: name });
      onUser(cred.user); // onAuthStateChanged fired before the name was set
    } else await fb.signInWithEmailAndPassword(fb.auth, email, pass);
  } catch (err) { $('#uErr').textContent = errText(err); }
  $('#uSubmit').disabled = false;
});

/* ---------- cloud save ---------- */
// Merge rule: keep whichever save has more stars in total; ties go to the cloud.
const starSum = s => Object.values((s && s.stars) || {}).reduce((a, b) => a + b, 0);

async function pushCloud() {
  if (!user || !fb) return;
  try {
    await fb.setDoc(fb.doc(fb.db, 'saves', user.uid), { state: JSON.stringify(Game.state()), name: nameOf(user), updatedAt: fb.serverTimestamp() });
    if (acct !== 'ok') { acct = 'ok'; acctUI(); }
  } catch { acct = 'err'; acctUI(); }
}

async function pullCloud() {
  acct = 'sync'; acctUI();
  try {
    const snap = await fb.getDoc(fb.doc(fb.db, 'saves', user.uid));
    const cloud = snap.exists() ? JSON.parse(snap.data().state || 'null') : null;
    if (cloud && starSum(cloud) >= starSum(Game.state())) { Game.adopt(cloud); saveLocal(); Game.toast(t('loaded')); }
    acct = 'ok';
    await pushCloud();
  } catch { acct = 'err'; }
  acctUI();
}

/* ---------- daily leaderboard ---------- */
async function loadBoard() {
  if (!user || !fb) { Game.setBoard(null); return; }
  const date = Game.state().daily.date;
  try {
    const q = fb.query(fb.collection(fb.db, 'daily', date, 'scores'), fb.orderBy('score'), fb.limit(10));
    const res = await fb.getDocs(q);
    Game.setBoard(res.docs.map(d => ({ name: d.data().name, ech: d.data().ech, steps: d.data().steps, me: d.id === user.uid })));
  } catch { Game.setBoard([]); }
}
async function postScore(r) {
  if (!user || !fb) return;
  try {
    const ref = fb.doc(fb.db, 'daily', r.date, 'scores', user.uid);
    const old = await fb.getDoc(ref);
    if (old.exists() && old.data().score <= r.score) return loadBoard();
    await fb.setDoc(ref, { name: nameOf(user).slice(0, 24), score: r.score, ech: r.ech, steps: r.steps, at: fb.serverTimestamp() });
  } catch { /* offline: the next win will retry */ }
  loadBoard();
}
Game.onDaily(postScore);

async function onUser(u) {
  user = u;
  if (!u) { acct = 'local'; acctUI(); Game.setBoard(null); return; }
  $('#auth').hidden = true; localStorage.setItem(SEEN, '1');
  await pullCloud();
  const best = Game.dailyBest();
  if (best) await postScore(best); else loadBoard();
}

/* ---------- firebase boot ---------- */
acctUI();
if (configured) {
  const V = 'https://www.gstatic.com/firebasejs/10.12.2/';
  Promise.all([import(V + 'firebase-app.js'), import(V + 'firebase-auth.js'), import(V + 'firebase-firestore.js')])
    .then(([app, au, fs]) => {
      const a = app.initializeApp(firebaseConfig);
      fb = { ...au, ...fs, auth: au.getAuth(a), db: fs.getFirestore(a) };
      fb.getRedirectResult(fb.auth).catch(e => { $('#uErr').textContent = errText(e); });
      let first = true;
      fb.onAuthStateChanged(fb.auth, u => {
        onUser(u);
        if (first && !u && !localStorage.getItem(SEEN)) showAuth();
        first = false;
      });
    })
    .catch(() => { acct = 'err'; acctUI(); });
} else if (!localStorage.getItem(SEEN)) showAuth();
