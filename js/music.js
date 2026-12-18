// Melody notation used by the songs and by "Moje melodie".
// A melody is tokens separated by spaces; "|" separates bars (optional).
//   C D E F G A H          notes of the main octave (C = the first C marked on the stem)
//   Cis Dis Fis Gis B      sharps and B (= Ais); also Des Es Ges As
//   C+  G-                 "+" one octave up, "-" one octave down (may repeat: C++)
//   E:2  D:.5  G:1.5       length in beats (default 1)
//   P  P:2                 rest (pauza)
// Lower case is accepted. Apostrophe means up and comma down (c' = C+, g, = G-), for people used to them.

const STEP = { c: 0, cis: 1, des: 1, d: 2, dis: 3, es: 3, e: 4, f: 5, fis: 6, ges: 6, g: 7, gis: 8, as: 8, a: 9, ais: 10, b: 10, h: 11 };
export const TOKEN_RE = /^(cis|des|dis|es|fis|ges|gis|as|ais|[cdefgabhp])([+\-',]*)(?::(\d*\.?\d+))?$/i;

// Display name of a step (0..11) in Polish notation
export const STEP_NAME = ['C', 'Cis', 'D', 'Dis', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'B', 'H'];

// Returns { notes: [{ midi|null, beats, label, octave, bar }], errors: [token...] }.
// midi is relative to C4 = 60 (the "main" octave); null means a rest.
export function parseMelody(text) {
  const notes = [], errors = [];
  let bar = 0;
  String(text || '').replace(/[\n;]+/g, ' | ').split(/\s+/).filter(Boolean).forEach(raw => {
    if (raw === '|') { if (notes.length && notes[notes.length - 1].bar === bar) bar++; return; }
    const m = TOKEN_RE.exec(raw);
    if (!m) { errors.push(raw); return; }
    const name = m[1].toLowerCase();
    const marks = m[2] || '';
    let octave = 0;
    for (const ch of marks) octave += (ch === '+' || ch === "'") ? 1 : -1;
    const beats = m[3] ? parseFloat(m[3]) : 1;
    if (!(beats > 0 && beats <= 8)) { errors.push(raw); return; }
    if (name === 'p') { notes.push({ midi: null, beats, label: 'P', octave: 0, bar }); return; }
    const step = STEP[name];
    if (octave < -2 || octave > 2) { errors.push(raw); return; }
    notes.push({ midi: 60 + step + 12 * octave, beats, label: STEP_NAME[step], octave, bar });
  });
  return { notes, errors };
}

// Writes notes back in the canonical form (for saving edited melodies).
export function formatNote(n) {
  const base = n.midi === null ? 'P' : n.label + (n.octave > 0 ? '+'.repeat(n.octave) : '-'.repeat(-n.octave));
  return n.beats === 1 ? base : `${base}:${String(n.beats).replace(/^0\./, '.')}`;
}

export function formatMelody(notes) {
  let out = '', bar = notes.length ? notes[0].bar : 0;
  notes.forEach((n, i) => {
    if (i && n.bar !== bar) { out += ' |'; bar = n.bar; }
    out += (i ? ' ' : '') + formatNote(n);
  });
  return out;
}

// Short label for a note tile: "C", "C↑", "G↓", "Fis"
export function tileLabel(n) {
  if (n.midi === null) return '–';
  return n.label + (n.octave > 0 ? '↑'.repeat(n.octave) : '↓'.repeat(-n.octave));
}

// Spoken label for screen readers: "wysokie C", "niskie G"
export function spokenLabel(n) {
  if (n.midi === null) return 'pauza';
  const pre = n.octave > 0 ? 'wysokie ' : n.octave < 0 ? 'niskie ' : '';
  return pre + n.label;
}

// Distinct notes a melody needs, sorted low to high, as midi numbers (relative to C4 = 60)
export function notesUsed(notes) {
  return [...new Set(notes.filter(n => n.midi !== null).map(n => n.midi))].sort((a, b) => a - b);
}

// Polish plural: plural(5, 'nuta', 'nuty', 'nut') -> 'nut'
export function plural(n, one, few, many) {
  if (n === 1) return one;
  const last = n % 10, lastTwo = n % 100;
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? few : many;
}
