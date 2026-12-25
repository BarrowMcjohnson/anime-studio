/* Tiny DOM helpers for building the UI imperatively. */
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && k !== 'list') { try { el[k] = v; } catch { el.setAttribute(k, v); } }
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}
export const $ = (s, r = document) => r.querySelector(s);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function lab(text) { return h('div', { class: 'lab' }, text); }
export function sec(...kids) { return h('div', { class: 'sec' }, ...kids); }

/** Slider row: label, range, value readout. Returns {el, set(v), input}. */
export function slider({ label, min = 0, max = 1, step = 0.01, value = 0, fmt = (v) => v.toFixed(2), onInput, onChange }) {
  const input = h('input', { type: 'range', min, max, step, value, 'aria-label': label });
  const val = h('span', { class: 'val' }, fmt(Number(value)));
  const el = h('div', { class: 'row' }, h('span', { class: 'small', style: { width: '84px', flex: 'none' } }, label), h('div', { class: 'grow' }, input), val);
  input.addEventListener('input', () => { const v = Number(input.value); val.textContent = fmt(v); onInput?.(v); });
  input.addEventListener('change', () => onChange?.(Number(input.value)));
  return { el, input, set(v) { input.value = v; val.textContent = fmt(Number(v)); } };
}

export function chip(text, { on = false, onClick, title } = {}) {
  const b = h('button', { class: 'chip' + (on ? ' on' : ''), type: 'button', title, onClick });
  b.textContent = text; return b;
}
/** Single-select chip group. */
export function chipGroup(items, value, onPick, { scroll = false } = {}) {
  const wrap = h('div', { class: 'chips' + (scroll ? ' scroll' : '') });
  const btns = new Map();
  const set = (v) => { for (const [k, b] of btns) b.classList.toggle('on', k === v); };
  for (const it of items) {
    const [val, text] = Array.isArray(it) ? it : [it, it];
    const b = chip(text, { on: val === value, onClick: () => { set(val); onPick(val); } });
    btns.set(val, b); wrap.append(b);
  }
  return { el: wrap, set };
}
export function toggle(label, value, onChange) {
  const sw = h('button', { class: 'switch', type: 'button', role: 'switch', 'aria-checked': String(!!value), 'aria-label': label });
  const set = (v) => sw.setAttribute('aria-checked', String(!!v));
  sw.addEventListener('click', () => { const v = sw.getAttribute('aria-checked') !== 'true'; set(v); onChange(v); });
  return { el: h('div', { class: 'row' }, h('span', { class: 'grow' }, label), sw), set };
}
export function colorInput(value, onChange) {
  const i = h('input', { type: 'color', value: value || '#888888' });
  i.addEventListener('input', () => onChange(i.value));
  return i;
}
export function swatches(colors, value, onPick) {
  const wrap = h('div', { class: 'swatches' }); const btns = [];
  const set = (v) => btns.forEach(([c, b]) => b.classList.toggle('on', c.toLowerCase() === (v || '').toLowerCase()));
  for (const c of colors) {
    const b = h('button', { class: 'sw', type: 'button', style: { background: c }, 'aria-label': c, onClick: () => { set(c); onPick(c); } });
    btns.push([c, b]); wrap.append(b);
  }
  set(value); return { el: wrap, set };
}

/* ---- feedback ---- */
let toastT;
export function toast(msg, err = false, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.className = err ? 'err' : ''; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), ms);
}
export function loading(on, text = 'Loading…', frac = null) {
  $('#loading').hidden = !on; if (text) $('#loadingText').textContent = text;
  $('#loadingBar').style.width = frac == null ? '0%' : Math.round(frac * 100) + '%';
}

/* ---- modal ---- */
export function modal(...content) {
  const ov = $('#overlay'); ov.innerHTML = ''; ov.hidden = false;
  const m = h('div', { class: 'modal', role: 'dialog' }, ...content);
  ov.append(m);
  const close = () => { ov.hidden = true; ov.innerHTML = ''; };
  ov.onclick = (e) => { if (e.target === ov) close(); };
  return { el: m, close };
}

export const download = (blob, name) => {
  const url = URL.createObjectURL(blob); const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
};
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
