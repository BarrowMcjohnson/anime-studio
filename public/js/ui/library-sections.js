/* Library sections beyond characters: outfits, hairstyles, poses, saved projects. All searchable. */
import { h, toast } from './dom.js';
import { addLibrarySection } from './library-panel.js';
import { studio, clone } from '../studio.js';
import { outfit } from '../appearance.js';
import { OUTFIT_PRESETS, HAIR_PRESETS, label } from '../engine/presets.js';
import { POSE_PRESETS } from '../shared/vocab.js';
import { projects } from '../engine/storage.js';

const match = (q, ...parts) => !q || parts.flat().join(' ').toLowerCase().includes(q);
const tile = (title, sub, swatch, onClick) => h('button', { class: 'card', type: 'button', onClick },
  h('div', { class: 'th', style: { background: swatch || 'var(--panel2)' } }),
  h('div', { class: 'meta' }, h('div', { class: 'nm' }, title), h('div', { class: 'sub' }, sub)));
const needSupport = () => { if (studio.char?.mann) { toast('Outfits and hair presets are for anime models — pick a character first.', true, 3600); return false; } if (!outfit.manager.supported) { toast('This model has its clothes baked in, so 3D outfits are not available for it.', true, 4200); return false; } return true; };

export function registerLibrarySections() {
  addLibrarySection('outfits', 'Outfits', (q) => {
    const grid = h('div', { class: 'grid' });
    for (const p of OUTFIT_PRESETS.filter((p) => match(q, p.name, p.tags))) {
      const main = p.outfit.dress?.color || p.outfit.top?.color || p.outfit.outer?.color || '#888';
      const second = p.outfit.bottom?.color || p.outfit.shoes?.color || main;
      grid.append(tile(p.name, p.tags.slice(0, 3).join(' · '), `linear-gradient(135deg, ${main} 50%, ${second} 50%)`, async () => {
        if (!needSupport()) return;
        const o = studio.S.outfit; for (const k of ['top', 'outer', 'bottom', 'dress', 'legwear', 'shoes']) o[k] = p.outfit[k] ? clone(p.outfit[k]) : null;
        o.acc = (p.acc || []).map(clone); await studio.hooks.reapply?.(); studio.commit('outfit'); toast(p.name + ' applied');
      }));
    }
    if (!grid.children.length) grid.append(h('p', { class: 'small' }, 'No outfit matches. Try “school”, “dress”, “jacket”, “winter”…'));
    return grid;
  });
  addLibrarySection('hair', 'Hair', (q) => {
    const grid = h('div', { class: 'grid' });
    for (const p of HAIR_PRESETS.filter((p) => match(q, p.name, p.tags))) {
      grid.append(tile(p.name, label(p.hair.style), `linear-gradient(180deg, ${p.hair.color} 55%, ${p.hair.tip || p.hair.color} 100%)`, async () => {
        if (!needSupport()) return;
        Object.assign(studio.S.hair, { style: 'original', color: null, tip: null, length: null, bangs: null }, clone(p.hair));
        await studio.hooks.reapply?.(); studio.commit('hair'); toast(p.name + ' applied');
      }));
    }
    if (!grid.children.length) grid.append(h('p', { class: 'small' }, 'No hairstyle matches. Try “pink”, “long”, “twin”…'));
    return grid;
  });
  addLibrarySection('poses', 'Poses', (q) => {
    const grid = h('div', { class: 'grid' });
    for (const n of POSE_PRESETS.filter((n) => match(q, n))) grid.append(tile(n, 'pose preset', null, () => { studio.applyPreset(n); toast(n); }));
    return grid;
  });
  addLibrarySection('projects', 'Saved', (q) => {
    const wrap = h('div', { class: 'list' }); const fill = async () => {
      const list = (await projects.list()).filter((p) => match(q, p.name));
      wrap.innerHTML = '';
      if (!list.length) wrap.append(h('p', { class: 'small' }, 'No saved projects yet. Project menu (☰) → Save in browser.'));
      for (const p of list) wrap.append(h('button', { class: 'card', type: 'button', onClick: async () => { await studio.applyState(p.data.state); document.querySelector('#projName').value = studio.S.name; studio.commit('open'); toast('Opened ' + p.name); } },
        h('div', { class: 'th', style: { backgroundImage: `url(${p.thumb})`, backgroundSize: 'cover' } }), h('div', { class: 'meta' }, h('div', { class: 'nm' }, p.name), h('div', { class: 'sub' }, new Date(p.updated).toLocaleDateString()))));
    };
    fill(); return wrap;
  });
}
