/* Face tab: expression presets, mouth/eye sliders, blink, gaze, blush. */
import { h, lab, sec, slider, chipGroup, toggle } from './dom.js';
import { studio } from '../studio.js';

const PRESETS = [['neutral', 'Neutral'], ['happy', 'Happy'], ['angry', 'Angry'], ['sad', 'Sad'], ['relaxed', 'Relaxed'], ['surprised', 'Surprised'], ['blink', 'Eyes closed']];
const MOUTH = [['aa', 'A'], ['ih', 'I'], ['ou', 'U'], ['ee', 'E'], ['oh', 'O']];
const EYES = [['blinkLeft', 'Wink left'], ['blinkRight', 'Wink right']];

export function buildFacePane() {
  const pane = h('div');
  const note = h('p', { class: 'small', hidden: true }, 'This model has no facial expressions (blendshapes).');
  const group = chipGroup(PRESETS, 'neutral', (v) => { studio.setExpressionPreset(v); sync(); });
  const sliders = {};
  const mk = (n, label) => (sliders[n] = slider({ label, min: 0, max: 1, step: 0.01, value: 0, fmt: (v) => Math.round(v * 100) + '%',
    onInput: (v) => { studio.setExpressionWeight(n, v); group.set('custom'); }, onChange: () => studio.commit('expression') }));
  const emo = ['happy', 'angry', 'sad', 'relaxed', 'surprised'].map((n) => mk(n, n[0].toUpperCase() + n.slice(1)));
  const mouth = MOUTH.map(([n, l]) => mk(n, 'Mouth ' + l));
  const eyes = EYES.map(([n, l]) => mk(n, l));
  const ab = toggle('Auto blink', true, (v) => { studio.S.face.autoBlink = v; studio.commit('blink'); });
  const look = toggle('Eyes follow camera', true, (v) => { studio.S.face.look = v ? 'camera' : 'forward'; studio.applyFace(); studio.commit('look'); });
  const blush = slider({ label: 'Blush', min: 0, max: 1, step: 0.01, value: 0, fmt: (v) => Math.round(v * 100) + '%',
    onInput: (v) => { studio.S.face.blush = v; studio.applyBlush?.(v); }, onChange: () => studio.commit('blush') });
  pane.append(note, sec(lab('Expression'), group.el), sec(lab('Fine-tune'), ...emo.map((s) => s.el)), sec(lab('Mouth shapes'), ...mouth.map((s) => s.el)),
    sec(lab('Eyes'), ...eyes.map((s) => s.el), ab.el, look.el), sec(lab('Cheeks'), blush.el));
  const sync = () => {
    const f = studio.S.face;
    for (const [n, s] of Object.entries(sliders)) s.set(f.w[n] || 0);
    group.set(PRESETS.some(([k]) => k === f.preset) ? f.preset : 'custom');
    ab.set(f.autoBlink); look.set(f.look === 'camera'); blush.set(f.blush || 0);
  };
  studio.on('face', (n) => { if (!n) sync(); });
  studio.on('state', sync); studio.on('character', (c) => { note.hidden = c.hasExpressions || !!c.mann; sync(); });
  return pane;
}
