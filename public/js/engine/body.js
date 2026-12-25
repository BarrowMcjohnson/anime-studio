/* Body customisation by scaling the skeleton (skin AND generated clothes follow because both are skinned to the same bones).
   Each bone gets an ABSOLUTE target scale; its local scale = absolute / absolute(parent humanoid bone). */
import * as THREE from 'three';
import { BODY_KEYS } from '../shared/vocab.js';

export const BODY_PRESETS = {
  Default: {},
  Petite: { height: 0.9, legLength: 0.95, headSize: 1.06, bust: 0.9, hips: 0.95 },
  Tall: { height: 1.12, legLength: 1.08, headSize: 0.96 },
  Slim: { waist: 0.86, hips: 0.9, thighs: 0.88, arms: 0.88, bust: 0.9, neck: 0.92 },
  Athletic: { shoulders: 1.12, arms: 1.2, thighs: 1.18, waist: 0.95, bust: 0.92, neck: 1.1 },
  Curvy: { bust: 1.3, waist: 0.88, hips: 1.25, thighs: 1.25, arms: 1.08 },
  Chibi: { height: 0.8, headSize: 1.25, legLength: 0.88, armLength: 0.92, torsoLength: 0.92, hands: 1.1 },
  Long_legs: { legLength: 1.18, torsoLength: 0.92 },
};

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

export function bodyValues(body = {}) {
  const o = {}; for (const [k, [lo, hi, d]] of Object.entries(BODY_KEYS)) { const v = body[k]; o[k] = typeof v === 'number' ? Math.min(hi, Math.max(lo, v)) : d; } return o;
}
export const isDefaultBody = (b) => Object.values(Object.fromEntries(Object.entries(bodyValues(b)).map(([k, v]) => [k, Math.abs(v - BODY_KEYS[k][2]) < 1e-3]))).every(Boolean);

function init(c) {
  if (c.bodyInit) return c.bodyInit;
  const rig = c.rig, raw = rig.raw, nameOf = new Map(); for (const n of rig.names) nameOf.set(raw[n], n);
  const parent = {}; for (const n of rig.names) { let p = raw[n].parent; while (p && !nameOf.has(p)) p = p.parent; parent[n] = p ? nameOf.get(p) : null; }
  const rest = {}; for (const n of rig.names) rest[n] = { s: raw[n].scale.clone(), p: raw[n].position.clone() };
  const scan = c.scan; const d = scan?.dims;
  const floorY = d ? d.floorY ?? Math.min(...['footL', 'footR'].map(() => d.ankleY - 0.08)) : 0;
  c.bodyInit = { parent, rest, Hh: d ? d.hipsY - floorY : rig.hipsRest.y, hf: d ? Math.max(0.03, d.ankleY - floorY) : rig.hipsRest.y * 0.1, base: { x: c.root.position.x, y: c.root.position.y, z: c.root.position.z } };
  return c.bodyInit;
}

export function applyBody(c, body) {
  if (!c?.rig || c.mann || !c.rig.raw.hips) return;
  const I = init(c), rig = c.rig, raw = rig.raw, B = bodyValues(body);
  const abs = {}; const set = (n, x, y, z) => { if (rig.names.includes(n)) abs[n] = v3(x, y, z); };
  const { hips: H, waist: W, torsoLength: T, bust: Bu, neck: N, headSize: S, shoulders: Sh, legLength: Lg, armLength: Al, arms: Ar, thighs: Th, hands: Hd, feet: Ft } = B;
  const Cx = 1 + (Bu - 1) * 0.35;
  set('hips', H, 1, H);
  set('spine', W, T, W);
  set('chest', Cx, T, Bu); set('upperChest', Cx, T, Bu);
  set('neck', N, 1, N); set('head', S, S, S);
  const Cf = 1 + (Th - 1) * 0.6;
  for (const s of ['left', 'right']) {
    set(s + 'UpperArm', Al, Ar, Ar); set(s + 'LowerArm', Al, Ar, Ar); set(s + 'Hand', Hd, Hd, Hd);
    set(s + 'UpperLeg', Th, Lg, Th); set(s + 'LowerLeg', Cf, Lg, Cf); set(s + 'Foot', Ft, Ft, Ft); set(s + 'Toes', Ft, Ft, Ft);
  }
  const absOf = (n) => abs[n] || (I.parent[n] ? absOf(I.parent[n]) : v3(1, 1, 1));
  for (const n of rig.names) {
    const node = raw[n], r = I.rest[n], a = abs[n], pa = I.parent[n] ? absOf(I.parent[n]) : v3(1, 1, 1);
    // children without an explicit target inherit their parent's scale unchanged (local = rest)
    if (!a) { node.scale.copy(r.s); continue; }
    node.scale.set(r.s.x * a.x / pa.x, r.s.y * a.y / pa.y, r.s.z * a.z / pa.z);
  }
  for (const s of [['left', 1], ['right', 1]]) { const n = raw[s[0] + 'Shoulder']; if (n) n.position.set(I.rest[s[0] + 'Shoulder'].p.x * Sh, I.rest[s[0] + 'Shoulder'].p.y, I.rest[s[0] + 'Shoulder'].p.z); }
  // keep feet on the floor after changing leg length / foot size
  const newH = I.hf * Ft + (I.Hh - I.hf) * Lg; rig.ground = newH - I.Hh; rig.writeHips();
  // overall height: scale the whole character about the floor point
  c.root.scale.setScalar(B.height);
  c.root.position.set(I.base.x * B.height, I.base.y * B.height, I.base.z * B.height);
  c.vrm?.update?.(0);
}
