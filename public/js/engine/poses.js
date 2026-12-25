/* Pose + hand-shape library (canonical VRM1 normalized space; values are Euler XYZ degrees).
   Left-side values are authored; the right side is mirrored automatically with [x, -y, -z]. */
import { mirrorName, handBones, FINGER_NAMES, fingerBones } from './rig.js';

const sym = (left) => {
  const out = { ...left };
  for (const [n, [x, y, z]] of Object.entries(left)) if (n.startsWith('left')) out[mirrorName(n)] = [x, -y, -z];
  return out;
};

/* ---------------- hands ---------------- */
// finger spec helper: curl per finger [prox, inter, distal] around local Z (negative = curl into palm for the left hand)
const fing = (name, [a, b, c], spread = 0) => ({
  [`left${name}Proximal`]: [0, spread, a], [`left${name}Intermediate`]: [0, 0, b], [`left${name}Distal`]: [0, 0, c],
});
const four = (curl, spreads = [0, 0, 0, 0]) => Object.assign({},
  fing('Index', curl[0], spreads[0]), fing('Middle', curl[1], spreads[1]), fing('Ring', curl[2], spreads[2]), fing('Little', curl[3], spreads[3]));
const thumb = (m, p, d) => ({ leftThumbMetacarpal: m, leftThumbProximal: p, leftThumbDistal: d });

export const HAND_SHAPES = {
  open: { ...four([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], [-4, 0, 3, 8]), ...thumb([0, 0, 0], [0, 0, 0], [0, 0, 0]) },
  relaxed: { ...four([[-16, -20, -12], [-20, -24, -14], [-24, -28, -16], [-28, -30, -18]], [-2, 0, 2, 4]), ...thumb([0, -8, 8], [0, 0, -8], [0, 0, -6]) },
  fist: { ...four([[-85, -95, -60], [-88, -98, -62], [-90, -98, -62], [-90, -96, -60]]), ...thumb([0, -30, 10], [0, -35, -30], [0, 0, -40]) },
  grip: { ...four([[-55, -60, -40], [-58, -62, -42], [-60, -64, -42], [-62, -64, -40]]), ...thumb([0, -20, 5], [0, -20, -20], [0, 0, -25]) },
  point: { ...four([[0, -3, -2], [-88, -98, -62], [-90, -98, -62], [-90, -96, -60]]), ...thumb([0, -30, 10], [0, -30, -30], [0, 0, -40]) },
  peace: { ...four([[0, 0, 0], [0, 0, 0], [-90, -98, -62], [-90, -96, -60]], [-12, 12, 0, 0]), ...thumb([0, -30, 10], [0, -35, -30], [0, 0, -40]) },
  thumbs_up: { ...four([[-85, -95, -60], [-88, -98, -62], [-90, -98, -62], [-90, -96, -60]]), ...thumb([0, 20, 0], [0, 10, 25], [0, 0, 10]) },
  ok: { ...four([[-55, -60, -30], [-6, -8, -6], [-4, -6, -4], [-2, -4, -2]], [0, 0, 3, 8]), ...thumb([0, -25, 10], [0, -25, -15], [0, 0, -20]) },
};
export const handShape = (name, side) => {
  const base = HAND_SHAPES[name] || HAND_SHAPES.relaxed;
  const out = {};
  for (const [n, v] of Object.entries(base)) {
    if (side === 'right') out[mirrorName(n)] = [v[0], -v[1], -v[2]]; else out[n] = [...v];
  }
  return out;
};
/** Per-finger curl (0..1) -> bone euler for one hand. Used by the finger sliders. */
export function fingerCurlEulers(side, finger, curl) {
  const sgn = side === 'left' ? 1 : -1;
  const bones = fingerBones(side, finger);
  if (finger === 'Thumb') {
    return { [bones[0]]: [0, sgn * -30 * curl, 10 * curl], [bones[1]]: [0, sgn * -35 * curl, -30 * curl * sgn * sgn], [bones[2]]: [0, 0, sgn * -40 * curl] };
  }
  const max = [-88, -98, -62];
  return Object.fromEntries(bones.map((b, i) => [b, [0, 0, sgn * max[i] * curl]]));
}
export function readFingerCurl(rig, side, finger) {
  const b = fingerBones(side, finger)[finger === 'Thumb' ? 1 : 0];
  const e = rig.getEuler(b);
  const sgn = side === 'left' ? 1 : -1;
  return finger === 'Thumb' ? Math.max(0, Math.min(1, (-sgn * e[1]) / 30)) : Math.max(0, Math.min(1, (sgn * e[2]) / -88 * -1));
}

/* ---------------- body poses ---------------- */
// each: { bones: left-authored map (sym'd), hands: [left, right] shape names, hips: [dx, dy(fraction of hip height), dz], desc }
const P = (bones, hands = ['relaxed', 'relaxed'], hips = [0, 0, 0]) => ({ bones: sym(bones), hands, hips });
const asym = (bonesL, bonesR, hands, hips) => ({ bones: { ...bonesL, ...bonesR }, hands: hands || ['relaxed', 'relaxed'], hips: hips || [0, 0, 0] });

export const POSES = {
  'T-pose': P({}, ['open', 'open']),
  'A-pose': P({ leftUpperArm: [0, 0, -42], leftLowerArm: [0, -6, 0] }, ['open', 'open']),
  Relaxed: P({ leftUpperArm: [0, -4, -68], leftLowerArm: [0, -12, 0], spine: [2, 0, 0], head: [-2, 0, 0], leftUpperLeg: [0, 0, 2] }),
  Standing: P({ leftUpperArm: [0, 0, -76], leftLowerArm: [0, -6, 0], leftUpperLeg: [0, 0, 3], leftHand: [0, 0, 0] }),
  Wave: asym(
    sym({ leftUpperArm: [0, -4, -70], leftLowerArm: [0, -10, 0], head: [0, 0, 0] }),
    { rightUpperArm: [-50, 0, -35], rightLowerArm: [0, 95, 0], rightHand: [0, 0, 20], head: [0, -8, 4] }, ['relaxed', 'open']),
  'Hands on hips': P({ leftUpperArm: [0, 10, -48], leftLowerArm: [0, -118, 0], leftHand: [0, 0, 20], hips: [0, 0, 2], spine: [0, 0, -2], leftUpperLeg: [0, 0, 4] }, ['fist', 'fist']),
  Walk: asym(
    { leftUpperLeg: [-28, 0, 2], leftLowerLeg: [8, 0, 0], leftUpperArm: [20, -6, -68], rightUpperLeg: [22, 0, -2], rightLowerLeg: [42, 0, 0], rightUpperArm: [-22, 0, 68], spine: [3, 6, 0], chest: [0, -4, 0] },
    { leftLowerArm: [0, -14, 0], rightLowerArm: [0, 30, 0] }, ['relaxed', 'relaxed'], [0, -0.01, 0]),
  Run: asym(
    { leftUpperLeg: [-62, 0, 3], leftLowerLeg: [20, 0, 0], leftUpperArm: [-40, 6, -62], leftLowerArm: [0, -95, 0], rightUpperLeg: [38, 0, -3], rightLowerLeg: [95, 0, 0], rightUpperArm: [40, -6, 62], rightLowerArm: [0, 95, 0], spine: [12, 8, 0], chest: [0, -6, 0], head: [-8, 0, 0] },
    {}, ['fist', 'fist'], [0, -0.03, 0]),
  Sit: P({ leftUpperLeg: [-90, 0, 4], leftLowerLeg: [90, 0, 0], leftFoot: [0, 0, 0], leftUpperArm: [-10, -10, -68], leftLowerArm: [0, -52, 0], spine: [-2, 0, 0] }, ['relaxed', 'relaxed'], [0, -0.5, 0]),
  'Sit cross-legged': asym(
    sym({ leftUpperLeg: [-60, 0, 0], leftLowerLeg: [120, 0, 0], leftUpperArm: [-10, -10, -64], leftLowerArm: [0, -48, 0], spine: [6, 0, 0] }),
    { leftUpperLeg: [-50, -45, 18], leftLowerLeg: [125, 0, 0], rightUpperLeg: [-50, 45, -18], rightLowerLeg: [125, 0, 0] }, ['relaxed', 'relaxed'], [0, -0.86, 0]),
  Kneel: P({ leftUpperLeg: [-5, 0, 3], leftLowerLeg: [140, 0, 0], leftFoot: [30, 0, 0], leftUpperArm: [0, -6, -70], leftLowerArm: [0, -50, 0], spine: [4, 0, 0] }, ['relaxed', 'relaxed'], [0, -0.52, 0]),
  'Arms crossed': P({ leftUpperArm: [10, -40, -52], leftLowerArm: [0, -128, 0], leftHand: [0, 0, 10], head: [0, 0, 3] }, ['relaxed', 'fist']),
  Victory: asym(
    sym({ leftUpperArm: [0, 0, -72], leftLowerArm: [0, -6, 0], head: [-4, 0, 0] }),
    { rightUpperArm: [0, 0, -62], rightLowerArm: [0, 8, 0], rightHand: [0, 0, 0], head: [-6, 0, -4] }, ['relaxed', 'peace']),
  Salute: asym(
    sym({ leftUpperArm: [0, -4, -72], leftLowerArm: [0, -10, 0] }),
    { rightUpperArm: [-20, 40, -50], rightLowerArm: [0, 100, 0], rightHand: [0, 0, -10] }, ['relaxed', 'open']),
  Thinking: asym(
    sym({ leftUpperArm: [0, -4, -70], leftLowerArm: [0, -10, 0], head: [8, -10, 4] }),
    { rightUpperArm: [-30, 20, -54], rightLowerArm: [0, 135, 0], rightHand: [0, 0, 30], leftUpperArm: [10, 0, -80], leftLowerArm: [0, -90, 0] }, ['relaxed', 'point']),
  Point: asym(
    sym({ leftUpperArm: [0, -4, -72], leftLowerArm: [0, -10, 0] }),
    { rightUpperArm: [0, 82, 0], rightLowerArm: [0, 4, 0], rightHand: [0, 0, 0], head: [0, -10, 0] }, ['relaxed', 'point']),
  'Hands behind back': P({ leftUpperArm: [20, 30, -62], leftLowerArm: [0, 40, 0], leftHand: [0, 0, 0], chest: [-2, 0, 0], spine: [2, 0, 0] }, ['relaxed', 'relaxed']),
  Lean: asym(
    sym({ leftUpperArm: [0, -4, -70], leftLowerArm: [0, -12, 0] }),
    { hips: [0, 0, 6], spine: [0, 0, -8], chest: [0, 0, -6], head: [0, 0, 8], leftUpperLeg: [0, 0, 8], rightUpperLeg: [0, 0, -12], rightLowerLeg: [10, 0, 0], rightFoot: [-6, 0, 0], leftHand: [0, 0, 0] }),
  Cheer: P({ leftUpperArm: [0, -6, 62], leftLowerArm: [0, -12, 0], head: [-10, 0, 0], spine: [-4, 0, 0], leftUpperLeg: [0, 0, 8] }, ['open', 'open'], [0, 0.0, 0]),
  Pray: P({ leftUpperArm: [20, -48, -60], leftLowerArm: [0, -118, 0], leftHand: [0, 0, 0], head: [10, 0, 0] }, ['open', 'open']),
  Stretch: P({ leftUpperArm: [0, -30, 100], leftLowerArm: [0, -6, 0], spine: [-6, 0, 0], head: [-12, 0, 0] }, ['open', 'open']),
  Shy: P({ leftUpperArm: [10, -24, -50], leftLowerArm: [0, -72, 0], head: [10, 10, 6], spine: [3, 0, 0], leftUpperLeg: [0, 0, -4], rightUpperLeg: [0, 0, 6] }, ['relaxed', 'relaxed']),
  'Heart hands': asym(
    { leftUpperArm: [10, -22, -42], leftLowerArm: [0, -130, 0], leftHand: [0, 30, 10], head: [0, 0, 6] },
    { rightUpperArm: [10, 22, 42], rightLowerArm: [0, 130, 0], rightHand: [0, -30, -10] }, ['ok', 'ok']),
  'Fight stance': asym(
    { leftUpperArm: [0, -30, -50], leftLowerArm: [0, -125, 0], leftUpperLeg: [-16, 0, 14], leftLowerLeg: [20, 0, 0], rightUpperLeg: [18, 0, -14], rightLowerLeg: [22, 0, 0], spine: [4, 8, 0], head: [0, -8, 0] },
    { rightUpperArm: [0, 40, 52], rightLowerArm: [0, 125, 0] }, ['fist', 'fist'], [0, -0.1, 0]),
  Bow: P({ leftUpperArm: [10, -10, -74], leftLowerArm: [0, -12, 0], hips: [24, 0, 0], spine: [14, 0, 0], head: [8, 0, 0] }, ['relaxed', 'relaxed']),
};

// fix keys that "sym" can't derive (hips/spine have no left/right)
for (const p of Object.values(POSES)) for (const k of Object.keys(p.bones)) if (!Array.isArray(p.bones[k])) delete p.bones[k];

export function buildPose(name) {
  const def = POSES[name];
  if (!def) return null;
  const bones = { ...def.bones };
  const L = handShape(def.hands[0], 'left'), R = handShape(def.hands[1], 'right');
  for (const [n, v] of Object.entries({ ...L, ...R })) if (!bones[n]) bones[n] = v;
  return { bones, hips: [...def.hips] };
}

export function randomPose() {
  const names = Object.keys(POSES).filter((n) => n !== 'T-pose');
  const base = buildPose(names[Math.floor(Math.random() * names.length)]);
  const j = (a) => (Math.random() * 2 - 1) * a;
  const bones = {};
  for (const [n, e] of Object.entries(base.bones)) {
    const a = /Finger|Thumb|Index|Middle|Ring|Little/.test(n) ? 3 : /Arm|Leg|Hand|Foot/.test(n) ? 10 : 5;
    bones[n] = [e[0] + j(a), e[1] + j(a), e[2] + j(a)];
  }
  bones.head = [(bones.head?.[0] || 0) + j(4), (bones.head?.[1] || 0) + j(25), (bones.head?.[2] || 0) + j(4)];
  return { bones, hips: base.hips };
}
export const POSE_NAMES = Object.keys(POSES);
