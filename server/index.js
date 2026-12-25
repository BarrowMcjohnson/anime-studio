/* Anime Studio server: serves the PWA and the secure AI proxy. Zero dependencies — Node 18+. */
import './env.js';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { handleAI, aiStatus } from './ai.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.resolve(__dirname, '../public');
const PORT = Number(process.env.PORT) || 8787;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm', '.vrm': 'model/gltf-binary', '.glb': 'model/gltf-binary', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.webmanifest', '.svg', '.txt']);

function send(res, code, body, headers = {}) {
  res.writeHead(code, { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', ...headers });
  res.end(body);
}

/* List of files the service worker pre-caches (everything except big model files). Built live so it never goes stale. */
function shellFiles() {
  const out = ['./'];
  (function walk(dir) {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, f.name), rel = path.relative(PUBLIC, full).split(path.sep).join('/');
      if (f.isDirectory()) { if (rel === 'models') { walk(path.join(full, 'thumbs')); continue; } walk(full); }
      else if (rel !== 'sw.js') out.push(rel);
    }
  })(PUBLIC);
  return out;
}

function serveStatic(req, res, urlPath) {
  let rel = decodeURIComponent(urlPath.split('?')[0]);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC + path.sep) && file !== PUBLIC) return send(res, 403, 'Forbidden');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not found', { 'Content-Type': 'text/plain' });
    const ext = path.extname(file).toLowerCase();
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream' };
    // service worker + html must always revalidate; big immutable-ish assets are cached
    if (rel.endsWith('sw.js') || ext === '.html' || ext === '.webmanifest') headers['Cache-Control'] = 'no-cache';
    else if (ext === '.vrm' || ext === '.glb' || rel.includes('/vendor/')) headers['Cache-Control'] = 'public, max-age=604800';
    else headers['Cache-Control'] = 'no-cache';
    const etag = `W/"${st.size}-${Math.round(st.mtimeMs)}"`;
    headers.ETag = etag;
    if (req.headers['if-none-match'] === etag) return send(res, 304, '', headers);
    if (req.method === 'HEAD') { headers['Content-Length'] = st.size; return send(res, 200, '', headers); }
    const accept = req.headers['accept-encoding'] || '';
    if (COMPRESSIBLE.has(ext) && /\bgzip\b/.test(accept)) {
      headers['Content-Encoding'] = 'gzip'; headers.Vary = 'Accept-Encoding';
      res.writeHead(200, headers); fs.createReadStream(file).pipe(zlib.createGzip()).pipe(res);
    } else {
      headers['Content-Length'] = st.size; res.writeHead(200, headers); fs.createReadStream(file).pipe(res);
    }
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/shell-files.json') return send(res, 200, JSON.stringify(shellFiles()), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    if (url.pathname === '/api/health') return send(res, 200, JSON.stringify({ ok: true, ...aiStatus() }), { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    if (url.pathname.startsWith('/api/')) return await handleAI(req, res, url, send);
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    return serveStatic(req, res, url.pathname);
  } catch (e) {
    console.error('request error', e);
    if (!res.headersSent) send(res, 500, JSON.stringify({ error: 'Server error' }), { 'Content-Type': 'application/json' });
  }
});
server.listen(PORT, '0.0.0.0', () => {
  const st = aiStatus();
  console.log(`Anime Studio running:  http://localhost:${PORT}`);
  console.log(st.aiConfigured ? `AI: enabled (model ${st.model})${st.accessCodeRequired ? ', access code required' : ', WARNING: no ACCESS_CODE set'}` : 'AI: no ANTHROPIC_API_KEY set → the app uses its built-in offline prompt interpreter');
});
