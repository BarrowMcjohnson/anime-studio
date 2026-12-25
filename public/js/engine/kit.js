/* Geometry kit for procedural garments: parts are plain data { role, pos[], uv[], idx[], col[]?, wmode } in WORLD rest space.
   assemble() turns parts into skinned MToon meshes bound to the character's garment skeleton. */
import * as THREE from 'three';
import { MToonMaterial, MToonMaterialOutlineWidthMode } from '@pixiv/three-vrm';
import { nearestSkin } from './scan.js';

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;

export class Part {
  constructor(role = 'main', wmode = 'nearest', opts = {}) { this.role = role; this.wmode = wmode; this.pos = []; this.uv = []; this.idx = []; this.col = null; this.opts = opts; }
  get count() { return this.pos.length / 3; }
}

/** Loft rings (arrays of Vector3, equal length N) into a tube. Adds N+1 columns for a clean uv seam. */
export function loftRings(rings, { role = 'main', wmode = 'nearest', capStart = false, capEnd = false, uvU = 1, uvV = 1, flip = false, skipCols = null, colorFn = null, opts } = {}) {
  const part = new Part(role, wmode, opts); const R = rings.length, N = rings[0].length;
  if (colorFn) part.col = [];
  let len = 0; const lens = [0];
  for (let i = 1; i < R; i++) { len += rings[i][0].distanceTo(rings[i - 1][0]); lens.push(len); }
  for (let i = 0; i < R; i++) for (let j = 0; j <= N; j++) {
    const p = rings[i][j % N]; part.pos.push(p.x, p.y, p.z);
    part.uv.push((j / N) * uvU, (lens[i] / (len || 1)) * uvV);
    if (colorFn) part.col.push(...colorFn(i / (R - 1), j / N));
  }
  const W = N + 1;
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < N; j++) {
    if (skipCols && skipCols(j, i)) continue;
    const a = i * W + j, b = a + 1, c = a + W, d = c + 1;
    if (flip) part.idx.push(a, b, c, b, d, c); else part.idx.push(a, c, b, b, c, d);
  }
  const cap = (ring, ri, up) => {
    const c = ring.reduce((s, p) => s.add(p), V3()).multiplyScalar(1 / N); const ci = part.count;
    part.pos.push(c.x, c.y, c.z); part.uv.push(0.5, up ? 1 : 0); if (part.col) part.col.push(...part.col.slice(ri * W * 3, ri * W * 3 + 3));
    // outward direction = away from the neighbouring ring; pick the winding whose normal points that way
    const nb = rings[up ? R - 2 : 1] || ring; const nc = nb.reduce((s, p) => s.add(p), V3()).multiplyScalar(1 / N);
    const out = c.clone().sub(nc);
    const nrm = V3().crossVectors(ring[1].clone().sub(ring[0]), c.clone().sub(ring[0]));
    const flipC = nrm.dot(out) < 0;
    for (let j = 0; j < N; j++) { const a = ri * W + j, b = a + 1; if (!flipC) part.idx.push(a, b, ci); else part.idx.push(b, a, ci); }
  };
  if (capStart) cap(rings[0], 0, false);
  if (capEnd) cap(rings[R - 1], R - 1, true);
  return part;
}

/** Ring of N points on an ellipse in the plane (U,V) around c: radii a (U) and b (V) */
export function ellipseRing(c, U, V, a, b, N, out = []) {
  for (let j = 0; j < N; j++) { const t = (j / N) * TAU; out.push(c.clone().addScaledVector(U, Math.cos(t) * a).addScaledVector(V, Math.sin(t) * b)); }
  return out;
}

/** Sweep an elliptical profile along a path. width(s), thick(s) in metres; s in 0..1 along the path. */
export function sweepEllipse(path, width, thick, { N = 10, up = V3(0, 0, 1), role = 'main', wmode = 'nearest', capEnd = true, capStart = false, colorFn = null, opts } = {}) {
  const rings = []; const T = V3(); const U = V3(); const Vv = V3();
  for (let i = 0; i < path.length; i++) {
    const s = i / (path.length - 1);
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
    T.subVectors(b, a).normalize();
    U.copy(up).addScaledVector(T, -up.dot(T)); if (U.lengthSq() < 1e-6) U.set(1, 0, 0).addScaledVector(T, -T.x); U.normalize();
    Vv.crossVectors(T, U).normalize();
    const w = typeof width === 'function' ? width(s) : width, t = typeof thick === 'function' ? thick(s) : thick;
    rings.push(ellipseRing(path[i], U, Vv, Math.max(1e-4, w), Math.max(1e-4, t), N));
  }
  return loftRings(rings, { role, wmode, capStart, capEnd, colorFn, opts });
}

/** Spheroid at c with radii r (Vector3), optional rotation quaternion. */
export function ellipsoid(c, r, { seg = 16, rings = 10, q = null, role = 'main', wmode = 'nearest', thetaMax = Math.PI, colorFn = null, skip = null, opts } = {}) {
  const part = new Part(role, wmode, opts); if (colorFn) part.col = [];
  const p = V3();
  for (let i = 0; i <= rings; i++) {
    const th = (i / rings) * thetaMax;
    for (let j = 0; j <= seg; j++) {
      const ph = (j / seg) * TAU;
      p.set(Math.sin(th) * Math.sin(ph) * r.x, Math.cos(th) * r.y, Math.sin(th) * Math.cos(ph) * r.z);
      if (q) p.applyQuaternion(q);
      part.pos.push(c.x + p.x, c.y + p.y, c.z + p.z); part.uv.push(j / seg, i / rings);
      if (colorFn) part.col.push(...colorFn(i / rings, j / seg));
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
    if (skip && skip(i / rings * thetaMax, (j + 0.5) / seg * TAU)) continue;
    const a = i * (seg + 1) + j, b = a + 1, cc = a + seg + 1, d = cc + 1; part.idx.push(a, b, cc, b, d, cc);
  }
  return part;
}

/** Cone/frustum along direction dir from base centre. */
export function cone(base, dir, r0, r1, len, { seg = 10, role = 'main', wmode = 'nearest', cap = true, up = V3(0, 0, 1), opts } = {}) {
  const T = dir.clone().normalize(); const U = up.clone().addScaledVector(T, -up.dot(T)); if (U.lengthSq() < 1e-6) U.set(1, 0, 0); U.normalize();
  const Vv = V3().crossVectors(T, U);
  const rings = [ellipseRing(base, U, Vv, r0, r0, seg), ellipseRing(base.clone().addScaledVector(T, len), U, Vv, Math.max(r1, 1e-4), Math.max(r1, 1e-4), seg)];
  return loftRings(rings, { role, wmode, capStart: cap, capEnd: cap, opts });
}

/** Rounded-ish box (just a box with small bevel via ellipsoid-like corners is overkill): axis-aligned box in a frame. */
export function box(c, sx, sy, sz, { q = null, role = 'main', wmode = 'nearest', opts } = {}) {
  const part = new Part(role, wmode, opts); const h = [sx / 2, sy / 2, sz / 2];
  const faces = [[0, 1, 1], [0, -1, 1], [1, 1, 1], [1, -1, 1], [2, 1, 1], [2, -1, 1]];
  for (const [ax, sg] of faces) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3; const base = part.count;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = [0, 0, 0]; p[ax] = sg * h[ax]; p[u] = a * h[u]; p[v] = b * h[v];
      const pv = V3(...p); if (q) pv.applyQuaternion(q); part.pos.push(c.x + pv.x, c.y + pv.y, c.z + pv.z); part.uv.push((a + 1) / 2, (b + 1) / 2);
    }
    if (sg > 0) part.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); else part.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  return part;
}

/** Arc/torus segment: ring tube following a circle arc. */
export function torusArc(c, R, tube, a0, a1, { plane = 'xz', seg = 28, tseg = 8, role = 'main', wmode = 'nearest', scale = [1, 1], opts } = {}) {
  const path = [];
  for (let i = 0; i <= seg; i++) {
    const a = a0 + (a1 - a0) * (i / seg); const x = Math.sin(a) * R * scale[0], y = Math.cos(a) * R * scale[1];
    path.push(plane === 'xz' ? c.clone().add(V3(x, 0, y)) : plane === 'xy' ? c.clone().add(V3(x, y, 0)) : c.clone().add(V3(0, y, x)));
  }
  return sweepEllipse(path, tube, tube, { N: tseg, role, wmode, capEnd: true, capStart: true, up: plane === 'xz' ? V3(0, 1, 0) : V3(0, 0, 1), opts });
}

/* ---------------- skin weights ---------------- */
function wBones(scan, list) { // list: [[boneName, w],...] → {idx[4], w[4]}
  const arr = list.filter(([n]) => scan.nameIndex[n] !== undefined).sort((a, b) => b[1] - a[1]).slice(0, 4);
  if (!arr.length) return { idx: [scan.nameIndex.hips, 0, 0, 0], w: [1, 0, 0, 0] };
  const tot = arr.reduce((s, e) => s + e[1], 0);
  const idx = [0, 0, 0, 0], w = [0, 0, 0, 0];
  arr.forEach(([n, ww], i) => { idx[i] = scan.nameIndex[n]; w[i] = ww / tot; });
  return { idx, w };
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Analytic skirt weights: hips at the waist, blending into the upper legs by depth + side. */
function skirtWeights(scan, p) {
  const J = scan.J, d = scan.dims;
  const depth = smooth(d.hipsY + 0.02, d.crotchY - 0.05, p.y);          // 0 at waist → 1 below crotch
  const side = smooth(-0.025, 0.025, p.x);                               // 1 = left leg (+x)
  const legL = depth * side, legR = depth * (1 - side);
  const lower = smooth(d.crotchY - 0.12, d.kneeY + 0.05, p.y);
  return wBones(scan, [['hips', 1 - depth], ['leftUpperLeg', legL * (1 - lower * 0.35)], ['rightUpperLeg', legR * (1 - lower * 0.35)], ['leftLowerLeg', legL * lower * 0.35], ['rightLowerLeg', legR * lower * 0.35]]);
}
/** Hair weights: head, with the lower hanging part following neck/chest. */
function hairWeights(scan, p) {
  const d = scan.dims; const k = smooth(d.neckY + 0.02, d.neckY - 0.22, p.y);
  return wBones(scan, [['head', 1 - k], ['upperChest', k * 0.55 + 1e-4], ['chest', k * 0.45 + 1e-4]]);
}

/* ---------------- assemble parts → skinned meshes ---------------- */
const SHADE = (c) => c.clone().multiplyScalar(0.62);
export function makeMaterials({ color = '#cccccc', role = 'main', pattern = 'plain', accent = '#ffffff', gradient = null, strands = false, ring = false, fabric = null, opacity = 1, vertexColors = false, emissive = null, outline = '#1b1722', outlineWidth = 0.0014, side = THREE.DoubleSide }) {
  const col = new THREE.Color(color);
  const mk = (isOutline) => new MToonMaterial({
    color: vertexColors || gradient ? new THREE.Color(1, 1, 1) : col.clone(), shadeColorFactor: vertexColors ? new THREE.Color(0.62, 0.62, 0.66) : gradient ? new THREE.Color(0.66, 0.64, 0.7) : SHADE(col),
    shadingToonyFactor: 0.88, shadingShiftFactor: -0.12, giEqualizationFactor: 0.9,
    outlineWidthMode: MToonMaterialOutlineWidthMode.WorldCoordinates, outlineWidthFactor: isOutline ? outlineWidth : 0, outlineColorFactor: new THREE.Color(outline), outlineLightingMixFactor: 0.5,
    isOutline, side: isOutline ? THREE.BackSide : side, transparent: opacity < 1, opacity, vertexColors, emissive: emissive ? new THREE.Color(emissive) : undefined,
    shadeMultiplyTexture: fabric && !gradient && pattern === 'plain' ? fabricTexture(fabric) : gradient ? (strands ? hairTexture(gradient[0], gradient[1], ring) : gradientTexture(gradient[0], gradient[1])) : undefined,
    map: fabric && !gradient && pattern === 'plain' ? fabricTexture(fabric) : gradient ? (strands ? hairTexture(gradient[0], gradient[1], ring) : gradientTexture(gradient[0], gradient[1])) : pattern !== 'plain' && role === 'main' ? patternTexture(pattern, color, accent) : undefined,
  });
  if (pattern !== 'plain' && role === 'main') { /* tint handled by texture */ }
  return outlineWidth > 0 ? [mk(false), mk(true)] : [mk(false)];
}
const patCache = new Map();
/** vertical ombré: uv.v = 0 at the root, 1 at the tip */
export function gradientTexture(root, tip) {
  const key = 'g' + root + tip; if (patCache.has(key)) return patCache.get(key);
  const c = document.createElement('canvas'); c.width = 4; c.height = 128; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 128, 0, 0); gr.addColorStop(0, root); gr.addColorStop(0.35, root); gr.addColorStop(0.95, tip); gr.addColorStop(1, tip);
  g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  patCache.set(key, t); return t;
}
/** Anime hair: root→tip colour (ombré aware), fine vertical strand streaks that fade at the tips, and (cap only) the glossy "angel ring". */
export function hairTexture(root, tip, ring = false) {
  const key = 'h' + root + tip + (ring ? 'r' : ''); if (patCache.has(key)) return patCache.get(key);
  const W = 256, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, root); gr.addColorStop(0.35, root); gr.addColorStop(0.95, tip); gr.addColorStop(1, tip);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let x = 0; x < W;) {           // streaks: wrap-safe because we also draw them shifted by -W
    const w = 2 + rnd() * 7, dark = rnd() < 0.55, a = 0.07 + rnd() * 0.15, len = 0.55 + rnd() * 0.45;
    const lg = g.createLinearGradient(0, 0, 0, H * len); const col = dark ? '0,0,0' : '255,255,255';
    lg.addColorStop(0, `rgba(${col},${a})`); lg.addColorStop(0.85, `rgba(${col},${a * 0.8})`); lg.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = lg; g.fillRect(x, 0, w, H * len); x += w + rnd() * 5;
  }
  if (ring) {                           // glossy band across the crown
    const hl = g.createLinearGradient(0, H * 0.14, 0, H * 0.46); hl.addColorStop(0, 'rgba(255,255,255,0)'); hl.addColorStop(0.5, 'rgba(255,255,255,0.42)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hl; g.fillRect(0, 0, W, H);
    const sh = g.createLinearGradient(0, H * 0.55, 0, H * 0.95); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.22)'); g.fillStyle = sh; g.fillRect(0, 0, W, H);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4;
  patCache.set(key, t); return t;
}
/** Fine fabric detail (greyscale, multiplies the garment colour): knit, denim twill, leather grain, cotton weave, satin. Tiles ~2 cm on the body. */
export function fabricTexture(kind) {
  const key = 'f' + kind; if (patCache.has(key)) return patCache.get(key);
  const S = 64, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, S, S);
  let seed = 777; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const line = (x0, y0, x1, y1, a, w = 1.4, col = '0,0,0') => { g.strokeStyle = `rgba(${col},${a})`; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  if (kind === 'knit') {               // columns of little V stitches
    for (let x = 0; x < S; x += 8) for (let y = 0; y < S; y += 8) { line(x, y, x + 4, y + 7, 0.22); line(x + 8, y, x + 4, y + 7, 0.22); line(x + 1, y + 1, x + 4, y + 5, 0.14, 1.2, '255,255,255'); }
  } else if (kind === 'denim') {       // diagonal twill + speckle
    for (let i = -S; i < S * 2; i += 4) line(i, 0, i + S, S, 0.16, 1.6);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${0.05 + rnd() * 0.08})`; g.fillRect(rnd() * S, rnd() * S, 1, 1); }
  } else if (kind === 'leather') {     // pebbled grain
    for (let i = 0; i < 90; i++) { const x = rnd() * S, y = rnd() * S, r = 2 + rnd() * 3; g.fillStyle = 'rgba(0,0,0,0.09)'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 1; g.beginPath(); g.arc(x - 0.6, y - 0.6, r, 3.4, 5.2); g.stroke(); }
  } else if (kind === 'satin') {
    for (let y = 0; y < S; y += 2) line(0, y, S, y, 0.035, 1);
  } else {                              // cotton / poplin weave
    for (let i = 0; i < S; i += 3) { line(i, 0, i, S, 0.10, 1.1); line(0, i, S, i, 0.10, 1.1); }
    for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(0,0,0,${0.03 + rnd() * 0.04})`; g.fillRect(rnd() * S, rnd() * S, 1, 1); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  patCache.set(key, t); return t;
}
export function patternTexture(kind, base, accent) {
  const key = kind + base + accent; if (patCache.has(key)) return patCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 128, 128);
  if (kind === 'plaid') {
    g.globalAlpha = 0.55; g.fillStyle = accent; g.fillRect(0, 24, 128, 14); g.fillRect(24, 0, 14, 128);
    g.globalAlpha = 0.9; g.fillRect(0, 80, 128, 3); g.fillRect(80, 0, 3, 128);
    g.globalAlpha = 0.25; g.fillStyle = '#000'; g.fillRect(0, 100, 128, 10); g.fillRect(100, 0, 10, 128);
  } else if (kind === 'stripes') { g.fillStyle = accent; g.fillRect(0, 0, 128, 22); g.fillRect(0, 64, 128, 22); }
  else if (kind === 'dots') { g.fillStyle = accent; for (const [x, y] of [[32, 32], [96, 96], [96, 32], [32, 96]]) { g.beginPath(); g.arc(x, y, 12, 0, TAU); g.fill(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  patCache.set(key, t); return t;
}

/**
 * @param parts Part[]
 * @param colors { main, accent, dark } hex ; styles {pattern, opacity, ...}
 * @returns {THREE.Group} group containing SkinnedMeshes (children of scan.root)
 */
export function assemble(scan, parts, colors, style = {}) {
  const group = new THREE.Group(); group.name = 'garment';
  const byRole = new Map();
  for (const p of parts) { if (!p || !p.idx.length) continue; const key = p.role + (p.col ? ':vc' : '') + (p.opts?.opacity ? ':' + p.opts.opacity : '') + (p.opts?.emissive ? ':em' : '') + (p.opts?.gradient ? ':g' + p.opts.gradient : '') + (p.opts?.ring ? ':r' : ''); (byRole.get(key) || byRole.set(key, []).get(key)).push(p); }
  const tmp = V3();
  for (const [key, list] of byRole) {
    const role = list[0].role; const hasCol = !!list[0].col;
    const pos = [], uv = [], idx = [], col = [], si = [], sw = [];
    for (const p of list) {
      const base = pos.length / 3; const n = p.count;
      const wfn = p.wmode === 'nearest' ? null : p.wmode === 'skirt' ? skirtWeights : p.wmode === 'hair' ? hairWeights : null;
      const fixed = Array.isArray(p.wmode) ? wBones(scan, p.wmode) : typeof p.wmode === 'object' && p.wmode?.bone ? wBones(scan, [[p.wmode.bone, 1]]) : null;
      const sc = p.opts?.uvScale || 1;
      for (let i = 0; i < n; i++) {
        tmp.set(p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]);
        const l = tmp.clone().applyMatrix4(scan.Minv); pos.push(l.x, l.y, l.z);
        const fs = style.fabric ? 14 : 1; uv.push(p.uv[i * 2] * sc * (style.uvU || 1) * fs, p.uv[i * 2 + 1] * sc * (style.uvV || 1) * fs);
        if (hasCol) col.push(p.col[i * 3], p.col[i * 3 + 1], p.col[i * 3 + 2]);
        let wb;
        if (fixed) wb = fixed;
        else if (wfn) wb = wfn(scan, tmp);
        else { const k = nearestSkin(scan, tmp, p.opts?.regionMask); if (k < 0) wb = wBones(scan, [['hips', 1]]); else wb = { idx: [...scan.sk.idx.subarray(k * 4, k * 4 + 4)], w: [...scan.sk.w.subarray(k * 4, k * 4 + 4)] }; }
        si.push(...wb.idx); sw.push(...wb.w);
      }
      for (const j of p.idx) idx.push(base + j);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (hasCol) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    g.setIndex(idx); g.computeVertexNormals();
    const colHex = role === 'accent' ? colors.accent : role === 'dark' ? colors.dark || '#1b1a22' : colors.main;
    const op = list[0].opts?.opacity ?? style.opacity ?? 1;
    const mats = makeMaterials({ color: colHex, role, pattern: role === 'main' ? style.pattern || 'plain' : 'plain', accent: colors.accent, opacity: op, vertexColors: hasCol, gradient: list[0].opts?.gradient ? [colHex, list[0].opts.gradient] : style.strands && role === 'main' ? [colHex, colHex] : null, strands: !!style.strands && role === 'main', fabric: style.fabric && role !== 'dark' && !list[0].opts?.opacity ? style.fabric : null, ring: !!list[0].opts?.ring, emissive: list[0].opts?.emissive ? colHex : null, outlineWidth: style.outlineWidth ?? 0.0014 });
    if (mats.length > 1) { g.clearGroups(); g.addGroup(0, idx.length, 0); g.addGroup(0, idx.length, 1); }
    const mesh = new THREE.SkinnedMesh(g, mats.length > 1 ? mats : mats[0]);
    mesh.frustumCulled = false; mesh.castShadow = true; mesh.name = 'garment-' + role;
    mesh.userData.garment = true; if (style.renderOrder) mesh.renderOrder = style.renderOrder;
    group.add(mesh);
  }
  // bind after adding to the scene graph so matrices are valid
  scan.root.add(group); scan.root.updateMatrixWorld(true);
  group.traverse((m) => { if (m.isSkinnedMesh) m.bind(scan.skeleton, new THREE.Matrix4()); });
  return group;
}

export function disposeGroup(g) {
  if (!g) return; g.parent?.remove(g);
  g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose(); } });
}
