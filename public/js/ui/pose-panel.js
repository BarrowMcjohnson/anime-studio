/* Pose tab: presets, joint selection + XYZ sliders, hands / finger curl, tools. */
import { h, lab, sec, slider, chip, chipGroup, toggle } from './dom.js';
import { studio } from '../studio.js';
import { BONE_GROUPS, niceBone, FINGER_NAMES, mirrorName } from '../engine/rig.js';
import { POSE_NAMES, HAND_SHAPES, handShape, fingerCurlEulers, randomPose } from '../engine/poses.js';
import * as core from '../engine/core.js';

export function buildPosePane() {
  const pane = h('div');
  /* --- presets --- */
  const presets = h('div', { class: 'chips' });
  for (const n of POSE_NAMES) presets.append(chip(n, { onClick: () => studio.applyPreset(n) }));
  const tools = h('div', { class: 'chips' },
    chip('Mirror', { onClick: () => studio.mirrorPose() }),
    chip('Random', { onClick: () => studio.applyPoseSnapshot(randomPose()) }),
    chip('Reset', { onClick: () => studio.resetPose() }));

  /* --- joint editor --- */
  const jointTitle = h('div', { class: 'lab' }, 'Joint');
  const groupBtns = h('div', { class: 'chips scroll' });
  const boneBtns = h('div', { class: 'chips' });
  const sl = ['X', 'Y', 'Z'].map((a, i) => slider({ label: 'Rotate ' + a, min: -180, max: 180, step: 1, value: 0, fmt: (v) => Math.round(v) + '°',
    onInput: () => apply(), onChange: () => studio.commit('joint') }));
  const apply = () => { const n = studio.selected; if (n) studio.setBone(n, sl.map((s) => Number(s.input.value))); };
  const jointBox = sec(jointTitle, boneBtns, ...sl.map((s) => s.el),
    h('div', { class: 'chips' },
      chip('Reset joint', { onClick: () => { if (studio.selected) { studio.setBone(studio.selected, [0, 0, 0], { commit: true }); refreshSliders(); } } }),
      chip('Copy to other side', { onClick: () => { const n = studio.selected; if (!n) return; const [x, y, z] = studio.rig.getEuler(n); const m = mirrorName(n); if (m !== n) { studio.setBone(m, [x, -y, -z], { commit: true }); } } })));
  let group = BONE_GROUPS[0];
  const showGroup = (g) => {
    group = g; boneBtns.innerHTML = '';
    for (const n of g.bones) if (studio.rig?.has(n)) boneBtns.append(chip(niceBone(n).replace(/^(Left|Right) /, ''), { on: studio.selected === n, onClick: () => studio.select(n) }));
    [...groupBtns.children].forEach((b, i) => b.classList.toggle('on', BONE_GROUPS[i] === g));
  };
  for (const g of BONE_GROUPS) groupBtns.append(chip(g.label, { onClick: () => { showGroup(g); if (g.id === 'lhand' || g.id === 'rhand') studio.setShowJoints(true, true); } }));
  function refreshSliders() {
    const n = studio.selected, has = n && studio.rig?.has(n);
    jointTitle.textContent = has ? 'Joint — ' + niceBone(n) : 'Joint — tap a joint on the model or pick below';
    const e = has ? studio.rig.getEuler(n) : [0, 0, 0];
    sl.forEach((s, i) => { s.set(e[i]); s.input.disabled = !has; });
  }
  studio.on('select', (n) => {
    if (n) { const g = BONE_GROUPS.find((x) => x.bones.includes(n)); if (g && g !== group) showGroup(g); else showGroup(group); }
    refreshSliders();
  });
  studio.on('pose', (n) => { if (!n || n === studio.selected) refreshSliders(); refreshFingers(); });
  studio.on('character', () => { showGroup(group); refreshSliders(); refreshFingers(); });

  /* --- hands --- */
  const handNames = Object.keys(HAND_SHAPES);
  const handUI = {};
  const fingerSliders = { left: {}, right: {} };
  function handBox(side) {
    const box = sec(h('div', { class: 'lab' }, side === 'left' ? 'Left hand' : 'Right hand'));
    const ch = h('div', { class: 'chips scroll' });
    for (const n of handNames) ch.append(chip(n.replace('_', ' '), { onClick: () => { studio.rig.setPose(handShape(n, side), { onlyGiven: true, instant: false }); studio.syncPose(); studio.emit('pose'); studio.commit('hand'); } }));
    box.append(ch);
    for (const f of FINGER_NAMES) {
      const s = slider({ label: f, min: 0, max: 1, step: 0.01, value: 0, fmt: (v) => Math.round(v * 100) + '%',
        onInput: (v) => { const e = fingerCurlEulers(side, f, v); for (const [b, eu] of Object.entries(e)) studio.rig.setBoneEuler(b, eu, true); studio.syncPose(); },
        onChange: () => studio.commit('finger') });
      fingerSliders[side][f] = s; box.append(s.el);
    }
    return box;
  }
  function refreshFingers() {
    const rig = studio.rig; if (!rig) return;
    for (const side of ['left', 'right']) for (const f of FINGER_NAMES) {
      const b = `${side}${f}${f === 'Thumb' ? 'Proximal' : 'Proximal'}`; if (!rig.has(b)) continue;
      const e = rig.getEuler(b); const sgn = side === 'left' ? 1 : -1;
      const v = f === 'Thumb' ? Math.max(0, Math.min(1, (-sgn * e[1]) / 35)) : Math.max(0, Math.min(1, (sgn * e[2]) / -88));
      fingerSliders[side][f]?.set(Math.abs(v));
    }
  }
  const hands = h('div', { class: 'row wrap', style: { flexDirection: 'column', alignItems: 'stretch', gap: '10px' } }, handBox('left'), handBox('right'));
  const noRig = h('p', { class: 'small', hidden: true }, 'This model has no humanoid skeleton, so it cannot be posed.');

  pane.append(
    noRig,
    sec(lab('Presets'), presets, tools),
    sec(lab('Edit skeleton'), groupBtns),
    jointBox,
    sec(lab('Hands & fingers'), h('p', { class: 'small' }, 'Pick a hand shape, then fine-tune each finger.')),
    hands);
  studio.on('character', (c) => { noRig.hidden = !!c.rig; });
  return pane;
}

/** Stage overlay toggles: show joints / drag-to-rotate / focus */
export function wireStageTools() {
  const tj = document.getElementById('tgJoints'), tr = document.getElementById('tgRotate'), tf = document.getElementById('tgFocus');
  const setP = (b, v) => { b.setAttribute('aria-pressed', String(v)); b.classList.toggle('on', v); };
  tj.onclick = () => { const v = tj.getAttribute('aria-pressed') !== 'true'; setP(tj, v); studio.setShowJoints(v); if (!v) { studio.select(null); setP(tr, false); core.input.rotateJoint = false; } };
  tr.onclick = () => {
    const v = tr.getAttribute('aria-pressed') !== 'true'; setP(tr, v); core.input.rotateJoint = v;
    if (v && tj.getAttribute('aria-pressed') !== 'true') { setP(tj, true); studio.setShowJoints(true); }
    if (v && !studio.selected) studio.select('head');
  };
  const order = ['full', 'upper', 'face', 'hands', 'feet']; let fi = 0;
  tf.onclick = () => { fi = (fi + 1) % order.length; tf.textContent = 'Focus: ' + order[fi]; core.focusView(order[fi], studio.char?.height || 1.6, studio.char?.root.position.y || 0); };
  studio.on('joints', () => setP(tj, studio.showJoints));
  core.input.onTap = (e) => { if (!studio.showJoints) return; const n = studio.pick(e.clientX, e.clientY); studio.select(n); };
  core.input.onJointDrag = (dx, dy) => studio.dragJoint(dx, dy);
  core.input.onInteractEnd = (e, moved) => { if (core.input.rotateJoint && moved > 3) studio.commit('drag'); };
}
