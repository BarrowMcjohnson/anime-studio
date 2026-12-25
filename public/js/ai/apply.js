/* Turns "ops" (from Claude or the offline interpreter) into real changes on the 3D character. */
import * as core from '../engine/core.js';
import { studio, defaultState } from '../studio.js';
import { outfit } from '../appearance.js';
import { BUILTIN } from '../engine/characters.js';
import { handShape } from '../engine/poses.js';
import { bodyValues } from '../engine/body.js';
import { DEFAULT_COLORS } from '../engine/clothes.js';
import { BODY_KEYS } from '../shared/vocab.js';
import { label } from '../engine/presets.js';

const SLOTS = ['top', 'outer', 'bottom', 'dress', 'legwear', 'shoes'];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const PREFER = { female: ['vroid-a', 'vroid-b', 'pixiv-twist'], male: ['vroid-c'] };

export function describeState() {
  const S = studio.S, def = studio.charDef(S.charId);
  const o = {}; for (const s of SLOTS) { const it = S.outfit[s]; o[s] = it ? `${it.type}${it.color ? ' ' + it.color : ''}${it.fit ? ' ' + it.fit : ''}` : 'original'; }
  return { character: { name: def?.name, gender: def?.gender }, hair: S.hair, outfit: o, accessories: (S.outfit.acc || []).map((a) => a.type), appearance: S.appearance, body: bodyValues(S.body), expression: S.face.preset, blush: S.face.blush || 0 };
}

export async function applyOps(ops) {
  const lines = [], S = studio.S, notes = [];
  const supported = () => outfit.manager.supported && !studio.char?.mann;

  /* ---- character ---- */
  if (ops.new_character) {
    const keep = { charId: S.charId, name: S.name, anim: S.anim, scene: S.scene, pose: S.pose };
    const d = defaultState(); S.outfit = d.outfit; S.hair = d.hair; S.appearance = d.appearance; S.body = d.body; S.face = { ...d.face }; S.mann = d.mann;
    lines.push('Started a fresh look');
  }
  let wanted = ops.character_id || null;
  if (!wanted && ops.gender && (ops.new_character || !studio.charDef(S.charId)?.gender?.match(ops.gender))) {
    const cur = studio.charDef(S.charId);
    if (cur?.gender !== ops.gender) wanted = (PREFER[ops.gender] || []).find((id) => BUILTIN.some((b) => b.id === id)) || null;
  }
  if (wanted && wanted !== S.charId && studio.charDef(wanted)) {
    await studio.loadCharacter(wanted); lines.push('Character: ' + studio.charDef(wanted).name);
  }

  const canStyle = supported();
  const styleOps = ops.hair || ops.outfit || ops.add_accessories || ops.remove_accessories || ops.appearance;
  if (styleOps && !canStyle && !studio.char?.mann) notes.push('This model has its clothes baked in, so hair/clothing changes were skipped — choose Aya, Nyx, Mio or Ren.');
  else if (styleOps && studio.char?.mann) notes.push('The mannequin cannot wear generated clothes — pick an anime character first.');

  /* ---- hair ---- */
  if (ops.hair && canStyle) {
    const h = S.hair, n = ops.hair;
    if (n.style) h.style = n.style; if ('color' in n) h.color = n.color; if ('tip' in n) h.tip = n.tip; if (n.length) h.length = n.length; if (n.bangs) h.bangs = n.bangs;
    if (n.style === 'original') { h.tip = null; }
    lines.push('Hair: ' + [n.style && label(n.style), n.color && 'colour', n.tip && 'ombré', n.bangs && label(n.bangs) + ' bangs'].filter(Boolean).join(', '));
  }
  /* ---- clothes ---- */
  if (ops.outfit && canStyle) {
    for (const slot of SLOTS) {
      const n = ops.outfit[slot]; if (!n) continue;
      const cur = S.outfit[slot];
      if (n.type === 'original') { S.outfit[slot] = null; lines.push(`${label(slot)}: original`); continue; }
      if (n.type === 'none') { S.outfit[slot] = { type: 'none' }; lines.push(`${label(slot)}: removed`); continue; }
      const [dm, da] = DEFAULT_COLORS[slot] || ['#cccccc', '#ffffff'];
      if (!n.type && !cur) { if (n.color) { S.outfit[slot] = { color: n.color }; lines.push(`${label(slot)}: recoloured`); } continue; } // recolour the model's own garment
      const base = cur && cur.type && cur.type !== 'none' && (!n.type || n.type === cur.type) ? cur : {};
      S.outfit[slot] = { ...base, type: n.type || cur?.type, color: n.color || base.color || dm, accent: n.accent || base.accent || da, ...(n.fit ? { fit: n.fit } : {}), ...(n.pattern ? { pattern: n.pattern } : {}) };
      lines.push(`${label(slot)}: ${label(S.outfit[slot].type)}`);
    }
    if (ops.outfit.dress && ops.outfit.dress.type !== 'none') { for (const s of ['top', 'bottom']) if (!ops.outfit[s]) S.outfit[s] = null; }
  }
  if (canStyle && (ops.add_accessories || ops.remove_accessories)) {
    const acc = (S.outfit.acc ||= []);
    for (const a of ops.add_accessories || []) { const i = acc.findIndex((x) => x.type === a.type); const item = { type: a.type, ...(a.color ? { color: a.color } : {}) }; if (i >= 0) acc[i] = { ...acc[i], ...item }; else acc.push(item); lines.push('Added ' + label(a.type).toLowerCase()); }
    for (const t of ops.remove_accessories || []) { const i = acc.findIndex((x) => x.type === t); if (i >= 0) { acc.splice(i, 1); lines.push('Removed ' + label(t).toLowerCase()); } }
  }
  if (ops.appearance && canStyle) { Object.assign(S.appearance, ops.appearance); lines.push('Appearance: ' + Object.keys(ops.appearance).map((k) => (k === 'eyes' ? 'eye colour' : 'skin tone')).join(', ')); }

  /* ---- body ---- */
  if (ops.body || ops.body_delta) {
    const cur = bodyValues(S.body); const next = { ...S.body };
    for (const [k, v] of Object.entries(ops.body || {})) next[k] = v;
    for (const [k, dv] of Object.entries(ops.body_delta || {})) if (BODY_KEYS[k]) next[k] = clamp((next[k] ?? cur[k]) + dv, BODY_KEYS[k][0], BODY_KEYS[k][1]);
    S.body = next; lines.push('Body: ' + [...Object.keys(ops.body || {}), ...Object.keys(ops.body_delta || {})].map((k) => k.replace(/([A-Z])/g, ' $1').toLowerCase()).join(', '));
  }

  /* ---- face ---- */
  if (ops.expression) { S.face.w = {}; if (ops.expression !== 'neutral') S.face.w[ops.expression] = 1; S.face.preset = ops.expression; lines.push('Expression: ' + ops.expression); }
  if (typeof ops.blush === 'number') { S.face.blush = ops.blush; lines.push('Blush'); }
  if (ops.background) { S.scene.bg = ops.background; lines.push('Background: ' + ops.background); }

  await studio.hooks.reapply?.();
  studio.applyFace(); studio.applyScene();

  /* ---- pose ---- */
  const rig = studio.rig;
  if (ops.pose && rig) {
    const p = ops.pose;
    if (p.preset) { studio.applyPreset(p.preset); lines.push('Pose: ' + p.preset); }
    else if (ops.new_character && !p.adjust) studio.applyPreset('Standing');
    if (p.left_hand) { rig.setPose(handShape(p.left_hand, 'left'), { onlyGiven: true }); lines.push('Left hand: ' + p.left_hand.replace('_', ' ')); }
    if (p.right_hand) { rig.setPose(handShape(p.right_hand, 'right'), { onlyGiven: true }); lines.push('Right hand: ' + p.right_hand.replace('_', ' ')); }
    for (const a of p.adjust || []) { const e = rig.getEuler(a.bone); rig.setBoneEuler(a.bone, [e[0] + a.x, e[1] + a.y, e[2] + a.z], false); }
    if (p.adjust?.length) lines.push('Pose adjusted');
  } else if (ops.new_character && rig && !studio.rig?.snapshot().bones?.leftUpperArm) studio.applyPreset('Standing');

  if (ops.camera) core.focusView(ops.camera, studio.char?.height || 1.6, studio.char?.root.position.y || 0);

  await new Promise((r) => setTimeout(r, 30));
  studio.emit('state'); studio.emit('face');
  studio.commit('ai');
  return { lines, notes };
}
