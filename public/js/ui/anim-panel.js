/* Animate tab + timeline bar: keyframes (pose + expression), smooth interpolation, playback, auto-key, ready-made motions. */
import { h, $, lab, sec, chip, chipGroup, slider, toggle, toast, clamp } from './dom.js';
import { studio, clone } from '../studio.js';
import { Animator, EASES } from '../engine/anim.js';
import { mirrorSnapshot } from '../engine/rig.js';
import { onTab, currentTab } from './sheet.js';

const uid = () => Math.random().toString(36).slice(2, 8);
const fmt = (t) => t.toFixed(2).padStart(5, '0') + 's';

export function buildAnimPane() {
  const animator = studio.animator = new Animator(studio);
  studio.hooks.frame = (dt) => animator.update(dt);
  const A = () => studio.S.anim;
  let sel = null, autoKey = false;

  /* ---------- timeline bar ---------- */
  const tl = $('#timeline'); tl.innerHTML = '';
  const playBtn = h('button', { class: 'chip', type: 'button', 'aria-label': 'Play / pause' }, '▶');
  const prev = h('button', { class: 'chip tiny', type: 'button', 'aria-label': 'Previous key' }, '⏮');
  const next = h('button', { class: 'chip tiny', type: 'button', 'aria-label': 'Next key' }, '⏭');
  const time = h('span', { class: 'tl-time' }, '0.00s / 4.00s');
  const track = h('div', { class: 'tl-track', role: 'slider', 'aria-label': 'Timeline' });
  const ticks = h('div', { class: 'tl-ticks' }); const head = h('div', { class: 'tl-head' });
  track.append(ticks, head);
  tl.append(h('div', { class: 'tl-bar' }, prev, playBtn, next, h('span', { class: 'grow' }), time), track);

  const px = (t) => (2 + (t / A().duration) * 96) + '%';
  const draw = () => {
    ticks.innerHTML = ''; track.querySelectorAll('.tl-key').forEach((e) => e.remove());
    const D = A().duration; const step = D <= 6 ? 1 : D <= 15 ? 2 : 5;
    for (let s = 0; s <= D; s += step) ticks.append(h('i', { style: { left: px(s) } }));
    for (const k of A().keys) {
      const el = h('div', { class: 'tl-key' + (k.id === sel ? ' sel' : ''), style: { left: px(k.t) }, 'data-id': k.id });
      track.append(el);
    }
    placeHead();
  };
  const placeHead = () => { head.style.left = px(animator.time); time.textContent = `${animator.time.toFixed(2)}s / ${A().duration.toFixed(2)}s`; };
  animator.onTick = placeHead;

  const tFromX = (x) => { const r = track.getBoundingClientRect(); return clamp(((x - r.left) / r.width - 0.02) / 0.96, 0, 1) * A().duration; };
  let drag = null;
  track.addEventListener('pointerdown', (e) => {
    track.setPointerCapture(e.pointerId); animator.pause();
    const key = e.target.closest?.('.tl-key');
    if (key) { sel = key.dataset.id; const k = A().keys.find((q) => q.id === sel); drag = { type: 'key', k, moved: false }; animator.seek(k.t); syncSel(); }
    else { drag = { type: 'head' }; animator.seek(tFromX(e.clientX)); }
    draw();
  });
  track.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const t = tFromX(e.clientX);
    if (drag.type === 'head') animator.seek(t);
    else { drag.moved = true; drag.k.t = Math.round(t * 20) / 20; animator.seek(drag.k.t); draw(); }
  });
  const up = () => { if (drag?.type === 'key' && drag.moved) studio.commit('move key'); drag = null; };
  track.addEventListener('pointerup', up); track.addEventListener('pointercancel', up);
  playBtn.onclick = () => { if (animator.playing) animator.pause(); else if (!animator.play()) toast('Add at least one keyframe first.'); };
  studio.on('anim-state', () => { playBtn.textContent = animator.playing ? '⏸' : '▶'; });
  const jump = (dir) => { const ks = animator.sorted(); const t = animator.time; const k = dir > 0 ? ks.find((q) => q.t > t + 0.01) : [...ks].reverse().find((q) => q.t < t - 0.01); if (k) { animator.pause(); animator.seek(k.t); sel = k.id; draw(); syncSel(); } };
  prev.onclick = () => jump(-1); next.onclick = () => jump(1);

  /* ---------- keyframe ops ---------- */
  const capture = () => { studio.syncPose(); return { pose: clone(studio.S.pose), face: { w: { ...studio.S.face.w } } }; };
  const addKey = (t = animator.time, data = null) => {
    const near = A().keys.find((k) => Math.abs(k.t - t) < 0.04);
    const d = data || capture();
    if (near) { Object.assign(near, d); sel = near.id; } else { const k = { id: uid(), t: Math.round(t * 100) / 100, ease: 'smooth', ...d }; A().keys.push(k); sel = k.id; }
    draw(); syncSel(); studio.commit('keyframe');
  };
  const delKey = () => { if (!sel) return; A().keys = A().keys.filter((k) => k.id !== sel); sel = null; draw(); syncSel(); studio.commit('delete key'); };
  const dupKey = () => { const k = A().keys.find((q) => q.id === sel); if (!k) return; const t = Math.min(A().duration, k.t + 0.5); const n = { ...clone(k), id: uid(), t }; A().keys.push(n); sel = n.id; animator.seek(t); draw(); syncSel(); studio.commit('duplicate key'); };

  /* ---------- ready-made motions ---------- */
  const presetSnap = (name, mirror = false) => { studio.applyPreset(name, { instant: true }); const s = clone(studio.rig.snapshot()); return mirror ? mirrorSnapshot(s) : s; };
  const MOTIONS = {
    'Wave': { d: 3, seq: [['Standing'], ['Wave'], ['Wave'], ['Standing']], times: [0, 0.8, 2.0, 3] },
    'Cheer': { d: 3, seq: [['Standing'], ['Cheer'], ['Victory'], ['Standing']], times: [0, 0.7, 1.7, 3] },
    'Bow': { d: 2.5, seq: [['Standing'], ['Bow'], ['Bow'], ['Standing']], times: [0, 0.8, 1.4, 2.5] },
    'Sit down': { d: 2, seq: [['Standing'], ['Sit']], times: [0, 1.6] },
    'Walk': { d: 1.2, loop: true, seq: [['Walk'], ['Walk', true], ['Walk']], times: [0, 0.6, 1.2] },
    'Run': { d: 0.8, loop: true, seq: [['Run'], ['Run', true], ['Run']], times: [0, 0.4, 0.8] },
    'Think': { d: 3, seq: [['Standing'], ['Thinking'], ['Thinking'], ['Standing']], times: [0, 0.9, 2.1, 3] },
  };
  const makeMotion = (name) => {
    const m = MOTIONS[name]; if (!studio.rig) return;
    animator.pause(); const keep = clone(studio.rig.snapshot()); const faceKeep = { ...studio.S.face.w };
    const keys = m.seq.map(([p, mir], i) => ({ id: uid(), t: m.times[i], ease: 'smooth', pose: presetSnap(p, mir), face: { w: {} } }));
    studio.rig.loadSnapshot(keep, true); studio.char.vrm?.update?.(0);
    studio.S.anim = { duration: m.d, loop: m.loop ?? true, keys }; sel = null; dur.set(m.d); loopT.set(studio.S.anim.loop);
    animator.time = 0; animator.seek(0); draw(); syncSel(); studio.commit('motion'); animator.play(); toast(name + ' created — tap ▶ to replay');
  };

  /* ---------- pane ---------- */
  const pane = h('div');
  const info = h('p', { class: 'small' }, 'Pose the character (Pose / Face tabs), move the playhead, then tap Add keyframe. Keyframes blend smoothly. Drag diamonds to retime them.');
  const selInfo = h('p', { class: 'small', style: { minHeight: '1.2em' } });
  const easeG = chipGroup(EASES.map((e) => [e, e[0].toUpperCase() + e.slice(1)]), 'smooth', (v) => { const k = A().keys.find((q) => q.id === sel); if (k) { k.ease = v; studio.commit('ease'); } });
  const mk = (txt, fn, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', onClick: fn }, txt);
  const dur = slider({ label: 'Length', min: 1, max: 30, step: 0.5, value: 4, fmt: (v) => v.toFixed(1) + ' s', onInput: (v) => { const old = A().duration; A().duration = v; for (const k of A().keys) k.t = Math.min(k.t, v); animator.time = Math.min(animator.time, v); draw(); }, onChange: () => studio.commit('duration') });
  const loopT = toggle('Loop', true, (v) => { A().loop = v; studio.commit('loop'); });
  const autoT = toggle('Auto-key: pose changes update the key at the playhead', false, (v) => { autoKey = v; });
  const motions = h('div', { class: 'chips scroll' }); for (const n of Object.keys(MOTIONS)) motions.append(chip(n, { onClick: () => makeMotion(n) }));
  pane.append(info,
    sec(h('div', { class: 'btns' }, mk('＋ Add keyframe', () => addKey(), 'solid'), mk('Update', () => { const k = A().keys.find((q) => q.id === sel); if (!k) return toast('Select a keyframe first.'); Object.assign(k, capture()); studio.commit('update key'); toast('Keyframe updated'); }), mk('Duplicate', dupKey), mk('Delete', delKey)), selInfo, lab('Easing into next key'), easeG.el),
    sec(dur.el, loopT.el, autoT.el),
    sec(lab('Ready-made motions'), motions, h('p', { class: 'small' }, 'Creates keyframes from the pose library for the current character. Edit them afterwards.')),
    sec(h('div', { class: 'btns' }, mk('Clear all keys', () => { A().keys = []; sel = null; draw(); syncSel(); studio.commit('clear'); }), mk('Export animation (.glb)', async () => { const m = await import('./project.js'); m.exportGLB({ animation: true }); }))));
  function syncSel() {
    const k = A().keys.find((q) => q.id === sel);
    selInfo.textContent = k ? `Selected key at ${fmt(k.t)}` : `${A().keys.length} keyframe${A().keys.length === 1 ? '' : 's'}`;
    if (k) easeG.set(k.ease || 'smooth');
  }
  const sync = () => { dur.set(A().duration); loopT.set(A().loop); sel = null; animator.time = Math.min(animator.time, A().duration); draw(); syncSel(); };
  studio.on('state', sync); studio.on('character', sync);
  // auto-key: any committed change while this tab is open updates/creates a key at the playhead
  studio.on('change', (l) => { if (autoKey && currentTab() === 'animate' && !animator.playing && !['keyframe', 'update key', 'move key', 'motion', 'ease', 'duration', 'loop', 'delete key', 'duplicate key', 'clear', 'state', 'character', 'init'].includes(l)) addKey(); });
  const show = () => { tl.hidden = false; draw(); syncSel(); };
  onTab((id) => { if (id !== 'animate') { tl.hidden = true; if (animator.playing) { /* keep playing in background */ } } });
  sync();
  return Object.assign(pane, { show });
}
