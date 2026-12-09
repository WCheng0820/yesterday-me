// Local dev server: `npm run dev`. No dependencies.
// Serves the project folder, opens it in your browser, and keeps the page in step with your edits:
// a saved .css file is swapped in place (the game keeps running), anything else reloads the page.
// Port 5173, or the next free one. Pass --no-open (npm run dev -- --no-open) to skip opening the browser.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIRST_PORT = 5173, TRIES = 20;
const OPEN = !process.argv.includes('--no-open');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
};
const time = () => new Date().toTimeString().slice(0, 8);
const log = (...a) => console.log(`\x1b[90m${time()}\x1b[0m`, ...a);

// Added to every HTML page: listens for changes and either swaps the stylesheets or reloads.
const CLIENT = `<script>(() => {
  let es, wasDown = false;
  const connect = () => {
    es = new EventSource('/__live');
    es.onopen = () => { if (wasDown) location.reload(); }; // the server restarted: pick up whatever changed meanwhile
    es.onmessage = e => {
      if (e.data === 'css') {
        for (const l of document.querySelectorAll('link[rel="stylesheet"]')) {
          const u = new URL(l.href, location.href); if (u.origin !== location.origin) continue;
          u.searchParams.set('t', Date.now()); const n = l.cloneNode(); n.href = u.href;
          n.onload = () => l.remove(); l.after(n); // add the new sheet before dropping the old one, so nothing flashes
        }
      } else if (e.data === 'reload') location.reload();
    };
    es.onerror = () => { wasDown = true; es.close(); setTimeout(connect, 1000); };
  };
  connect();
})();</script>`;

const clients = new Set();
function send(msg) { for (const res of clients) res.write(`data: ${msg}\n\n`); }

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/__live') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write('retry: 1000\n\n'); clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { res.writeHead(400).end(); return; }
  let file = path.join(ROOT, rel);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; } // stay inside the project
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found: ' + rel); return; }
    const ext = path.extname(file).toLowerCase();
    let body = buf;
    if (ext === '.html') {
      const s = buf.toString('utf8'), at = s.lastIndexOf('</body>');
      body = at < 0 ? s + CLIENT : s.slice(0, at) + CLIENT + s.slice(at);
    }
    res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : body);
  });
});
setInterval(() => { for (const res of clients) res.write(': ping\n\n'); }, 20000).unref(); // keeps idle connections open

// Watch the project. Several saves in quick succession make one update; if only stylesheets changed, swap them.
let pending = new Set(), timer = null;
const ignored = f => !f || f.split(/[\\/]/).some(p => p.startsWith('.') || p === 'node_modules');
fs.watch(ROOT, { recursive: true }, (_, f) => {
  if (ignored(f)) return;
  try { if (fs.statSync(path.join(ROOT, f)).isDirectory()) return; } catch { /* deleted: still a change */ } // a folder event comes with each file event
  pending.add(f.replace(/\\/g, '/'));
  clearTimeout(timer);
  timer = setTimeout(() => {
    const files = [...pending]; pending = new Set();
    const cssOnly = files.every(x => x.endsWith('.css'));
    send(cssOnly ? 'css' : 'reload');
    log(cssOnly ? '\x1b[36mstyle swapped\x1b[0m' : '\x1b[33mreloaded\x1b[0m', files.join(', '), `\x1b[90m(${clients.size} tab${clients.size === 1 ? '' : 's'})\x1b[0m`);
  }, 80);
});

function openBrowser(url) {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try { spawn(cmd, args, { stdio: 'ignore', detached: true, windowsVerbatimArguments: process.platform === 'win32' }).unref(); }
  catch { log('Could not open a browser; open the address above yourself.'); }
}

function listen(port, left) {
  server.once('error', e => {
    // drop this attempt's "listening" callback, or it would also fire (with the wrong port) when a later attempt succeeds
    if (e.code === 'EADDRINUSE' && left > 1) { server.removeAllListeners('listening'); log(`port ${port} is busy, trying ${port + 1}`); listen(port + 1, left - 1); }
    else { console.error(e.message); process.exit(1); }
  });
  server.listen(port, () => {
    const url = `http://localhost:${port}/`;
    console.log(`\n  \x1b[1m昨日的我 · dev\x1b[0m  ${url}\n  Saving a file updates the page (CSS without a reload). Ctrl+C to stop.\n`);
    if (OPEN) openBrowser(url);
  });
}
listen(FIRST_PORT, TRIES);
