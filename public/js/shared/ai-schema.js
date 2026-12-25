/* The contract between the language model and the app: JSON schema for the tool call + a strict sanitiser.
   Used by the server (to validate model output) and by the browser (to validate the offline interpreter's output). */
import * as V from './vocab.js';
import { COLOR_NAMES, colorFromWord } from './colors.js';

export const JOINTS = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'leftShoulder', 'rightShoulder', 'leftUpperArm', 'rightUpperArm', 'leftLowerArm', 'rightLowerArm',
  'leftHand', 'rightHand', 'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg', 'leftFoot', 'rightFoot'];
const SLOT_TYPES = { top: V.TOPS, outer: V.OUTERS, bottom: V.BOTTOMS, dress: V.DRESSES, legwear: V.LEGWEAR, shoes: V.SHOES };
const SKIN_NAMES = Object.keys(V.SKIN_TONES);
const COLOR_DESC = 'Hex colour like "#c43c48". Always convert colour words to a sensible hex.';

const slotSchema = (slot) => ({
  type: 'object', additionalProperties: false,
  properties: {
    type: { type: 'string', enum: [...SLOT_TYPES[slot], 'none', 'original'], description: '"none" removes the item (bare), "original" restores the model\'s own item.' },
    color: { type: 'string', description: COLOR_DESC }, accent: { type: 'string', description: 'Secondary colour (trim, collar, sole…). ' + COLOR_DESC },
    fit: { type: 'string', enum: V.FITS }, pattern: { type: 'string', enum: V.PATTERNS },
  },
});

export function toolSchema(characterIds = []) {
  return {
    type: 'object', additionalProperties: false,
    properties: {
      reply: { type: 'string', description: 'One or two friendly sentences telling the user what you changed (or why you could not).' },
      new_character: { type: 'boolean', description: 'true when the user asks to CREATE / GENERATE / MAKE a new character (resets old clothes, hair, body and colours first). false for edits to the current character.' },
      gender: { type: 'string', enum: ['female', 'male'], description: 'Gender of the requested character ("girl", "woman", "she" → female). Omit if not specified.' },
      character_id: characterIds.length ? { type: 'string', enum: characterIds, description: 'Switch to this built-in model. Only when the user asks for a specific character.' } : undefined,
      hair: { type: 'object', additionalProperties: false, properties: {
        style: { type: 'string', enum: V.HAIR_STYLES }, color: { type: 'string', description: COLOR_DESC }, tip_color: { type: 'string', description: 'Ombré tip colour, or "none".' },
        length: { type: 'string', enum: V.HAIR_LENGTH }, bangs: { type: 'string', enum: V.BANGS } } },
      outfit: { type: 'object', additionalProperties: false, properties: Object.fromEntries(Object.keys(SLOT_TYPES).map((s) => [s, slotSchema(s)])) },
      add_accessories: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['type'], properties: { type: { type: 'string', enum: V.ACCESSORIES }, color: { type: 'string', description: COLOR_DESC } } } },
      remove_accessories: { type: 'array', items: { type: 'string', enum: V.ACCESSORIES } },
      appearance: { type: 'object', additionalProperties: false, properties: {
        skin: { type: 'string', description: 'Hex colour or one of: ' + SKIN_NAMES.join(', ') }, eyes: { type: 'string', description: 'Eye colour. ' + COLOR_DESC } } },
      body: { type: 'object', additionalProperties: false, description: 'ABSOLUTE multipliers (1 = default). Ranges: ' + Object.entries(V.BODY_KEYS).map(([k, [a, b]]) => `${k} ${a}–${b}`).join(', '),
        properties: Object.fromEntries(Object.keys(V.BODY_KEYS).map((k) => [k, { type: 'number', minimum: V.BODY_KEYS[k][0], maximum: V.BODY_KEYS[k][1] }])) },
      pose: { type: 'object', additionalProperties: false, properties: {
        preset: { type: 'string', enum: V.POSE_PRESETS, description: 'Closest ready-made pose. "sitting" → Sit.' },
        left_hand: { type: 'string', enum: V.HAND_PRESETS }, right_hand: { type: 'string', enum: V.HAND_PRESETS },
        adjust: { type: 'array', description: 'Extra joint rotations (degrees, XYZ Euler, applied on top of the preset).', items: { type: 'object', additionalProperties: false, required: ['bone', 'x', 'y', 'z'],
          properties: { bone: { type: 'string', enum: JOINTS }, x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' } } } } } },
      expression: { type: 'string', enum: V.EXPRESSIONS }, blush: { type: 'number', minimum: 0, maximum: 1 },
      camera: { type: 'string', enum: V.CAMERA_FOCUS }, background: { type: 'string', enum: V.BACKGROUNDS },
    },
  };
}

/* ---------------------------- sanitiser ---------------------------- */
const hex = (v) => { if (typeof v !== 'string') return null; const s = v.trim(); if (V.isHex(s)) return s.toLowerCase(); if (/^#[0-9a-f]{3}$/i.test(s)) return '#' + [...s.slice(1)].map((c) => c + c).join('').toLowerCase(); return colorFromWord(s); };
const pick = (v, list) => (typeof v === 'string' && list.includes(v) ? v : undefined);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const str = (s, n = 400) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f]/g, ' ').slice(0, n) : '');

export function sanitizeOps(raw, { characterIds = [] } = {}) {
  const o = {}; if (!raw || typeof raw !== 'object') return o;
  if (raw.reply) o.reply = str(raw.reply, 500);
  if (raw.new_character === true) o.new_character = true;
  const g = pick(raw.gender, ['female', 'male']); if (g) o.gender = g;
  const cid = pick(raw.character_id, characterIds); if (cid) o.character_id = cid;
  if (raw.hair && typeof raw.hair === 'object') {
    const h = {}, r = raw.hair;
    const st = pick(r.style, V.HAIR_STYLES); if (st) h.style = st;
    const c = hex(r.color); if (c) h.color = c;
    if (r.tip_color === 'none' || r.tip_color === null) h.tip = null; else { const t = hex(r.tip_color); if (t) h.tip = t; }
    const l = pick(r.length, V.HAIR_LENGTH); if (l) h.length = l; const b = pick(r.bangs, V.BANGS); if (b) h.bangs = b;
    if (Object.keys(h).length) o.hair = h;
  }
  if (raw.outfit && typeof raw.outfit === 'object') {
    const out = {};
    for (const [slot, types] of Object.entries(SLOT_TYPES)) {
      const s = raw.outfit[slot]; if (!s || typeof s !== 'object') continue;
      const t = pick(s.type, [...types, 'none', 'original']); const item = {};
      if (t) item.type = t; const c = hex(s.color); if (c) item.color = c; const a = hex(s.accent); if (a) item.accent = a;
      const f = pick(s.fit, V.FITS); if (f) item.fit = f; const p = pick(s.pattern, V.PATTERNS); if (p) item.pattern = p;
      if (Object.keys(item).length) out[slot] = item;
    }
    if (Object.keys(out).length) o.outfit = out;
  }
  if (Array.isArray(raw.add_accessories)) { const a = raw.add_accessories.slice(0, 8).map((x) => { const t = pick(x?.type, V.ACCESSORIES); if (!t) return null; const c = hex(x.color); return c ? { type: t, color: c } : { type: t }; }).filter(Boolean); if (a.length) o.add_accessories = a; }
  if (Array.isArray(raw.remove_accessories)) { const a = raw.remove_accessories.map((x) => pick(x, V.ACCESSORIES)).filter(Boolean); if (a.length) o.remove_accessories = a; }
  if (raw.appearance && typeof raw.appearance === 'object') {
    const a = {}; const sk = raw.appearance.skin; const skin = V.SKIN_TONES[String(sk).toLowerCase()] || hex(sk); if (skin) a.skin = skin; const e = hex(raw.appearance.eyes); if (e) a.eyes = e;
    if (Object.keys(a).length) o.appearance = a;
  }
  if (raw.body && typeof raw.body === 'object') {
    const b = {}; for (const [k, [lo, hi]] of Object.entries(V.BODY_KEYS)) { const v = Number(raw.body[k]); if (Number.isFinite(v)) b[k] = clamp(v, lo, hi); } if (Object.keys(b).length) o.body = b;
  }
  if (raw.pose && typeof raw.pose === 'object') {
    const p = {}; const pr = pick(raw.pose.preset, V.POSE_PRESETS); if (pr) p.preset = pr;
    const lh = pick(raw.pose.left_hand, V.HAND_PRESETS), rh = pick(raw.pose.right_hand, V.HAND_PRESETS); if (lh) p.left_hand = lh; if (rh) p.right_hand = rh;
    if (Array.isArray(raw.pose.adjust)) { const adj = raw.pose.adjust.slice(0, 20).map((x) => { const b = pick(x?.bone, JOINTS); const v = [x?.x, x?.y, x?.z].map(Number); return b && v.every(Number.isFinite) ? { bone: b, x: clamp(v[0], -180, 180), y: clamp(v[1], -180, 180), z: clamp(v[2], -180, 180) } : null; }).filter(Boolean); if (adj.length) p.adjust = adj; }
    if (Object.keys(p).length) o.pose = p;
  }
  const ex = pick(raw.expression, V.EXPRESSIONS); if (ex) o.expression = ex;
  if (Number.isFinite(Number(raw.blush)) && raw.blush !== null && raw.blush !== undefined) o.blush = clamp(Number(raw.blush), 0, 1);
  const cam = pick(raw.camera, V.CAMERA_FOCUS); if (cam) o.camera = cam; const bg = pick(raw.background, V.BACKGROUNDS); if (bg) o.background = bg;
  return o;
}
export const opsEmpty = (o) => !Object.keys(o).filter((k) => k !== 'reply').length;
