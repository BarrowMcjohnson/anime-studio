/* Anime Studio — app entry. Wires engine, studio controller and UI panels. */
import * as core from './engine/core.js';
import { studio } from './studio.js';
import { h, $, toast } from './ui/dom.js';
import { addTab, showTab } from './ui/sheet.js';
import { buildLibraryPane } from './ui/library-panel.js';
import { buildPosePane, wireStageTools } from './ui/pose-panel.js';
import { buildFacePane } from './ui/face-panel.js';
import { buildStylePane } from './ui/style-panel.js';
import { buildBodyPane } from './ui/body-panel.js';
import { buildAIPane } from './ui/ai-panel.js';
import { registerLibrarySections } from './ui/library-sections.js';
import { buildAnimPane } from './ui/anim-panel.js';
import { wireProject, restoreAutosave } from './ui/project.js';
import './appearance.js';

window.__studio = studio; window.__core = core; // handy for debugging & automated tests

function tickFrame(dt) {
  const c = studio.char; if (!c) return;
  if (c.rig && !studio.playing) c.rig.step(dt);
  c.update(dt);
  studio.tickBlink(dt);
  studio.hooks.frame?.(dt);
}

async function boot() {
  core.resize(); core.onFrame(tickFrame); core.startLoop();
  await studio.refreshCustoms();

  registerLibrarySections();
  addTab('ai', 'AI', 'ai', buildAIPane());
  addTab('library', 'Library', 'library', buildLibraryPane());
  addTab('pose', 'Pose', 'pose', buildPosePane());
  addTab('style', 'Style', 'outfit', buildStylePane());
  addTab('body', 'Body', 'body', buildBodyPane());
  addTab('face', 'Face', 'face', buildFacePane());
  const animPane = buildAnimPane();
  addTab('animate', 'Animate', 'animate', animPane, { onShow: () => animPane.show() });
  wireStageTools(); wireProject();
  showTab('ai');

  // top bar
  const undo = $('#btnUndo'), redo = $('#btnRedo');
  const refreshHist = () => { undo.disabled = !studio.canUndo; redo.disabled = !studio.canRedo; };
  undo.onclick = () => studio.undo(); redo.onclick = () => studio.redoStep();
  studio.on('history', refreshHist);
  $('#projName').addEventListener('input', (e) => studio.setName(e.target.value));

  try {
    await studio.loadCharacter(studio.S.charId);
    studio.applyPreset('Standing', { instant: true });
    studio.commit('init');
    if (await restoreAutosave()) { studio.history = []; studio.commit('init'); }
  } catch (e) {
    console.error(e); toast('Could not load the default model: ' + e.message, true, 6000);
  }
  document.documentElement.dataset.ready = '1';
}
boot();
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service worker not registered:', e.message)));
}
