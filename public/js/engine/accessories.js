/* Accessories: real geometry attached to the right bone (head, neck, hips, wrists...). */
import * as THREE from 'three';
import { sliceHull } from './scan.js';
import { loftRings, sweepEllipse, ellipsoid, cone, box, torusArc, ellipseRing, V3 } from './kit.js';
import { headFrame } from './hair.js';

const TAU = Math.PI * 2;
const H = { bone: 'head' };
const lerp = (a, b, t) => a + (b - a) * t;

export const ACC_DEFAULTS = {
  glasses: ['#1d1d22', '#9fd8ff'], sunglasses: ['#18181c', '#101014'], cat_ears: ['#2a2a30', '#f2a0b8'], bunny_ears: ['#f4f4f6', '#f7b6c6'],
  headphones: ['#2b2d38', '#5cc9bf'], ribbon: ['#d94f6a', '#fff0f4'], hairclip: ['#f5d04a', '#ffffff'], headband: ['#d94f6a', '#ffffff'],
  cap: ['#2e4f9a', '#f2f2f2'], beanie: ['#c4455a', '#f2e8e8'], choker: ['#17171c', '#d8c04a'], scarf: ['#c43c48', '#f2e2e2'],
  tie: ['#a8283a', '#f2f2f2'], bow_tie: ['#a8283a', '#f2f2f2'], backpack: ['#3a4a6b', '#d9d9de'], belt: ['#3a2a22', '#d8c04a'],
  wristbands: ['#2b2d3a', '#f2f2f2'], cat_tail: ['#2a2a30', '#f2a0b8'], halo: ['#ffe58a', '#ffffff'], eyepatch: ['#17171c', '#2b2b30'],
};

const headHull = (scan, y) => sliceHull(scan, ['head'], y, 0.012, 32) || { cx: 0, cz: scan.dims.headCenter.z, r: new Float32Array(32).fill(0.09), minX: -0.09, maxX: 0.09, minZ: -0.1, maxZ: 0.1 };
const maxR = (h) => Math.max(...h.r);
const q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));

/** ring following the head hull at y (offset off) */
function headRing(scan, y, off, n = 32) {
  const h = headHull(scan, y), out = [];
  for (let j = 0; j < n; j++) { const a = (j / n) * TAU; const r = h.r[Math.round(j * 32 / n) % 32] + off; out.push(V3(h.cx + Math.sin(a) * r, y, h.cz + Math.cos(a) * r)); }
  return out;
}
function domeRings(scan, F, y0, off, levels = 12) {
  const rings = [];
  for (let i = 0; i < levels; i++) {
    const t = i / (levels - 1); const y = lerp(F.topY + off * 0.9, y0, Math.pow(t, 0.85));
    const h = headHull(scan, Math.min(y, F.topY - 0.045)); const s = y > F.topY - 0.045 ? Math.sqrt(Math.max(0, 1 - ((y - (F.topY - 0.045)) / (0.045 + off)) ** 2)) : 1;
    const ring = []; for (let j = 0; j < 32; j++) { const a = (j / 32) * TAU; const r = Math.max(0.001, (h.r[j] + off) * (0.3 + 0.7 * s) * (y > F.topY + off * 0.5 ? 0 : 1)); ring.push(V3(h.cx + Math.sin(a) * r, y, h.cz + Math.cos(a) * r)); }
    rings.push(ring);
  }
  return rings;
}

export const ACC_BUILD = {
  glasses(scan, o) { return glasses(scan, false); },
  sunglasses(scan, o) { return glasses(scan, true); },
  cat_ears(scan) {
    const F = headFrame(scan), hc = scan.dims.headCenter, parts = [];
    for (const s of [1, -1]) {
      const base = V3(s * F.halfW * 0.62, F.topY - 0.035, hc.z + 0.01), dir = V3(s * 0.45, 1, -0.05).normalize();
      parts.push(cone(base, dir, 0.04, 0.004, 0.085, { role: 'main', wmode: H, seg: 3, up: V3(0, 0, 1) }));
      parts.push(cone(base.clone().addScaledVector(dir, 0.004).add(V3(0, 0, 0.012)), dir, 0.026, 0.004, 0.06, { role: 'accent', wmode: H, seg: 3, up: V3(0, 0, 1) }));
    }
    return parts;
  },
  bunny_ears(scan) {
    const F = headFrame(scan), hc = scan.dims.headCenter, parts = [];
    for (const s of [1, -1]) {
      const base = V3(s * F.halfW * 0.45, F.topY - 0.02, hc.z), tilt = s * 0.22;
      parts.push(ellipsoid(base.clone().add(V3(s * 0.05, 0.12, 0)), V3(0.032, 0.14, 0.014), { role: 'main', wmode: H, q: q(0, 0, -tilt), seg: 14, rings: 10 }));
      parts.push(ellipsoid(base.clone().add(V3(s * 0.05, 0.12, 0.011)), V3(0.019, 0.115, 0.006), { role: 'accent', wmode: H, q: q(0, 0, -tilt), seg: 12, rings: 8 }));
    }
    return parts;
  },
  headphones(scan) {
    const F = headFrame(scan), hc = scan.dims.headCenter, parts = [];
    const R = F.halfW + 0.026, cy = F.eyeY + 0.02;
    parts.push(torusArc(V3(hc.x, cy, hc.z), R, 0.0075, -Math.PI / 2, Math.PI / 2, { plane: 'xy', scale: [1, (F.topY - cy + 0.03) / R], role: 'main', wmode: H }));
    for (const s of [1, -1]) {
      parts.push(ellipsoid(V3(s * (F.halfW + 0.022), cy - 0.005, hc.z), V3(0.02, 0.043, 0.037), { role: 'main', wmode: H, seg: 16, rings: 10 }));
      parts.push(ellipsoid(V3(s * (F.halfW + 0.04), cy - 0.005, hc.z), V3(0.008, 0.032, 0.028), { role: 'accent', wmode: H, seg: 14, rings: 8 }));
    }
    return parts;
  },
  ribbon(scan) {
    const F = headFrame(scan), hc = scan.dims.headCenter, parts = [];
    const c = V3(0.07, F.topY - 0.03, hc.z + 0.055);
    for (const s of [1, -1]) parts.push(ellipsoid(c.clone().add(V3(s * 0.034, 0, 0)), V3(0.036, 0.026, 0.01), { role: 'main', wmode: H, q: q(0, 0, s * 0.35), seg: 14, rings: 8 }));
    parts.push(ellipsoid(c, V3(0.013, 0.014, 0.012), { role: 'accent', wmode: H, seg: 10, rings: 6 }));
    return parts;
  },
  hairclip(scan) {
    const F = headFrame(scan), hc = scan.dims.headCenter;
    const c = V3(0.065, F.eyeY + 0.06, hc.z + 0.09);
    return [box(c, 0.04, 0.008, 0.012, { role: 'main', wmode: H, q: q(0, 0, 0.5) }), box(c.clone().add(V3(0.0, 0.0, 0.004)), 0.024, 0.0045, 0.012, { role: 'accent', wmode: H, q: q(0, 0, -0.5) })];
  },
  headband(scan) {
    const F = headFrame(scan), y = F.eyeY + 0.09, rg = [];
    for (let i = 0; i < 4; i++) rg.push(headRing(scan, y + (i - 1.5) * 0.007, 0.016));
    return [loftRings(rg, { role: 'main', wmode: H })];
  },
  cap(scan) {
    const F = headFrame(scan), hc = scan.dims.headCenter, y0 = F.eyeY + 0.055, parts = [];
    parts.push(loftRings(domeRings(scan, F, y0, 0.016), { role: 'main', wmode: H, uvU: 2, uvV: 1 }));
    const h = headHull(scan, y0); const fz = h.cz + h.r[0] + 0.016;
    const rg = []; for (let i = 0; i < 4; i++) { const t = i / 3, ring = []; for (let j = 0; j < 24; j++) { const a = (j / 24) * TAU, x = Math.sin(a) * (0.11 + 0.03 * t), z = fz - 0.02 + (0.5 + 0.5 * Math.cos(a)) * (0.09 + 0.02 * t) * 0 + (0.04 + 0.075 * t) * 0.7 * (0.5 + 0.5 * Math.cos(a - 0)); ring.push(V3(x, y0 - 0.003 - 0.006 * t, hc.z + 0.05 + z - fz + 0.0 + (z - hc.z - 0.05) * 0)); } rg.push(ring); }
    // simple visor: flattened ellipsoid half-disc in front
    parts.push(ellipsoid(V3(0, y0 + 0.004, fz + 0.03), V3(0.095, 0.007, 0.075), { role: 'accent', wmode: H, seg: 18, rings: 6 }));
    parts.push(ellipsoid(V3(0, F.topY + 0.012, hc.z), V3(0.012, 0.006, 0.012), { role: 'accent', wmode: H, seg: 8, rings: 4 }));
    return parts;
  },
  beanie(scan) {
    const F = headFrame(scan), y0 = F.eyeY + 0.06, parts = [];
    parts.push(loftRings(domeRings(scan, F, y0 - 0.02, 0.02, 12), { role: 'main', wmode: H, uvU: 3, uvV: 1 }));
    const rg = []; for (let i = 0; i < 4; i++) rg.push(headRing(scan, y0 - 0.005 - i * 0.012, 0.026 + 0.002 * Math.sin(i)));
    parts.push(loftRings(rg, { role: 'accent', wmode: H, uvU: 6, uvV: 1 }));
    parts.push(ellipsoid(V3(0, F.topY + 0.03, scan.dims.headCenter.z), V3(0.025, 0.025, 0.025), { role: 'accent', wmode: H, seg: 12, rings: 8 }));
    return parts;
  },
  choker(scan) {
    const d = scan.dims, y = d.neckY + 0.0, rg = [];
    for (let i = 0; i < 3; i++) { const yy = y - 0.006 + i * 0.012; const h = sliceHull(scan, ['neck'], yy, 0.014, 32); if (!h) continue; const ring = []; for (let j = 0; j < 32; j++) { const a = (j / 32) * TAU, r = h.r[j] + 0.004; ring.push(V3(h.cx + Math.sin(a) * r, yy, h.cz + Math.cos(a) * r)); } rg.push(ring); }
    const parts = rg.length > 1 ? [loftRings(rg, { role: 'main', wmode: [['neck', 0.5], ['head', 0.25], ['upperChest', 0.25]] })] : [];
    if (rg.length) { const h = sliceHull(scan, ['neck'], y, 0.014, 32); parts.push(ellipsoid(V3(h.cx, y, h.cz + h.r[0] + 0.007), V3(0.011, 0.011, 0.006), { role: 'accent', wmode: [['neck', 0.5], ['upperChest', 0.5]], seg: 10, rings: 6 })); }
    return parts;
  },
  scarf(scan) {
    const d = scan.dims, parts = [], rg = [];
    for (let i = 0; i < 6; i++) { const y = d.neckY + 0.025 - i * 0.017; const h = sliceHull(scan, ['neck', 'torso'], y, 0.016, 32, { xLim: d.torsoHalfX + 0.02 }); if (!h) continue; const ring = []; for (let j = 0; j < 32; j++) { const a = (j / 32) * TAU, r = h.r[j] + 0.022 + 0.008 * Math.sin(i * 1.7 + j * 0.6); ring.push(V3(h.cx + Math.sin(a) * r, y, h.cz + Math.cos(a) * r)); } rg.push(ring); }
    const W = [['neck', 0.4], ['upperChest', 0.6]];
    if (rg.length > 1) parts.push(loftRings(rg, { role: 'main', wmode: W, uvU: 4, uvV: 1 }));
    const f = sliceHull(scan, ['torso'], d.chestY, 0.02, 32); const fz = f ? f.cz + f.r[0] : 0.1;
    const path = []; for (let i = 0; i < 8; i++) { const t = i / 7; path.push(V3(0.04, d.neckY - 0.03 - t * 0.27, fz + 0.03 + 0.01 * Math.sin(t * 3))); }
    parts.push(sweepEllipse(path, 0.032, 0.009, { N: 8, role: 'main', wmode: W, capEnd: true, up: V3(1, 0, 0) }));
    parts.push(sweepEllipse(path.slice(0, 8).map((p) => p.clone().add(V3(0, 0, 0.004))).slice(5), 0.03, 0.01, { N: 8, role: 'accent', wmode: W, capEnd: true, up: V3(1, 0, 0) }));
    return parts;
  },
  tie(scan) {
    const d = scan.dims, parts = [], f = (y) => { const h = sliceHull(scan, ['torso'], y, 0.018, 32); return h ? h.cz + h.r[0] : 0.1; };
    const W = [['upperChest', 0.7], ['chest', 0.3]];
    const knotY = d.neckY - 0.045; parts.push(ellipsoid(V3(0, knotY, f(knotY) + 0.012), V3(0.017, 0.016, 0.012), { role: 'main', wmode: W, seg: 10, rings: 6 }));
    const path = []; for (let i = 0; i < 8; i++) { const t = i / 7, y = knotY - 0.01 - t * 0.22; path.push(V3(0, y, f(y) + 0.014)); }
    parts.push(sweepEllipse(path, (t) => 0.014 + 0.012 * Math.sin(Math.min(1, t * 2.2) * Math.PI / 2) * (1 - 0.25 * t), 0.005, { N: 8, role: 'main', wmode: W, capEnd: true, up: V3(1, 0, 0) }));
    return parts;
  },
  bow_tie(scan) {
    const d = scan.dims, parts = []; const h = sliceHull(scan, ['torso'], d.neckY - 0.045, 0.018, 32); const z = h ? h.cz + h.r[0] + 0.014 : 0.11; const W = [['upperChest', 0.7], ['chest', 0.3]];
    for (const s of [1, -1]) parts.push(ellipsoid(V3(s * 0.024, d.neckY - 0.045, z), V3(0.026, 0.017, 0.008), { role: 'main', wmode: W, q: q(0, 0, s * 0.25), seg: 12, rings: 8 }));
    parts.push(ellipsoid(V3(0, d.neckY - 0.045, z + 0.002), V3(0.01, 0.011, 0.009), { role: 'accent', wmode: W, seg: 8, rings: 5 }));
    return parts;
  },
  backpack(scan) {
    const d = scan.dims, parts = [], W = [['upperChest', 0.5], ['chest', 0.5]];
    const h = sliceHull(scan, ['torso'], d.chestY - 0.06, 0.02, 32); const bz = h ? h.cz - h.r[16] : -0.08; const cy = d.chestY - 0.09;
    parts.push(box(V3(0, cy, bz - 0.075), 0.25, 0.34, 0.13, { role: 'main', wmode: W }));
    parts.push(box(V3(0, cy - 0.06, bz - 0.14), 0.19, 0.17, 0.02, { role: 'accent', wmode: W }));
    for (const s of [1, -1]) {
      const path = []; for (let i = 0; i < 8; i++) { const t = i / 7, y = lerp(d.shoulderY + 0.01, cy - 0.12, t); const hh = sliceHull(scan, ['torso', 'armL', 'armR'], y, 0.016, 32, { xLim: d.torsoHalfX + 0.012 }); const fz = hh ? hh.cz + hh.r[0] : 0.08; const bz2 = hh ? hh.cz - hh.r[16] : -0.08; const x = s * (0.065 + 0.02 * Math.sin(t * Math.PI)); path.push(V3(x, y, t < 0.35 ? lerp(bz2 - 0.012, fz + 0.012, Math.sin((t / 0.35) * Math.PI / 2) ) : fz + 0.012 - (t - 0.35) * 0.15)); }
      parts.push(sweepEllipse(path, 0.017, 0.006, { N: 8, role: 'accent', wmode: W, capEnd: true, up: V3(1, 0, 0) }));
    }
    return parts;
  },
  belt(scan) {
    const d = scan.dims, y = d.waistY - 0.012, rg = [], W = [['hips', 1]];
    for (let i = 0; i < 3; i++) { const yy = y + (i - 1) * 0.011; const h = sliceHull(scan, ['torso', 'legL', 'legR'], yy, 0.016, 32, { xLim: d.torsoHalfX + 0.04 }); if (!h) continue; const ring = []; for (let j = 0; j < 32; j++) { const a = (j / 32) * TAU, r = h.r[j] + 0.016; ring.push(V3(h.cx + Math.sin(a) * r, yy, h.cz + Math.cos(a) * r)); } rg.push(ring); }
    const parts = rg.length > 1 ? [loftRings(rg, { role: 'main', wmode: W, uvU: 3 })] : [];
    const h = sliceHull(scan, ['torso'], y, 0.016, 32); if (h) parts.push(box(V3(h.cx, y, h.cz + h.r[0] + 0.02), 0.03, 0.026, 0.008, { role: 'accent', wmode: W }));
    return parts;
  },
  wristbands(scan) {
    const parts = [], J = scan.J;
    for (const [s, name] of [['left', 'L'], ['right', 'R']]) {
      const a = J[s + 'LowerArm'], b = J[s + 'Hand']; if (!a || !b) continue;
      const T = b.clone().sub(a).normalize(), c = a.clone().lerp(b, 0.82);
      const U = V3(0, 0, 1).addScaledVector(T, -T.z).normalize(), Vv = V3().crossVectors(T, U);
      const rg = []; for (let i = 0; i < 3; i++) rg.push(ellipseRing(c.clone().addScaledVector(T, (i - 1) * 0.022), U, Vv, 0.031, 0.029, 20));
      parts.push(loftRings(rg, { role: 'main', wmode: [[s + 'LowerArm', 0.5], [s + 'Hand', 0.5]], capStart: false }));
    }
    return parts;
  },
  cat_tail(scan) {
    const d = scan.dims, W = [['hips', 1]], path = [];
    const h = sliceHull(scan, ['torso', 'legL', 'legR'], d.hipsY - 0.03, 0.03, 32); const bz = h ? h.cz - h.r[16] : -0.09;
    for (let i = 0; i < 14; i++) { const t = i / 13; path.push(V3(0.05 * Math.sin(t * 5) * t, d.hipsY - 0.03 + 0.05 * Math.sin(t * 2.2) - 0.1 * t, bz - 0.02 - 0.34 * t * (1 - 0.3 * t))); }
    return [sweepEllipse(path, (t) => 0.022 * (1 - 0.35 * t) + 0.004, (t) => 0.022 * (1 - 0.35 * t) + 0.004, { N: 10, role: 'main', wmode: W, capEnd: true, up: V3(0, 1, 0) }),
      ellipsoid(path[13], V3(0.018, 0.018, 0.02), { role: 'accent', wmode: W, seg: 10, rings: 6 })];
  },
  halo(scan) {
    const F = headFrame(scan), hc = scan.dims.headCenter;
    return [torusArc(V3(hc.x, F.topY + 0.11, hc.z - 0.01), 0.1, 0.007, 0, TAU, { plane: 'xz', seg: 40, tseg: 8, role: 'accent', wmode: H, opts: { emissive: true } })];
  },
  eyepatch(scan) {
    const d = scan.dims, e = d.eyes?.R || V3(-0.04, d.headY + 0.05, 0.1), F = headFrame(scan), parts = [];
    parts.push(ellipsoid(V3(e.x, e.y, e.z + 0.004), V3(0.034, 0.03, 0.012), { role: 'main', wmode: H, seg: 14, rings: 8 }));
    const rg = [headRing(scan, F.eyeY + 0.032, 0.007), headRing(scan, F.eyeY + 0.02, 0.007)];
    parts.push(loftRings(rg, { role: 'accent', wmode: H }));
    return parts;
  },
};

function glasses(scan, dark) {
  const d = scan.dims, e = d.eyes || { L: V3(0.04, d.headY + 0.05, 0.1), R: V3(-0.04, d.headY + 0.05, 0.1) }, parts = [], F = headFrame(scan);
  const z = Math.max(e.L.z, e.R.z) + 0.016, hc = d.headCenter;
  for (const s of [e.L, e.R]) {
    parts.push(torusArc(V3(s.x, s.y, z), 0.027, 0.0028, 0, TAU, { plane: 'xy', seg: 24, tseg: 6, role: 'main', wmode: H, scale: [1.08, 0.9] }));
    parts.push(ellipsoid(V3(s.x, s.y, z), V3(0.0265 * 1.08, 0.0265 * 0.9, 0.001), { role: dark ? 'accent' : 'accent', wmode: H, seg: 16, rings: 4, opts: dark ? undefined : { opacity: 0.22 } }));
    const sx = Math.sign(s.x) || 1, path = [V3(s.x + sx * 0.03, s.y + 0.004, z - 0.002), V3(sx * (F.halfW + 0.006), s.y + 0.004, z - 0.04), V3(sx * (F.halfW + 0.005), s.y + 0.002, hc.z - 0.02)];
    parts.push(sweepEllipse(path, 0.0025, 0.0025, { N: 6, role: 'main', wmode: H, capEnd: true }));
  }
  parts.push(sweepEllipse([V3(e.L.x - 0.027, e.L.y + 0.004, z), V3(0, e.L.y + 0.008, z + 0.005), V3(e.R.x + 0.027, e.R.y + 0.004, z)], 0.0026, 0.0026, { N: 6, role: 'main', wmode: H, capEnd: true }));
  return parts;
}

/** blush patches on both cheeks, opacity = strength */
export function buildBlush(scan) {
  const d = scan.dims, F = headFrame(scan), e = d.eyes || { L: V3(0.04, F.eyeY, 0.1), R: V3(-0.04, F.eyeY, 0.1) }, parts = [];
  for (const s of [e.L, e.R]) {
    const x = s.x * 1.12, y = s.y - 0.036, h = headHull(scan, y);
    const aa = Math.asin(Math.max(-0.95, Math.min(0.95, (x - h.cx) / (h.r[0] + 0.0001)))); const j = ((Math.round(aa / TAU * 32) % 32) + 32) % 32;
    const r = h.r[j]; const z = h.cz + Math.cos(aa) * r + 0.0015;
    parts.push(ellipsoid(V3(x, y, z), V3(0.024, 0.013, 0.003), { role: 'main', wmode: H, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.sign(s.x) * aa * 0.9, 0)), seg: 14, rings: 5 }));
  }
  return parts;
}

export function buildAccessory(scan, type) { const fn = ACC_BUILD[type]; return fn ? fn(scan) : []; }
