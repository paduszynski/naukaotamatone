// The drawn Otamatone used by the tuner, the stem-marking wizard, the melody lane and the on-screen
// instrument. It is held upright: the tail (low notes) at the top, the singing head (high notes) at
// the bottom. Note positions follow a string: they get closer together toward the head.
import { esc, raw, mapLabel, mapMidi } from './ui.js';
import { state, MAP_NOTES } from './store.js';

// One colour per note name, the same in the lane, on the tape and on the on-screen instrument
export const NOTE_COLORS = ['#ff6b6b', '#ff8f5a', '#ffa94d', '#ffc94a', '#ffe066', '#8ce99a', '#4fdba0', '#38d9a9', '#3cc4d6', '#4dabf7', '#8d9cff', '#b197fc'];
export const noteColor = midi => NOTE_COLORS[((Math.round(midi) % 12) + 12) % 12];

// 0 at lo (tail end) … 1 at hi. A whole stem is drawn true to life: each octave takes half the length
// of the one before, like on a string (within about 2 % of the maker's Deluxe note chart).
// The zoomed-in lane of a melody mixes in even spacing, so that its tiles do not overlap.
export function stemFrac(rel, lo, hi) {
  const f = r => 1 - Math.pow(2, -(r - lo) / 12);
  const even = hi - lo > 20 ? 0 : 0.45;
  return even * (rel - lo) / (hi - lo) + (1 - even) * f(rel) / f(hi);
}
export function relAtFrac(frac, lo, hi) {
  frac = Math.max(0, Math.min(1, frac));
  let a = lo, b = hi;
  for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (stemFrac(m, lo, hi) < frac) a = m; else b = m; }
  return (a + b) / 2;
}

let uid = 0;
export const STEM_W = 150;

// Layout of one drawing: where the strip starts and ends (in SVG units = CSS px at scale 1)
export function stemGeometry(height, head = true) {
  const tubeX = 30, tubeW = 34;
  const top = 34;
  const headR = head ? Math.min(52, Math.max(34, height * 0.12)) : 0;
  const headCy = height - headR - 6;
  const bot = head ? headCy - headR - 18 : height - 18;
  return { tubeX, tubeW, top, bot, headR, headCy, cx: tubeX + tubeW / 2, stripX: tubeX + 6 + 6 };
}

// Spreads labels that would overlap; returns label y for each input y (same order as given)
export function spreadLabels(ys, gap, min, max) {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  const out = new Array(ys.length);
  let prev = -Infinity;
  order.forEach(o => { o.ly = Math.max(o.y, prev + gap); prev = o.ly; });
  // pushed past the end: move the tail back up
  let next = max;
  for (let k = order.length - 1; k >= 0; k--) { order[k].ly = Math.min(order[k].ly, next); next = order[k].ly - gap; }
  order.forEach(o => { out[o.i] = Math.max(min, o.ly); });
  return out;
}

// opts:
//   lo, hi    relative midi (C4 = 60 scale) at the tail end and at the head end of the strip
//   height    drawing height (width is always STEM_W)
//   marks     [{ rel, label, cls: 'done' | 'todo' | 'hl' | 'song', color }]
//   head      draw the head (with a face that can sing)
export function otamatoneSVG({ lo, hi, height = 420, marks = [], head = true, cls = '', label = 'Otamatone' } = {}) {
  const id = 'oto' + (++uid);
  const g = stemGeometry(height, head);
  const { tubeX, tubeW, top, bot, headR, headCy, cx, stripX } = g;
  const y = rel => top + stemFrac(rel, lo, hi) * (bot - top);
  const tapeX = tubeX + tubeW - 14;
  const ys = marks.map(m => y(m.rel));
  const lys = spreadLabels(ys, 15, top - 4, bot + (head ? 6 : 4));
  const markSvg = marks.map((m, i) => {
    const my = ys[i].toFixed(1), ly = lys[i].toFixed(1);
    const lx = tubeX + tubeW + 16;
    const lead = Math.abs(lys[i] - ys[i]) > 1.5
      ? `<path class="lead" d="M${tubeX + tubeW + 3} ${my} L${lx - 3} ${ly}"/>` : '';
    const fill = m.color ? ` style="--c:${esc(m.color)}"` : '';
    return `<g class="mk ${esc(m.cls || 'done')}" data-rel="${m.rel}"${fill}>` +
      `<line x1="${stripX + 7}" y1="${my}" x2="${tubeX + tubeW + 3}" y2="${my}"/>${lead}` +
      `<text x="${lx}" y="${(lys[i] + 4.5).toFixed(1)}">${esc(m.label)}</text></g>`;
  }).join('');
  const headSvg = head ? `
    <g class="head">
      <circle cx="${cx}" cy="${headCy}" r="${headR}" fill="url(#${id}h)"/>
      <ellipse class="shine" cx="${cx - headR * .38}" cy="${headCy - headR * .45}" rx="${headR * .28}" ry="${headR * .16}" transform="rotate(-30 ${cx - headR * .38} ${headCy - headR * .45})"/>
      <g class="eyes">
        <ellipse cx="${cx - headR * .34}" cy="${headCy - headR * .22}" rx="${headR * .1}" ry="${headR * .15}"/>
        <ellipse cx="${cx + headR * .34}" cy="${headCy - headR * .22}" rx="${headR * .1}" ry="${headR * .15}"/>
        <circle class="glint" cx="${cx - headR * .31}" cy="${headCy - headR * .28}" r="${headR * .04}"/>
        <circle class="glint" cx="${cx + headR * .37}" cy="${headCy - headR * .28}" r="${headR * .04}"/>
      </g>
      <g class="mouth">
        <ellipse class="lips" cx="${cx}" cy="${headCy + headR * .3}" rx="${headR * .36}" ry="${headR * .3}"/>
        <ellipse class="tongue" cx="${cx}" cy="${headCy + headR * .44}" rx="${headR * .2}" ry="${headR * .11}"/>
      </g>
    </g>` : '';
  return raw(`<svg class="oto ${esc(cls)}" viewBox="0 0 ${STEM_W} ${height}" width="${STEM_W}" height="${height}" role="img" aria-label="${esc(label)}"
    data-lo="${lo}" data-hi="${hi}" data-top="${top}" data-bot="${bot}" data-x="${stripX}">
    <defs>
      <linearGradient id="${id}b" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" style="stop-color:var(--oto-lo)"/><stop offset=".3" style="stop-color:var(--oto-hi)"/>
        <stop offset=".7" style="stop-color:var(--oto)"/><stop offset="1" style="stop-color:var(--oto-lo)"/>
      </linearGradient>
      <radialGradient id="${id}h" cx=".35" cy=".3" r=".75">
        <stop offset="0" style="stop-color:var(--oto-hi)"/><stop offset=".55" style="stop-color:var(--oto)"/><stop offset="1" style="stop-color:var(--oto-lo)"/>
      </radialGradient>
    </defs>
    <path class="tail" d="M${cx} ${top - 10} C ${cx + 10} ${top - 30}, ${cx + 44} ${top - 30}, ${cx + 48} ${top - 6}" stroke="url(#${id}b)"/>
    <rect class="tube" x="${tubeX}" y="${top - 20}" width="${tubeW}" height="${(head ? headCy : bot + 14) - top + 20}" rx="${tubeW / 2}" fill="url(#${id}b)"/>
    <rect class="strip" x="${tubeX + 6}" y="${top}" width="12" height="${bot - top}" rx="6"/>
    <rect class="tape" x="${tapeX}" y="${top - 6}" width="9" height="${bot - top + 12}" rx="2"/>
    ${markSvg}
    ${headSvg}
    <circle class="target" cx="${stripX}" cy="0" r="13" style="display:none"/>
    <g class="finger" style="display:none"><circle class="halo" cx="${stripX}" cy="0" r="15"/><circle class="dot" cx="${stripX}" cy="0" r="8.5"/></g>
  </svg>`);
}

function geo(svg) {
  const d = svg.dataset;
  return { lo: +d.lo, hi: +d.hi, top: +d.top, bot: +d.bot };
}
// y of a relative midi in a drawing, clamped to the strip
export function stemY(svg, rel) {
  const { lo, hi, top, bot } = geo(svg);
  const r = Math.max(lo, Math.min(hi, rel));
  return top + stemFrac(r, lo, hi) * (bot - top);
}
export function relAtY(svg, yy) {
  const { lo, hi, top, bot } = geo(svg);
  return relAtFrac((yy - top) / (bot - top), lo, hi);
}

// Where the finger is (what sounds now). good: the note is clean. null hides it.
export function setFinger(svg, rel, good = false) {
  if (!svg) return;
  const f = svg.querySelector('.finger');
  if (rel == null || !isFinite(rel)) { f.style.display = 'none'; return; }
  const { lo, hi } = geo(svg);
  f.style.display = '';
  f.classList.toggle('good', !!good);
  f.classList.toggle('out', rel < lo - 0.5 || rel > hi + 0.5);
  f.setAttribute('transform', `translate(0 ${stemY(svg, rel).toFixed(1)})`);
}
// Where the finger should go
export function setTarget(svg, rel) {
  if (!svg) return;
  const t = svg.querySelector('.target');
  if (rel == null) { t.style.display = 'none'; return; }
  t.style.display = '';
  t.setAttribute('cy', stemY(svg, rel).toFixed(1));
}
// Opens the mouth: 0 closed … 1 wide open ("wah")
export function setMouth(svg, open) {
  if (!svg) return;
  svg.style.setProperty('--open', String(0.22 + 0.78 * Math.max(0, Math.min(1, open))));
}
// Highlights one tape mark (by relative midi), e.g. the note being marked
export function setMark(svg, rel, cls, on) {
  if (!svg) return;
  svg.querySelectorAll('.mk').forEach(m => { if (Number(m.dataset.rel) === rel) m.classList.toggle(cls, on); });
}

// ---------- the user's tape: all the notes that can be marked, done ones in colour ----------
// A Deluxe plays from F↓, at the very end of the strip, to about A
export const TAPE_LO = mapMidi('F-'), TAPE_HI = mapMidi('G+') + 2;
export function tapeSVG({ height = 400, highlight = null, head = true } = {}) {
  const marks = MAP_NOTES.map(n => {
    const done = !!state.map.marks[n];
    return { rel: mapMidi(n), label: mapLabel(n), cls: (done ? 'done' : 'todo') + (highlight === n ? ' hl' : ''), color: done ? noteColor(mapMidi(n)) : null };
  });
  return raw(`<p class="oto-cap">↑ ogonek · nisko</p>${otamatoneSVG({ lo: TAPE_LO, hi: TAPE_HI, height, marks, head, label: 'Otamatone z kreskami na taśmie' }).__raw}<p class="oto-cap">buzia · wysoko ↓</p>`);
}
