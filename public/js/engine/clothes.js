/* Clothing catalog: every garment is generated from the character's measured body (see scan.js) as real geometry. */
import * as THREE from 'three';
import { sliceHull, tubeHull } from './scan.js';
import { loftRings, sweepEllipse, ellipsoid, box, torusArc, cone, ellipseRing, V3, Part } from './kit.js';

const TAU = Math.PI * 2, N = 32;
const lerp = (a, b, t) => a + (b - a) * t;
const FIT = { tight: 0, regular: 1, loose: 2, oversized: 3 };
const fitOff = (fit, base) => base + [0, 0.006, 0.016, 0.03][FIT[fit] ?? 1];

/* ----- torso helpers ----- */
function torsoHull(scan, y) {
  const d = scan.dims;
  return sliceHull(scan, ['torso', 'neck', 'armL', 'armR'], y, 0.013, N, { xLim: d.torsoHalfX + 0.012 }) || sliceHull(scan, ['torso', 'neck'], y, 0.03, N);
}
function ringFromHull(h, y, off, scaleX = 1, scaleZ = 1) {
  const pts = [];
  for (let j = 0; j < N; j++) { const a = (j / N) * TAU; const r = h.r[j] + off; pts.push(V3(h.cx + Math.sin(a) * r * scaleX, y, h.cz + Math.cos(a) * r * scaleZ)); }
  return pts;
}
/** rings between yTop (first) and yBot (last) following the body (offset by offFn(y)). */
function torsoRings(scan, yTop, yBot, n, offFn) {
  const rings = []; let last = null;
  for (let i = 0; i < n; i++) {
    const y = lerp(yTop, yBot, i / (n - 1)); const h = torsoHull(scan, y) || last; if (!h) continue; last = h;
    rings.push(ringFromHull(h, y, offFn(y, i / (n - 1))));
  }
  return rings;
}
export function frontBackZ(scan, y) { const h = torsoHull(scan, y); return h ? { front: h.cz + Math.max(...h.r), back: h.cz - Math.max(...h.r), cz: h.cz, half: h.maxX, cx: h.cx } : { front: 0.1, back: -0.1, cz: 0, half: 0.15, cx: 0 }; }

/* ----- limb helpers ----- */
function limbPath(scan, side, kind) { // kind arm | leg ; returns polyline joints A,B,C
  const J = scan.J, s = side === 'L' ? 'left' : 'right';
  if (kind === 'arm') return [J[s + 'UpperArm'], J[s + 'LowerArm'], J[s + 'Hand']];
  return [J[s + 'UpperLeg'], J[s + 'LowerLeg'], J[s + 'Foot']];
}
function pointOnPolyline(P, f) {
  const l1 = P[0].distanceTo(P[1]), l2 = P[1].distanceTo(P[2]), tot = l1 + l2, dist = f * tot;
  if (dist <= l1) return { p: P[0].clone().lerp(P[1], dist / l1), T: P[1].clone().sub(P[0]).normalize() };
  return { p: P[1].clone().lerp(P[2], Math.min(1, (dist - l1) / l2)), T: P[2].clone().sub(P[1]).normalize() };
}
/** Tube around a limb between fractions f0..f1 (0 = start joint, 1 = end joint; >1 extends beyond). */
function limbTube(scan, side, kind, f0, f1, offFn, { n = 8, N: seg = 20, role = 'main', start = null, closeEnd = false, wmode = 'nearest', extendDir = null, extraRegions = [] } = {}) {
  const P = limbPath(scan, side, kind); if (P.some((p) => !p)) return null;
  const regs = kind === 'arm' ? ['arm' + side] : ['leg' + side];
  const rings = []; let lastR = null;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), f = lerp(f0, f1, t);
    let c, T;
    if (f <= 1) ({ p: c, T } = pointOnPolyline(P, Math.max(0, f)));
    else { T = P[2].clone().sub(P[1]).normalize(); c = P[2].clone().addScaledVector(T, (f - 1) * (P[0].distanceTo(P[1]) + P[1].distanceTo(P[2]))); }
    if (f < 0) { T = P[1].clone().sub(P[0]).normalize(); c = P[0].clone().addScaledVector(T, f * P[0].distanceTo(P[1])); }
    const hull = tubeHull(scan, [...regs, ...extraRegions], c, T, V3(0, 0, 1), 0.013, seg, 0.22) || lastR;
    if (!hull) continue; lastR = hull;
    const off = offFn(t, f);
    const ring = []; for (let j = 0; j < seg; j++) { const a = (j / seg) * TAU, r = (hull.r[j] || hull.r[0]) + off; ring.push(hull.center.clone().addScaledVector(hull.U, Math.cos(a) * r).addScaledVector(hull.V, Math.sin(a) * r)); }
    rings.push(ring);
  }
  if (rings.length < 2) return null;
  return loftRings(rings, { role, wmode, capEnd: closeEnd, uvU: 3, uvV: 1 });
}

/* =================== TOPS =================== */
const TOPS = {
  //              hem (0=waist.. 1=crotch)  sleeve end (fraction of arm; 0=none)  neck: crew|turtle|v|scoop   extras
  tee:        { hem: 0.55, sleeve: 0.36, neck: 'crew', off: 0.006 },
  tank:       { hem: 0.5, sleeve: 0, neck: 'scoop', off: 0.004, strap: true },
  crop_top:   { hem: -0.15, sleeve: 0.34, neck: 'crew', off: 0.005 },
  long_sleeve:{ hem: 0.6, sleeve: 0.98, neck: 'crew', off: 0.006, cuff: true },
  sweater:    { hem: 0.75, sleeve: 0.98, neck: 'crew', off: 0.014, cuff: true, hemBand: true, collarBand: true },
  turtleneck: { hem: 0.55, sleeve: 0.98, neck: 'turtle', off: 0.007, cuff: true },
  hoodie:     { hem: 0.8, sleeve: 0.99, neck: 'crew', off: 0.018, cuff: true, hemBand: true, hood: true, pocket: true },
  blouse:     { hem: 0.5, sleeve: 0.55, neck: 'crew', off: 0.008, collar: true, bow: true },
  sailor_top: { hem: 0.35, sleeve: 0.42, neck: 'v', off: 0.008, sailor: true },
  shirt:      { hem: 0.7, sleeve: 0.98, neck: 'crew', off: 0.008, collar: true, cuff: true, buttons: true },
};
const neckY = (scan) => scan.dims.neckY - 0.012;

export function buildTop(scan, type, o = {}) {
  const sp = TOPS[type]; if (!sp) return [];
  const d = scan.dims, parts = []; const fit = o.fit || 'regular';
  const base = fitOff(fit, sp.off - 0.006);
  const yTop = type === 'turtleneck' ? neckY(scan) + 0.06 : neckY(scan) - 0.003;
  let yHem = lerp(d.waistY, d.crotchY, sp.hem) - (fit === 'oversized' ? 0.05 : fit === 'loose' ? 0.025 : 0);
  if (sp.hem < 0) yHem = lerp(d.waistY, d.chestY, -sp.hem * 1.2 + 0.1);
  const flare = fit === 'oversized' ? 0.35 : fit === 'loose' ? 0.18 : 0.05;
  const bodyOff = (y) => base + Math.max(0, d.chestY - y) * flare * 0.35;
  const rings = torsoRings(scan, yTop, yHem, 22, (y) => bodyOff(y) + (y > d.chestY + 0.02 ? 0.0 : 0));
  // neckline: pull top ring in / lower for scoop & v
  if (rings.length > 3) {
    const k = sp.neck;
    for (let i = 0; i < Math.min(3, rings.length); i++) {
      const f = 1 - i / 3;
      if (k === 'scoop') for (const p of rings[i]) { const a = Math.atan2(p.x - rings[i][0].x * 0, p.z); if (p.z > 0 && Math.abs(p.x) < 0.1) p.y -= 0.045 * f; }
      if (k === 'v') for (const p of rings[i]) { if (p.z > 0.0 && Math.abs(p.x) < 0.05) p.y -= (0.07 - Math.abs(p.x)) * 1.3 * f; }
    }
  }
  if (sp.strap) {
    // tank: cut the sleeve area by keeping only the torso; straps added below
  }
  parts.push(loftRings(rings, { role: 'main', uvU: 3, uvV: 2 }));
  if (sp.hemBand) { const hb = torsoRings(scan, yHem + 0.035, yHem - 0.002, 3, (y) => bodyOff(y) + 0.004); if (hb.length > 1) parts.push(loftRings(hb, { role: 'accent' })); }
  if (sp.collarBand || sp.collar || sp.turtle) {
    const cr = torsoRings(scan, yTop + 0.012, yTop - 0.02, 3, () => base + 0.012); if (cr.length > 1) parts.push(loftRings(cr, { role: 'accent' }));
  }
  if (sp.neck === 'turtle') { const cr = torsoRings(scan, yTop, yTop - 0.04, 3, () => base + 0.012); if (cr.length > 1) parts.push(loftRings(cr, { role: 'accent' })); }
  // sleeves
  if (sp.sleeve > 0) {
    const long = fit === 'oversized' ? 0.06 : fit === 'loose' ? 0.025 : 0;
    for (const side of ['L', 'R']) {
      const sl = limbTube(scan, side, 'arm', -0.07, sp.sleeve + (sp.sleeve > 0.9 ? long : 0), (t) => base + 0.004 + (fit === 'oversized' ? 0.012 * t : 0), { n: sp.sleeve > 0.9 ? 12 : 7, extraRegions: ['torso'] });
      if (sl) parts.push(sl);
      if (sp.cuff) { const c = limbTube(scan, side, 'arm', sp.sleeve - 0.07 + long, sp.sleeve + long, () => base + 0.008, { n: 3, role: 'accent' }); if (c) parts.push(c); }
    }
  }
  if (sp.strap) {
    for (const s of [1, -1]) {
      const sh = scan.J[(s > 0 ? 'left' : 'right') + 'UpperArm'], fb = frontBackZ(scan, d.chestY);
      const path = [V3(s * 0.055, yTop - 0.02, fb.front - 0.02), V3(s * 0.065, d.shoulderY + 0.02, fb.cz), V3(s * 0.062, yTop - 0.02, fb.back + 0.02)];
      parts.push(sweepEllipse(smoothPath(path, 10), 0.013, 0.004, { role: 'accent' }));
    }
  }
  if (sp.hood) parts.push(...hood(scan, base, yTop));
  if (sp.pocket) {
    const fb = frontBackZ(scan, lerp(yHem, d.waistY, 0.4));
    parts.push(ellipsoid(V3(0, lerp(yHem, d.waistY, 0.4), fb.front + base - 0.002), V3(0.085, 0.04, 0.018), { role: 'main', seg: 14, rings: 8 }));
  }
  if (sp.collar) parts.push(...collar(scan, yTop, base, 'accent'));
  if (sp.sailor) parts.push(...sailorCollar(scan, yTop, base));
  if (sp.buttons) parts.push(...buttons(scan, yTop - 0.02, yHem, base));
  if (sp.bow) parts.push(...bowAt(scan, yTop - 0.045, base, 0.03, 'accent'));
  return parts;
}

function smoothPath(pts, n) { return new THREE.CatmullRomCurve3(pts).getPoints(n); }

function hood(scan, base, yTop) {
  const fb = frontBackZ(scan, yTop), d = scan.dims; const hb = d.headBox; const hr = hb.isEmpty() ? 0.1 : (hb.max.x - hb.min.x) / 2;
  const c = V3(0, yTop + 0.035, fb.back + 0.0);
  const parts = [ellipsoid(c, V3(hr * 0.75, 0.075, 0.075 + base), { seg: 18, rings: 10, role: 'main' })];
  parts.push(ellipsoid(V3(0, yTop - 0.005, fb.front * 0.3 - 0.0), V3(hr * 0.55, 0.018, fb.front - fb.back > 0 ? (fb.front - fb.back) * 0.52 + base : 0.1), { seg: 18, rings: 6, role: 'accent' }));
  return parts;
}
function collar(scan, yTop, base, role) {
  const rings = torsoRings(scan, yTop + 0.016, yTop - 0.012, 3, () => base + 0.014);
  return rings.length > 1 ? [loftRings(rings, { role })] : [];
}
function sailorCollar(scan, yTop, base) {
  const d = scan.dims; const parts = [];
  /* A proper sailor collar: for every column round the neck the strip runs from the neckline (a V in front) down to
     an outer edge that is long at the back (the square flap), medium over the shoulders and thin in front.
     Heights are sampled from the body hull so it lies flat on the shoulders on any body shape. */
  const yHi = yTop + 0.012, yLo = yTop - 0.30, ROWS = 40;
  const ss = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const dense = torsoRings(scan, yHi, yLo, ROWS, (y) => base + 0.013 + 0.03 * ss(yTop + 0.01, yTop - 0.09, y));
  if (dense.length < 4) return parts;
  const R = dense.length;
  const T = 8, rings = [];
  for (let t = 0; t < T; t++) rings.push([]);
  for (let j = 0; j < dense[0].length; j++) {
    const ang = (j / dense[0].length) * TAU, af = Math.min(ang, TAU - ang);               // 0 = front, PI = back
    const top = yTop + 0.006 - 0.095 * Math.max(0, 1 - af / 0.5);                           // V neckline
    const wid = 0.026 + 0.045 * ss(0.15, 1.2, af) + 0.06 * ss(1.9, 2.9, af);                                          // strip width
    for (let t = 0; t < T; t++) {
      const y = top - (t / (T - 1)) * wid;
      const k = Math.min(R - 1.001, Math.max(0, ((yHi - y) / (yHi - yLo)) * (R - 1))), k0 = Math.floor(k), f = k - k0;
      const p = dense[k0][j].clone().lerp(dense[k0 + 1][j], f); p.y = y;
      // lift the outer edge a little so the collar rolls over the shoulder instead of sinking into the sleeve
      const dir = V3(p.x, 0, p.z); if (dir.lengthSq() > 1e-8) { dir.normalize(); p.addScaledVector(dir, 0.0045 * (t / (T - 1))); }
      rings[t].push(p);
    }
  }
  parts.push(loftRings(rings, { role: 'accent', uvU: 3, uvV: 1 }));
  const fb = frontBackZ(scan, yTop - 0.09);
  // little scarf knot where the V ends, with two short tails
  parts.push(...bowAt(scan, yTop - 0.095, base + 0.002, 0.03, 'main'));
  parts.push(ellipsoid(V3(0, yTop - 0.135, fb.front + base + 0.01), V3(0.011, 0.04, 0.006), { role: 'main', seg: 8, rings: 6 }));
  return parts;
}
function bowAt(scan, y, base, size, role) {
  const fb = frontBackZ(scan, y); const z = fb.front + base + 0.01; const q = (a) => new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), a);
  return [
    ellipsoid(V3(size * 0.9, y, z), V3(size, size * 0.55, size * 0.35), { q: q(0.35), role, seg: 12, rings: 8 }),
    ellipsoid(V3(-size * 0.9, y, z), V3(size, size * 0.55, size * 0.35), { q: q(-0.35), role, seg: 12, rings: 8 }),
    ellipsoid(V3(0, y, z + 0.004), V3(size * 0.38, size * 0.4, size * 0.3), { role, seg: 10, rings: 6 }),
  ];
}
function buttons(scan, y0, y1, base) {
  const out = [];
  const n = 5;
  for (let i = 0; i < n; i++) { const y = lerp(y0, y1 + 0.03, i / (n - 1)); const fb = frontBackZ(scan, y); out.push(ellipsoid(V3(0, y, fb.front + base + 0.002), V3(0.007, 0.007, 0.004), { role: 'accent', seg: 8, rings: 5 })); }
  return out;
}

/* =================== OUTERWEAR =================== */
const OUTERS = {
  leather_jacket: { hem: 0.1, sleeve: 0.99, off: 0.02, open: false, zip: true, collar: true, cuff: true },
  denim_jacket:   { hem: 0.2, sleeve: 0.99, off: 0.02, open: false, zip: false, buttons: true, collar: true, cuff: true },
  bomber_jacket:  { hem: 0.25, sleeve: 0.99, off: 0.026, open: false, zip: true, hemBand: true, cuff: true, collarBand: true },
  blazer:         { hem: 0.6, sleeve: 0.99, off: 0.016, open: true, collar: true, cuff: false, lapel: true },
  cardigan:       { hem: 0.8, sleeve: 0.99, off: 0.02, open: true, hemBand: true, cuff: true, collarBand: true },
  coat:           { hem: 2.1, sleeve: 1.0, off: 0.03, open: true, collar: true, cuff: true, lapel: true },
  open_hoodie:    { hem: 0.8, sleeve: 0.99, off: 0.026, open: true, hemBand: true, cuff: true, hood: true, zip: true },
};
export function buildOuter(scan, type, o = {}) {
  const sp = OUTERS[type]; if (!sp) return [];
  const d = scan.dims, parts = [], fit = o.fit || 'regular';
  const base = fitOff(fit, sp.off) - 0.006 + 0.006;
  const yTop = neckY(scan) - 0.002;
  let yHem = sp.hem > 1 ? d.crotchY - (sp.hem - 1) * 0.25 : lerp(d.waistY, d.crotchY, sp.hem);
  if (fit === 'oversized') yHem -= 0.04;
  const flare = fit === 'oversized' ? 0.4 : 0.12;
  const bodyOff = (y) => base + Math.max(0, d.chestY - y) * flare * 0.3;
  const rings = torsoRings(scan, yTop, yHem, 24, (y) => bodyOff(y));
  const gap = (j, i) => sp.open && (() => { const a = (j / N) * TAU; const w = 0.2 + 0.05 * (i / 24); return a < w || a > TAU - w; })();
  parts.push(loftRings(rings, { role: 'main', uvU: 3, uvV: 2, skipCols: sp.open ? (j, i) => { const a = ((j + 0.5) / N) * TAU; return a < 0.16 || a > TAU - 0.16; } : null }));
  // open-front edge trim
  if (sp.open && sp.hemBand !== false) {
    for (const s of [1, -1]) {
      const path = rings.map((r) => { const j = s > 0 ? 2 : N - 2; return r[j].clone().multiplyScalar(1); });
      parts.push(sweepEllipse(path, 0.007, 0.004, { role: 'accent', N: 6, capEnd: false, up: V3(0, 0, 1) }));
    }
  }
  if (sp.hemBand) { const hb = torsoRings(scan, yHem + 0.04, yHem - 0.002, 3, (y) => bodyOff(y) + 0.003); if (hb.length > 1) parts.push(loftRings(hb, { role: 'accent', skipCols: sp.open ? (j) => { const a = ((j + 0.5) / N) * TAU; return a < 0.16 || a > TAU - 0.16; } : null })); }
  for (const side of ['L', 'R']) {
    const sl = limbTube(scan, side, 'arm', -0.08, sp.sleeve + (fit === 'oversized' ? 0.06 : 0), (t) => base + 0.004 + (fit === 'oversized' ? 0.012 * t : 0), { n: 12, extraRegions: ['torso'] });
    if (sl) parts.push(sl);
    if (sp.cuff) { const e = fit === 'oversized' ? 0.06 : 0; const c = limbTube(scan, side, 'arm', sp.sleeve - 0.08 + e, sp.sleeve + e, () => base + 0.008, { n: 3, role: 'accent' }); if (c) parts.push(c); }
  }
  if (sp.collar || sp.lapel) {
    for (const s of [1, -1]) {
      const fb = frontBackZ(scan, yTop - 0.03);
      const a = V3(s * 0.02, yTop + 0.012, fb.front - 0.005), b = V3(s * 0.085, yTop - 0.015, fb.front - 0.008), c = V3(s * 0.035, yTop - (sp.lapel ? 0.14 : 0.075), fb.front + base * 0.6);
      parts.push(sweepEllipse(smoothPath([a, b, c], 8), (t) => 0.026 * (1 - t * 0.5), 0.006, { role: 'accent', N: 6, capEnd: true, up: V3(0, 0, 1) }));
    }
    parts.push(...collar(scan, yTop, base, 'accent'));
  }
  if (sp.collarBand) { const cr = torsoRings(scan, yTop + 0.012, yTop - 0.02, 3, () => base + 0.012); if (cr.length > 1) parts.push(loftRings(cr, { role: 'accent' })); }
  if (sp.zip && !sp.open) { const fb0 = frontBackZ(scan, yHem), path = []; for (let i = 0; i < 10; i++) { const y = lerp(yTop - 0.01, yHem + 0.01, i / 9); path.push(V3(0, y, frontBackZ(scan, y).front + bodyOff(y) + 0.003)); } parts.push(sweepEllipse(path, 0.006, 0.0035, { role: 'accent', N: 6 })); }
  if (sp.buttons) parts.push(...buttons(scan, yTop - 0.04, yHem, base));
  if (sp.hood) parts.push(...hood(scan, base, yTop));
  return parts;
}

/* =================== BOTTOMS =================== */
const LEG_END = { shorts: 0.4, short_shorts: 0.2, jeans: 1.04, pants: 1.04, leggings: 1.02, cargo_pants: 1.04 };
function waistLoft(scan, yTop, yBot, off, role = 'main', skip = null) {
  const rings = torsoRings(scan, yTop, yBot, 8, () => off);
  return rings.length > 1 ? loftRings(rings, { role, uvU: 3, uvV: 1 }) : null;
}
export function buildBottom(scan, type, o = {}) {
  const d = scan.dims, parts = [], fit = o.fit || 'regular';
  const skirts = { mini_skirt: { hem: 0.28, flare: 0.1 }, pleated_skirt: { hem: 0.2 + 0.45, flare: 0.2, pleats: true }, long_skirt: { hem: 3.1, flare: 0.18 } };
  const sk = skirts[type];
  if (sk) return buildSkirt(scan, { ...sk, fit, length: o.length });
  const end = LEG_END[type]; if (end === undefined) return [];
  const loose = type === 'leggings' ? 0 : type === 'cargo_pants' ? 0.03 : type === 'jeans' ? 0.01 : type === 'pants' ? 0.012 : 0.012;
  const base = fitOff(fit, 0.004) + loose - 0.006 + 0.004;
  const wTop = d.waistY + (type === 'short_shorts' ? -0.02 : 0.005);
  const w = waistLoft(scan, wTop, d.crotchY + 0.01, base + 0.004); if (w) parts.push(w);
  const band = waistLoft(scan, wTop, wTop - 0.025, base + 0.008, 'accent'); if (band && type !== 'leggings') parts.push(band);
  const flare = type === 'jeans' ? 0.012 : type === 'pants' ? 0.006 : type === 'cargo_pants' ? 0.01 : 0;
  for (const side of ['L', 'R']) {
    const t = limbTube(scan, side, 'leg', -0.03, end, (tt) => base + flare * tt, { n: end > 0.7 ? 12 : 7, extraRegions: ['torso'] });
    if (t) parts.push(t);
    if (type === 'jeans' && end > 1) { const c = limbTube(scan, side, 'leg', end - 0.06, end, () => base + flare + 0.003, { n: 3, role: 'accent' }); if (c) parts.push(c); }
    if (type === 'cargo_pants') {
      const P = limbPath(scan, side, 'leg'), p = pointOnPolyline(P, 0.3).p, sg = side === 'L' ? 1 : -1;
      parts.push(box(V3(p.x + sg * 0.065, p.y, p.z + 0.01), 0.03, 0.11, 0.11, { role: 'main' }));
    }
  }
  return parts;
}

function buildSkirt(scan, { hem, flare, pleats = false, fit = 'regular', length = null }) {
  const d = scan.dims, parts = [];
  const hipY = Math.min(d.hipsY - 0.01, d.waistY - 0.03); const yTop = d.waistY + 0.006;
  const hipH = sliceHull(scan, ['torso', 'legL', 'legR'], hipY, 0.025, N, { xLim: d.torsoHalfX + 0.05 }); if (!hipH) return [];
  const yHem = hem > 3 ? d.kneeY - (hem - 3) * 0.5 - 0.06 : hem > 0.6 ? lerp(d.crotchY, d.kneeY, hem - 0.6 + 0.05) : lerp(d.crotchY, d.crotchY - 0.14, hem / 0.6) ;
  const base = fitOff(fit, 0.006) - 0.002;
  const fl = flare * (fit === 'tight' ? 0.35 : fit === 'oversized' ? 1.5 : fit === 'loose' ? 1.2 : 1);
  const levels = 18, rings = [];
  for (let i = 0; i < levels; i++) {
    const t = i / (levels - 1), y = lerp(yTop, yHem, t);
    let ring;
    if (y >= hipY) { const h = torsoHull(scan, y) || hipH; ring = ringFromHull(h, y, base + 0.004); }
    else {
      const s = (hipY - y) / Math.max(0.05, hipY - yHem), extra = fl * (hipY - y) * (0.8 + 0.6 * Math.sin(Math.min(1, s * 1.2) * Math.PI / 2));
      ring = [];
      for (let j = 0; j < N; j++) {
        const a = (j / N) * TAU; let r = hipH.r[j] + base + 0.006 + extra;
        if (pleats) r *= 1 + 0.045 * s * Math.cos(a * 16);
        ring.push(V3(hipH.cx + Math.sin(a) * r, y, hipH.cz + Math.cos(a) * r));
      }
    }
    rings.push(ring);
  }
  parts.push(loftRings(rings, { role: 'main', wmode: 'skirt', uvU: 4, uvV: 2 }));
  const band = rings.slice(0, 3); parts.push(loftRings(band.map((r) => r.map((p) => p.clone().sub(V3(hipH.cx, 0, hipH.cz)).multiplyScalar(1.012).add(V3(hipH.cx, 0, hipH.cz)))), { role: 'accent', wmode: 'skirt' }));
  return parts;
}

/* =================== DRESSES (composed) =================== */
export function buildDress(scan, type, o = {}) {
  const parts = [];
  const strapless = (op) => buildTop(scan, 'tank', op);
  if (type === 'sundress') { parts.push(...buildTop(scan, 'tank', { ...o, fit: o.fit || 'regular' }), ...buildSkirt(scan, { hem: 0.55, flare: 0.22, fit: o.fit || 'regular' })); }
  else if (type === 'long_dress') { parts.push(...buildTop(scan, 'blouse', { ...o }), ...buildSkirt(scan, { hem: 3.1, flare: 0.2, fit: o.fit || 'regular' })); }
  else if (type === 'school_dress') { parts.push(...buildTop(scan, 'sailor_top', { ...o }), ...buildSkirt(scan, { hem: 0.65, flare: 0.2, pleats: true, fit: o.fit || 'regular' })); }
  return parts;
}

/* =================== LEGWEAR =================== */
export function buildLegwear(scan, type, o = {}) {
  const d = scan.dims, parts = [];
  const spec = { thigh_highs: [0.12, 1.0, true], knee_socks: [0.6, 1.0, true], ankle_socks: [0.93, 1.02, false], tights: [-0.05, 1.0, false] }[type];
  if (!spec) return [];
  const [f0, f1, band] = spec; const off = 0.0042;
  if (type === 'tights') { const w = waistLoft(scan, d.waistY + 0.0, d.crotchY + 0.0, off + 0.002); if (w) parts.push(w); }
  for (const side of ['L', 'R']) {
    const t = limbTube(scan, side, 'leg', f0, f1, () => off, { n: type === 'ankle_socks' ? 3 : 14, extraRegions: type === 'tights' ? ['torso', 'footL', 'footR'] : [], closeEnd: false });
    if (t) parts.push(t);
    if (band) { const b = limbTube(scan, side, 'leg', f0, f0 + (type === 'thigh_highs' ? 0.045 : 0.04), () => off + 0.0022, { n: 3, role: 'accent' }); if (b) parts.push(b); }
  }
  return parts;
}

/* =================== SHOES =================== */
const SHOE = { sneakers: { up: 0.055, boot: 0, sole: 0.014 }, boots: { up: 0.07, boot: 0.35, sole: 0.016 }, high_boots: { up: 0.07, boot: 0.82, sole: 0.016 }, loafers: { up: 0.04, boot: 0, sole: 0.01 }, sandals: { up: 0.012, boot: 0, sole: 0.01 } };
export function buildShoes(scan, type, o = {}) {
  const sp = SHOE[type]; if (!sp) return [];
  const d = scan.dims, parts = [];
  for (const side of ['L', 'R']) {
    const reg = ['foot' + side], pts = scan.regionPts[reg[0]]; if (!pts?.length) continue;
    const b = new THREE.Box3(); const { sk } = scan; for (const i of pts) b.expandByPoint(V3(sk.pos[i * 3], sk.pos[i * 3 + 1], sk.pos[i * 3 + 2]));
    const zB = b.min.z - 0.012, zT = b.max.z + 0.014, floorY = b.min.y - 0.004, ankleY = scan.J[(side === 'L' ? 'left' : 'right') + 'Foot'].y;
    const rings = []; const nR = 12;
    for (let i = 0; i < nR; i++) {
      const t = i / (nR - 1), z = lerp(zB, zT, t);
      // measure the foot cross-section (x,y) at this z via skin points
      let minX = 1e9, maxX = -1e9, maxY = -1e9, cnt = 0;
      for (const k of pts) { const pz = sk.pos[k * 3 + 2]; if (Math.abs(pz - z) < 0.014) { cnt++; minX = Math.min(minX, sk.pos[k * 3]); maxX = Math.max(maxX, sk.pos[k * 3]); maxY = Math.max(maxY, sk.pos[k * 3 + 1]); } }
      if (cnt < 2) { minX = b.min.x; maxX = b.max.x; maxY = lerp(floorY + 0.03, ankleY, 0.4); }
      const cx = (minX + maxX) / 2, hw = Math.max(0.018, (maxX - minX) / 2 + 0.006), top = Math.max(maxY + 0.008, floorY + 0.03) + (t < 0.3 ? sp.up * 0.5 * (1 - t / 0.3) + (type === 'sandals' ? 0 : 0.015) : 0);
      const taper = t > 0.88 ? Math.sqrt(Math.max(0, 1 - (t - 0.88) / 0.12)) : 1;
      const cy = (floorY + sp.sole + top) / 2, hh = Math.max(0.006, (top - floorY - sp.sole) / 2);
      rings.push(ellipseRing(V3(cx, cy, z), V3(1, 0, 0), V3(0, 1, 0), hw * taper + 0.001, hh * (type === 'sandals' ? 0.3 : 1), 18));
    }
    if (type !== 'sandals') parts.push(loftRings(rings, { role: 'main', capStart: true, capEnd: true, uvU: 2, uvV: 1, wmode: [[(side === 'L' ? 'left' : 'right') + 'Foot', 1]] }));
    // sole
    const srings = []; for (let i = 0; i < nR; i++) { const rr = rings[i], c = rr.reduce((s, p) => s.add(p), V3()).multiplyScalar(1 / rr.length); const hw = Math.abs(rr[0].x - c.x); srings.push(ellipseRing(V3(c.x, floorY + sp.sole / 2, c.z), V3(1, 0, 0), V3(0, 1, 0), hw + 0.003, sp.sole / 2 + 0.002, 14)); }
    parts.push(loftRings(srings, { role: type === 'loafers' ? 'dark' : 'accent', capStart: true, capEnd: true, wmode: [[(side === 'L' ? 'left' : 'right') + 'Foot', 1]] }));
    if (sp.boot > 0) { const t = limbTube(scan, side, 'leg', 1.0, 1.0 - sp.boot, () => 0.006, { n: 10, extraRegions: ['footL', 'footR'] }); if (t) parts.push(t); }
    if (type === 'sneakers' || type === 'sandals') { /* laces / straps */
      const j = scan.J[(side === 'L' ? 'left' : 'right') + 'Foot'];
      parts.push(ellipsoid(V3(j.x, floorY + 0.075, lerp(zB, zT, 0.45)), V3(0.026, 0.01, 0.045), { role: 'accent', seg: 10, rings: 6, wmode: [[(side === 'L' ? 'left' : 'right') + 'Foot', 1]] }));
    }
  }
  return parts;
}

/* =================== INNERWEAR (shown when a slot is set to 'none') =================== */
export function buildInnerTop(scan) {
  const d = scan.dims; const rings = torsoRings(scan, d.chestY + 0.045, d.chestY - 0.06, 6, () => 0.004);
  return rings.length > 1 ? [loftRings(rings, { role: 'main' })] : [];
}
export function buildInnerBottom(scan) {
  const d = scan.dims; const w = waistLoft(scan, d.hipsY + 0.015, d.crotchY + 0.005, 0.004);
  const parts = w ? [w] : [];
  for (const side of ['L', 'R']) { const t = limbTube(scan, side, 'leg', -0.03, 0.1, () => 0.004, { n: 4, extraRegions: ['torso'] }); if (t) parts.push(t); }
  return parts;
}

export const CLOTHES = { top: buildTop, outer: buildOuter, bottom: buildBottom, dress: buildDress, legwear: buildLegwear, shoes: buildShoes };
export const DEFAULT_COLORS = {
  top: ['#e9e9ee', '#2b2d3a'], outer: ['#2a2a30', '#b8b8c0'], bottom: ['#3a4a6b', '#d9d9de'], dress: ['#d94f6a', '#fff4f6'], legwear: ['#17171c', '#3a3a44'], shoes: ['#f2f2f2', '#d9544f'],
};
