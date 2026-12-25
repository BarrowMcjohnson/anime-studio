/* Renderer, scene, lights, floor, camera orbit (touch + mouse), backgrounds, frame loop. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rad = THREE.MathUtils.degToRad;

export const stageEl = document.getElementById('stage');
export const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stageEl.prepend(renderer.domElement);
export const cv = renderer.domElement;

export const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.0; // MToon avatars are lit by lights only; mannequin/GLB use envMapIntensity per-material

export const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 80);

/* ---------- lights ---------- */
export const lights = {};
lights.key = new THREE.DirectionalLight(0xffffff, 1.5);
lights.key.castShadow = true;
lights.key.shadow.mapSize.set(1024, 1024);
Object.assign(lights.key.shadow.camera, { left: -1.4, right: 1.4, top: 2.2, bottom: -0.4 });
lights.key.shadow.bias = -0.0005;
lights.fill = new THREE.DirectionalLight(0x9db8ff, 0.45); lights.fill.position.set(-3, 1.5, 2);
lights.rim = new THREE.DirectionalLight(0xffe0c0, 0.7); lights.rim.position.set(0, 2.5, -3);
lights.hemi = new THREE.HemisphereLight(0xffffff, 0x404458, 0.9);
scene.add(lights.key, lights.key.target, lights.fill, lights.rim, lights.hemi);
export function setKeyAngle(deg) { const a = rad(deg); lights.key.position.set(Math.sin(a) * 3, 3.2, Math.cos(a) * 3); }
setKeyAngle(35);

/* ---------- floor ---------- */
export const floorGroup = new THREE.Group();
const shadowFloor = new THREE.Mesh(new THREE.CircleGeometry(2.4, 48), new THREE.ShadowMaterial({ opacity: 0.32 }));
shadowFloor.rotation.x = -Math.PI / 2; shadowFloor.receiveShadow = true;
const ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 0.8, 80), new THREE.MeshBasicMaterial({ color: 0x5cc9bf, transparent: true, opacity: 0.55 }));
ring.rotation.x = -Math.PI / 2; ring.position.y = 0.002;
floorGroup.add(shadowFloor, ring);
scene.add(floorGroup);

/* ---------- backgrounds ---------- */
function gradientTexture(top, bottom) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, top); gr.addColorStop(1, bottom); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const BG = {
  studio: () => gradientTexture('#232a36', '#0f1319'), slate: () => new THREE.Color('#2a303b'), sand: () => new THREE.Color('#d9d2c3'),
  sky: () => gradientTexture('#7fb2e6', '#dcecf8'), black: () => new THREE.Color('#050506'), white: () => new THREE.Color('#ffffff'),
  green: () => new THREE.Color('#1ea84d'), sunset: () => gradientTexture('#ff9a8b', '#6a5acd'), pink: () => gradientTexture('#ffd1e8', '#c9a7ff'),
};
export let bgName = 'studio';
export function setBackground(name) {
  const f = BG[name] || BG.studio; bgName = BG[name] ? name : 'studio';
  scene.background?.dispose?.(); scene.background = f();
  return bgName;
}
setBackground('studio');

/* ---------- camera / orbit ---------- */
export const view = { theta: 0.35, phi: 1.45, dist: 3.4, tx: 0, ty: 0.9, tz: 0 };
export const home = { ...view };
export function placeCamera() {
  camera.position.set(
    view.tx + view.dist * Math.sin(view.phi) * Math.sin(view.theta),
    view.ty + view.dist * Math.cos(view.phi),
    view.tz + view.dist * Math.sin(view.phi) * Math.cos(view.theta));
  camera.lookAt(view.tx, view.ty, view.tz);
}
export function resize() {
  const w = stageEl.clientWidth, h = stageEl.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 0.8 ? 36 : 30;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stageEl);

let animTo = null; // smooth camera tween
export function tweenView(to, ms = 450) {
  animTo = { from: { ...view }, to: { ...view, ...to }, t0: performance.now(), ms };
}
/** Frame a character of the given height (metres) with a named focus. */
export function focusView(kind, h = 1.6, y0 = 0) {
  const P = {
    full: { ty: y0 + h * 0.54, dist: Math.max(2.4, h * 2.45), phi: 1.45 },
    upper: { ty: y0 + h * 0.74, dist: Math.max(1.6, h * 1.35), phi: 1.5 },
    face: { ty: y0 + h * 0.9, dist: Math.max(0.9, h * 0.62), phi: 1.52 },
    hands: { ty: y0 + h * 0.5, dist: Math.max(1.3, h * 1.0), phi: 1.5 },
    feet: { ty: y0 + h * 0.1, dist: Math.max(1.2, h * 0.85), phi: 1.6 },
  }[kind] || {};
  tweenView({ tx: 0, tz: 0, ...P });
}

const ptrs = new Map();
let moved = 0, pinch0 = 0, mid0 = null;
export const input = { rotateJoint: false, onTap: null, onJointDrag: null, onInteractStart: null, onInteractEnd: null, enabled: true };
const pdist = () => { const [a, b] = [...ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
const pmid = () => { const [a, b] = [...ptrs.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
cv.addEventListener('pointerdown', (e) => {
  if (!input.enabled) return;
  cv.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  animTo = null;
  if (ptrs.size === 1) { moved = 0; input.onInteractStart?.(e); }
  if (ptrs.size === 2) { pinch0 = pdist(); mid0 = pmid(); }
  document.getElementById('hint')?.classList.add('gone');
});
cv.addEventListener('pointermove', (e) => {
  const p = ptrs.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (ptrs.size === 1) {
    moved += Math.abs(dx) + Math.abs(dy);
    if (input.rotateJoint && input.onJointDrag) { if (moved > 3) input.onJointDrag(dx, dy); }
    else {
      view.theta -= dx * 0.008;
      view.phi = clamp(view.phi - dy * 0.006, 0.35, 2.5);
    }
  } else if (ptrs.size === 2) {
    const d = pdist(), m = pmid();
    view.dist = clamp(view.dist * pinch0 / d, 0.5, 9);
    pinch0 = d; moved += 20;
    if (mid0) {
      const k = view.dist * 0.0011, mx = m.x - mid0.x, my = m.y - mid0.y;
      const right = new THREE.Vector3(Math.cos(view.theta), 0, -Math.sin(view.theta));
      view.tx -= right.x * mx * k; view.tz -= right.z * mx * k;
      view.ty = clamp(view.ty + my * k, -0.2, 2.5);
    }
    mid0 = m;
  }
});
const endPtr = (e) => {
  const wasOne = ptrs.size === 1;
  ptrs.delete(e.pointerId);
  if (ptrs.size < 2) mid0 = null;
  if (wasOne) { input.onInteractEnd?.(e, moved); if (moved < 6 && e.type === 'pointerup') input.onTap?.(e); }
};
cv.addEventListener('pointerup', endPtr);
cv.addEventListener('pointercancel', endPtr);
cv.addEventListener('wheel', (e) => { e.preventDefault(); view.dist = clamp(view.dist * (1 + e.deltaY * 0.001), 0.5, 9); }, { passive: false });
// iOS Safari: stop the page from scrolling / zooming on gestures over the canvas
for (const t of ['gesturestart', 'gesturechange', 'gestureend']) cv.addEventListener(t, (e) => e.preventDefault());

/* ---------- frame loop ---------- */
const clock = new THREE.Clock();
export const frameCbs = [];
export const state = { turntable: false, paused: false };
export function onFrame(fn) { frameCbs.push(fn); }
let frames = 0;
export function startLoop() {
  const tick = () => {
    requestAnimationFrame(tick);
    if (state.paused) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    if (animTo) {
      const k = Math.min(1, (performance.now() - animTo.t0) / animTo.ms), e = k * k * (3 - 2 * k);
      for (const key of Object.keys(animTo.to)) if (typeof animTo.to[key] === 'number') view[key] = animTo.from[key] + (animTo.to[key] - animTo.from[key]) * e;
      if (k >= 1) animTo = null;
    }
    for (const fn of frameCbs) fn(dt);
    if (state.turntable) view.theta += dt * 0.6;
    placeCamera();
    renderer.render(scene, camera);
    frames++;
  };
  tick();
}
export const frameCount = () => frames;

/** PNG data URL of the current view (optionally hide helper objects first). */
export function snapshot(hide = []) {
  const vis = hide.map((o) => o.visible); hide.forEach((o) => (o.visible = false));
  renderer.render(scene, camera);
  const url = cv.toDataURL('image/png');
  hide.forEach((o, i) => (o.visible = vis[i]));
  return url;
}
export function thumbnail(size = 160) {
  renderer.render(scene, camera);
  const c = document.createElement('canvas'); c.width = size; c.height = Math.round(size * cv.height / cv.width);
  c.getContext('2d').drawImage(cv, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7);
}
