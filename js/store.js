// Everything the app remembers, in one localStorage entry. Saves are debounced and flushed when
// the page is hidden, so closing the app or switching away never loses progress.

import { SONGS } from './songs.js';

const BUILTIN_IDS = SONGS.map(s => s.id);
const KEY = 'otamatone.v1';
const OLD_KEYS = ['otamatone-deluxe-przewodnik-v1']; // the first one-page guide

export const OTO_COLORS = ['pink', 'white', 'black', 'blue'];
export const MAP_NOTES = ['F-', 'G-', 'A-', 'H-', 'C', 'D', 'E', 'F', 'G', 'A', 'H', 'C+', 'D+', 'E+', 'F+', 'G+'];

function fresh() {
  return {
    v: 1,
    created: Date.now(),
    done: {},                       // checklist ids -> true
    map: { base: 60, lowest: null, marks: {}, skipped: {}, range: 'mid', started: false },
    songs: {},                      // id -> { stars, best, plays, last, pos }
    custom: [],                     // [{ id, title, bars }]
    practice: {},                   // 'YYYY-MM-DD' -> seconds of sound heard while listening
    prefs: { tempo: 84, solfege: false, theme: 'dark', color: 'pink', tol: 100, hold: false, volume: 0.7, hidden: false, lyrics: true, snap: false },
    last: null,                     // { route, label, at }
    drafts: {},                     // melodies being written: id ('nowa' or a custom id) -> { title, bars }
    dismissed: {},                  // one-off hints the user closed
    echo: {}                        // "Powtórz za mną": { pref, best: { 'ce-1': 5 } }
  };
}

function merge(base, extra) {
  if (!extra || typeof extra !== 'object') return base;
  for (const k of Object.keys(base)) {
    const b = base[k], e = extra[k];
    if (e === undefined || e === null && b !== null) continue;
    if (b && typeof b === 'object' && !Array.isArray(b) && typeof e === 'object' && !Array.isArray(e)) merge(b, e);
    else if (Array.isArray(b) ? Array.isArray(e) : (b === null || typeof b === typeof e)) base[k] = e;
  }
  // keep unknown keys inside maps (done, songs, marks...) since merge only walks known keys
  return base;
}

function sanitize(s) {
  const clean = fresh();
  merge(clean, s);
  // maps keyed by id: keep only well-formed entries (a pasted backup may contain anything)
  const obj = v => v && typeof v === 'object' && !Array.isArray(v);
  const num = (v, lo, hi, d) => (typeof v === 'number' && v >= lo && v <= hi ? v : d);
  const src = k => (s && obj(s[k]) ? Object.entries(s[k]) : []);
  clean.done = {}; for (const [id, v] of src('done')) if (v === true && /^[a-z]\d{1,2}$/.test(id)) clean.done[id] = true;
  clean.dismissed = {}; for (const [id, v] of src('dismissed')) if (v === true) clean.dismissed[id] = true;
  clean.practice = {}; for (const [d, v] of src('practice')) if (/^\d{4}-\d\d-\d\d$/.test(d)) clean.practice[d] = num(v, 0, 86400, 0);
  clean.songs = {};
  for (const [id, v] of src('songs')) {
    if (!obj(v) || !/^[\w-]{1,40}$/.test(id)) continue;
    const r = { stars: Math.round(num(v.stars, 0, 3, 0)), best: Math.round(num(v.best, 0, 100, 0)), plays: Math.round(num(v.plays, 0, 1e6, 0)), last: num(v.last, 0, 1e14, 0) };
    if (obj(v.run) && Number.isInteger(v.run.pos) && v.run.pos > 0 && v.run.pos < 5000) {
      r.run = { pos: v.run.pos, clean: Math.round(num(v.run.clean, 0, 5000, 0)), missed: Math.round(num(v.run.missed, 0, 5000, 0)), jumped: !!v.run.jumped, byHand: !!v.run.byHand,
        missAt: Array.isArray(v.run.missAt) ? v.run.missAt.filter(x => Number.isInteger(x) && x >= 0 && x < 5000).slice(-50) : [], at: num(v.run.at, 0, 1e14, 0) };
    }
    clean.songs[id] = r;
  }
  clean.echo = {};
  if (s && obj(s.echo)) {
    if (obj(s.echo.pref)) clean.echo.pref = { pool: String(s.echo.pref.pool || 'ce').slice(0, 10), len: Math.round(num(s.echo.pref.len, 1, 3, 1)) };
    if (obj(s.echo.best)) { clean.echo.best = {}; for (const [k, v] of Object.entries(s.echo.best)) if (/^[a-z]+-\d$/.test(k)) clean.echo.best[k] = Math.round(num(v, 0, 1e4, 0)); }
  }
  clean.drafts = {};
  for (const [id, v] of src('drafts')) if (obj(v) && /^[\w-]{1,40}$/.test(id)) clean.drafts[id] = { title: String(v.title || '').slice(0, 60), bars: String(v.bars || '').slice(0, 2000) };
  clean.last = s && obj(s.last) && typeof s.last.route === 'string' && /^#\/[\w\/%-]{0,80}$/.test(s.last.route)
    ? { route: s.last.route, label: String(s.last.label || '').slice(0, 80), at: num(s.last.at, 0, 1e14, 0) } : null;
  clean.prefs.volume = num(clean.prefs.volume, 0.1, 1, 0.7);
  // 1.0 had 'auto' (follow the phone); since 1.1 the warm dark look is the default
  if (!['light', 'dark'].includes(clean.prefs.theme)) clean.prefs.theme = 'dark';
  if (!OTO_COLORS.includes(clean.prefs.color)) clean.prefs.color = 'pink';
  if (!['low', 'mid', 'hi'].includes(clean.map.range)) clean.map.range = 'mid';
  clean.map.lowest = typeof clean.map.lowest === 'number' && clean.map.lowest > 20 && clean.map.lowest < 110 ? clean.map.lowest : null;
  clean.map.marks = {}; clean.map.skipped = {};
  if (s && s.map) {
    for (const n of MAP_NOTES) {
      const m = s.map.marks && s.map.marks[n];
      if (obj(m)) clean.map.marks[n] = { midi: num(m.midi, 20, 110, 60), at: num(m.at, 0, 1e14, 0) };
      if (s.map.skipped && s.map.skipped[n]) clean.map.skipped[n] = true;
    }
  }
  if (![48, 60, 72, 36, 84].includes(clean.map.base)) clean.map.base = 60;
  const seen = new Set(BUILTIN_IDS);
  clean.custom = (Array.isArray(s && s.custom) ? s.custom : [])
    .filter(c => obj(c) && typeof c.bars === 'string' && typeof c.title === 'string')
    .map(c => {
      let id = /^[\w-]{1,40}$/.test(String(c.id)) ? String(c.id) : '';
      while (!id || seen.has(id)) id = 'm' + Math.random().toString(36).slice(2, 9);
      seen.add(id);
      return { id, title: c.title.slice(0, 60), bars: c.bars.slice(0, 2000) };
    }).slice(0, 200);
  // up to 1.1 the setting was 'tolerance' (default 35, too strict): keep only a deliberate strict choice
  const old = s && obj(s.prefs) && s.prefs.tol === undefined ? s.prefs.tolerance : null;
  if (old === 15) clean.prefs.tol = 15;
  else if (old === 25) clean.prefs.tol = 35;
  if (![15, 35, 60, 100].includes(clean.prefs.tol)) clean.prefs.tol = 100;
  if (!(clean.prefs.tempo >= 40 && clean.prefs.tempo <= 160)) clean.prefs.tempo = 84;
  return clean;
}

export let state = fresh();
export let storageOk = true;

export function load() {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { storageOk = false; }
  if (raw) {
    try { state = sanitize(JSON.parse(raw)); return state; } catch (e) { /* corrupt: start fresh but keep a copy */
      try { localStorage.setItem(KEY + '.broken', raw); } catch (e2) {}
    }
  }
  state = fresh();
  // carry over ticks from the first one-page guide, if this browser has them
  for (const k of OLD_KEYS) {
    try {
      const old = JSON.parse(localStorage.getItem(k) || 'null');
      if (old && old.done) Object.assign(state.done, old.done);
      if (old && old.tempo) state.prefs.tempo = old.tempo;
    } catch (e) {}
  }
  return state;
}

let timer = 0;
const listeners = new Set();
export function onSaveError(fn) { listeners.add(fn); }

export function saveNow() {
  clearTimeout(timer);
  timer = 0;
  try { localStorage.setItem(KEY, JSON.stringify(state)); storageOk = true; }
  catch (e) { storageOk = false; listeners.forEach(fn => fn(e)); }
}

export function save() {
  if (!timer) timer = setTimeout(saveNow, 250);
}

export function flush() { if (timer) saveNow(); }

export function exportText() {
  return JSON.stringify(state);
}

export function importText(text) {
  const parsed = JSON.parse(text);           // throws on bad input; caller shows the message
  if (!parsed || parsed.v !== 1) throw new Error('version');
  state = sanitize(parsed);
  saveNow();
  return state;
}

export function resetAll() {
  state = fresh();
  saveNow();
  return state;
}

// Ask the browser not to evict our data when space runs low (silently ignored where unsupported)
export function askPersist() {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}
}

export function today(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addPractice(seconds) {
  const k = today();
  state.practice[k] = Math.round(((state.practice[k] || 0) + seconds) * 10) / 10;
  save();
}

// Days in a row with at least a minute of playing, counting today only if it already has one
export function streak() {
  let n = 0;
  const d = new Date();
  if ((state.practice[today(d)] || 0) < 60) d.setDate(d.getDate() - 1);
  while ((state.practice[today(d)] || 0) >= 60) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
