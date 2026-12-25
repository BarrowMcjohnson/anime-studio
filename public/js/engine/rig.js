/* Rig: one posing API for VRM0 / VRM1 / mapped-GLB / mannequin skeletons.
   Canonical pose convention = VRM1 normalized space (T-pose = identity, +X is the character's LEFT).
   For VRM0 models (which face -Z in file space) we flip quaternions x/z when writing to the nodes. */
import * as THREE from 'three';

export const rad = THREE.MathUtils.degToRad;
export const deg = THREE.MathUtils.radToDeg;

const FINGERS = { Thumb: ['Metacarpal', 'Proximal', 'Distal'], Index: ['Proximal', 'Intermediate', 'Distal'], Middle: ['Proximal', 'Intermediate', 'Distal'], Ring: ['Proximal', 'Intermediate', 'Distal'], Little: ['Proximal', 'Intermediate', 'Distal'] };
export const FINGER_NAMES = Object.keys(FINGERS);
export const handBones = (side) => FINGER_NAMES.flatMap((f) => FINGERS[f].map((s) => `${side}${f}${s}`));
export const fingerBones = (side, f) => FINGERS[f].map((s) => `${side}${f}${s}`);

export const MAIN_BONES = [
  'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
  'leftShoulder', 'leftUpperArm', 'leftLowerArm', 'leftHand', 'rightShoulder', 'rightUpperArm', 'rightLowerArm', 'rightHand',
  'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'leftToes', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot', 'rightToes',
];
export const EXTRA_BONES = ['jaw', 'leftEye', 'rightEye'];
export const FINGER_BONES = [...handBones('left'), ...handBones('right')];
export const ALL_BONES = [...MAIN_BONES, ...EXTRA_BONES, ...FINGER_BONES];

export const BONE_GROUPS = [
  { id: 'body', label: 'Body', bones: ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head'] },
  { id: 'larm', label: 'Left arm', bones: ['leftShoulder', 'leftUpperArm', 'leftLowerArm', 'leftHand'] },
  { id: 'rarm', label: 'Right arm', bones: ['rightShoulder', 'rightUpperArm', 'rightLowerArm', 'rightHand'] },
  { id: 'lleg', label: 'Left leg', bones: ['leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'leftToes'] },
  { id: 'rleg', label: 'Right leg', bones: ['rightUpperLeg', 'rightLowerLeg', 'rightFoot', 'rightToes'] },
  { id: 'lhand', label: 'Left fingers', bones: handBones('left') },
  { id: 'rhand', label: 'Right fingers', bones: handBones('right') },
  { id: 'face', label: 'Face', bones: ['jaw', 'leftEye', 'rightEye'] },
];

export const niceBone = (s) => s.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()).replace('Upper Chest', 'Upper chest');
export const mirrorName = (n) => (n.startsWith('left') ? 'right' + n.slice(4) : n.startsWith('right') ? 'left' + n.slice(5) : n);

const _e = new THREE.Euler();
export const quatFromEuler = (e, out = new THREE.Quaternion()) => out.setFromEuler(_e.set(rad(e[0]), rad(e[1]), rad(e[2]), 'XYZ'));
export function eulerFromQuat(q) {
  _e.setFromQuaternion(q, 'XYZ');
  const r = (v) => Math.round(deg(v) * 2) / 2 + 0; // 0.5° precision keeps JSON small; "+0" avoids -0
  return [r(_e.x), r(_e.y), r(_e.z)];
}

export class Rig {
  /**
   * @param {Object<string,THREE.Object3D>} nodes  normalized (pose-driving) bones by VRM name
   * @param {Object<string,THREE.Object3D>} rawNodes raw skinned bones (used for display/handles); defaults to nodes
   */
  constructor(nodes, rawNodes = nodes, { v0 = false } = {}) {
    this.nodes = nodes; this.raw = rawNodes; this.v0 = v0;
    this.names = ALL_BONES.filter((n) => nodes[n]);
    this.cur = {}; this.tgt = {};
    for (const n of this.names) { this.cur[n] = new THREE.Quaternion(); this.tgt[n] = new THREE.Quaternion(); }
    this.hipsRest = nodes.hips.position.clone();
    this.ground = 0; this.hipsOff = new THREE.Vector3(); this.hipsTgt = new THREE.Vector3(); // as fraction of hips height for y
    this.speed = 9;
  }
  has(n) { return !!this.nodes[n]; }
  get hipsHeight() { return this.hipsRest.y; }

  /** pose map: { boneName: [x,y,z] degrees | THREE.Quaternion }, hips: [dx,dy,dz] (dy as fraction of hips height, negative = down) */
  setPose(map, { instant = false, hips = null, onlyGiven = false } = {}) {
    for (const n of this.names) {
      const v = map[n];
      if (v === undefined && onlyGiven) continue;
      if (v && v.isQuaternion) this.tgt[n].copy(v);
      else quatFromEuler(v || [0, 0, 0], this.tgt[n]);
    }
    if (hips) this.hipsTgt.set(hips[0] || 0, hips[1] || 0, hips[2] || 0);
    else if (!onlyGiven) this.hipsTgt.set(0, 0, 0);
    if (instant) { this.snapToTarget(); }
  }
  snapToTarget() {
    for (const n of this.names) this.cur[n].copy(this.tgt[n]);
    this.hipsOff.copy(this.hipsTgt);
    this.write();
  }
  setBoneEuler(n, e, instant = true) {
    if (!this.tgt[n]) return;
    quatFromEuler(e, this.tgt[n]); if (instant) { this.cur[n].copy(this.tgt[n]); this.writeBone(n); }
  }
  setBoneQuat(n, q, instant = true) {
    if (!this.tgt[n]) return;
    this.tgt[n].copy(q); if (instant) { this.cur[n].copy(q); this.writeBone(n); }
  }
  getEuler(n) { return this.tgt[n] ? eulerFromQuat(this.tgt[n]) : [0, 0, 0]; }
  /** Current pose as JSON-able object (target state; non-identity bones only) */
  snapshot() {
    const bones = {};
    for (const n of this.names) {
      const q = this.tgt[n];
      if (Math.abs(q.w) < 0.99999) bones[n] = eulerFromQuat(q);
    }
    const h = this.hipsTgt;
    return { bones, hips: [r3(h.x), r3(h.y), r3(h.z)] };
  }
  /** Replace the current pose from a snapshot() */
  loadSnapshot(s, instant = true) { this.setPose(s?.bones || {}, { instant, hips: s?.hips || null }); }

  writeBone(n) {
    const q = this.cur[n], node = this.nodes[n];
    if (this.v0) node.quaternion.set(-q.x, q.y, -q.z, q.w); else node.quaternion.copy(q);
  }
  writeHips() {
    const h = this.nodes.hips, o = this.hipsOff;
    h.position.set(this.hipsRest.x + (this.v0 ? -o.x : o.x), this.hipsRest.y + o.y * this.hipsRest.y + this.ground, this.hipsRest.z + (this.v0 ? -o.z : o.z));
  }
  write() { for (const n of this.names) this.writeBone(n); this.writeHips(); }

  /** Blend current toward target (smooth presets). Returns true while still moving. */
  step(dt, speed = this.speed) {
    const t = 1 - Math.exp(-speed * dt);
    let moving = false;
    for (const n of this.names) {
      const c = this.cur[n], g = this.tgt[n];
      if (Math.abs(c.dot(g)) < 0.999999) { c.slerp(g, t); moving = true; this.writeBone(n); }
    }
    if (this.hipsOff.distanceToSquared(this.hipsTgt) > 1e-8) { this.hipsOff.lerp(this.hipsTgt, t); moving = true; this.writeHips(); }
    return moving;
  }
  worldPos(n, out = new THREE.Vector3()) { (this.raw[n] || this.nodes[n]).getWorldPosition(out); return out; }
  /** Parent world quaternion of the *normalized* node, used for screen-space rotation of a joint */
  parentWorldQuat(n, out = new THREE.Quaternion()) {
    const p = this.nodes[n].parent; if (p) p.getWorldQuaternion(out); else out.identity(); return out;
  }
}
const r3 = (v) => Math.round(v * 1000) / 1000;

/* ---- pose math helpers (work on { bones, hips } snapshots) ---- */
export function mirrorSnapshot(s) {
  const bones = {};
  for (const [n, [x, y, z]] of Object.entries(s.bones || {})) bones[mirrorName(n)] = [x, -y, -z];
  const h = s.hips || [0, 0, 0];
  return { bones, hips: [-h[0], h[1], h[2]] };
}
