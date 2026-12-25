/* Automated checks: `npm test`. No browser or API key needed (the AI service is faked locally). */
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { interpretLocal } from '../public/js/ai/local.js';
import { sanitizeOps, opsEmpty } from '../public/js/shared/ai-schema.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? '  ok ' : ' FAIL'}  ${name}${cond ? '' : '  ' + extra}`); };

/* ---- 1. offline interpreter ---- */
{
  const r = interpretLocal('Create an anime girl with long white hair, purple eyes, a black oversized hoodie, short red skirt and black thigh-high stockings.');
  ok('prompt: new character', r.new_character === true && r.gender === 'female', JSON.stringify(r));
  ok('prompt: long white hair', r.hair?.style === 'long' && /^#f/i.test(r.hair?.color || ''), JSON.stringify(r.hair));
  ok('prompt: purple eyes', !!r.appearance?.eyes);
  ok('prompt: black oversized hoodie', r.outfit?.top?.type === 'hoodie' && r.outfit.top.fit === 'oversized', JSON.stringify(r.outfit?.top));
  ok('prompt: red mini skirt', r.outfit?.bottom?.type === 'mini_skirt', JSON.stringify(r.outfit?.bottom));
  ok('prompt: thigh highs', r.outfit?.legwear?.type === 'thigh_highs', JSON.stringify(r.outfit?.legwear));
  ok('follow-up: pink hair', !!interpretLocal('Change her hair to pink.').hair?.color);
  ok('follow-up: leather jacket', interpretLocal('Give her a leather jacket.').outfit?.outer?.type === 'leather_jacket');
  const t = interpretLocal('Make her taller.');
  ok('follow-up: taller', !!(t.body?.height || t.body_delta?.height), JSON.stringify(t));
  ok('follow-up: sitting pose', interpretLocal('Give her a sitting pose.').pose?.preset === 'Sit');
}

/* ---- 2. sanitiser ---- */
{
  const s = sanitizeOps({ reply: 'x', evil: 1, body: { height: 99 }, hair: { color: 'zzz' }, pose: { preset: 'NotAPose' } }, { characterIds: ['vroid-a'] });
  ok('sanitiser drops unknown keys', !('evil' in s));
  ok('sanitiser clamps height', !s.body || s.body.height <= 1.25, JSON.stringify(s.body));
  ok('sanitiser rejects bad colour', !s.hair?.color || /^#[0-9a-f]{6}$/i.test(s.hair.color));
  ok('sanitiser rejects unknown pose', !s.pose?.preset);
  ok('opsEmpty', opsEmpty({ reply: 'only text' }) === true);
}

/* ---- 3. server + AI proxy against a fake Anthropic ---- */
const seen = [];
const fake = http.createServer((req, res) => {
  let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
    const j = JSON.parse(b || '{}'); seen.push({ key: req.headers['x-api-key'], tool: j.tool_choice?.name });
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ content: [{ type: 'tool_use', name: 'apply_changes', input: { reply: 'ok', hair: { color: 'hot pink' }, body: { height: 99 } } }] }));
  });
}).listen(0);
await new Promise((r) => fake.once('listening', r));
const fakePort = fake.address().port, appPort = 18000 + Math.floor(Math.random() * 1000);
const srv = spawn('node', ['server/index.js'], { cwd: root, env: { ...process.env, PORT: String(appPort), ANTHROPIC_API_KEY: 'secret-test-key', ANTHROPIC_BASE_URL: `http://127.0.0.1:${fakePort}`, AI_RATE_PER_MIN: '4' }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1200));
const call = (p, opt = {}) => fetch(`http://127.0.0.1:${appPort}${p}`, opt);
const post = (body) => call('/api/ai/interpret', { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
try {
  const h = await (await call('/api/health')).json();
  ok('health: AI configured', h.aiConfigured === true);
  ok('health: key not leaked', !JSON.stringify(h).includes('secret-test-key'));
  const idx = await (await call('/')).text();
  ok('frontend does not contain key', !idx.includes('secret-test-key'));
  const r = await post({ prompt: 'Change her hair to pink.', state: {} }); const j = await r.json();
  ok('proxy returns ops', r.status === 200 && j.ops?.hair?.color === '#ff3d94', JSON.stringify(j));
  ok('proxy clamps height', !j.ops?.body || j.ops.body.height <= 1.25, JSON.stringify(j.ops?.body));
  ok('proxy sent real key + forced tool', seen[0]?.key === 'secret-test-key' && seen[0]?.tool === 'apply_changes');
  ok('response has no key', !JSON.stringify(j).includes('secret-test-key'));
  ok('empty prompt → 400', (await post({ prompt: '' })).status === 400);
  ok('oversized body → 413', (await post({ prompt: 'x', state: { pad: 'y'.repeat(40000) } })).status === 413);
  ok('manifest served', (await call('/manifest.webmanifest')).status === 200);
  ok('service worker served', (await call('/sw.js')).status === 200);
  ok('path traversal blocked', (await call('/..%2f..%2fpackage.json')).status !== 200);
  let last; for (let i = 0; i < 6; i++) last = await post({ prompt: 'hello', state: {} });
  ok('rate limit → 429', last.status === 429, String(last.status));
} finally { srv.kill(); fake.close(); }

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
