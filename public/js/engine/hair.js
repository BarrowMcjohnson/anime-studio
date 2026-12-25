/* Generated hair: cap shaped from the measured head, bangs, hanging back mass, side locks, tails, bun, braid, spikes.
   Everything is real geometry in world rest space (see kit.js) and skinned to head / upper-chest bones. */
import * as THREE from 'three';
import { sliceHull } from './scan.js';
import { loftRings, sweepEllipse, ellipsoid, cone, V3 } from './kit.js';

const TAU = Math.PI * 2, N = 32;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** landmarks of the head, measured from the scan */
export function headFrame(scan) {
  const d = scan.dims, hb = d.headBox;
  const eyeY = d.eyes ? (d.eyes.L.y + d.eyes.R.y) / 2 : lerp(hb.min.y, hb.max.y, 0.45);
  const eyeZ = d.eyes ? (d.eyes.L.z + d.eyes.R.z) / 2 : hb.max.z;
  const topY = hb.max.y, chinY = hb.min.y;
  return { eyeY, eyeZ, topY, chinY, headH: topY - chinY, cx: (hb.min.x + hb.max.x) / 2, halfW: (hb.max.x - hb.min.x) / 2, napeY: d.neckY + 0.045, neckY: d.neckY };
}

/** cached head hull sampler: radius per column at an arbitrary height */
function headSampler(scan, F) {
  const cache = new Map();
  const at = (k) => { // k = level index (1 cm)
    if (cache.has(k)) return cache.get(k);
    const h = sliceHull(scan, ['head'], k * 0.01, 0.012, N); cache.set(k, h); return h;
  };
  // reference level for the dome
  const yD = F.topY - 0.05; const hD = at(Math.round(yD / 0.01)) || at(Math.round((F.topY - 0.09) / 0.01));
  return (y, j) => {
    if (y > yD || !hD) { // dome above the last measured ring
      const base = hD || { r: new Float32Array(N).fill(F.halfW), cx: F.cx, cz: scan.dims.headCenter.z };
      const s = Math.sqrt(Math.max(0, 1 - ((y - yD) / Math.max(0.01, F.topY - yD)) ** 2));
      return { r: base.r[j] * (0.35 + 0.65 * s) * (y > F.topY ? 0 : 1), cx: base.cx, cz: base.cz };
    }
    const f = y / 0.01, k0 = Math.floor(f), k1 = k0 + 1, t = f - k0;
    let a = at(k0), b = at(k1); a = a || b; b = b || a;
    if (!a) return { r: F.halfW, cx: F.cx, cz: scan.dims.headCenter.z };
    return { r: lerp(a.r[j], b.r[j], t), cx: lerp(a.cx, b.cx, t), cz: lerp(a.cz, b.cz, t) };
  };
}

const bodyHull = (scan, y) => {
  const d = scan.dims;
  return sliceHull(scan, ['torso', 'neck', 'armL', 'armR'], y, 0.013, N, { xLim: d.torsoHalfX + 0.012 }) || sliceHull(scan, ['torso', 'neck'], y, 0.03, N);
};

const STYLES = {
  buzz:          { off: 0.004, side: 0.05, back: 0.09, bangs: 'hairline' },
  short:         { off: 0.013, side: 0.0, back: 0.03, bangs: true, volume: 1 },
  spiky:         { off: 0.013, side: 0.0, back: 0.03, bangs: true, spikes: true },
  undercut:      { off: 0.014, side: 0.055, back: 0.08, bangs: true, volume: 1.3 },
  bob:           { off: 0.014, side: -0.035, back: -0.02, bangs: true, mass: { end: 'jaw', curl: 0.14 } },
  medium:        { off: 0.014, side: -0.035, back: -0.02, bangs: true, mass: { end: 'shoulder' }, locks: 'short' },
  long:          { off: 0.014, side: -0.035, back: -0.02, bangs: true, mass: { end: 'chest' }, locks: 'long' },
  very_long:     { off: 0.014, side: -0.035, back: -0.02, bangs: true, mass: { end: 'waist' }, locks: 'long' },
  ponytail:      { off: 0.013, side: -0.005, back: 0.03, bangs: true, tail: { kind: 'low', len: 0.34 } },
  high_ponytail: { off: 0.013, side: -0.005, back: 0.045, bangs: true, tail: { kind: 'high', len: 0.42 } },
  side_ponytail: { off: 0.013, side: -0.005, back: 0.03, bangs: true, tail: { kind: 'side', len: 0.34 } },
  twin_tails:    { off: 0.013, side: -0.005, back: 0.03, bangs: true, twin: { kind: 'high', len: 0.5 } },
  low_twin_tails:{ off: 0.013, side: -0.005, back: 0.03, bangs: true, twin: { kind: 'low', len: 0.36 } },
  bun:           { off: 0.013, side: -0.005, back: 0.04, bangs: true, bun: true },
  braid:         { off: 0.013, side: -0.005, back: 0.03, bangs: true, braid: true },
};

/** ombré colour function along height of a hanging part */
const ombre = (main, tip) => {
  if (!tip) return null; const a = new THREE.Color(main), b = new THREE.Color(tip);
  return (t) => { const k = smooth(0.35, 0.95, t); const c = a.clone().lerp(b, k); return [c.r, c.g, c.b]; };
};

export function buildHair(scan, style, o = {}) {
  const sp = STYLES[style]; if (!sp) return [];
  const d = scan.dims, F = headFrame(scan), parts = [], bangs = o.bangs ?? 'straight';
  const hs = headSampler(scan, F);
  const lenMul = { short: 0.8, medium: 1, long: 1.15, very_long: 1.3 }[o.length] ?? 1;
  const ob = ombre(o.color || '#888888', o.tip);
  const gopt = o.tip ? { gradient: o.tip } : undefined;
  const off = sp.off * (o.volume ?? 1);

  /* ---------- cap + bangs ---------- */
  const eyeY = F.eyeY;
  const hairline = eyeY + 0.075;
  const bangFloor = (x) => {
    switch (bangs) {
      case 'none': return hairline;
      case 'straight': return eyeY + 0.028;
      case 'side': return lerp(eyeY + 0.0, eyeY + 0.06, smooth(-0.07, 0.06, x));
      case 'parted': return lerp(eyeY + 0.025, eyeY + 0.08, Math.exp(-((x / 0.03) ** 2)));
      case 'long_sides': return eyeY + 0.03;
      default: return eyeY + 0.03;
    }
  };
  const sideY = eyeY - 0.03 + sp.side, backY = F.napeY + sp.back - 0.0;
  const floorAt = (j, cx) => {
    const a = (j / N) * TAU, af = Math.abs(((a + Math.PI) % TAU) - Math.PI); // 0 = front, π = back
    const x = Math.sin(a) * F.halfW;
    const front = sp.bangs === 'hairline' ? hairline : sp.bangs ? bangFloor(x) : hairline;
    if (af < 0.9) return lerp(front, sideY, smooth(0.45, 0.9, af) * 0.55 + (af > 0.7 ? 0.2 : 0));
    if (af < 1.75) return lerp(lerp(front, sideY, 0.75), sideY, smooth(0.9, 1.5, af));
    return lerp(sideY, backY, smooth(1.75, 2.7, af));
  };
  const levels = 14, rings = [];
  const topY = F.topY + off * 0.8;
  for (let i = 0; i < levels; i++) {
    const t = i / (levels - 1), ring = [];
    for (let j = 0; j < N; j++) {
      const yb = floorAt(j);
      const y = lerp(topY, yb, Math.pow(t, 0.92));
      const h = hs(y, j); const a = (j / N) * TAU;
      const crown = 1 + (sp.volume ? 0.06 * (sp.volume) * Math.sin(Math.min(1, (1 - t) * 3) * Math.PI / 2) : 0.03 * (1 - t));
      const r = Math.max(0.001, h.r * crown + off + (t < 0.06 ? 0 : 0.004));
      ring.push(V3(h.cx + Math.sin(a) * r, y, h.cz + Math.cos(a) * r));
    }
    rings.push(ring);
  }
  parts.push(loftRings(rings, { role: 'main', wmode: 'hair', uvU: 3, uvV: 1, colorFn: null, opts: { ring: true, ...(gopt || {}) } }));
  // fringe tips: a second thinner layer on the front for a layered look
  if (sp.bangs && sp.bangs !== 'hairline' && bangs !== 'none') {
    const r2 = [];
    for (let i = 0; i < 4; i++) {
      const t = i / 3, ring = [];
      for (let j = 0; j < N; j++) {
        const a = (j / N) * TAU, af = Math.abs(((a + Math.PI) % TAU) - Math.PI);
        const fl = bangFloor(Math.sin(a) * F.halfW) - 0.018 - 0.01 * Math.cos(j * 5);
        const yTop = bangFloor(Math.sin(a) * F.halfW) + 0.045; const y = lerp(yTop, fl, t); const h = hs(Math.min(y, F.topY - 0.06), j);
        const r = h.r + off + 0.009 + 0.004 * t;
        ring.push(af < 0.62 ? V3(h.cx + Math.sin(a) * r, y, h.cz + Math.cos(a) * r) : V3(h.cx + Math.sin(a) * (h.r + off), yTop, h.cz + Math.cos(a) * (h.r + off)));
      }
      r2.push(ring);
    }
    parts.push(loftRings(r2, { role: 'main', wmode: 'hair', uvU: 3, uvV: 1, opts: gopt, skipCols: (j) => { const a = ((j + 0.5) / N) * TAU, af = Math.abs(((a + Math.PI) % TAU) - Math.PI); return af > 0.6; } }));
  }

  /* ---------- hanging back mass ---------- */
  if (sp.mass) {
    const endY = ({ jaw: eyeY - 0.115, shoulder: d.neckY - 0.1, chest: d.waistY + 0.13, waist: d.waistY - 0.12 })[sp.mass.end];
    const yEnd = sp.mass.end === 'jaw' ? endY : lerp(d.neckY + 0.03, endY, lenMul > 1 ? 1 + (lenMul - 1) * 0.5 : lenMul);
    const yStart = backY + 0.03; const nL = 16; const rg = [];
    for (let i = 0; i < nL; i++) {
      const t = i / (nL - 1), ring = []; const yBase = lerp(yStart, yEnd, t);
      const hb = yBase < d.neckY + 0.03 ? bodyHull(scan, yBase) : null;
      for (let j = 0; j < N; j++) {
        const ph = j * 0.5 + 0.17 * Math.sin(j * 1.7), tooth = 1 - Math.abs(2 * (ph - Math.floor(ph)) - 1);             // pointed locks along the hem
        const y = lerp(yStart, yEnd - (sp.mass.end === 'jaw' ? 0.02 : 0.055) * tooth, t);
        const a = (j / N) * TAU; const hh = hs(Math.max(F.eyeY - 0.06, Math.min(y, F.eyeY)), j);
        let r = hh.r + off + 0.006 + 0.03 * smooth(F.napeY + 0.08, F.napeY - 0.02, y), cx = hh.cx, cz = hh.cz;
        if (hb) { const k = smooth(d.neckY + 0.03, d.neckY - 0.1, y); r = lerp(r, hb.r[j] + 0.05 + 0.09 * clamp01((d.chestY - y) / 0.45) + 0.012 * t, k); cx = lerp(cx, hb.cx, k); cz = lerp(cz, hb.cz, k); }
        const af = Math.abs(((a + Math.PI) % TAU) - Math.PI); const sideShrink = 1 - 0.12 * smooth(1.1, 2.0, af) * 0;
        r *= sideShrink * (1 - (sp.mass.curl || 0) * Math.pow(t, 2.2) * 2.2) * (1 + 0.02 * Math.sin(j * 3));
        ring.push(V3(cx + Math.sin(a) * r, y, cz + Math.cos(a) * r));
      }
      rg.push(ring);
    }
    parts.push(loftRings(rg, { role: 'main', wmode: 'hair', uvU: 3, uvV: 1, opts: gopt, skipCols: (j) => { const a = ((j + 0.5) / N) * TAU, af = Math.abs(((a + Math.PI) % TAU) - Math.PI); return af < 1.2; } }));
  }

  /* ---------- side locks framing the face ---------- */
  const lockLen = sp.locks ? (sp.locks === 'long' ? d.chestY - 0.06 : d.neckY - 0.1) : (bangs === 'long_sides' ? eyeY - 0.17 : null);
  if (lockLen) for (const s of [1, -1]) {
    const path = [];
    for (let i = 0; i < 15; i++) {
      const t = i / 14, y = lerp(eyeY + 0.035, lockLen, t);
      const hb = y < d.neckY + 0.02 ? bodyHull(scan, y) : null; const hh = hs(Math.max(F.eyeY - 0.06, Math.min(y, F.eyeY)), Math.round(N / 4 * (s > 0 ? 1 : 3)) % N);
      let x = s * (F.halfW + off + 0.012 + 0.006 * t), z = hh.cz + 0.045;
      if (hb) { const k = smooth(d.neckY + 0.05, d.neckY - 0.16, y); x = lerp(x, s * Math.max(Math.abs(x), 0.06 + 0.4 * (hb.maxX - hb.minX) / 2 * 0.0 + 0.085), k); z = lerp(z, hb.cz + hb.r[0] * 0.7 + 0.02, k); }
      path.push(V3(x, y, z));
    }
    parts.push(sweepEllipse(path, (t) => 0.021 * Math.pow(1 - t, 0.55) * (t < 0.1 ? 0.7 + t * 3 : 1) + 0.002, (t) => 0.016 * (1 - 0.6 * t) + 0.002, { N: 10, role: 'main', wmode: 'hair', capEnd: true, up: V3(1, 0, 0), opts: gopt }));
  }

  /* ---------- tails / bun / braid / spikes ---------- */
  const back = (y) => { const h = hs(y, N / 2); return V3(h.cx, y, h.cz - h.r - off); };
  const tailPath = (start, dir, len, sway) => { // curved hanging strand
    const pts = []; const n = 12;
    for (let i = 0; i < n; i++) { const t = i / (n - 1); pts.push(start.clone().add(V3(dir.x * len * t + sway * Math.sin(t * Math.PI) * 0.4, -len * Math.pow(t, 0.9) * (dir.y ? 1 : 1), dir.z * len * (t < 0.3 ? t : 0.3 + (t - 0.3) * 0.3)))); }
    return pts;
  };
  const strand = (start, len, sx, kind) => {
    // one fat central lock + two thinner side locks of different length, each tapering to a point (reads as hair, not a ribbon)
    const lock = (dx, dz, l, wid, thick) => {
      const path = tailPath(start.clone().add(V3(dx, 0, dz)), V3(sx + dx * 4, -1, -0.5), l, sx * 0.05 + dx * 0.6);
      parts.push(sweepEllipse(path, (t) => wid * (t < 0.12 ? 0.8 + t * 1.7 : 1 - 0.18 * t) * (t > 0.6 ? Math.max(0.04, 1 - (t - 0.6) / 0.4) : 1) + 0.002, (t) => thick * (1 - 0.3 * t) * (t > 0.7 ? Math.max(0.1, 1 - (t - 0.7) / 0.3) : 1) + 0.002, { N: 10, role: 'main', wmode: 'hair', capEnd: true, capStart: true, up: V3(1, 0, 0), opts: gopt }));
    };
    lock(0, 0, len, 0.034, 0.031);
    lock(-0.022, 0.006, len * 0.82, 0.022, 0.022);
    lock(0.022, 0.006, len * 0.9, 0.022, 0.022);
    const tie = tailPath(start, V3(sx, -1, -0.5), len, sx * 0.05).slice(0, 2);
    parts.push(sweepEllipse(tie, 0.024, 0.024, { N: 8, role: 'accent', wmode: 'hair', capEnd: true, up: V3(1, 0, 0) })); // hair tie
  };
  if (sp.tail) {
    const k = sp.tail.kind; const y0 = k === 'high' ? F.eyeY + 0.12 : F.napeY + 0.1;
    const st = back(y0); if (k === 'side') { st.x += 0.075; st.y -= 0.03; st.z += 0.03; }
    strand(st, sp.tail.len * lenMul, k === 'side' ? 0.3 : 0, k);
  }
  if (sp.twin) for (const s of [1, -1]) {
    const y0 = sp.twin.kind === 'high' ? F.eyeY + 0.1 : F.napeY + 0.09;
    const h = hs(y0, s > 0 ? 8 : 24); const st = V3(h.cx + s * (h.r + off + 0.012), y0, h.cz - 0.025);
    strand(st, sp.twin.len * lenMul, s * 0.2, 'twin');
  }
  if (sp.bun) {
    const st = back(F.eyeY + 0.135); parts.push(ellipsoid(V3(st.x, st.y + 0.02, st.z + 0.03), V3(0.052, 0.05, 0.05), { role: 'main', wmode: 'hair', seg: 16, rings: 10 }));
    parts.push(ellipsoid(V3(st.x, st.y - 0.005, st.z + 0.034), V3(0.058, 0.014, 0.056), { role: 'accent', wmode: 'hair', seg: 16, rings: 6 }));
  }
  if (sp.braid) {
    let y = F.napeY + 0.06; const st = back(y); const path = [];
    for (let i = 0; i < 14; i++) { const t = i / 13; path.push(V3(st.x + Math.sin(t * 14) * 0.006, st.y - t * (F.napeY - d.chestY + 0.37 + 0.0) * -0 - t * 0.46 * lenMul, st.z - 0.01 - 0.05 * Math.sin(Math.min(1, t * 2) * Math.PI / 2) * 0.5 + 0.0)); }
    for (let i = 0; i < path.length; i++) { const bd = bodyHull(scan, path[i].y); if (bd) path[i].z = Math.max(bd.cz - bd.r[N / 2] - 0.03, Math.min(path[i].z, path[i].z)); }
    for (let i = 0; i < path.length - 1; i++) parts.push(ellipsoid(path[i], V3(0.03 * (1 - i / 22), 0.032, 0.028), { role: 'main', wmode: 'hair', seg: 10, rings: 6, opts: gopt }));
    parts.push(ellipsoid(path[path.length - 1].clone().add(V3(0, -0.008, 0)), V3(0.02, 0.026, 0.02), { role: 'accent', wmode: 'hair', seg: 8, rings: 5 }));
  }
  if (sp.spikes) {
    const cz = d.headCenter.z;
    for (let k = 0; k < 11; k++) {
      const a = (k / 11) * TAU, af = Math.abs(((a + Math.PI) % TAU) - Math.PI);
      const y = F.topY - 0.045 - (k % 2) * 0.02, h = hs(y, Math.round((a / TAU) * N) % N);
      const base = V3(h.cx + Math.sin(a) * (h.r * 0.92), y, h.cz + Math.cos(a) * (h.r * 0.92));
      const dir = V3(Math.sin(a) * 0.75, 0.55 + (k % 3) * 0.1, Math.cos(a) * 0.75 * (af < 1 ? 1.1 : 0.8)).normalize();
      parts.push(cone(base, dir, 0.032, 0.002, 0.075 + (k % 3) * 0.015, { role: 'main', wmode: 'hair', seg: 8 }));
    }
    for (const [x, z, h] of [[0, 0.02, 0.1], [0.045, 0.0, 0.085], [-0.045, 0.0, 0.085], [0, -0.04, 0.08]]) parts.push(cone(V3(x, F.topY - 0.02, cz + z), V3(x * 2, 1, z * 2).normalize(), 0.035, 0.002, h, { role: 'main', wmode: 'hair', seg: 8 }));
  }
  return parts;
}
export const HAIR_BUILD_STYLES = Object.keys(STYLES);
