/* Body tab: proportions via skeleton scaling, presets. Works for every humanoid model (VRM or mapped GLB). */
import { h, lab, sec, slider, chipGroup, chip, toast } from './dom.js';
import { studio } from '../studio.js';
import { BODY_KEYS } from '../shared/vocab.js';
import { BODY_PRESETS, bodyValues } from '../engine/body.js';
import { label } from '../engine/presets.js';

const GROUPS = [
  ['Overall', ['height', 'headSize']],
  ['Upper body', ['shoulders', 'neck', 'torsoLength', 'bust', 'waist', 'arms', 'armLength', 'hands']],
  ['Lower body', ['hips', 'thighs', 'legLength', 'feet']],
];

export function buildBodyPane() {
  const pane = h('div'); const sliders = {};
  const note = h('p', { class: 'small' }, 'Proportions change the skeleton, so the clothes and hair you generated follow automatically.');
  const apply = async () => { await studio.hooks.reapply?.(); };
  const presets = chipGroup(Object.keys(BODY_PRESETS).map((k) => [k, label(k)]), 'Default', async (k) => {
    studio.S.body = { ...BODY_PRESETS[k] }; sync(); await apply(); studio.commit('body preset');
  }, { scroll: true });
  pane.append(note, sec(lab('Presets'), presets.el));
  for (const [title, keys] of GROUPS) {
    const s = sec(lab(title));
    for (const k of keys) {
      const [lo, hi, d] = BODY_KEYS[k];
      sliders[k] = slider({ label: label(k.replace(/([A-Z])/g, ' $1').trim().toLowerCase()), min: lo, max: hi, step: 0.01, value: d, fmt: (v) => Math.round(v * 100) + '%',
        onInput: (v) => { studio.S.body[k] = v; apply(); presets.set('__custom'); }, onChange: () => studio.commit('body ' + k) });
      s.append(sliders[k].el);
    }
    pane.append(s);
  }
  pane.append(sec(h('button', { class: 'btn', type: 'button', onClick: async () => { studio.S.body = {}; sync(); await apply(); studio.commit('body reset'); } }, 'Reset body')));
  const sync = () => { const v = bodyValues(studio.S.body); for (const [k, s] of Object.entries(sliders)) s.set(v[k]); };
  studio.on('state', sync); studio.on('character', sync); sync();
  return pane;
}
