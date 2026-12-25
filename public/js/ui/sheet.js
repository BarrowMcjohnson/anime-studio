/* Bottom sheet: resizable panel with a scrollable tab strip. */
import { h, $, clamp } from './dom.js';

const ICONS = {
  ai: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z"/>',
  library: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  outfit: '<path d="M8 4l-5 3 2.5 4L8 10v10h8V10l2.5 1L21 7l-5-3c-.5 1.6-2 2.5-4 2.5S8.5 5.6 8 4z"/>',
  body: '<circle cx="12" cy="5" r="2.5"/><path d="M12 8v6m0 0-3 7m3-7 3 7M6 10h12"/>',
  face: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1 1.4 2.2 2 3.5 2s2.5-.6 3.5-2"/><path d="M9 9.5v.5M15 9.5v.5"/>',
  pose: '<circle cx="12" cy="4.5" r="2"/><path d="M12 7v6l-3.5 7M12 13l3.5 7M5 9l7-1 7 1"/>',
  animate: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5v5l4.5-2.5z"/>',
  studio: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
};
export const icon = (k) => `<svg viewBox="0 0 24 24">${ICONS[k] || ''}</svg>`;

const sheet = $('#sheet'), tabsEl = $('#tabs'), panesEl = $('#panes'), grab = $('#grabber');
const tabs = new Map(); let current = null;
const listeners = [];

export function addTab(id, label, iconKey, pane, { onShow } = {}) {
  const btn = h('button', { class: 'tab', type: 'button', role: 'tab', 'aria-selected': 'false', 'aria-controls': 'pane-' + id, onClick: () => showTab(id) });
  btn.innerHTML = icon(iconKey) + `<span>${label}</span>`;
  pane.classList.add('pane'); pane.id = 'pane-' + id; pane.hidden = true; pane.setAttribute('role', 'tabpanel');
  tabsEl.append(btn); panesEl.append(pane);
  tabs.set(id, { btn, pane, onShow });
}
export function showTab(id) {
  const t = tabs.get(id); if (!t) return;
  if (current && current !== id) { const o = tabs.get(current); o.btn.setAttribute('aria-selected', 'false'); o.pane.hidden = true; }
  current = id; t.btn.setAttribute('aria-selected', 'true'); t.pane.hidden = false; t.btn.scrollIntoView?.({ inline: 'center', block: 'nearest' });
  t.onShow?.(); for (const l of listeners) l(id);
}
export const currentTab = () => current;
export const onTab = (fn) => listeners.push(fn);

/* resize by dragging the grabber */
let startY = 0, startH = 0;
const maxH = () => Math.round(window.innerHeight * 0.82), minH = 96;
function setH(px) { sheet.style.setProperty('--sheet-h', clamp(px, minH, maxH()) + 'px'); }
grab.addEventListener('pointerdown', (e) => { grab.setPointerCapture(e.pointerId); startY = e.clientY; startH = sheet.offsetHeight; sheet.classList.add('dragging'); });
grab.addEventListener('pointermove', (e) => { if (grab.hasPointerCapture(e.pointerId)) setH(startH + (startY - e.clientY)); });
const end = (e) => {
  sheet.classList.remove('dragging');
  if (!grab.hasPointerCapture?.(e.pointerId)) return;
  const snaps = [minH, window.innerHeight * 0.4, window.innerHeight * 0.62, maxH()];
  const cur = sheet.offsetHeight; setH(snaps.reduce((a, b) => (Math.abs(b - cur) < Math.abs(a - cur) ? b : a)));
};
grab.addEventListener('pointerup', end); grab.addEventListener('pointercancel', end);
grab.addEventListener('dblclick', () => setH(sheet.offsetHeight > window.innerHeight * 0.5 ? window.innerHeight * 0.4 : maxH()));
export const setSheetHeight = setH;
