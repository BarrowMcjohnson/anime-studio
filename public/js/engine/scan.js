/* Body scan: classify a loaded character's meshes and measure its body (rest pose, world space) so
   garments can be generated to fit it and skinned with weights copied from the real body mesh. */
import * as THREE from 'three';
import { ALL_BONES } from './rig.js';

export const REGIONS = ['torso', 'neck', 'head', 'armL', 'armR', 'handL', 'handR', 'legL', 'legR', 'footL', 'footR'];
const regionOfBone = (n) => {
  if (!n) return 'torso';
  if (/^(hips|spine|chest|upperChest)$/.test(n)) return 'torso';
  if (n === 'neck') return 'neck';
  if (/^(head|jaw|leftEye|rightEye)$/.test(n)) return 'head';
  const L = n.startsWith('left'), R = n.startsWith('right');
  const side = L ? 'L' : R ? 'R' : '';
  if (/Shoulder|UpperArm|LowerArm/.test(n)) return 'arm' + side;
  if (/Hand|Thumb|Index|Middle|Ring|Little/.test(n)) return 'hand' + side;
  if (/UpperLeg|LowerLeg/.test(n)) return 'leg' + side;
  if (/Foot|Toes/.test(n)) return 'foot' + side;
  return 'torso';
};

/** Classify one skinned mesh. kind: skin | iris | eye | face | hair | top | bottom | shoes | cloth | accessory | other */
export function classifyMesh(mesh) {
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const m0 = mats.find((m) => !m.isOutline) || mats[0];
  const mn = (m0?.name || '') + '|' + (mesh.name || '') + '|' + (mesh.parent?.name || '');
  if (/EyeIris/i.test(mn)) return 'iris';
  if (/EyeWhite|EyeHighlight|EyeExtra/i.test(mn)) return 'eye';
  if (/FaceBrow|FaceEyeline|FaceEyelash|FaceMouth/i.test(mn)) return 'face';
  if (/_SKIN\b|Body_00_SKIN|Face_00_SKIN/i.test(m0?.name || '')) return 'skin';
  if (/hair/i.test(m0?.name || '') || /^hair/i.test(mesh.parent?.name || '') || /^hair/i.test(mesh.name || '')) return 'hair';
  if (/Tops/i.test(mn)) return 'top';
  if (/Bottoms/i.test(mn)) return 'bottom';
  if (/Shoes/i.test(mn)) return 'shoes';
  if (/Accessory|Legwear|Socks|Gloves/i.test(mn)) return 'accessory';
  if (/CLOTH/i.test(mn)) return 'cloth';
  return 'other';
}

function nearestHumanoid(node, nodeToName) {
  for (let o = node; o; o = o.parent) { const n = nodeToName.get(o); if (n) return n; }
  return null;
}

export function scanCharacter(c) {
  const root = c.vrm?.scene || c.root;
  root.updateMatrixWorld(true);
  const rig = c.rig;
  const nodeToName = new Map(); for (const [n, o] of Object.entries(rig.raw)) nodeToName.set(o, n);
  const names = ALL_BONES.filter((n) => rig.raw[n]);
  const nameIndex = Object.fromEntries(names.map((n, i) => [n, i]));
  const bones = names.map((n) => rig.raw[n]);
  // Use the body's own bind data (boneInverses + bindMatrix) so garments deform exactly like the body,
  // whatever state the bones are in at scan time (VRM0 root rotation, normalised-rig offsets, ...).
  let ref = null; root.traverse((o) => { if (!ref && o.isSkinnedMesh && classifyMesh(o) === 'skin') ref = o; });
  const refIdx = new Map(); ref?.skeleton.bones.forEach((b, i) => refIdx.set(b, i));
  const inverses = bones.map((b) => { const k = refIdx.get(b); return k !== undefined ? ref.skeleton.boneInverses[k].clone() : b.matrixWorld.clone().invert(); });
  const skeleton = new THREE.Skeleton(bones, inverses);

  const J = {}; const v = new THREE.Vector3();
  names.forEach((n, i) => { J[n] = new THREE.Vector3().setFromMatrixPosition(inverses[i].clone().invert()); });
  // canonical frame: character faces +z, its left is +x. VRM0 files are authored facing -z, so flip 180° about Y.
  const flipY = !!(J.leftUpperLeg && J.leftUpperLeg.x < 0);
  const fix = (p) => { if (flipY) { p.x = -p.x; p.z = -p.z; } return p; };
  for (const n of names) fix(J[n]);

  const prims = [];
  const skinPts = [], skinReg = [], skinIdx = [], skinW = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const kind = classifyMesh(o);
    prims.push({ mesh: o, kind });
    if (kind !== 'skin' || !o.isSkinnedMesh) return;
    const g = o.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
    if (!si || !sw) return;
    const map = o.skeleton.bones.map((b) => { const n = nearestHumanoid(b, nodeToName); return n ? nameIndex[n] : -1; });
    const used = new Set(); if (g.index) for (let i = 0; i < g.index.count; i++) used.add(g.index.getX(i));
    const gIdx = new Int32Array(pos.count).fill(-1);
    for (let i = 0; i < pos.count; i++) {
      if (g.index && !used.has(i)) continue;
      v.fromBufferAttribute(pos, i).applyMatrix4(o.bindMatrix); fix(v);
      // weights → humanoid-indexed, merged
      const acc = new Map();
      for (let k = 0; k < 4; k++) {
        const w = sw.getComponent(i, k); if (w <= 0) continue;
        const hi = map[si.getComponent(i, k)]; if (hi < 0) continue;
        acc.set(hi, (acc.get(hi) || 0) + w);
      }
      if (!acc.size) acc.set(nameIndex.hips, 1);
      const top = [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const tot = top.reduce((s, e) => s + e[1], 0) || 1;
      gIdx[i] = skinPts.length / 3;
      skinPts.push(v.x, v.y, v.z);
      skinReg.push(REGIONS.indexOf(regionOfBone(names[top[0][0]])));
      for (let k = 0; k < 4; k++) { skinIdx.push(top[k] ? top[k][0] : 0); skinW.push(top[k] ? top[k][1] / tot : 0); }
    }
    // The body meshes of stylised models are very sparse (long thin triangles). Add points along long
    // triangle edges so cross-section slices always find samples (copying region + weights from the nearer end).
    if (g.index) {
      const seen = new Set(), STEP = 0.014;
      for (let t = 0; t < g.index.count; t += 3) for (let e = 0; e < 3; e++) {
        const ia = g.index.getX(t + e), ib = g.index.getX(t + (e + 1) % 3);
        const key = ia < ib ? ia * 1048576 + ib : ib * 1048576 + ia; if (seen.has(key)) continue; seen.add(key);
        const A = gIdx[ia], B = gIdx[ib]; if (A < 0 || B < 0) continue;
        const ax = skinPts[A * 3], ay = skinPts[A * 3 + 1], az = skinPts[A * 3 + 2], bx = skinPts[B * 3], by = skinPts[B * 3 + 1], bz = skinPts[B * 3 + 2];
        const len = Math.hypot(bx - ax, by - ay, bz - az); if (len < STEP * 1.5 || skinPts.length > 3 * 250000) continue;
        const nSeg = Math.ceil(len / STEP);
        for (let k = 1; k < nSeg; k++) {
          const f = k / nSeg, src = f < 0.5 ? A : B;
          skinPts.push(ax + (bx - ax) * f, ay + (by - ay) * f, az + (bz - az) * f);
          skinReg.push(skinReg[src]);
          for (let q = 0; q < 4; q++) { skinIdx.push(skinIdx[src * 4 + q]); skinW.push(skinW[src * 4 + q]); }
        }
      }
    }
  });
  const n = skinPts.length / 3;
  const sk = { n, pos: Float32Array.from(skinPts), region: Uint8Array.from(skinReg), idx: Uint16Array.from(skinIdx), w: Float32Array.from(skinW) };
  const hasSkin = n > 500;

  const regionPts = {};
  for (const r of REGIONS) regionPts[r] = [];
  for (let i = 0; i < n; i++) regionPts[REGIONS[sk.region[i]]].push(i);

  const grid = buildGrid(sk);
  const scan = { root, names, nameIndex, bones, skeleton, J, prims, sk, hasSkin, regionPts, grid, M: new THREE.Matrix4().makeRotationY(flipY ? Math.PI : 0), Minv: new THREE.Matrix4().makeRotationY(flipY ? Math.PI : 0), flipY, fix };
  scan.dims = measureDims(scan);
  return scan;
}

/* ---------- spatial grid for nearest-vertex weight transfer ---------- */
const CELL = 0.03;
function buildGrid(sk) {
  const map = new Map();
  for (let i = 0; i < sk.n; i++) {
    const key = cellKey(sk.pos[i * 3], sk.pos[i * 3 + 1], sk.pos[i * 3 + 2]);
    let a = map.get(key); if (!a) map.set(key, (a = [])); a.push(i);
  }
  return map;
}
const cellKey = (x, y, z) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)},${Math.floor(z / CELL)}`;
/** Index of nearest skin vertex to p (optionally restricted to region indices set). */
export function nearestSkin(scan, p, regionMask = null) {
  const { sk, grid } = scan; let best = -1, bd = Infinity;
  const cx = Math.floor(p.x / CELL), cy = Math.floor(p.y / CELL), cz = Math.floor(p.z / CELL);
  for (let r = 1; r <= 4 && best < 0; r++) {
    for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) {
      const a = grid.get(`${cx + dx},${cy + dy},${cz + dz}`); if (!a) continue;
      for (const i of a) {
        if (regionMask && !regionMask.has(sk.region[i])) continue;
        const d = (sk.pos[i * 3] - p.x) ** 2 + (sk.pos[i * 3 + 1] - p.y) ** 2 + (sk.pos[i * 3 + 2] - p.z) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
    }
  }
  return best;
}

/* ---------- measurements ---------- */
function bounds(scan, regionName, fn) {
  const { sk, regionPts } = scan; const b = new THREE.Box3();
  const p = new THREE.Vector3();
  for (const i of regionPts[regionName] || []) { p.set(sk.pos[i * 3], sk.pos[i * 3 + 1], sk.pos[i * 3 + 2]); if (!fn || fn(p)) b.expandByPoint(p); }
  return b;
}
function measureDims(scan) {
  const { J } = scan; const d = {};
  const get = (n) => J[n] || new THREE.Vector3();
  d.hipsY = get('hips').y; d.headY = get('head').y; d.neckY = (J.neck || J.head).y;
  const torso = bounds(scan, 'torso'), head = bounds(scan, 'head'), legs = bounds(scan, 'legL');
  d.torsoBox = torso; d.headBox = head;
  d.crotchY = torso.isEmpty() ? d.hipsY - 0.08 : torso.min.y;
  d.topY = head.isEmpty() ? d.headY + 0.12 : head.max.y;
  d.footY = Math.min(get('leftFoot').y, get('rightFoot').y);
  d.floorY = Math.min(...['footL', 'footR'].map((r) => bounds(scan, r).min.y).filter(Number.isFinite), d.footY - 0.05);
  d.height = d.topY - d.floorY;
  d.chestY = (J.upperChest || J.chest || J.spine).y;
  d.shoulderY = (J.leftUpperArm || J.chest).y;
  d.kneeY = get('leftLowerLeg').y; d.ankleY = get('leftFoot').y;
  d.armLen = J.leftHand && J.leftUpperArm ? J.leftHand.x - J.leftUpperArm.x : 0.55;
  d.headCenter = head.isEmpty() ? get('head').clone().add(new THREE.Vector3(0, 0.1, 0)) : head.getCenter(new THREE.Vector3());
  // face front direction is +z in world only for VRM1; after rotateVRM0 also +z. Verify by eye/iris positions when available:
  d.frontZ = 1;
  d.torsoHalfX = torso.isEmpty() ? 0.17 : Math.max(Math.abs(torso.min.x), Math.abs(torso.max.x));
  // waist = narrowest torso slice between hips and chest
  let bestW = 1e9; d.waistY = (d.hipsY + d.chestY) / 2;
  for (let y = d.hipsY + 0.02; y < d.chestY - 0.03; y += 0.015) {
    const hl = sliceHull(scan, ['torso'], y, 0.012, 24); if (!hl) continue;
    const w = hl.maxX - hl.minX; if (w < bestW) { bestW = w; d.waistY = y; }
  }
  // eyes (from iris meshes)
  d.eyes = null;
  const eb = [new THREE.Box3(), new THREE.Box3()]; const pv = new THREE.Vector3();
  for (const pr of scan.prims) if (pr.kind === 'iris') {
    const pos = pr.mesh.geometry.attributes.position; pr.mesh.updateWorldMatrix(true, false);
    for (let i = 0; i < pos.count; i++) { pv.fromBufferAttribute(pos, i).applyMatrix4(pr.mesh.isSkinnedMesh ? pr.mesh.bindMatrix : pr.mesh.matrixWorld); scan.fix(pv); eb[pv.x >= 0 ? 0 : 1].expandByPoint(pv); }
  }
  if (!eb[0].isEmpty() && !eb[1].isEmpty()) d.eyes = { L: eb[0].getCenter(new THREE.Vector3()), R: eb[1].getCenter(new THREE.Vector3()) };
  return d;
}

/**
 * Radial hull of a point set around a centre in a plane.
 * pts: indices into scan.sk; axis: slice axis ('y'); returns {cx, cz, r[N]} measured in the xz plane.
 */
export function sliceHull(scan, regionNames, y, band, N = 32, { cx = null, cz = null, maxR = 1, xLim = Infinity } = {}) {
  const { sk, regionPts } = scan; const list = [];
  for (const r of regionNames) for (const i of regionPts[r] || []) {
    const py = sk.pos[i * 3 + 1]; if (Math.abs(py - y) <= band && Math.abs(sk.pos[i * 3]) <= xLim) list.push(i);
  }
  if (list.length < 4) return null;
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (const i of list) { const x = sk.pos[i * 3], z = sk.pos[i * 3 + 2]; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
  const ccx = cx ?? (minX + maxX) / 2, ccz = cz ?? (minZ + maxZ) / 2;
  const r = new Float32Array(N).fill(0);
  for (const i of list) {
    const dx = sk.pos[i * 3] - ccx, dz = sk.pos[i * 3 + 2] - ccz; const d = Math.hypot(dx, dz); if (d > maxR) continue;
    const a = (Math.atan2(dx, dz) + Math.PI * 2) % (Math.PI * 2); const b = Math.round(a / (Math.PI * 2) * N) % N;
    if (d > r[b]) r[b] = d;
  }
  fillAndSmooth(r);
  return { cx: ccx, cz: ccz, r, minX, maxX, minZ, maxZ, count: list.length };
}
export function fillAndSmooth(r) {
  const N = r.length; let any = false; for (let i = 0; i < N; i++) if (r[i] > 0) any = true;
  if (!any) return;
  // dilate by one bin so sparse sampling never leaves skin poking through, then fill gaps
  const d0 = r.slice(); for (let i = 0; i < N; i++) r[i] = Math.max(d0[i], 0.985 * d0[(i + N - 1) % N], 0.985 * d0[(i + 1) % N]);
  for (let pass = 0; pass < N; pass++) {
    let done = true;
    for (let i = 0; i < N; i++) if (r[i] <= 0) {
      const a = r[(i + N - 1) % N], b = r[(i + 1) % N];
      if (a > 0 || b > 0) { r[i] = a > 0 && b > 0 ? Math.max(a, b) : a > 0 ? a : b; } else done = false;
    }
    if (done) break;
  }
  const t = r.slice();
  for (let i = 0; i < N; i++) r[i] = Math.max(t[i], (t[(i + N - 1) % N] + 2 * t[i] + t[(i + 1) % N]) / 4);
}

/**
 * Radial hull around an arbitrary axis (for limbs). Returns {r[N], center, T, U, V}.
 * U is the reference "forward" direction of the ring (angle 0).
 */
export function tubeHull(scan, regionNames, c, T, Uref, band, N = 24, maxR = 0.25) {
  const { sk, regionPts } = scan;
  const U = Uref.clone().addScaledVector(T, -Uref.dot(T)).normalize(); const V = new THREE.Vector3().crossVectors(T, U).normalize();
  const r = new Float32Array(N); const p = new THREE.Vector3(); let count = 0;
  const lo = [1e9, 1e9], hi = [-1e9, -1e9];
  const sample = [];
  for (const rn of regionNames) for (const i of regionPts[rn] || []) {
    p.set(sk.pos[i * 3] - c.x, sk.pos[i * 3 + 1] - c.y, sk.pos[i * 3 + 2] - c.z);
    const t = p.dot(T); if (Math.abs(t) > band) continue;
    const u = p.dot(U), w = p.dot(V); const d = Math.hypot(u, w); if (d > maxR) continue;
    sample.push(u, w); count++;
    lo[0] = Math.min(lo[0], u); hi[0] = Math.max(hi[0], u); lo[1] = Math.min(lo[1], w); hi[1] = Math.max(hi[1], w);
  }
  if (count < 3) return null;
  const cu = (lo[0] + hi[0]) / 2, cw = (lo[1] + hi[1]) / 2;
  for (let k = 0; k < sample.length; k += 2) {
    const u = sample[k] - cu, w = sample[k + 1] - cw; const d = Math.hypot(u, w);
    const a = (Math.atan2(w, u) + Math.PI * 2) % (Math.PI * 2); const b = Math.round(a / (Math.PI * 2) * N) % N;
    if (d > r[b]) r[b] = d;
  }
  fillAndSmooth(r);
  const center = c.clone().addScaledVector(U, cu).addScaledVector(V, cw);
  return { r, center, T, U, V, count };
}
