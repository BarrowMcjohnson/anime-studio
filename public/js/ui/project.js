/* Project menu: new / save / open / import & export (project file, PNG, GLB, pose), model import, About. */
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import * as core from '../engine/core.js';
import { h, $, lab, sec, chip, chipGroup, modal, toast, loading, download } from './dom.js';
import { studio, defaultState, clone } from '../studio.js';
import { BUILTIN, parseCharacter } from '../engine/characters.js';
import { models, projects, uid, ls } from '../engine/storage.js';
import { buildClip } from '../engine/anim.js';

const AUTOSAVE = 'astudio.autosave.v2';
const safeName = (s) => (s || 'project').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().replace(/\s+/g, '-') || 'project';
const b64 = (buf) => { let s = ''; const u = new Uint8Array(buf), n = 0x8000; for (let i = 0; i < u.length; i += n) s += String.fromCharCode.apply(null, u.subarray(i, i + n)); return btoa(s); };
const unb64 = (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };

/* ------------------------------ model import ------------------------------ */
export async function importModelFile(file) {
  if (!file) return;
  if (!/\.(vrm|glb|gltf)$/i.test(file.name)) { toast('Please choose a .vrm, .glb or .gltf file.', true, 4000); return; }
  if (/\.gltf$/i.test(file.name)) { toast('Please use a self-contained .glb (a .gltf with separate files cannot be imported).', true, 5000); return; }
  if (file.size > 120 * 1024 * 1024) { toast('That file is larger than 120 MB.', true, 4000); return; }
  loading(true, 'Reading ' + file.name + '…', 0.1);
  try {
    const buf = await file.arrayBuffer();
    loading(true, 'Checking model…', 0.4);
    const probe = await parseCharacter(buf, { name: file.name });
    const kind = probe.kind, mapped = !!probe.rig, meta = probe.meta || {};
    probe.dispose();
    loading(false);
    const defName = (meta.name || file.name.replace(/\.(vrm|glb)$/i, '')).slice(0, 40);
    const res = await askGender(defName, kind, mapped);
    if (!res) return;
    const rec = { id: 'custom:' + uid(), name: res.name, gender: res.gender, kind, custom: true, mb: +(file.size / 1048576).toFixed(1), tags: ['imported', kind, res.gender], credit: meta.author || 'Imported by you', license: meta.license || 'Your own file', created: Date.now(), buffer: buf };
    await models.save(rec); await studio.refreshCustoms();
    await studio.loadCharacter(rec.id); studio.commit('import');
    toast(mapped ? `Imported ${rec.name}` : `Imported ${rec.name} (no skeleton found — view only)`);
    return rec;
  } catch (e) { console.error(e); loading(false); toast('Import failed: ' + (e.message || e), true, 6000); }
}
function askGender(name, kind, mapped) {
  return new Promise((resolve) => {
    let gender = 'female'; const nm = h('input', { type: 'text', value: name, maxLength: 40, 'aria-label': 'Model name' });
    const g = chipGroup([['female', 'Female'], ['male', 'Male'], ['neutral', 'Other']], gender, (v) => (gender = v));
    const m = modal(h('h3', null, 'Import model'),
      h('p', { class: 'small' }, kind === 'vrm' ? 'VRM avatar detected — full posing, fingers and expressions are available.' : mapped ? 'Generic GLB with a humanoid skeleton — posing works; expressions are not available.' : 'This GLB has no recognisable humanoid skeleton. It can be viewed and photographed, but not posed.'),
      lab('Name'), nm, lab('Category'), g.el,
      h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onClick: () => { m.close(); resolve(null); } }, 'Cancel'),
        h('button', { class: 'btn solid', type: 'button', onClick: () => { m.close(); resolve({ name: nm.value.trim() || name, gender }); } }, 'Import')));
  });
}

/* ------------------------------ project IO ------------------------------ */
async function projectJSON({ embedModel = true } = {}) {
  studio.syncPose();
  const data = { app: 'anime-studio', version: 2, saved: new Date().toISOString(), state: clone(studio.S) };
  const def = studio.charDef(studio.S.charId);
  if (def?.custom && embedModel) { const rec = await models.get(def.id); if (rec) data.model = { def: { ...def }, data: b64(rec.buffer) }; }
  return data;
}
async function loadProjectData(data) {
  if (!data?.state) throw new Error('Not an Anime Studio project file.');
  if (data.model) {
    const exists = await models.get(data.model.def.id);
    if (!exists) { await models.save({ ...data.model.def, buffer: unb64(data.model.data) }); await studio.refreshCustoms(); }
  }
  await studio.applyState(Object.assign(defaultState(), data.state));
  $('#projName').value = studio.S.name; studio.history = []; studio.commit('open');
}
export async function saveToBrowser() {
  const data = await projectJSON({ embedModel: false });
  const id = studio.S.projectId || (studio.S.projectId = uid());
  await projects.save({ id, name: studio.S.name, updated: Date.now(), thumb: core.thumbnail(140), data });
  toast('Saved in this browser');
}
function autosave() { try { studio.syncPose(); ls.set(AUTOSAVE, studio.S); } catch { /* ignore */ } }
export async function restoreAutosave() {
  const s = ls.get(AUTOSAVE); if (!s || !s.charId) return false;
  try { await studio.applyState(Object.assign(defaultState(), s)); $('#projName').value = studio.S.name || 'Untitled'; return true; }
  catch (e) { console.warn('autosave restore failed', e); ls.set(AUTOSAVE, null); return false; }
}

/* ------------------------------ exports ------------------------------ */
export function exportPNG() {
  const hide = [studio.handleGroup]; const url = core.snapshot(hide);
  fetch(url).then((r) => r.blob()).then((b) => download(b, safeName(studio.S.name) + '.png'));
}
function stdMaterial(m) {
  const s = new THREE.MeshStandardMaterial({ color: m.color?.clone?.() || new THREE.Color('#cccccc'), map: m.map || null, roughness: 0.85, metalness: 0, side: m.side === THREE.BackSide ? THREE.FrontSide : m.side, transparent: !!m.transparent, opacity: m.opacity ?? 1, alphaTest: m.alphaTest || 0, name: m.name });
  if (m.emissive && m.emissive.getHex && m.emissive.getHex() > 0) { s.emissive = m.emissive.clone(); }
  if (m.vertexColors) s.vertexColors = true;
  return s;
}
export async function exportGLB({ animation = false } = {}) {
  const c = studio.char; if (!c) return;
  loading(true, 'Building GLB…', 0.3);
  await new Promise((r) => setTimeout(r, 30));
  try {
    c.vrm?.update?.(0);
    c.root.updateMatrixWorld(true);
    const clone3 = SkeletonUtils.clone(c.root);
    const drop = []; clone3.traverse((o) => { if (/^VRMHumanoidRig|^Normalized_/.test(o.name) || o.userData?.isHandle) drop.push(o); });
    drop.forEach((o) => o.parent?.remove(o));
    clone3.traverse((o) => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const isOut = (m) => m.isOutline || (m.type === 'MToonMaterial' && m.side === THREE.BackSide && m.outlineWidthMode !== undefined && m.isOutline !== false && m.outlineWidthMode !== 'none' && m.name?.includes('outline'));
      if (!Array.isArray(o.material)) { o.material = stdMaterial(mats[0]); return; }
      const keep = [], remap = new Map();
      mats.forEach((m, i) => { if (!m.isOutline) { remap.set(i, keep.length); keep.push(stdMaterial(m)); } });
      const g = o.geometry.clone(); const groups = g.groups.filter((gr) => remap.has(gr.materialIndex)).map((gr) => ({ ...gr, materialIndex: remap.get(gr.materialIndex) }));
      g.clearGroups(); groups.forEach((gr) => g.addGroup(gr.start, gr.count, gr.materialIndex));
      o.geometry = g; o.material = keep.length === 1 ? keep[0] : keep;
    });
    clone3.updateMatrixWorld(true);
    const clips = [];
    if (animation && studio.S.anim.keys.length > 1) { const clip = buildClip(studio, clone3); if (clip) clips.push(clip); }
    loading(true, 'Writing GLB…', 0.7);
    const glb = await new GLTFExporter().parseAsync(clone3, { binary: true, animations: clips, onlyVisible: true, maxTextureSize: 2048 });
    download(new Blob([glb], { type: 'model/gltf-binary' }), safeName(studio.S.name) + (clips.length ? '-animation' : '') + '.glb');
    toast('GLB exported');
  } catch (e) { console.error(e); toast('GLB export failed: ' + (e.message || e), true, 6000); }
  finally { loading(false); }
}

/* ------------------------------ menu ------------------------------ */
export function openMenu() {
  const act = (fn) => async () => { try { await fn(); } catch (e) { console.error(e); toast(String(e.message || e), true, 5000); } };
  const btn = (label, fn, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', onClick: act(async () => { await fn(); }) }, label);
  const m = modal(
    h('h3', null, 'Project'),
    sec(lab('Project'),
      h('div', { class: 'btns' },
        btn('New', () => { m.close(); newProject(); }),
        btn('Save in browser', async () => { await saveToBrowser(); m.close(); }, 'solid'),
        btn('My projects…', () => { m.close(); openProjects(); }))),
    sec(lab('Files'),
      h('div', { class: 'btns' },
        btn('Export project file', async () => { download(new Blob([JSON.stringify(await projectJSON(), null, 0)], { type: 'application/json' }), safeName(studio.S.name) + '.astudio.json'); m.close(); }),
        btn('Open project file…', () => { m.close(); $('#fileProject').click(); }),
        btn('Import VRM / GLB…', () => { m.close(); $('#fileModel').click(); }))),
    sec(lab('Export'),
      h('div', { class: 'btns' },
        btn('PNG image', () => { exportPNG(); m.close(); }),
        btn('3D model (.glb)', async () => { m.close(); await exportGLB(); }),
        btn('Animation (.glb)', async () => { m.close(); await exportGLB({ animation: true }); }),
        btn('Pose (.json)', () => { studio.syncPose(); download(new Blob([JSON.stringify({ app: 'anime-studio', pose: studio.S.pose }, null, 1)], { type: 'application/json' }), safeName(studio.S.name) + '-pose.json'); m.close(); }))),
    sec(h('div', { class: 'btns' }, btn('About & credits', () => { m.close(); openAbout(); }), btn('Close', () => m.close()))));
}
async function newProject() {
  const keep = studio.S.charId;
  await studio.applyState({ ...defaultState(), charId: keep });
  $('#projName').value = 'Untitled'; studio.history = []; studio.applyPreset('Standing', { instant: true }); studio.commit('new');
}
async function openProjects() {
  const list = await projects.list(); const body = h('div', { class: 'list' });
  const m = modal(h('h3', null, 'My projects'), body, h('button', { class: 'btn', type: 'button', onClick: () => m.close() }, 'Close'));
  const render = (l) => {
    body.innerHTML = '';
    if (!l.length) body.append(h('p', { class: 'small' }, 'Nothing saved yet. Use “Save in browser” in the project menu.'));
    for (const p of l) body.append(h('div', { class: 'row' },
      h('div', { class: 'th', style: { width: '48px', height: '60px', flex: 'none', backgroundImage: `url(${p.thumb})`, backgroundSize: 'cover', borderRadius: '8px' } }),
      h('div', { class: 'grow' }, h('div', { class: 'nm' }, p.name), h('div', { class: 'small' }, new Date(p.updated).toLocaleString())),
      h('button', { class: 'btn solid', type: 'button', onClick: async () => { m.close(); try { await loadProjectData(p.data); toast('Opened ' + p.name); } catch (e) { toast(e.message, true, 5000); } } }, 'Open'),
      h('button', { class: 'btn', type: 'button', 'aria-label': 'Delete', onClick: async () => { await projects.remove(p.id); render(await projects.list()); } }, '✕')));
  };
  render(list);
}
function openAbout() {
  const rows = BUILTIN.filter((b) => b.kind !== 'mannequin').map((b) => h('div', { class: 'sec' }, h('div', { class: 'nm' }, b.name), h('div', { class: 'small' }, `${b.credit || ''} — ${b.license || ''}`)));
  const m = modal(h('h3', null, 'About Anime Studio'),
    h('p', { class: 'small' }, 'A 3D anime character studio that runs in your browser. Built with three.js and @pixiv/three-vrm (MIT). 3D clothing, hair and accessories are generated procedurally to fit each character.'),
    lab('Bundled characters'), ...rows,
    h('p', { class: 'small' }, 'Models you import stay on your device (IndexedDB) and are never uploaded. If you use the AI tab, only your text prompt and a short summary of the current look are sent to the server.'),
    h('button', { class: 'btn', type: 'button', onClick: () => m.close() }, 'Close'));
}

export function wireProject() {
  $('#btnMenu').onclick = openMenu;
  $('#btnSnap').onclick = exportPNG;
  $('#fileModel').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; await importModelFile(f); });
  $('#fileProject').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { await loadProjectData(JSON.parse(await f.text())); toast('Project opened'); } catch (err) { toast('Could not open project: ' + err.message, true, 5000); }
  });
  let t; studio.on('change', () => { clearTimeout(t); t = setTimeout(autosave, 600); });
  window.addEventListener('pagehide', autosave); document.addEventListener('visibilitychange', () => { if (document.hidden) autosave(); });
}
