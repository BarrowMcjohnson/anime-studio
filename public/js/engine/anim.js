/* Keyframe animation: pose + expression keys, smooth interpolation, playback, clip export. */
import * as THREE from 'three';
import { quatFromEuler } from './rig.js';

const ZERO = [0, 0, 0];
const easeFns = { smooth: (x) => x * x * (3 - 2 * x), linear: (x) => x, in: (x) => x * x, out: (x) => 1 - (1 - x) * (1 - x), hold: () => 0 };
export const EASES = Object.keys(easeFns);

const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();

/** blended pose map for the rig between two snapshots */
export function blendPose(rig, a, b, k) {
  const map = {};
  for (const n of rig.names) {
    const ea = a?.bones?.[n] || ZERO, eb = b?.bones?.[n] || ZERO;
    quatFromEuler(ea, qa); quatFromEuler(eb, qb);
    map[n] = qa.clone().slerp(qb, k);
  }
  const ha = a?.hips || ZERO, hb = b?.hips || ZERO;
  return { map, hips: [0, 1, 2].map((i) => ha[i] + (hb[i] - ha[i]) * k) };
}
export function blendWeights(wa = {}, wb = {}, k) {
  const out = {}; for (const n of new Set([...Object.keys(wa), ...Object.keys(wb)])) out[n] = (wa[n] || 0) + ((wb[n] || 0) - (wa[n] || 0)) * k; return out;
}

export class Animator {
  constructor(studio) { this.studio = studio; this.time = 0; this.playing = false; this.onTick = null; }
  get A() { return this.studio.S.anim; }
  sorted() { return [...this.A.keys].sort((x, y) => x.t - y.t); }
  /** apply the animation state at time t (seconds) */
  seek(t, { silent = false } = {}) {
    const A = this.A, st = this.studio, rig = st.rig; if (!rig) return;
    this.time = Math.max(0, Math.min(A.duration, t));
    const ks = this.sorted(); if (!ks.length) { if (!silent) this.onTick?.(this.time); return; }
    let i = ks.findIndex((k) => k.t > this.time);
    let a, b, k;
    if (i === -1) { a = b = ks.at(-1); k = 0; } else if (i === 0) { a = b = ks[0]; k = 0; } else { a = ks[i - 1]; b = ks[i]; const span = b.t - a.t || 1; k = easeFns[a.ease || 'smooth']((this.time - a.t) / span); }
    const { map, hips } = blendPose(rig, a.pose, b.pose, k);
    rig.setPose(map, { instant: true, hips });
    st.char.vrm?.update?.(0);
    if (st.char.expr || st.char.vrm?.expressionManager) { st.S.face.w = blendWeights(a.face?.w, b.face?.w, k); st.applyFace(); }
    if (!silent) this.onTick?.(this.time);
  }
  play() {
    if (!this.A.keys.length) return false;
    if (this.time >= this.A.duration - 1e-3) this.time = 0;
    this.playing = true; this.studio.playing = true; this.studio.emit('anim-state'); return true;
  }
  pause() { this.playing = false; this.studio.playing = false; this.studio.emit('anim-state'); }
  update(dt) {
    if (!this.playing) return;
    let t = this.time + dt; const D = this.A.duration;
    if (t >= D) { if (this.A.loop) t = t % D; else { this.seek(D); this.pause(); return; } }
    this.seek(t);
  }
}

/** Sample the animation into a THREE.AnimationClip targeting the raw bones (names must exist in `root`). */
export function buildClip(studio, root, fps = 30) {
  const A = studio.S.anim, rig = studio.rig, c = studio.char; if (!rig || A.keys.length < 2) return null;
  const an = new Animator(studio); const frames = Math.max(2, Math.round(A.duration * fps) + 1);
  const times = [], qs = {}, hips = [];
  const keepPose = rig.snapshot(), keepW = { ...studio.S.face.w };
  const names = rig.names.filter((n) => rig.raw[n] && rig.raw[n].name);
  names.forEach((n) => (qs[n] = []));
  const hipsNode = rig.raw.hips;
  for (let f = 0; f < frames; f++) {
    const t = Math.min(A.duration, f / fps); an.seek(t, { silent: true }); c.vrm?.update?.(0); c.root.updateMatrixWorld(true);
    times.push(t);
    for (const n of names) { const q = rig.raw[n].quaternion; qs[n].push(q.x, q.y, q.z, q.w); }
    hips.push(hipsNode.position.x, hipsNode.position.y, hipsNode.position.z);
  }
  rig.loadSnapshot(keepPose, true); studio.S.face.w = keepW; studio.applyFace();
  const tracks = names.map((n) => new THREE.QuaternionKeyframeTrack(rig.raw[n].name + '.quaternion', times, qs[n]));
  if (hipsNode.name) tracks.push(new THREE.VectorKeyframeTrack(hipsNode.name + '.position', times, hips));
  return new THREE.AnimationClip(studio.S.name || 'Animation', A.duration, tracks);
}
