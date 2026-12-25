/* Character registry + loading (VRM 0/1, generic GLB with auto bone mapping, mannequin). */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { VRMLoaderPlugin, VRMUtils, VRMHumanoid } from '@pixiv/three-vrm';
import { Rig, ALL_BONES, FINGER_NAMES } from './rig.js';
import { Mannequin } from './mannequin.js';

export const BUILTIN = [
  { id: 'vroid-a', name: 'Aya', gender: 'female', file: 'models/vroid-sample-a.vrm', mb: 15, thumb: 'models/thumbs/vroid-a.jpg',
    tags: ['brown hair', 'cardigan', 'shorts', 'tights', 'casual', 'girl', 'woman', 'school'],
    credit: 'VRoid Project — AvatarSample_A', license: 'VRoid Studio sample model (free use incl. commercial; see CREDITS)' },
  { id: 'vroid-b', name: 'Nyx', gender: 'female', file: 'models/vroid-sample-b.vrm', mb: 15, thumb: 'models/thumbs/vroid-b.jpg',
    tags: ['purple hair', 'long hair', 'cat ears', 'tan skin', 'jacket', 'skirt', 'girl', 'woman', 'streetwear'],
    credit: 'VRoid Project — AvatarSample_B', license: 'VRoid Studio sample model (free use incl. commercial; see CREDITS)' },
  { id: 'pixiv-twist', name: 'Mio', gender: 'female', file: 'models/pixiv-twist-sample.vrm', mb: 10.5, thumb: 'models/thumbs/pixiv-twist.jpg',
    tags: ['light brown hair', 'long hair', 't-shirt', 'shorts', 'girl', 'woman', 'casual'],
    credit: 'pixiv Inc. — VRM1_Constraint_Twist_Sample', license: 'VRM Public License 1.0 (redistribution + modification allowed)' },
  { id: 'vroid-c', name: 'Ren', gender: 'male', file: 'models/vroid-sample-c.vrm', mb: 13, thumb: 'models/thumbs/vroid-c.jpg',
    tags: ['black hair', 'short hair', 'jacket', 'pants', 'boy', 'man', 'streetwear', 'techwear'],
    credit: 'VRoid Project — AvatarSample_C', license: 'VRoid Studio sample model (free use incl. commercial; see CREDITS)' },
  { id: 'seed-san', name: 'Seed-san', gender: 'male', file: 'models/seed-san.vrm', mb: 10.4, thumb: 'models/thumbs/seed-san.jpg',
    tags: ['black hair', 'robot arms', 'sci-fi', 'white outfit', 'boy', 'man', 'mascot'],
    credit: 'VirtualCast, Inc. — Seed-san', license: 'VRM Public License 1.0 (credit required)' },
  { id: 'mannequin', name: 'Pose mannequin', gender: 'neutral', kind: 'mannequin', mb: 0, thumb: null,
    tags: ['mannequin', 'reference', 'blockout', 'basic', 'neutral'], credit: 'Built-in', license: 'Built-in (original Pose Studio mannequin)' },
];
export const DEFAULT_CHARACTER = 'vroid-a';

/* ---------------- loader plumbing ---------------- */
let _loader;
function getLoader() {
  if (_loader) return _loader;
  _loader = new GLTFLoader();
  const draco = new DRACOLoader(); draco.setDecoderPath(new URL('../../vendor/three/addons/libs/draco/gltf/', import.meta.url).href);
  _loader.setDRACOLoader(draco); _loader.setMeshoptDecoder(MeshoptDecoder);
  _loader.register((p) => new VRMLoaderPlugin(p, { autoUpdateHumanBones: true }));
  return _loader;
}

export async function fetchBuffer(url, onProgress) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not download model (${res.status})`);
  const total = Number(res.headers.get('content-length')) || 0;
  if (!res.body || !total || !onProgress) return res.arrayBuffer();
  const reader = res.body.getReader(); const chunks = []; let got = 0;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    chunks.push(value); got += value.length; onProgress(Math.min(1, got / total));
  }
  const out = new Uint8Array(got); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
  return out.buffer;
}

/* ---------------- GLB bone auto-mapping ---------------- */
function parseBoneName(raw) {
  let n = raw, side = null, m;
  if ((m = n.match(/^j_(?:bip|adj)_([lrc])_/i))) { const c = m[1].toLowerCase(); side = c === 'l' ? 'left' : c === 'r' ? 'right' : null; n = n.slice(m[0].length); }
  n = n.replace(/^(mixamorig\d*[:_]?|bip0*1[ _]?|armature[|_:]?|rig[|_:]?|def[-_]|cc_base_|bn_|b_)/i, '');
  let low = n.toLowerCase();
  if (!side) {
    if ((m = low.match(/^(left|right)[_.\-: ]?/))) { side = m[1]; low = low.slice(m[0].length); }
    else if ((m = low.match(/^([lr])[_.\-: ](?=[a-z])/))) { side = m[1] === 'l' ? 'left' : 'right'; low = low.slice(m[0].length); }
    else if ((m = low.match(/[_.\-: ](left|right)$/))) { side = m[1]; low = low.slice(0, m.index); }
    else if ((m = low.match(/[_.\-: ]([lr])(?:[_.\-: ]?\d+)?$/))) { side = m[1] === 'l' ? 'left' : 'right'; low = low.slice(0, m.index); }
  }
  return { side, core: low.replace(/[^a-z0-9]/g, '') };
}
function mapBoneName(raw) {
  const { side, core: k } = parseBoneName(raw);
  const S = (b) => (side ? side + b : null);
  if (!side) {
    if (/^(hips|pelvis|hip)$/.test(k)) return 'hips';
    if (/^(spine|spine0?0|abdomen)$/.test(k)) return 'spine';
    if (/^(spine0?1|chest)$/.test(k)) return 'chest';
    if (/^(spine0?2|upperchest)$/.test(k)) return 'upperChest';
    if (/^neck\d?$/.test(k)) return 'neck';
    if (/^head$/.test(k)) return 'head';
    if (/^jaw$/.test(k)) return 'jaw';
    return null;
  }
  if (/^eye$/.test(k)) return S('Eye');
  if (/^(shoulder|clavicle|collar)$/.test(k)) return S('Shoulder');
  if (/^(upperarm|arm|uparm|upparm)$/.test(k)) return S('UpperArm');
  if (/^(forearm|lowerarm|lowarm)$/.test(k)) return S('LowerArm');
  if (/^hand$/.test(k)) return S('Hand');
  if (/^(upleg|upperleg|thigh)$/.test(k)) return S('UpperLeg');
  if (/^(leg|lowerleg|calf|shin)$/.test(k)) return S('LowerLeg');
  if (/^(foot|ankle)$/.test(k)) return S('Foot');
  if (/^(toe|toes|toebase|ball)$/.test(k)) return S('Toes');
  const f = k.match(/^(?:hand|f)?(thumb|index|middle|ring|pinky|little)(proximal|intermediate|distal|metacarpal|\d+)?$/);
  if (f) {
    const finger = f[1] === 'pinky' ? 'Little' : f[1][0].toUpperCase() + f[1].slice(1);
    let seg = f[2];
    if (!seg || /^\d+$/.test(seg)) {
      const names = finger === 'Thumb' ? ['Metacarpal', 'Proximal', 'Distal'] : ['Proximal', 'Intermediate', 'Distal'];
      seg = names[Math.max(0, Math.min(2, (parseInt(seg || '1', 10) || 1) - 1))];
    } else seg = seg[0].toUpperCase() + seg.slice(1);
    return `${side}${finger}${seg}`;
  }
  return null;
}
export const _mapBoneName = mapBoneName; // exported for tests
/** Try to build a VRM-style humanoid from an arbitrary skinned GLB. Returns {humanoid, mapped} or null. */
function autoHumanoid(scene) {
  const nodes = []; scene.traverse((o) => { if (o.name && !o.isMesh && !o.isLight && !o.isCamera) nodes.push(o); });
  const found = {};
  for (const o of nodes) {
    const b = mapBoneName(o.name || '');
    if (b && ALL_BONES.includes(b) && !found[b]) found[b] = o;
  }
  const required = ['hips', 'spine', 'head', 'leftUpperArm', 'leftLowerArm', 'leftHand', 'rightUpperArm', 'rightLowerArm', 'rightHand', 'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot'];
  if (required.some((r) => !found[r])) return { missing: required.filter((r) => !found[r]) };
  if (!found.neck) { /* neck is optional in practice */ }
  const humanBones = {}; for (const [k, v] of Object.entries(found)) humanBones[k] = { node: v };
  try {
    scene.updateMatrixWorld(true);
    const humanoid = new VRMHumanoid(humanBones, { autoUpdateHumanBones: true });
    scene.add(humanoid.normalizedHumanBonesRoot);
    return { humanoid, mapped: Object.keys(found).length };
  } catch (e) { return { missing: ['(humanoid build failed: ' + e.message + ')'] }; }
}

/* ---------------- Character object ---------------- */
export class Character {
  constructor(info) { Object.assign(this, { kind: 'static', rig: null, vrm: null, mann: null, root: new THREE.Group(), meta: {}, height: 1.6, expr: null, v0: false, disposers: [] }, info); }
  update(dt) { this.vrm?.update?.(dt); }
  get hasExpressions() { return !!this.vrm?.expressionManager; }
  dispose() {
    this.root.parent?.remove(this.root);
    this.mann?.dispose();
    this.root.traverse((o) => {
      o.geometry?.dispose?.();
      for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
        for (const v of Object.values(m)) if (v && v.isTexture) v.dispose();
        if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u.value?.isTexture) u.value.dispose();
        m.dispose?.();
      }
    });
    for (const d of this.disposers) try { d(); } catch { /* ignore */ }
  }
}

function measure(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  return { box, h: size.y || 1.6 };
}

export function createMannequin() {
  const mann = new Mannequin();
  const nodes = mann.BONES;
  const c = new Character({ id: 'mannequin', name: 'Pose mannequin', kind: 'mannequin', mann, height: 1.78 });
  c.root.add(mann.scene);
  c.rig = new Rig(nodes, nodes, { v0: false });
  return c;
}

/**
 * Parse a model buffer (.vrm / .glb / .gltf) into a Character.
 * @param {ArrayBuffer} buf
 */
export async function parseCharacter(buf, info = {}) {
  const gltf = await getLoader().parseAsync(buf.slice ? buf.slice(0) : buf, '');
  const vrm = gltf.userData.vrm;
  const c = new Character({ ...info });
  if (vrm) {
    VRMUtils.removeUnnecessaryVertices?.(gltf.scene);
    const v0 = vrm.meta?.metaVersion === '0';
    if (v0) VRMUtils.rotateVRM0(vrm);
    vrm.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    c.kind = 'vrm'; c.vrm = vrm; c.v0 = v0; c.root.add(vrm.scene); c.gltf = gltf;
    c.meta = { name: vrm.meta?.name || vrm.meta?.title || info.name, author: (vrm.meta?.authors || [vrm.meta?.author]).filter(Boolean).join(', '), license: vrm.meta?.licenseUrl || vrm.meta?.licenseName || '', metaVersion: vrm.meta?.metaVersion };
    const h = vrm.humanoid;
    const nodes = {}, raw = {};
    for (const n of ALL_BONES) { const a = h.getNormalizedBoneNode(n); if (a) { nodes[n] = a; raw[n] = h.getRawBoneNode(n) || a; } }
    c.rig = new Rig(nodes, raw, { v0 });
    c.humanoid = h;
  } else {
    // generic GLB: normalise scale, try to find a humanoid
    const scene = gltf.scene; c.root.add(scene); c.gltf = gltf;
    c.kind = 'static'; c.meta = { name: info.name || 'Imported model' };
    scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m.envMapIntensity !== undefined) m.envMapIntensity = 0.9; } });
    const { h } = measure(c.root);
    if (h > 0 && (h < 0.5 || h > 3.2)) { scene.scale.setScalar(1.6 / h); }
    const am = autoHumanoid(scene);
    if (am.humanoid) {
      const hum = am.humanoid, nodes = {}, raw = {};
      for (const n of ALL_BONES) { const a = hum.getNormalizedBoneNode(n); if (a) { nodes[n] = a; raw[n] = hum.getRawBoneNode(n) || a; } }
      c.rig = new Rig(nodes, raw, { v0: false }); c.humanoid = hum; c.kind = 'rigged';
      c.vrm = { scene, humanoid: hum, update: () => hum.update(), expressionManager: null, lookAt: null, meta: {} };
      c.mappedBones = am.mapped;
    } else { c.unmapped = am.missing; }
  }
  const { box, h } = measure(c.root);
  c.height = h; c.box = box;
  // stand on the floor, centred
  const ctr = box.getCenter(new THREE.Vector3());
  if (Math.abs(box.min.y) > 0.01 || Math.abs(ctr.x) > 0.05) { c.root.position.set(-ctr.x, -box.min.y, -ctr.z); }
  return c;
}

export async function loadBuiltin(def, onProgress) {
  if (def.kind === 'mannequin') return createMannequin();
  const url = new URL('../../' + def.file, import.meta.url).href;
  const buf = await fetchBuffer(url, onProgress);
  onProgress?.(1, 'Preparing…');
  const c = await parseCharacter(buf, { id: def.id, name: def.name, gender: def.gender, def });
  c.id = def.id; c.name = def.name; c.gender = def.gender; c.def = def;
  return c;
}

export { FINGER_NAMES };
