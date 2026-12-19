// Small DOM helpers and shared widgets (toast, dialog, tuning meter, segmented control).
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
// An arc from -50 to +50 cents with a needle and a "clean" zone (±10 cents) at the top.
export function meterHTML(id, compact = false) {
  return html`<div class="meter idle${compact ? ' compact' : ''}" id="${id}" aria-hidden="true">
    <svg class="gauge" viewBox="0 0 200 112">
      <path class="g-track" d="M20 100 A80 80 0 0 1 180 100"/>
      <path class="g-zone" d="M77.9 23.1 A80 80 0 0 1 122.1 23.1"/>
      <path class="g-ticks" d="M21.2 86.1 l9.8 1.7 M48.6 38.7 l6.4 7.7 M100 20 v10 M151.4 38.7 l-6.4 7.7 M178.8 86.1 l-9.8 1.7"/>
      <g class="g-needle"><path d="M100 100 L97 98 L100 28 L103 98 Z"/><circle cx="100" cy="100" r="7"/></g>
    </svg>
    <div class="meter-labels"><span>za nisko</span><span>czysto</span><span>za wysoko</span></div>
  </div>`;
}
export function setMeter(el, cents, good, active = true) {
  if (!el) return;
  const needle = el.querySelector('.g-needle');
  const c = Math.max(-50, Math.min(50, cents || 0));
  needle.style.transform = `rotate(${(active ? c : 0) * 1.6}deg)`;
  el.classList.toggle('good', !!good && active);
  el.classList.toggle('idle', !active);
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
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  oto: '<rect x="10" y="2.5" width="4.5" height="12" rx="2.25"/><circle cx="12.2" cy="18" r="3.6"/><path d="M14.5 4c2 .2 3.3 1.3 3.5 3"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5"/>'
};
export const icon = (name, cls = '') => raw(`<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`);
