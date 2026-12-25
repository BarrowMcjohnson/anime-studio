/* Studio controller: app state, character lifecycle, posing, expressions, joint handles, undo/redo.
   UI panels talk to this object only; the engine modules never touch the DOM. */
import * as THREE from 'three';
import * as core from './engine/core.js';
import { BUILTIN, DEFAULT_CHARACTER, loadBuiltin, parseCharacter } from './engine/characters.js';
import { MAIN_BONES, FINGER_BONES, EXTRA_BONES, niceBone, quatFromEuler, mirrorSnapshot } from './engine/rig.js';
import { buildPose, POSES } from './engine/poses.js';
import { models as modelStore } from './engine/storage.js';
import { loading, toast } from './ui/dom.js';

export const EXPR_NAMES = ['happy', 'angry', 'sad', 'relaxed', 'surprised', 'aa', 'ih', 'ou', 'ee', 'oh', 'blinkLeft', 'blinkRight', 'blink'];

export const defaultState = () => ({
  v: 2, name: 'Untitled', charId: DEFAULT_CHARACTER,
  pose: { bones: {}, hips: [0, 0, 0] },
  face: { w: {}, preset: 'neutral', autoBlink: true, look: 'camera', blush: 0 },
  appearance: { skin: null, eyes: null, hairColor: null },
  hair: { style: 'original', color: null, tip: null, length: null, bangs: null },
  outfit: { top: null, outer: null, bottom: null, dress: null, legwear: null, shoes: null, acc: [] },
  mann: { outfit: null, colors: null, anime: false },
  body: {},
  scene: { bg: 'studio', key: 35, turntable: false, outline: true },
  anim: { duration: 4, loop: true, keys: [] },
});
const clone = (o) => JSON.parse(JSON.stringify(o));

class Studio extends EventTarget {
  constructor() {
    super();
    this.S = defaultState();
    this.char = null; this.token = 0;
    this.selected = null; this.showJoints = false; this.showFingers = false;
    this.history = []; this.redo = []; this.hooks = {};
    this.playing = false; // animation player drives the pose when true
    this.blinkT = 2; this.blinkV = 0;
    this.lookTarget = core.camera;
    this.handles = new Map(); this.handleGroup = new THREE.Group(); this.handleGroup.renderOrder = 999;
    core.scene.add(this.handleGroup);
  }
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  on(type, fn) { this.addEventListener(type, (e) => fn(e.detail)); }

  /* ---------------- characters ---------------- */
  get rig() { return this.char?.rig || null; }
  get customList() { return this._customs || []; }
  async refreshCustoms() { this._customs = await modelStore.list(); return this._customs; }
  charDef(id) { return BUILTIN.find((b) => b.id === id) || this._customs?.find((c) => c.id === id) || null; }

  async loadCharacter(id, { keepPose = true } = {}) {
    const token = ++this.token;
    const def = this.charDef(id) || (id.startsWith('custom:') ? (await this.refreshCustoms(), this.charDef(id)) : null);
    if (!def) throw new Error('Unknown character: ' + id);
    loading(true, `Loading ${def.name}…`, 0);
    try {
      let c;
      if (def.custom) {
        const rec = await modelStore.get(def.id);
        if (!rec) throw new Error('Imported model data is missing — please re-import it.');
        c = await parseCharacter(rec.buffer, { id: def.id, name: def.name, gender: def.gender, def });
        c.id = def.id; c.name = def.name; c.gender = def.gender; c.def = def;
      } else {
        c = await loadBuiltin(def, (f, t) => loading(true, t || `Downloading ${def.name}…`, f));
      }
      if (token !== this.token) { c.dispose(); return null; }
      await this.installCharacter(c, { keepPose });
      return c;
    } finally { if (token === this.token) loading(false); }
  }

  async installCharacter(c, { keepPose = true } = {}) {
    const old = this.char;
    this.clearHandles();
    this.char = c; this.S.charId = c.id;
    core.scene.add(c.root);
    old?.dispose();
    await this.hooks.beforePose?.(c);
    if (c.rig) {
      const snap = keepPose ? this.S.pose : { bones: {}, hips: [0, 0, 0] };
      c.rig.loadSnapshot(snap, true);
      c.vrm?.update?.(0); c.vrm?.springBoneManager?.reset?.();
    }
    core.focusView('full', c.height, c.root.position.y);
    await this.hooks.afterLoad?.(c);
    this.applyFace(); this.applyScene();
    this.buildHandles();
    this.emit('character', c);
    this.emit('change', 'character');
  }

  /* ---------------- pose ---------------- */
  poseSnapshot() { return this.rig ? this.rig.snapshot() : { bones: {}, hips: [0, 0, 0] }; }
  syncPose() { this.S.pose = this.poseSnapshot(); }
  applyPoseSnapshot(snap, { instant = false, commit = true } = {}) {
    if (!this.rig) return;
    this.rig.loadSnapshot(snap, instant);
    if (instant) { this.char.vrm?.update?.(0); this.char.vrm?.springBoneManager?.reset?.(); }
    this.syncPose(); this.emit('pose');
    if (commit) this.commit('pose');
  }
  applyPreset(name, { instant = false } = {}) {
    const p = buildPose(name); if (!p) return false;
    this.applyPoseSnapshot(p, { instant }); return true;
  }
  /** Set one bone (Euler degrees). Instant. */
  setBone(n, e, { commit = false } = {}) {
    if (!this.rig?.has(n)) return;
    this.rig.setBoneEuler(n, e, true); this.syncPose(); this.emit('pose', n);
    if (commit) this.commit('bone');
  }
  mirrorPose() { this.applyPoseSnapshot(mirrorSnapshot(this.poseSnapshot()), { instant: false }); }
  resetPose() { this.applyPoseSnapshot({ bones: {}, hips: [0, 0, 0] }); }

  /* ---------------- joints overlay ---------------- */
  clearHandles() { for (const m of this.handles.values()) { this.handleGroup.remove(m); m.geometry.dispose(); m.material.dispose(); } this.handles.clear(); }
  buildHandles() {
    this.clearHandles();
    if (!this.rig) return;
    const r = Math.max(0.012, (this.char.height || 1.6) * 0.0105);
    for (const n of [...MAIN_BONES, ...EXTRA_BONES, ...FINGER_BONES]) {
      if (!this.rig.has(n)) continue;
      const fin = FINGER_BONES.includes(n);
      const m = new THREE.Mesh(new THREE.SphereGeometry(fin ? r * 0.55 : n.includes('Eye') ? r * 0.5 : r, 12, 8),
        new THREE.MeshBasicMaterial({ color: 0x5cc9bf, depthTest: false, transparent: true, opacity: 0.9 }));
      m.renderOrder = 999; m.userData.bone = n; m.userData.fin = fin; m.visible = false;
      this.handleGroup.add(m); this.handles.set(n, m);
    }
    this.refreshHandleVisibility();
  }
  refreshHandleVisibility() {
    for (const [n, m] of this.handles) {
      m.visible = this.showJoints && (!m.userData.fin || this.showFingers) && !(n === 'jaw');
      const sel = n === this.selected;
      m.material.color.set(sel ? 0xffd166 : m.userData.fin ? 0xb58cff : 0x5cc9bf);
      m.scale.setScalar(sel ? 1.5 : 1);
    }
  }
  setShowJoints(on, fingers = this.showFingers) { this.showJoints = on; this.showFingers = fingers; this.refreshHandleVisibility(); this.emit('joints'); }
  select(n) {
    this.selected = n; this.refreshHandleVisibility();
    const el = document.getElementById('selLabel');
    el.hidden = !n; if (n) el.textContent = niceBone(n);
    this.emit('select', n);
  }
  pick(clientX, clientY) {
    if (!this.rig || !this.showJoints) return null;
    const rect = core.cv.getBoundingClientRect(); let best = null, bd = 30;
    const v = new THREE.Vector3();
    for (const [n, m] of this.handles) {
      if (!m.visible) continue;
      this.rig.worldPos(n, v).project(core.camera);
      const sx = rect.left + (v.x * 0.5 + 0.5) * rect.width, sy = rect.top + (-v.y * 0.5 + 0.5) * rect.height;
      const d = Math.hypot(sx - clientX, sy - clientY) * (m.userData.fin ? 0.8 : 1);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }
  /** Rotate the selected joint about the camera's axes (screen-space drag). */
  dragJoint(dx, dy) {
    const n = this.selected, rig = this.rig; if (!n || !rig?.has(n)) return;
    const node = rig.nodes[n];
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(core.camera.quaternion), right = new THREE.Vector3(1, 0, 0).applyQuaternion(core.camera.quaternion);
    const dq = new THREE.Quaternion().setFromAxisAngle(up, dx * 0.012).premultiply(new THREE.Quaternion().setFromAxisAngle(right, dy * 0.012));
    const pq = rig.parentWorldQuat(n), pinv = pq.clone().invert();
    const nq = pinv.multiply(dq).multiply(pq).multiply(node.quaternion);   // parent^-1 * Δ * parent * local
    nq.normalize();
    const canon = rig.v0 ? new THREE.Quaternion(-nq.x, nq.y, -nq.z, nq.w) : nq;
    rig.setBoneQuat(n, canon, true);
    this.syncPose(); this.emit('pose', n);
  }

  /* ---------------- face ---------------- */
  setExpressionPreset(name) {
    const w = {}; if (name !== 'neutral' && name !== 'blink') w[name] = 1;
    if (name === 'blink') w.blink = 1;
    this.S.face.w = w; this.S.face.preset = name; this.applyFace(); this.emit('face'); this.commit('expression');
  }
  setExpressionWeight(name, v, { commit = false } = {}) {
    if (v > 0) this.S.face.w[name] = v; else delete this.S.face.w[name];
    this.S.face.preset = 'custom'; this.applyFace(); this.emit('face', name);
    if (commit) this.commit('expression');
  }
  applyFace() {
    const c = this.char; if (!c) return;
    const w = this.S.face.w;
    const em = c.vrm?.expressionManager;
    if (em) for (const n of EXPR_NAMES) { try { em.setValue(n, w[n] || 0); } catch { /* missing preset */ } }
    if (c.mann) {
      const f = (w.happy || 0) > 0.4 ? 'smile' : (w.surprised || w.oh || w.aa) ? 'open' : 'neutral';
      if (c.mann.outfit.face !== f) { c.mann.outfit.face = f; c.mann.rebuildOutfit(); }
    }
    if (c.vrm?.lookAt) c.vrm.lookAt.target = this.S.face.look === 'camera' ? this.lookTarget : null;
    this.hooks.face?.(c);
  }
  tickBlink(dt) {
    const em = this.char?.vrm?.expressionManager; if (!em) return;
    const w = this.S.face.w;
    if (!this.S.face.autoBlink || w.blink || w.blinkLeft || w.blinkRight || (w.happy || 0) > 0.8) return;
    this._bp = this._bp || 0;
    this.blinkT -= dt;
    if (this._bp === 0 && this.blinkT <= 0) { this._bp = 1; this.blinkV = 0; }
    if (this._bp === 1) { this.blinkV += dt * 12; if (this.blinkV >= 1) { this.blinkV = 1; this._bp = 2; } em.setValue('blink', this.blinkV); }
    else if (this._bp === 2) { this.blinkV -= dt * 9; if (this.blinkV <= 0) { this.blinkV = 0; this._bp = 0; this.blinkT = 2 + Math.random() * 3.5; } em.setValue('blink', this.blinkV); }
  }

  /* ---------------- scene ---------------- */
  applyBlush(v) { this.S.face.blush = v; clearTimeout(this._bt); this._bt = setTimeout(() => this.hooks.reapply?.(), 120); }
  applyScene() {
    const s = this.S.scene;
    core.setBackground(s.bg); core.setKeyAngle(s.key); core.state.turntable = !!s.turntable;
    this.hooks.scene?.(s);
  }

  /* ---------------- history ---------------- */
  fullSnapshot() { this.syncPose(); return clone(this.S); }
  commit(label = '') {
    const snap = this.fullSnapshot(); const j = JSON.stringify({ ...snap, name: 0 });
    if (this.history.length && JSON.stringify({ ...this.history.at(-1), name: 0 }) === j) return;
    this.history.push(snap); if (this.history.length > 80) this.history.shift();
    this.redo = []; this.emit('history', label); this.emit('change', label);
  }
  get canUndo() { return this.history.length > 1; }
  get canRedo() { return this.redo.length > 0; }
  async undo() { if (!this.canUndo) return; this.redo.push(this.history.pop()); await this.applyState(this.history.at(-1)); this.emit('history'); }
  async redoStep() { if (!this.canRedo) return; const s = this.redo.pop(); this.history.push(s); await this.applyState(s); this.emit('history'); }

  /** Apply a full serialisable state (undo/redo/project load). */
  async applyState(s) {
    s = clone(s);
    const name = this.S.name;
    const charChanged = s.charId !== this.S.charId;
    this.S = Object.assign(defaultState(), s, { name: s.name ?? name });
    if (charChanged || !this.char) { await this.loadCharacter(this.S.charId); }
    else {
      this.rig?.loadSnapshot(this.S.pose, true); this.applyFace(); this.applyScene();
      await this.hooks.reapply?.();
    }
    this.emit('state'); this.emit('change', 'state');
  }

  setName(n) { this.S.name = n; }
}

export const studio = new Studio();
export { BUILTIN, POSES, clone };
