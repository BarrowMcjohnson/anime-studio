/* Outfit manager: scans the character once, hides original clothing per slot, builds/updates generated garments,
   hair, accessories and recolours the original materials. All driven from studio.S (outfit / hair / appearance). */
import * as THREE from 'three';
import { scanCharacter } from './scan.js';
import { assemble, disposeGroup } from './kit.js';
import { CLOTHES, buildInnerTop, buildInnerBottom, DEFAULT_COLORS } from './clothes.js';
import { tintMaterial, materialsOf } from './tint.js';
import { buildHair } from './hair.js';
import { buildAccessory, buildBlush, ACC_DEFAULTS } from './accessories.js';

export const manager = {
  scan: null, groups: new Map(), keys: new Map(), char: null,
  get supported() { return !!this.scan?.hasSkin; },
};

export function resetFor(c) {
  for (const g of manager.groups.values()) disposeGroup(g);
  manager.groups.clear(); manager.keys.clear(); manager.char = c; manager.scan = null;
  if (c && (c.kind === 'vrm' || c.kind === 'rigged') && c.rig) {
    try { manager.scan = scanCharacter(c); } catch (e) { console.warn('body scan failed', e); }
  }
  return manager.scan;
}

const colorsOf = (slot, it) => {
  const [m, a] = DEFAULT_COLORS[slot] || ['#cccccc', '#ffffff'];
  return { main: it.color || m, accent: it.accent || a, dark: '#1b1a22' };
};

function setGroup(key, sig, builder) {
  if (manager.keys.get(key) === sig) return;
  manager.keys.set(key, sig);
  disposeGroup(manager.groups.get(key)); manager.groups.delete(key);
  const g = builder(); if (g) manager.groups.set(key, g);
}

function setKindVisible(kinds, vis) {
  for (const pr of manager.scan.prims) if (kinds.includes(pr.kind)) pr.mesh.visible = vis;
}

const FABRIC = { hoodie: 'knit', sweater: 'knit', turtleneck: 'knit', cardigan: 'knit', open_hoodie: 'knit', leggings: 'knit', thigh_highs: 'knit', knee_socks: 'knit', ankle_socks: 'knit', tights: 'knit',
  jeans: 'denim', denim_jacket: 'denim', cargo_pants: 'denim', leather_jacket: 'leather', bomber_jacket: 'satin', boots: 'leather', high_boots: 'leather', loafers: 'leather', blazer: 'cotton', coat: 'cotton' };
const fabricOf = (slot, it) => (it.pattern && it.pattern !== 'plain') ? null : (FABRIC[it.type] || (slot === 'shoes' ? 'leather' : 'cotton'));

/** Apply outfit state. Items: {type, color?, accent?, fit?, pattern?, length?}; null = leave original; type 'none' = remove. */
export function applyOutfit(S, extra = {}) {
  const scan = manager.scan; if (!scan) return;
  const o = S.outfit;
  const eff = { ...o };
  if (eff.outer && eff.outer.type !== 'none' && !eff.top && !eff.dress) eff.top = { type: 'tee', color: '#f1f1f4' };
  const dressOn = eff.dress && eff.dress.type !== 'none';
  const topOn = !dressOn && eff.top && eff.top.type !== 'none' && eff.top.type !== 'original';
  const botOn = !dressOn && eff.bottom && eff.bottom.type !== 'none' && eff.bottom.type !== 'original';
  const topNone = !dressOn && eff.top?.type === 'none', botNone = !dressOn && eff.bottom?.type === 'none';

  // original clothing visibility
  setKindVisible(['top'], !(topOn || topNone || dressOn));
  setKindVisible(['bottom'], !(botOn || botNone || dressOn));
  const shoeNew = eff.shoes && eff.shoes.type !== 'original';
  setKindVisible(['shoes'], !shoeNew);
  setKindVisible(['accessory'], !(o.hideOriginalAccessories));

  const build = (slot, it, extraSig = '') => setGroup(slot, JSON.stringify(it) + extraSig, () => {
    if (!it || it.type === 'none' || it.type === 'original') return null;
    const fn = CLOTHES[slot]; if (!fn) return null;
    const parts = fn(scan, it.type, { fit: it.fit || 'regular', length: it.length });
    if (!parts.length) return null;
    return assemble(scan, parts, colorsOf(slot, it), { pattern: it.pattern || (slot === 'bottom' && it.type === 'pleated_skirt' ? 'plaid' : 'plain'), renderOrder: slot === 'outer' ? 3 : 0, fabric: fabricOf(slot, it) });
  });
  build('top', topOn ? eff.top : null);
  build('outer', eff.outer);
  build('bottom', botOn ? eff.bottom : null);
  build('dress', dressOn ? eff.dress : null);
  build('legwear', eff.legwear);
  build('shoes', shoeNew ? eff.shoes : null);
  // innerwear when something was removed
  setGroup('inner-top', String(topNone), () => (topNone ? assemble(scan, buildInnerTop(scan), { main: '#f3f3f6', accent: '#ffffff' }, {}) : null));
  setGroup('inner-bottom', String(botNone), () => (botNone ? assemble(scan, buildInnerBottom(scan), { main: '#f3f3f6', accent: '#ffffff' }, {}) : null));

  // recolour ORIGINAL clothing when the slot is 'original' with a colour
  const recolor = (kind, it) => { for (const pr of scan.prims) if (pr.kind === kind) for (const m of materialsOf(pr.mesh)) tintMaterial(m, it && (it.type === 'original' || !it.type) && it.color ? it.color : null); };
  recolor('top', o.top); recolor('bottom', o.bottom); recolor('shoes', o.shoes);
  applyHair(S);
  applyAccessories(S);
}

/** Hair: 'original' keeps the model's own hair (optionally recoloured), anything else is generated geometry. */
export function applyHair(S) {
  const scan = manager.scan; if (!scan) return;
  const h = S.hair || {}; const style = h.style || 'original';
  const gen = style !== 'original' && style !== 'none';
  setOriginalHairVisible(style === 'original');
  if (style === 'original') applyOriginalHairColor(h.color || null);
  setGroup('hair', JSON.stringify([style, h.color, h.tip, h.length, h.bangs, h.volume]), () => {
    if (!gen) return null;
    const parts = buildHair(scan, style, { color: h.color || '#3a2a22', tip: h.tip || null, length: h.length, bangs: h.bangs || 'straight', volume: h.volume });
    if (!parts.length) return null;
    return assemble(scan, parts, { main: h.color || '#3a2a22', accent: '#d94f6a', dark: '#1b1a22' }, { renderOrder: 2, outlineWidth: 0.0012, strands: true });
  });
}

export function applyAccessories(S) {
  const scan = manager.scan; if (!scan) return;
  const list = (S.outfit?.acc || []).filter((a) => a && a.type);
  const want = new Set();
  for (const a of list) {
    const key = 'acc:' + a.type; want.add(key);
    setGroup(key, JSON.stringify(a), () => {
      const parts = buildAccessory(scan, a.type); if (!parts.length) return null;
      const [m, ac] = ACC_DEFAULTS[a.type] || ['#cccccc', '#ffffff'];
      return assemble(scan, parts, { main: a.color || m, accent: a.accent || ac, dark: '#1b1a22' }, { renderOrder: 4, outlineWidth: a.type === 'halo' ? 0 : 0.0012 });
    });
  }
  const bl = Math.round((S.face?.blush || 0) * 20) / 20;
  setGroup('blush', String(bl), () => {
    if (bl < 0.05) return null; const parts = buildBlush(scan); if (!parts.length) return null;
    return assemble(scan, parts.map((p) => { p.opts = { opacity: 0.12 + 0.55 * bl }; return p; }), { main: '#ff6f8f', accent: '#ff6f8f', dark: '#ff6f8f' }, { renderOrder: 3, outlineWidth: 0 });
  });
  for (const key of [...manager.groups.keys()]) if (key.startsWith('acc:') && !want.has(key)) { disposeGroup(manager.groups.get(key)); manager.groups.delete(key); manager.keys.delete(key); }
}

/** Appearance: skin / eye / original-hair colour. */
export function applyAppearance(S) {
  const scan = manager.scan; if (!scan) return;
  const a = S.appearance;
  for (const pr of scan.prims) {
    if (pr.kind === 'skin') for (const m of materialsOf(pr.mesh)) tintMaterial(m, a.skin, { shade: 0.82 });
    if (pr.kind === 'iris') for (const m of materialsOf(pr.mesh)) tintMaterial(m, a.eyes, { shade: 1 });
  }
}
export function applyOriginalHairColor(color) {
  const scan = manager.scan; if (!scan) return;
  for (const pr of scan.prims) if (pr.kind === 'hair') for (const m of materialsOf(pr.mesh)) tintMaterial(m, color, { shade: 0.62 });
}
export function setOriginalHairVisible(vis) { if (manager.scan) for (const pr of manager.scan.prims) if (pr.kind === 'hair') pr.mesh.visible = vis; }
