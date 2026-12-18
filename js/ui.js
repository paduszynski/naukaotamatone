// Small DOM helpers and shared widgets (toast, dialog, meter, stem diagram, segmented control).
import { NAMES, SOLFEGE } from './pitch.js';
import { state, MAP_NOTES } from './store.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ESC[c]);

// html`...` tagged template: interpolated values are escaped unless wrapped in raw()
export const raw = s => ({ __raw: String(s) });
export function html(strings, ...vals) {
  let out = '';
  strings.forEach((s, i) => {
    out += s;
    if (i < vals.length) {
      const v = vals[i];
      if (Array.isArray(v)) out += v.map(x => (x && x.__raw !== undefined ? x.__raw : esc(x))).join('');
      else out += v && v.__raw !== undefined ? v.__raw : esc(v);
    }
  });
  return raw(out);
}
export function mount(el, content) { el.innerHTML = content.__raw !== undefined ? content.__raw : content; return el; }

// ---------- Toast ----------
let toastTimer = 0;
export function toast(text, ms = 2600) {
  const el = $('#toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

// ---------- Screen reader announcements (events only, never the 25-per-second meter) ----------
let lastSaid = '';
export function announce(text) {
  const el = $('#sr');
  if (!el || text === lastSaid) return;
  lastSaid = text;
  el.textContent = text;
}

// ---------- Confirm dialog (returns a Promise<boolean>) ----------
export function confirmBox(text, yes = 'Tak', no = 'Anuluj', danger = false) {
  return new Promise(resolve => {
    const d = $('#dialog');
    mount(d, html`<form method="dialog" class="dialog-body"><p>${text}</p><div class="row end">
      <button value="no" class="btn">${no}</button><button value="yes" class="btn ${danger ? 'danger' : 'primary'}">${yes}</button></div></form>`);
    d.onclose = () => resolve(d.returnValue === 'yes');
    d.returnValue = '';
    if (d.showModal) d.showModal(); else resolve(window.confirm(text));
  });
}

// ---------- Note names ----------
export function noteName(midi) { return NAMES[((midi % 12) + 12) % 12]; }
export function solfege(midi) { return SOLFEGE[((midi % 12) + 12) % 12]; }

// Name of a map note relative to the stem: 'G-' -> 'G↓'
export const mapLabel = n => n.replace('+', '↑').replace('-', '↓');
// Relative midi (C4 = 60 scale) of a map note
export function mapMidi(n) {
  const step = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, H: 11 }[n[0]];
  return 60 + step + (n.endsWith('+') ? 12 : n.endsWith('-') ? -12 : 0);
}
// Which map note (if any) a relative midi is
export function mapNoteOf(rel) { return MAP_NOTES.find(n => mapMidi(n) === rel) || null; }

// ---------- Segmented control ----------
// options: [{ value, label }], returns the element; onPick(value)
export function seg(options, current, onPick, label) {
  const wrap = document.createElement('div');
  wrap.className = 'seg';
  wrap.setAttribute('role', 'group');
  if (label) wrap.setAttribute('aria-label', label);
  const show = v => [...wrap.children].forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(v))));
  options.forEach(o => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.v = String(o.value);
    b.textContent = o.label;
    b.addEventListener('click', () => { show(o.value); onPick(o.value); });
    wrap.append(b);
  });
  show(current);
  wrap.set = show;
  return wrap;
}

// ---------- Tuning meter ----------
// A horizontal scale from -50 to +50 cents with a needle and a "clean" zone.
export function meterHTML(id) {
  return html`<div class="meter idle" id="${id}" aria-hidden="true">
    <div class="meter-scale"><span class="meter-zone"></span><span class="meter-mid"></span><span class="meter-needle"></span></div>
    <div class="meter-labels"><span>za nisko</span><span>czysto</span><span>za wysoko</span></div>
  </div>`;
}
export function setMeter(el, cents, good, active = true) {
  if (!el) return;
  const needle = el.querySelector('.meter-needle');
  const c = Math.max(-50, Math.min(50, cents || 0));
  needle.style.left = (50 + c) + '%';
  needle.classList.toggle('good', !!good && active);
  el.classList.toggle('idle', !active);
}

// ---------- Stem diagram ----------
// The tape along the stem: marks for the map notes, spacing shrinking toward the head like a string.
// pointer: relative midi (C4 = 60 scale) of what is sounding now, or null.
const STEM_LO = mapMidi('G-') - 1, STEM_HI = mapMidi('G+') + 1, STEM_W = 600;
const pos = rel => { const f = r => 1 - Math.pow(2, -(r - STEM_LO) / 12); return f(rel) / f(STEM_HI); };
export function stemSVG({ highlight = null, compact = false } = {}) {
  const W = STEM_W, H = compact ? 104 : 116, y = 34, th = 22;
  let marks = '';
  MAP_NOTES.forEach((n, i) => {
    const x = 20 + pos(mapMidi(n)) * (W - 40);
    const done = !!state.map.marks[n];
    const cls = (done ? 'done' : 'todo') + (highlight === n ? ' hl' : '');
    const up = i % 2 === 0;
    marks += `<g class="mk ${cls}" data-n="${n}"><line x1="${x.toFixed(1)}" y1="${y}" x2="${x.toFixed(1)}" y2="${y + th}"/>` +
      `<text x="${x.toFixed(1)}" y="${up ? y - 8 : y + th + 21}">${esc(mapLabel(n))}</text></g>`;
  });
  return raw(`<svg class="stem" viewBox="0 0 ${W} ${H}" role="img" aria-label="Taśma na gryfie z oznaczonymi nutami">
    <rect class="strip" x="10" y="${y}" width="${W - 20}" height="${th}" rx="4"/>
    ${marks}
    <g class="ptr" style="display:none"><path d="M0 ${y + th + 3} l-8 12 h16 z"/><line x1="0" y1="${y}" x2="0" y2="${y + th}"/></g>
    <text class="cap" x="10" y="${H - 4}">ogonek · niskie</text>
    <text class="cap end" x="${W - 10}" y="${H - 4}">główka · wysokie</text>
  </svg>`);
}
export function setStemPointer(svg, rel) {
  if (!svg) return;
  const p = svg.querySelector('.ptr');
  if (rel == null || !isFinite(rel)) { p.style.display = 'none'; return; }
  const W = STEM_W;
  const r = Math.max(STEM_LO, Math.min(STEM_HI, rel));
  p.style.display = '';
  p.setAttribute('transform', `translate(${(20 + pos(r) * (W - 40)).toFixed(1)},0)`);
}

// ---------- Stars ----------
export function starsHTML(n, max = 3) {
  n = Math.max(0, Math.min(max, Math.round(Number(n) || 0)));
  let s = '';
  for (let i = 0; i < max; i++) s += `<span class="${i < n ? 'on' : ''}">★</span>`;
  return raw(`<span class="stars" aria-label="${esc(n)} z ${max} gwiazdek">${s}</span>`);
}

// ---------- Icons (inline SVG, currentColor) ----------
const ICONS = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>',
  tuner: '<path d="M4 16a8 8 0 1 1 16 0"/><path d="M12 16l4-5"/><circle cx="12" cy="16" r="1.3"/>',
  music: '<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  book: '<path d="M4 5.5C4 4.7 4.7 4 5.5 4H11v16H5.5C4.7 20 4 19.3 4 18.5z"/><path d="M20 5.5c0-.8-.7-1.5-1.5-1.5H13v16h5.5c.8 0 1.5-.7 1.5-1.5z"/>',
  gear: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" stroke="none"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  tape: '<path d="M3 9h18v6H3z"/><path d="M7 9v6M11 9v6M15 9v6M19 9v6"/>',
  ear: '<path d="M7 9a5 5 0 0 1 10 0c0 3-3 4-3 7a3 3 0 0 1-6 0"/><path d="M10 9a2 2 0 0 1 4 0"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  skip: '<path d="M5 5l9 7-9 7z"/><path d="M18 5v14"/>',
  restart: '<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v4h4"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'
};
export const icon = (name, cls = '') => raw(`<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`);
