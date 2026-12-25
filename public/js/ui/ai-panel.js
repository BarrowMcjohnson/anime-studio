/* AI tab: describe a character or an edit in plain language. Uses the secure backend (Claude) when configured, otherwise the offline interpreter. */
import { h, lab, sec, chip, toast } from './dom.js';
import { studio } from '../studio.js';
import { BUILTIN } from '../engine/characters.js';
import { interpretLocal } from '../ai/local.js';
import { applyOps, describeState } from '../ai/apply.js';
import { sanitizeOps, opsEmpty } from '../shared/ai-schema.js';
import { ls } from '../engine/storage.js';

const SUGGEST = [
  'Create an anime girl with long white hair, purple eyes, a black oversized hoodie, short red skirt and black thigh-high stockings.',
  'Change her hair to pink.', 'Give her a leather jacket.', 'Make her taller.', 'Give her a sitting pose.',
  'Make a boy with short spiky blue hair, a white t-shirt, jeans and red sneakers, wearing glasses.',
  'Blonde twin tails with a pink ribbon, school uniform, smiling and waving.',
];

export function buildAIPane() {
  const pane = h('div');
  const status = h('div', { class: 'small', style: { padding: '0 2px 6px' } }, 'Checking AI service…');
  const log = h('div', { class: 'chat' });
  const input = h('textarea', { rows: 2, maxLength: 600, placeholder: 'Describe a character or a change…', 'aria-label': 'AI prompt', enterkeyhint: 'send', style: { flex: '1', resize: 'none' } });
  const send = h('button', { class: 'btn solid', type: 'button', 'aria-label': 'Send' }, 'Send');
  const undo = h('button', { class: 'btn', type: 'button', hidden: true, onClick: async () => { await studio.undo(); undo.hidden = true; toast('Undone'); } }, '↶ Undo last AI change');
  const sug = h('div', { class: 'chips scroll' }); for (const s of SUGGEST) sug.append(chip(s.length > 44 ? s.slice(0, 42) + '…' : s, { onClick: () => { input.value = s; input.focus(); } }));
  pane.append(status, sec(lab('Try'), sug), log, sec(h('div', { class: 'row' }, input, send), undo));

  let health = null, busy = false;
  const refreshHealth = async () => {
    try { health = await (await fetch('/api/health', { cache: 'no-store' })).json(); } catch { health = null; }
    status.textContent = health?.aiConfigured ? `● Claude AI connected (${health.model})` : '● Offline mode — keyword understanding only. The server owner must add an ANTHROPIC_API_KEY for full AI.';
    status.style.color = health?.aiConfigured ? 'var(--accent)' : 'var(--muted)';
  };
  const bubble = (cls, ...kids) => { const m = h('div', { class: 'msg ' + cls }, ...kids); log.append(m); m.scrollIntoView({ block: 'nearest' }); return m; };
  bubble('ai', 'Hi! Describe the character you want, then keep refining: “change her hair to pink”, “give her a leather jacket”, “make her taller”, “give her a sitting pose”.');

  const characters = () => BUILTIN.filter((b) => b.kind !== 'mannequin').map((b) => ({ id: b.id, name: b.name, gender: b.gender }));
  async function viaServer(prompt) {
    const headers = { 'content-type': 'application/json' }; const code = ls.get('astudio.code'); if (code) headers['x-access-code'] = code;
    const r = await fetch('/api/ai/interpret', { method: 'POST', headers, body: JSON.stringify({ prompt, state: describeState(), characterIds: characters().map((c) => c.id) }) });
    if (r.status === 401) { const c = window.prompt('This studio is protected. Enter the access code:'); if (c) { ls.set('astudio.code', c); return viaServer(prompt); } throw Object.assign(new Error('access code needed'), { fatal: true }); }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data.error || 'error ' + r.status), { status: r.status, code: data.error });
    return data.ops;
  }

  async function run() {
    const prompt = input.value.trim(); if (!prompt || busy) return;
    busy = true; send.disabled = true; input.value = ''; undo.hidden = true;
    bubble('me', prompt);
    const wait = bubble('ai', '…');
    let ops, source = 'offline';
    try {
      if (health?.aiConfigured) {
        try { ops = sanitizeOps(await viaServer(prompt), { characterIds: characters().map((c) => c.id) }); source = 'claude'; }
        catch (e) {
          if (e.fatal) throw e;
          console.warn('AI service failed, using offline interpreter:', e.message);
          const why = e.code === 'rate_limited' || e.code === 'upstream_rate' ? 'The AI is rate-limited right now' : 'The AI service did not answer';
          ops = interpretLocal(prompt, { characters: characters() }); ops._note = why + ' — used the offline interpreter instead.';
        }
      } else ops = interpretLocal(prompt, { characters: characters() });
      const reply = ops.reply; const note = ops._note; delete ops._note;
      const { lines, notes } = await applyOps(ops);
      wait.replaceChildren(...[h('div', null, reply || 'Done.'),
        lines.length ? h('div', { class: 'ops' }, '✓ ' + lines.join(' · ')) : (opsEmpty(ops) ? h('div', { class: 'ops' }, 'Nothing changed.') : null),
        ...notes.map((n) => h('div', { class: 'ops' }, '⚠ ' + n)), note ? h('div', { class: 'ops' }, 'ℹ ' + note) : null].filter(Boolean));
      if (lines.length) undo.hidden = false;
    } catch (e) {
      console.error(e); wait.className = 'msg ai err'; wait.textContent = 'Sorry, that failed: ' + (e.message || e);
    } finally { busy = false; send.disabled = false; wait.scrollIntoView({ block: 'nearest' }); }
  }
  send.onclick = run;
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); run(); } });
  refreshHealth();
  return pane;
}
