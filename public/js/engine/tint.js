/* Recolour MToon materials while keeping their painted shading: texture → luminance map × target colour. */
import * as THREE from 'three';

const grayCache = new WeakMap();
function grayTexture(tex) {
  if (!tex || !tex.image) return null;
  if (grayCache.has(tex)) return grayCache.get(tex);
  const img = tex.image; const w = img.width || img.videoWidth, h = img.height || img.videoHeight; if (!w || !h) return null;
  const s = Math.min(1, 2048 / Math.max(w, h)); const cw = Math.round(w * s), ch = Math.round(h * s);
  const c = document.createElement('canvas'); c.width = cw; c.height = ch; const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, cw, ch);
  const id = g.getImageData(0, 0, cw, ch), d = id.data; const hist = new Uint32Array(256); let n = 0;
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 8) continue; const l = Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]); hist[l]++; n++; }
  let acc = 0, ref = 255; for (let l = 0; l < 256; l++) { acc += hist[l]; if (acc >= n * 0.92) { ref = Math.max(60, l); break; } }
  for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; const v = Math.min(255, (l / ref) * 255); d[i] = d[i + 1] = d[i + 2] = v; }
  g.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.flipY = tex.flipY; t.colorSpace = tex.colorSpace; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.anisotropy = tex.anisotropy; t.channel = tex.channel;
  t.minFilter = tex.minFilter; t.magFilter = tex.magFilter; t.generateMipmaps = tex.generateMipmaps; t.needsUpdate = true;
  grayCache.set(tex, t); return t;
}

/** Tint a material (or restore with hex = null). opts.shade = factor of the shade colour. */
export function tintMaterial(mat, hex, { shade = 0.6, flat = false } = {}) {
  if (!mat || mat.isOutline) return;
  if (!mat.userData.orig) {
    mat.userData.orig = { color: mat.color.clone(), map: mat.map || null, shadeColor: mat.shadeColorFactor?.clone?.() || null, shadeTex: mat.shadeMultiplyTexture || null };
  }
  const o = mat.userData.orig;
  if (!hex) {
    mat.color.copy(o.color); mat.map = o.map; if (o.shadeColor) mat.shadeColorFactor.copy(o.shadeColor); mat.shadeMultiplyTexture = o.shadeTex; mat.needsUpdate = true; return;
  }
  const gray = flat ? null : grayTexture(o.map);
  const col = new THREE.Color(hex);
  mat.map = gray; mat.color.copy(col);
  if (mat.shadeColorFactor) {
    mat.shadeColorFactor.copy(col).multiplyScalar(shade);
    mat.shadeMultiplyTexture = gray;
  }
  mat.needsUpdate = true;
}

export function materialsOf(mesh) { return (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).filter((m) => m && !m.isOutline); }
