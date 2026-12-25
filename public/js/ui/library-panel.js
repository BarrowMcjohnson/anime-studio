/* Library tab: searchable characters (built-in + imported). Outfits/hair/poses sections are added by later stages via addSection(). */
import { h, lab, sec, chip, chipGroup, toast } from './dom.js';
import { studio, BUILTIN } from '../studio.js';

const sections = [];
export function addLibrarySection(id, label, build) { sections.push({ id, label, build }); }

export function buildLibraryPane() {
  const pane = h('div');
  const search = h('input', { type: 'search', placeholder: 'Search characters, outfits, hair, poses…', 'aria-label': 'Search library', autocomplete: 'off', enterkeyhint: 'search' });
  let kind = 'characters', q = '', gender = 'all';
  const kinds = chipGroup([['characters', 'Characters'], ...sections.map((s) => [s.id, s.label])], 'characters', (v) => { kind = v; render(); }, { scroll: true });
  const body = h('div', { class: 'list' });
  const render = () => {
    body.innerHTML = '';
    const s = sections.find((x) => x.id === kind);
    if (s) body.append(s.build(q.trim().toLowerCase())); else body.append(charGrid());
  };
  function charGrid() {
    const wrap = h('div', { class: 'list' });
    const g = chipGroup([['all', 'All'], ['female', 'Female'], ['male', 'Male'], ['neutral', 'Other']], gender, (v) => { gender = v; render(); });
    const grid = h('div', { class: 'grid' });
    const all = [...BUILTIN, ...studio.customList.map((c) => ({ ...c, custom: true }))];
    const list = all.filter((c) => (gender === 'all' || c.gender === gender || (gender === 'neutral' && !['female', 'male'].includes(c.gender))) &&
      (!q || [c.name, c.gender, ...(c.tags || []), c.credit || ''].join(' ').toLowerCase().includes(q)));
    for (const c of list) {
      const th = h('div', { class: 'th', style: c.thumb ? { backgroundImage: `url(${c.thumb})` } : {} }, c.thumb ? '' : c.kind === 'mannequin' ? '🧍' : '👤');
      const card = h('button', { class: 'card' + (studio.S.charId === c.id ? ' on' : ''), type: 'button', onClick: () => pick(c.id) },
        th, h('div', { class: 'meta' }, h('div', { class: 'nm' }, c.name), h('div', { class: 'sub' }, [c.gender, c.mb ? `${c.mb} MB` : null, c.custom ? 'imported' : null].filter(Boolean).join(' · '))));
      grid.append(card);
    }
    if (!list.length) grid.append(h('p', { class: 'small' }, 'No match. Try “girl”, “boy”, “purple hair” or import your own VRM/GLB.'));
    const imp = h('button', { class: 'btn solid', type: 'button', onClick: () => document.getElementById('fileModel').click() }, '＋ Import VRM / GLB model');
    wrap.append(g.el, grid, imp,
      h('p', { class: 'small' }, 'Built-in models are real VRM avatars bundled with the app. Credits & licenses are listed in the Project menu → About.'));
    return wrap;
  }
  async function pick(id) {
    if (id === studio.S.charId) return;
    try { await studio.loadCharacter(id); studio.commit('character'); toast('Loaded ' + (studio.charDef(id)?.name || id)); render(); }
    catch (e) { console.error(e); toast(e.message || 'Could not load model', true, 4200); }
  }
  search.addEventListener('input', () => { q = search.value; render(); });
  pane.append(search, kinds.el, body);
  studio.on('character', render);
  render();
  return Object.assign(pane, { render });
}
