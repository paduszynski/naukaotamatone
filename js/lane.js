// The melody lane: the whole drawn stem on the left, to the same scale as in the tuner, and the notes
// flowing toward it, each tile at the height of its place on the stem. While listening the lane scrolls with the music and the
// finger shows where each note is pressed; in "Graj ze mną" it waits on the current note and a beam
// shows the note being played, so hitting the tile is something you can see.
import { otamatoneSVG, noteColor, stemY, setFinger, setTarget, setMouth, TAPE_LO, TAPE_HI } from './stem.js';
import { esc } from './ui.js';
import { tileLabel } from './music.js';

const STEM_SHOW = 108;   // visible part of the stem drawing (its right side holds only the tail curl)
const PLAYHEAD = 30;     // playhead x inside the lane
const STATES = ['cur', 'hit', 'miss', 'past', 'on', 'miss-now'];

export function createLane(box, song, { onTap, lyrics = true } = {}) {
  const notes = song.notes;
  const used = [...new Set(notes.filter(n => n.midi !== null).map(n => n.midi))].sort((a, b) => a - b);
  // always the whole stem; longer only for the user's own melodies that go beyond it
  const lo = Math.min(TAPE_LO, ...used), hi = Math.max(TAPE_HI, ...used);
  const starts = [];
  let t = 0;
  notes.forEach(n => { starts.push(t); t += n.beats; });
  const minBeats = Math.min(1, ...notes.map(n => n.beats));
  let stem = null, svg = null, move = null, beam = null, W = 0, H = 0, ppb = 0;
  let pos = 0, raf = 0, showLyrics = lyrics, lastSheet = null, lastTarget = null;

  function draw() {
    W = box.clientWidth;
    if (!W) return;
    H = W >= 700 ? 560 : 300;
    ppb = Math.max(W >= 700 ? 64 : 46, 34 / minBeats);
    const marks = used.map(m => ({ rel: m, label: tileLabel(noteOf(m)), cls: 'song', color: noteColor(m) }));
    const laneW = Math.max(120, W - STEM_SHOW);
    const th = showLyrics && notes.some(n => n.syl) ? 36 : 28;
    box.innerHTML = `<div class="lane-stem">${otamatoneSVG({ lo, hi, height: H, marks, label: 'Gryf: gdzie leżą nuty tej melodii' }).__raw}</div>` +
      `<svg class="lane-svg" width="${laneW}" height="${H}" viewBox="0 0 ${laneW} ${H}" aria-hidden="true"></svg>`;
    stem = box.querySelector('.oto');
    svg = box.querySelector('.lane-svg');
    let rows = '', tiles = '', bars = '';
    used.forEach(m => { const y = stemY(stem, m).toFixed(1); rows += `<line class="row-line" x1="0" x2="${laneW}" y1="${y}" y2="${y}" style="--c:${noteColor(m)}"/>`; });
    let lastBar = notes.length ? notes[0].bar : 0;
    notes.forEach((n, i) => {
      const x = starts[i] * ppb;
      if (n.bar !== lastBar) { bars += `<line class="bar-line" x1="${(x - 2).toFixed(1)}" x2="${(x - 2).toFixed(1)}" y1="8" y2="${H - 8}"/>`; lastBar = n.bar; }
      if (n.midi === null) return;
      const w = Math.max(24, n.beats * ppb - 5);
      const y = stemY(stem, n.midi);
      const syl = showLyrics && n.syl ? `<text class="t-syl" x="${(x + w / 2).toFixed(1)}" y="${(y + 12).toFixed(1)}">${esc(n.syl)}</text>` : '';
      tiles += `<g class="tile" data-i="${i}" style="--c:${noteColor(n.midi)}">` +
        `<rect x="${x.toFixed(1)}" y="${(y - th / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${th}" rx="9"/>` +
        `<text class="t-note" x="${(x + w / 2).toFixed(1)}" y="${(y + (syl ? -1 : 5)).toFixed(1)}">${esc(tileLabel(n))}</text>${syl}</g>`;
    });
    svg.innerHTML = `${rows}<g class="lane-move">${bars}${tiles}</g>` +
      `<line class="playhead" x1="${PLAYHEAD}" x2="${PLAYHEAD}" y1="4" y2="${H - 4}"/>` +
      `<line class="beam" x1="-4" x2="${PLAYHEAD}" y1="0" y2="0" style="display:none"/>`;
    move = svg.querySelector('.lane-move');
    beam = svg.querySelector('.beam');
    place(pos, false);
    if (lastSheet) lane.sync(lastSheet);
    if (lastTarget != null) setTarget(stem, lastTarget);
  }

  const noteOf = m => {
    const n = notes.find(x => x.midi === m);
    return n || { midi: m, label: '?', octave: 0 };
  };

  function place(beat, animate) {
    pos = beat;
    if (!move) return;
    move.style.transition = animate ? 'transform .38s cubic-bezier(.2,.8,.2,1)' : 'none';
    move.style.transform = `translateX(${(PLAYHEAD + 3 - beat * ppb).toFixed(1)}px)`;
  }

  // listening: scroll with the music from note i (called at every note, which keeps it in sync)
  let t0 = 0, b0 = 0, bps = 1;
  function frame(now) {
    place(b0 + (now - t0) / 1000 * bps, false);
    raf = requestAnimationFrame(frame);
  }

  const lane = {
    // play-along: wait on note i
    at(i, animate = true) { this.stopFlow(); place(starts[Math.min(i, starts.length - 1)] || 0, animate); },
    flow(i, bpm) {
      t0 = performance.now(); b0 = starts[i]; bps = bpm / 60;
      if (!raf) raf = requestAnimationFrame(frame);
      const n = notes[i];
      if (n && n.midi !== null) { setFinger(stem, n.midi, true); setMouth(stem, 0.9); }
      else { setFinger(stem, null); setMouth(stem, 0); }
    },
    stopFlow() { if (raf) cancelAnimationFrame(raf); raf = 0; setMouth(stem, 0); },
    // copies the state classes of the sheet tiles (the list below), so both always agree
    sync(sheetTiles) {
      lastSheet = sheetTiles;
      if (!svg) return;
      svg.querySelectorAll('.tile').forEach(g => {
        const src = sheetTiles[Number(g.dataset.i)];
        if (src) STATES.forEach(c => g.classList.toggle(c, src.classList.contains(c)));
      });
    },
    // what the mic hears (relative midi) or null
    live(rel, good = false) {
      setFinger(stem, rel, good);
      setMouth(stem, rel == null ? 0 : 0.8);
      if (!beam) return;
      if (rel == null) { beam.style.display = 'none'; return; }
      const y = stemY(stem, rel).toFixed(1);
      beam.style.display = '';
      beam.setAttribute('y1', y); beam.setAttribute('y2', y);
      beam.classList.toggle('good', good);
    },
    target(rel) { lastTarget = rel; setTarget(stem, rel); },
    lyrics(on) { showLyrics = on; draw(); },
    destroy() { this.stopFlow(); ro.disconnect(); }
  };

  box.addEventListener('click', e => {
    const g = e.target.closest && e.target.closest('[data-i]');
    if (g && onTap) onTap(Number(g.dataset.i));
  });
  let lastW = 0;
  const ro = new ResizeObserver(() => { if (box.clientWidth !== lastW) { lastW = box.clientWidth; draw(); } });
  ro.observe(box);
  draw();
  lastW = box.clientWidth;
  return lane;
}
