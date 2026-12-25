/* Style tab: hair, clothing (real generated 3D garments), accessories, skin & eye colour. */
import { h, lab, sec, chip, chipGroup, colorInput, swatches, toast, debounce } from './dom.js';
import { studio } from '../studio.js';
import { outfit } from '../appearance.js';
import { HAIR_STYLES, BANGS, TOPS, OUTERS, BOTTOMS, DRESSES, LEGWEAR, SHOES, ACCESSORIES, FITS, PATTERNS, SKIN_TONES, HAIR_LENGTH } from '../shared/vocab.js';
import { HAIR_COLORS, EYE_COLORS, CLOTH_COLORS, label } from '../engine/presets.js';
import { DEFAULT_COLORS } from '../engine/clothes.js';
import { ACC_DEFAULTS } from '../engine/accessories.js';
import { MANN_CATS, MANN_ACC } from '../engine/mannequin.js';

const SLOTS = [
  ['top', 'Top', TOPS], ['outer', 'Jacket / outer', OUTERS], ['bottom', 'Bottom', BOTTOMS],
  ['dress', 'Dress (replaces top + bottom)', DRESSES], ['legwear', 'Legwear', LEGWEAR], ['shoes', 'Shoes', SHOES],
];

export function buildStylePane() {
  const pane = h('div');
  const S = () => studio.S;
  const reapply = debounce(async () => { await studio.hooks.reapply?.(); }, 90);
  const commit = (l) => studio.commit(l);
  const refresh = async (label, now = true) => { if (now) await studio.hooks.reapply?.(); else reapply(); if (label) commit(label); };

  const body = h('div');
  const note = h('p', { class: 'note', hidden: true });
  pane.append(note, body);

  function build() {
    body.innerHTML = '';
    const c = studio.char;
    if (!c) return;
    note.hidden = true;
    if (c.mann) return buildMannequin(c);
    if (!outfit.manager.supported) {
      note.hidden = false;
      note.textContent = 'This model has its clothes and body baked into one mesh, so 3D clothing and hair cannot be swapped on it. You can still pose it, change expressions, animate and export it. Choose a VRoid-style character (Aya, Nyx, Mio, Ren) for full outfit editing.';
      return;
    }
    const st = S();
    /* ---------- hair ---------- */
    const hairSec = sec(lab('Hair'));
    const styleChips = chipGroup(HAIR_STYLES.map((v) => [v, label(v)]), st.hair.style || 'original', (v) => { st.hair.style = v; refresh('hair'); }, { scroll: true });
    const bangs = chipGroup(BANGS.map((v) => [v, label(v)]), st.hair.bangs || 'straight', (v) => { st.hair.bangs = v; refresh('bangs'); }, { scroll: true });
    const len = chipGroup(HAIR_LENGTH.map((v) => [v, label(v)]), st.hair.length || 'medium', (v) => { st.hair.length = v; refresh('hair length'); });
    const hsw = swatches(HAIR_COLORS, st.hair.color, (v) => { st.hair.color = v; hc.value = v; refresh('hair colour'); });
    const hc = colorInput(st.hair.color || '#3a2a22', (v) => { st.hair.color = v; hsw.set(v); refresh(null, false); });
    hc.addEventListener('change', () => commit('hair colour'));
    const tipOn = chip('Ombré tips', { on: !!st.hair.tip, onClick: (e) => { const on = !st.hair.tip; st.hair.tip = on ? (st.hair.tip || '#8a5cf0') : null; e.currentTarget.classList.toggle('on', on); tc.hidden = !on; refresh('hair tips'); } });
    const tc = colorInput(st.hair.tip || '#8a5cf0', (v) => { st.hair.tip = v; refresh(null, false); }); tc.hidden = !st.hair.tip; tc.addEventListener('change', () => commit('hair tips'));
    hairSec.append(styleChips.el, lab('Bangs'), bangs.el, lab('Length'), len.el, lab('Colour'), h('div', { class: 'row' }, hsw.el, hc), h('div', { class: 'row' }, tipOn, tc));
    body.append(hairSec);

    /* ---------- clothing ---------- */
    for (const [slot, title, types] of SLOTS) {
      const cur = () => st.outfit[slot];
      const items = [['__original', 'Original'], ['none', 'None'], ...types.map((t) => [t, label(t)])];
      const val = () => (!cur() ? '__original' : cur().type);
      const grp = chipGroup(items, val(), (v) => {
        if (v === '__original') st.outfit[slot] = null;
        else { const [m, a] = DEFAULT_COLORS[slot] || ['#cccccc', '#ffffff']; st.outfit[slot] = { ...(cur() || {}), type: v, color: cur()?.color || m, accent: cur()?.accent || a }; }
        syncColors(); refresh(slot);
      }, { scroll: true });
      const mainC = colorInput((cur()?.color) || DEFAULT_COLORS[slot]?.[0] || '#cccccc', (v) => { if (!cur() || cur().type === 'none') return; cur().color = v; refresh(null, false); });
      const accC = colorInput((cur()?.accent) || DEFAULT_COLORS[slot]?.[1] || '#ffffff', (v) => { if (!cur() || cur().type === 'none') return; cur().accent = v; refresh(null, false); });
      mainC.addEventListener('change', () => commit(slot + ' colour')); accC.addEventListener('change', () => commit(slot + ' accent'));
      const sw = swatches(CLOTH_COLORS, cur()?.color, (v) => { if (!cur() || cur().type === 'none') return; cur().color = v; mainC.value = v; refresh(slot + ' colour'); });
      const fit = chipGroup(FITS.map((f) => [f, label(f)]), cur()?.fit || 'regular', (v) => { if (cur() && cur().type !== 'none') { cur().fit = v; refresh(slot + ' fit'); } });
      const pat = ['top', 'bottom', 'dress'].includes(slot) ? chipGroup(PATTERNS.map((f) => [f, label(f)]), cur()?.pattern || 'plain', (v) => { if (cur() && cur().type !== 'none') { cur().pattern = v; refresh(slot + ' pattern'); } }) : null;
      const syncColors = () => { if (cur()) { mainC.value = cur().color || mainC.value; accC.value = cur().accent || accC.value; sw.set(cur().color); } };
      const s = sec(lab(title), grp.el, h('div', { class: 'row' }, sw.el, h('span', { class: 'small' }, 'Main'), mainC, h('span', { class: 'small' }, 'Accent'), accC), fit.el);
      if (pat) s.append(pat.el);
      body.append(s);
    }

    /* ---------- accessories ---------- */
    const accSec = sec(lab('Accessories'));
    const wrap = h('div', { class: 'chips' });
    const accOn = (t) => (st.outfit.acc || []).find((a) => a.type === t);
    const listEl = h('div', { class: 'list' });
    const renderAccList = () => {
      listEl.innerHTML = '';
      for (const a of st.outfit.acc || []) {
        const [m, ac] = ACC_DEFAULTS[a.type] || ['#cccccc', '#ffffff'];
        const c1 = colorInput(a.color || m, (v) => { a.color = v; refresh(null, false); }); c1.addEventListener('change', () => commit('accessory colour'));
        const c2 = colorInput(a.accent || ac, (v) => { a.accent = v; refresh(null, false); }); c2.addEventListener('change', () => commit('accessory colour'));
        listEl.append(h('div', { class: 'row' }, h('span', { class: 'grow small' }, label(a.type)), c1, c2));
      }
    };
    for (const t of ACCESSORIES) {
      const b = chip(label(t), { on: !!accOn(t), onClick: () => {
        const arr = (st.outfit.acc ||= []); const i = arr.findIndex((a) => a.type === t);
        if (i >= 0) arr.splice(i, 1); else arr.push({ type: t });
        b.classList.toggle('on', i < 0); renderAccList(); refresh('accessory');
      } });
      wrap.append(b);
    }
    accSec.append(wrap, listEl); renderAccList(); body.append(accSec);

    /* ---------- skin & eyes ---------- */
    const ap = st.appearance;
    const skinSw = swatches(Object.values(SKIN_TONES), ap.skin, (v) => { ap.skin = v; refresh('skin'); });
    const eyeSw = swatches(EYE_COLORS, ap.eyes, (v) => { ap.eyes = v; refresh('eyes'); });
    const reset = (k) => chip('Original', { onClick: () => { ap[k] = null; skinSw.set(null); eyeSw.set(null); refresh(k); } });
    body.append(sec(lab('Skin tone'), skinSw.el, reset('skin')), sec(lab('Eye colour'), eyeSw.el, reset('eyes')));
  }

  function buildMannequin(c) {
    const m = c.mann, st = S();
    const apply = () => { st.mann.outfit = JSON.parse(JSON.stringify(m.outfit)); st.mann.colors = { ...m.colors }; m.rebuildOutfit(); commit('mannequin outfit'); };
    for (const cat of MANN_CATS) {
      const g = chipGroup(cat.opts, m.outfit[cat.key], (v) => { m.outfit[cat.key] = v; apply(); }, { scroll: true });
      const col = colorInput(m.colors[cat.key] || '#cccccc', (v) => { m.colors[cat.key] = v; m.rebuildOutfit(); }); col.addEventListener('change', () => commit('mannequin colour'));
      body.append(sec(lab(cat.label), g.el, h('div', { class: 'row' }, h('span', { class: 'small grow' }, 'Colour'), col)));
    }
    const accW = h('div', { class: 'chips' });
    for (const [k, t] of MANN_ACC) { const b = chip(t, { on: m.outfit.acc[k], onClick: () => { m.outfit.acc[k] = !m.outfit.acc[k]; b.classList.toggle('on', m.outfit.acc[k]); apply(); } }); accW.append(b); }
    body.append(sec(lab('Accessories'), accW));
    const skin = colorInput(m.colors.skin, (v) => { m.colors.skin = v; m.rebuildAll(); }); skin.addEventListener('change', () => commit('mannequin skin'));
    body.append(sec(lab('Skin'), skin));
  }

  studio.on('character', build); studio.on('state', build); studio.on('look-rebuild', build);
  build();
  return pane;
}
