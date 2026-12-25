// One melody: listen to it, or play it with the app ("Graj ze mną"): the mic listens and moves on
// when the right note is held. Progress inside a melody is saved, so it can be continued later.
// Without a microphone the same screen works by hand: play the note, tap "Dalej".
import { getSong, songRecord, missingMarks } from '../library.js';
import { PLAN_SONGS, SONGS } from '../songs.js';
import { onReading, onStatus, stopMic, startMic, canListen, micStatus } from '../mic.js';
import { playMelody, stopMelody, isPlaying, tone, chime } from '../audio.js';
import { nearestOfClass, fits, stillRinging } from '../pitch.js';
import { state, save, saveNow } from '../store.js';
import { html, mount, $, $$, icon, meterHTML, setMeter, starsHTML, seg, noteName, confirmBox, toast, mapLabel, announce } from '../ui.js';
import { tileLabel, spokenLabel, plural } from '../music.js';
import { micPanel } from './micpanel.js';
import { marksDone } from './mapa.js';
import { createLane } from '../lane.js';
import { noteColor } from '../stem.js';

const TEMPOS = [{ value: 60, label: 'Wolno' }, { value: 84, label: 'Średnio' }, { value: 112, label: 'Szybko' }];
// The chosen tempo is relative to the song's own: "Średnio" (84) plays it at song.bpm
const tempoOf = song => Math.round(state.prefs.tempo * (song.bpm || 84) / 84);
const HOLD_MS = 110;       // the right note must sound this long to count
const WRONG_MS = 320;      // a wrong note held this long counts as a mistake
const NUDGE_MS = 450;      // holding the previous (same) note this long: remind to re-press
const NO_MIC = ['denied', 'error', 'blocked'];

export function starsFor(clean, total) {
  const acc = total ? clean / total : 0;
  return acc >= 0.9 ? 3 : acc >= 0.7 ? 2 : 1;
}

// Note number as people count it: rests do not count
export const playableIndex = (song, i) => song.notes.slice(0, i).filter(n => n.midi !== null).length;

// The next built-in melody worth playing after this one (not yet 3 stars), in list order
export function nextSong(id) {
  const i = SONGS.findIndex(s => s.id === id);
  const order = [...SONGS.slice(i + 1), ...SONGS.slice(0, Math.max(0, i))];
  return order.find(s => ((state.songs[s.id] || {}).stars || 0) < 3) || null;
}

export default {
  title: 'Melodia',
  render(el, [id]) {
    const song = getSong(id);
    this.el = el;
    this.playing = false;
    this.title = 'Melodia';
    if (!song) {
      mount(el, html`<header class="view-head"><a class="back" href="#/melodie">${icon('back')}<span>Melodie</span></a><h1>Nie ma takiej melodii</h1><p>Może została usunięta.</p><a class="btn primary" href="#/melodie">Wybierz melodię</a></header>`);
      return;
    }
    this.song = song;
    this.pitches = song.notes.filter(n => n.midi !== null).map(n => n.midi);
    this.title = song.title;
    const rec = songRecord(song.id);
    const missing = missingMarks(song);
    const run = rec.run && rec.run.pos > 0 && rec.run.pos < song.notes.length ? rec.run : null;
    const mic = canListen();
    const runN = run ? playableIndex(song, run.pos) + 1 : 0;
    mount(el, html`
      <div class="song-layout">
          <header class="view-head s-head">
            <a class="back" href="#/melodie">${icon('back')}<span>Melodie</span></a>
            <div class="row between top"><h1>${song.title}</h1>${starsHTML(rec.stars || 0)}</div>
            <p class="soft">${song.custom ? `Moja melodia · ${song.playable} ${plural(song.playable, 'nuta', 'nuty', 'nut')}` : song.meta}</p>
            ${song.tip ? html`<p class="tip">${song.tip}</p>` : ''}
            ${song.errors.length ? html`<p class="notice warn">Pomijam zapisy, których nie rozumiem: ${song.errors.join(' ')}</p>` : ''}
          </header>

          <section class="card lane-card" aria-label="Melodia na gryfie">
            <div class="lane" id="s-lane"></div>
            <p class="small soft lane-note">Kafelki płyną na wysokości swojej kreski na gryfie. Dotknij kafelka, żeby go usłyszeć.</p>
          </section>

          <section class="card controls">
            ${song.playable ? html`<div class="row wrap">
              ${run ? html`<button type="button" class="btn primary big" id="s-resume">${icon('skip')}<span>Kontynuuj od nuty ${runN}</span></button>` : ''}
              <button type="button" class="btn ${run ? '' : 'primary'} big" id="s-play">${icon(mic ? 'mic' : 'play')}<span>${run ? 'Od początku' : mic ? 'Graj ze mną' : 'Graj krok po kroku'}</span></button>
              <button type="button" class="btn big" id="s-listen">${icon('play')}<span>Posłuchaj</span></button>
            </div>` : html`<p>Ta melodia nie ma jeszcze żadnej nuty.</p>`}
            <div class="row wrap">
              <span class="label" id="tempo-l">Tempo odtwarzania</span><span id="s-tempo"></span>
            </div>
            ${mic ? html`<label class="switch small" id="p-hidden-l"><input type="checkbox" id="p-hidden" ${state.prefs.hidden ? 'checked' : ''}><span>Bez podpowiedzi: stroik ukryty, liczą się tylko trafienia</span></label>` : ''}
            ${marksDone() === 0 ? html`<p class="small">Na taśmie nie ma jeszcze kresek. Z nimi łatwiej trafić w nuty: <a href="#/mapa">oznacz nuty na gryfie</a>.</p>`
              : missing.length ? html`<p class="small warn-text">Ta melodia używa nut, których nie ma jeszcze na taśmie: ${missing.map(mapLabel).join(', ')}. <a href="#/mapa">Oznacz je</a>.</p>` : ''}
            ${!mic ? html`<p class="small soft">Tutaj mikrofon nie działa, więc aplikacja nie usłyszy instrumentu. W trybie „krok po kroku” grasz nutę i dotykasz „Dalej”.</p>` : ''}
          </section>

          <section class="card play" id="s-panel" hidden aria-label="Graj ze mną">
            <div class="play-top">
              <div class="big-note tape" id="p-note">–</div>
              <div class="play-info">
                <div class="verdict" id="p-verdict">Zagraj pierwszą nutę</div>
                <p class="hint small" id="p-hint">&nbsp;</p>
                <div class="row between small"><span class="soft" id="p-count"></span><span class="next-notes" id="p-next" aria-label="Następne nuty"></span></div>
                <div class="progress"><span id="p-bar"></span></div>
              </div>
            </div>
            <div id="p-meter-wrap">${meterHTML('p-meter')}</div>
            <button type="button" class="btn primary big wide" id="p-next-btn" hidden>${icon('skip')}<span>Dalej</span></button>
            <div id="p-mic"></div>
            <div class="icon-row">
              <button type="button" class="btn" id="p-show">${icon('ear')}<span>Posłuchaj</span></button>
              <button type="button" class="btn" id="p-skip">${icon('skip')}<span>Pomiń</span></button>
              <button type="button" class="btn" id="p-restart">${icon('restart')}<span>Od nowa</span></button>
              <button type="button" class="btn" id="p-stop">${icon('stop')}<span>Koniec</span></button>
            </div>
          </section>

          <section class="card result" id="s-result" hidden></section>

        <section class="card sheet">
          <div class="row between"><h2>Nuty</h2>${song.notes.some(n => n.syl) ? html`<label class="switch small"><input type="checkbox" id="s-lyrics" ${state.prefs.lyrics ? 'checked' : ''}><span>Słowa</span></label>` : ''}</div>
          <p class="small soft">Dotknij kafelka, żeby usłyszeć nutę. Szeroki kafelek to długa nuta, ↑ oktawa wyżej, ↓ niżej.</p>
          <div class="bars ${state.prefs.lyrics && song.notes.some(n => n.syl) ? 'lyrics' : ''}" id="s-bars"></div>
          ${song.custom ? html`<div class="row wrap"><a class="btn" href="#/edytor/${song.id}">${icon('edit')}<span>Edytuj melodię</span></a><button type="button" class="btn danger-text" id="s-del">${icon('trash')}<span>Usuń melodię</span></button></div>` : ''}
        </section>
      </div>
    `);

    // sheet
    const bars = $('#s-bars', el);
    let barEl = null, lastBar = -1;
    song.notes.forEach((n, i) => {
      if (n.bar !== lastBar) { barEl = document.createElement('div'); barEl.className = 'bar'; bars.append(barEl); lastBar = n.bar; }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'note tape' + (n.midi === null ? ' rest' : '');
      b.dataset.i = i;
      b.style.setProperty('--b', n.beats);
      if (n.midi !== null) b.style.setProperty('--c', noteColor(n.midi));
      b.setAttribute('aria-label', spokenLabel(n) + (n.beats !== 1 ? `, ${String(n.beats).replace('.', ',')} ${Number.isInteger(n.beats) ? plural(n.beats, 'miara', 'miary', 'miar') : 'miary'}` : ''));
      const lab = document.createElement('span');
      lab.className = 'nl';
      lab.textContent = n.midi === null ? '–' : n.label;
      if (n.octave) { const sup = document.createElement('sup'); sup.textContent = (n.octave > 0 ? '↑' : '↓').repeat(Math.abs(n.octave)); lab.append(sup); }
      b.append(lab);
      if (n.syl) { const s = document.createElement('span'); s.className = 'syl'; s.textContent = n.syl; b.append(s); }
      barEl.append(b);
    });
    this.tiles = $$('.note', bars);
    if (run) this.tiles.forEach((t, i) => { if (i < run.pos) t.classList.add('past'); });
    const hasLyrics = song.notes.some(n => n.syl);
    this.lane = createLane($('#s-lane', el), song, {
      lyrics: state.prefs.lyrics && hasLyrics,
      onTap: i => { const n = song.notes[i]; if (n && n.midi !== null) tone(n.midi - 60 + state.map.base, Math.min(1.2, 0.35 + n.beats * 0.3)); }
    });
    this.lane.at(run ? run.pos : 0, false);
    this.lane.sync(this.tiles);

    const lyr = $('#s-lyrics', el);
    if (lyr) lyr.addEventListener('change', () => { state.prefs.lyrics = lyr.checked; save(); bars.classList.toggle('lyrics', lyr.checked); this.lane.lyrics(lyr.checked); });

    $('#s-tempo', el).replaceWith(seg(TEMPOS, TEMPOS.some(t => t.value === state.prefs.tempo) ? state.prefs.tempo : 84, v => {
      state.prefs.tempo = v; save();
      if (isPlaying()) this.listen(true);
    }, 'Tempo odtwarzania'));

    const on = (sel, fn) => { const b = $(sel, el); if (b) b.addEventListener('click', fn); };
    on('#s-listen', () => this.listen());
    on('#s-play', () => this.startPlay(0));
    on('#s-resume', () => this.startPlay(run.pos, run));

    bars.addEventListener('click', e => {
      const t = e.target.closest('.note');
      if (!t) return;
      const i = Number(t.dataset.i);
      const n = song.notes[i];
      if (n.midi !== null) tone(n.midi - 60 + state.map.base, Math.min(1.2, 0.35 + n.beats * 0.3));
    });

    on('#p-show', () => { const n = this.current(); if (n) tone(n.midi - 60 + state.map.base, 0.9); });
    on('#p-skip', () => this.accept(true));
    on('#p-next-btn', () => this.accept(false, true));
    on('#p-restart', () => this.startPlay(0));
    on('#p-stop', () => this.stopPlay(true));
    const hiddenBox = $('#p-hidden', el);
    if (hiddenBox) hiddenBox.addEventListener('change', () => { state.prefs.hidden = hiddenBox.checked; save(); this.applyMode(); });

    on('#s-del', async () => {
      if (!(await confirmBox(`Usunąć melodię „${song.title}”?`, 'Usuń', 'Anuluj', true))) return;
      state.custom = state.custom.filter(c => c.id !== song.id);
      delete state.songs[song.id];
      save();
      toast('Melodia usunięta');
      location.hash = '#/melodie';
    });

    this.offReading = onReading((r, now) => this.onReading(r, now));
    this.offMicState = onStatus(s => { this.micState = s; if (this.playing) this.applyMode(); });
  },

  // ---------- listening ----------
  listen(restart = false) {
    const btn = $('#s-listen', this.el);
    if (isPlaying() && !restart) { stopMelody(); return; }
    const song = this.song;
    const from = this.playing ? this.idx : 0;
    const bpm = tempoOf(song);
    const ok = playMelody(song.notes, bpm, {
      from, transpose: state.map.base - 60,
      onNote: i => { this.tiles.forEach(t => t.classList.remove('on')); this.tiles[i].classList.add('on'); this.lane.flow(i, bpm); this.lane.sync(this.tiles); },
      onEnd: () => {
        this.tiles.forEach(t => t.classList.remove('on'));
        this.lane.stopFlow();
        this.lane.sync(this.tiles);
        this.lane.live(null);
        if (!this.playing) this.lane.at(0);
        if (btn) mount(btn, html`${icon('play')}<span>Posłuchaj</span>`);
        if (this.playing) this.showTarget();
      }
    });
    if (!ok) { toast('Ta przeglądarka nie odtwarza dźwięku.'); return; }
    if (btn) mount(btn, html`${icon('stop')}<span>Zatrzymaj</span>`);
  },

  // ---------- play along ----------
  current() { return this.playing ? this.song.notes[this.idx] : null; },
  manual() { return !canListen() || NO_MIC.includes(this.micState); },

  startPlay(from, saved) {
    stopMelody();
    const song = this.song;
    if (!song.playable) return;
    this.playing = true;
    this.idx = from;
    this.skipRests();
    this.clean = saved ? saved.clean || 0 : 0;
    this.missed = saved ? saved.missed || 0 : 0;
    this.jumped = saved ? !!saved.jumped : from > 0;
    this.byHand = saved ? !!saved.byHand : false;
    this.missAt = saved && Array.isArray(saved.missAt) ? saved.missAt.slice() : [];
    this.noteMiss = false;
    this.needOnset = false;
    this.hold = 0; this.wrong = 0; this.lastNow = 0; this.wrongNote = null; this.linger = null; this.anchor = null; this.wait = 0;
    this.startedAt = Date.now();
    this.tiles.forEach((t, i) => { t.classList.remove('hit', 'miss', 'cur', 'past'); if (i < this.idx) t.classList.add(saved ? 'hit' : 'past'); });
    this.lane.at(this.idx, false);
    this.el.classList.add('is-playing');
    $('#s-panel', this.el).hidden = false;
    $('#s-result', this.el).hidden = true;
    if (!this.offStatus) this.offStatus = micPanel($('#p-mic', this.el), { onText: 'Włącz mikrofon', offText: 'Wyłącz mikrofon' });
    if (canListen() && micStatus() !== 'on') startMic();
    this.applyMode();
    window.scrollTo({ top: 0 });
    this.showTarget();
    this.persistRun();
  },

  stopPlay(byUser) {
    this.playing = false;
    stopMic();
    if (byUser) {
      this.persistRun();
      // draw the page again so "Kontynuuj od nuty…" is the main button
      const id = this.song.id;
      this.leave();
      this.render(this.el, [id]);
      window.scrollTo({ top: 0 });
      const n = state.songs[id] && state.songs[id].run;
      if (n) toast(`Zapisano. Możesz wrócić do nuty ${playableIndex(this.song, n.pos) + 1}.`);
    }
  },

  skipRests() {
    const notes = this.song.notes;
    while (this.idx < notes.length && notes[this.idx].midi === null) this.idx++;
  },

  // Listening with the mic, or by hand ("Dalej" button) when there is no mic
  applyMode() {
    const manual = this.manual();
    const panel = $('#s-panel', this.el);
    if (!panel) return;
    panel.classList.toggle('manual', manual);
    panel.classList.toggle('mic-live', this.micState === 'on');
    $('#p-meter-wrap', this.el).hidden = manual || state.prefs.hidden;
    $('#p-next-btn', this.el).hidden = !manual;
    $('#p-skip', this.el).hidden = manual;
    if (manual) {
      this.byHand = true;
      const n = this.current();
      $('#p-verdict', this.el).textContent = n ? `Zagraj ${tileLabel(n)} i dotknij „Dalej”` : '';
      $('#p-hint', this.el).textContent = 'Bez mikrofonu aplikacja Cię nie słyszy, więc gwiazdek nie będzie.';
    }
  },

  showTarget() {
    const notes = this.song.notes;
    const n = notes[this.idx];
    this.tiles.forEach(t => t.classList.remove('cur'));
    if (!n) return;
    const tile = this.tiles[this.idx];
    tile.classList.add('cur');
    this.lane.at(this.idx);
    this.lane.target(state.prefs.hidden ? null : n.midi);
    this.lane.sync(this.tiles);
    const big = $('#p-note', this.el);
    mount(big, html`${tileLabel(n)}`);
    big.style.setProperty('--c', noteColor(n.midi));
    big.classList.add('lit');
    const next = notes.slice(this.idx + 1).filter(x => x.midi !== null).slice(0, 3);
    mount($('#p-next', this.el), html`${next.length ? 'potem ' : ''}${next.map(x => html`<span class="tape mini">${tileLabel(x)}</span>`)}`);
    const done = playableIndex(this.song, this.idx);
    $('#p-bar', this.el).style.width = (done / this.song.playable * 100) + '%';
    $('#p-count', this.el).textContent = `Nuta ${done + 1} z ${this.song.playable}${n.syl && state.prefs.lyrics ? ' · „' + n.syl.replace(/-$/, '') + '”' : ''}`;
    if (this.manual()) this.applyMode();
    else {
      $('#p-verdict', this.el).textContent = this.needOnset ? `Jeszcze raz ${tileLabel(n)}` : `Zagraj ${tileLabel(n)}`;
      $('#p-hint', this.el).textContent = this.needOnset ? 'Ta sama nuta: unieś palec i dociśnij jeszcze raz.' : '\u00a0';
    }
    setMeter($('#p-meter', this.el), 0, false, false);
    announce(`Nuta ${done + 1}: ${spokenLabel(n)}`);
  },

  persistRun() {
    const rec = songRecord(this.song.id);
    if (this.playing && this.idx > 0 && this.idx < this.song.notes.length) {
      rec.run = { pos: this.idx, n: playableIndex(this.song, this.idx), clean: this.clean, missed: this.missed, jumped: this.jumped, byHand: this.byHand, missAt: this.missAt.slice(-50), at: Date.now() };
    } else if (this.playing && this.idx === 0) delete rec.run;
    rec.last = Date.now();
    save();
  },

  onReading(r, now) {
    if (!this.playing || micStatus() !== 'on') return;
    const n = this.current();
    if (!n) return;
    const dt = this.lastNow ? Math.min(120, now - this.lastNow) : 40;
    this.lastNow = now;
    const verdict = $('#p-verdict', this.el), hint = $('#p-hint', this.el), meter = $('#p-meter', this.el);
    if (r.muted) { this.hold = 0; return; }
    if (!r.voiced) {
      // a re-press is decided by the tracker (r.onset); a muffled moment (wah) is not one
      this.lane.live(null);
      this.hold = 0;
      this.wrong = 0;
      setMeter(meter, 0, false, false);
      return;
    }
    if (r.onset) { this.needOnset = false; this.linger = null; this.anchor = null; this.hold = 0; this.wait = 0; }
    const target = n.midi - 60 + state.map.base;
    const near = nearestOfClass(target, r.midi);
    const cents = Math.round((r.midi - near) * 100);
    const ringing = stillRinging(this.anchor, r.midi);
    // melody notes and the target are both relative to C = 60; base is always a C
    const match = fits(n.midi, cents, state.prefs.tol, this.pitches) && (this.needOnset || !ringing);
    if (!state.prefs.hidden) this.lane.live(r.midi - state.map.base + 60, match);
    if (match) {
      this.wrong = 0;
      if (this.needOnset) {
        this.wait += dt;
        if (this.wait > NUDGE_MS) hint.textContent = 'Ta sama nuta jeszcze raz: unieś palec i dociśnij ponownie.';
        return;
      }
      this.hold += dt;
      if (!state.prefs.hidden) {
        setMeter(meter, cents, Math.abs(cents) <= 10);
        verdict.textContent = `${tileLabel(n)}!`;
      }
      if (this.hold >= HOLD_MS) { this.accept(false); this.anchor = r.midi; }
      return;
    }
    // still the note just accepted, ringing on: not a mistake, just wait for the next one
    if (ringing || (this.linger !== null && ((r.note - this.linger) % 12 + 12) % 12 === 0)) { this.hold = 0; this.wrong = 0; return; }
    this.linger = null; this.anchor = null;
    // wrong note
    this.hold = 0;
    if (this.wrongNote !== r.note) { this.wrongNote = r.note; this.wrong = 0; }
    this.wrong += dt;
    if (!state.prefs.hidden) {
      const close = Math.abs(cents) <= 100;
      setMeter(meter, close ? cents : (near > r.midi ? -50 : 50), false);
      verdict.textContent = close ? `Prawie ${tileLabel(n)}` : `Słyszę ${noteName(r.note)}, a ma być ${tileLabel(n)}`;
      hint.textContent = near > r.midi ? 'Wyżej: przesuń palec w stronę główki.' : 'Niżej: przesuń palec w stronę ogonka.';
    }
    if (this.wrong >= WRONG_MS && !this.noteMiss) {
      this.noteMiss = true;
      this.tiles[this.idx].classList.add('miss-now');
      if (state.prefs.hidden) { verdict.textContent = 'Nie ta nuta'; hint.textContent = '\u00a0'; }
    }
  },

  accept(skipped, byHand = false) {
    if (!this.playing) return;
    const n = this.current();
    if (!n) return;
    const tile = this.tiles[this.idx];
    tile.classList.remove('cur', 'miss-now');
    const ok = !skipped && !this.noteMiss;
    tile.classList.add(byHand ? 'past' : ok ? 'hit' : 'miss');
    if (ok) this.clean++; else { this.missed++; this.missAt.push(this.idx); }
    const prev = n;
    this.idx++;
    this.skipRests();
    const next = this.current();
    this.noteMiss = false;
    this.hold = 0;
    this.wrong = 0;
    this.wait = 0;
    this.wrongNote = null;
    // the same note again must be played as a new press
    this.needOnset = !skipped && !byHand && !!next && ((next.midi - prev.midi) % 12 === 0);
    this.anchor = null;
    this.linger = skipped || byHand ? null : prev.midi - 60 + state.map.base;
    if (!next) { this.finish(); return; }
    if (byHand) tone(next.midi - 60 + state.map.base, 0.5);
    this.showTarget();
    this.persistRun();
  },

  finish() {
    const song = this.song;
    const total = this.clean + this.missed;
    const stars = total ? starsFor(this.clean, total) : 0;
    const rec = songRecord(song.id);
    const counted = !this.jumped && !this.byHand && total > 0;
    const better = counted && stars > (rec.stars || 0);
    rec.plays = (rec.plays || 0) + 1;
    rec.last = Date.now();
    if (counted) {
      rec.stars = Math.max(rec.stars || 0, stars);
      rec.best = Math.max(rec.best || 0, Math.round(this.clean / total * 100));
      // tick plan days that this melody belongs to
      Object.entries(PLAN_SONGS).forEach(([day, sid]) => {
        if (sid !== song.id) return;
        if (day === 'd4' && !state.prefs.hidden) return; // day 7: the scale without looking at the tuner
        state.done[day] = true;
      });
    }
    delete rec.run;
    saveNow();
    const missAt = this.missAt.slice();
    this.playing = false;
    this.idx = song.notes.length;
    stopMic();
    if (this.offStatus) { this.offStatus(); this.offStatus = null; }
    this.el.classList.remove('is-playing');
    $('#s-panel', this.el).hidden = true;
    this.tiles.forEach(t => t.classList.remove('cur'));
    this.lane.sync(this.tiles);
    this.lane.target(null);
    this.lane.live(null);
    if (counted && stars) chime();
    const pct = total ? Math.round(this.clean / total * 100) : 0;
    const secs = Math.round((Date.now() - this.startedAt) / 1000);
    const praise = this.byHand ? 'Melodia przećwiczona!' : stars === 3 ? 'Wspaniale!' : stars === 2 ? 'Bardzo dobrze!' : 'Melodia zagrana!';
    const next = song.custom ? null : nextSong(song.id);
    // practise from the start of the bar with the first mistake
    const firstMiss = missAt.length ? Math.min(...missAt) : -1;
    const hardFrom = firstMiss >= 0 ? song.notes.findIndex(x => x.bar === song.notes[firstMiss].bar) : -1;
    const res = $('#s-result', this.el);
    mount(res, html`
      ${this.byHand ? '' : html`<div class="result-stars">${starsHTML(counted ? stars : 0)}</div>`}
      <h2>${praise}</h2>
      ${this.byHand ? html`<p>Bez mikrofonu aplikacja nie słyszy, czy nuty były dobre. Gdy mikrofon zadziała, zagraj ze mną, żeby zdobyć gwiazdki.</p>`
        : html`<p>Trafione za pierwszym razem: <b>${this.clean} z ${total}</b> (${pct}%). Czas: ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}.</p>`}
      ${this.byHand ? '' : !counted ? html`<p class="small soft">Gwiazdki są tylko za całą melodię zagraną od początku.</p>` : better ? html`<p class="record">Nowy rekord!</p>` : ''}
      ${!this.byHand && stars < 3 && hardFrom >= 0 ? html`<p class="small soft">Pomarańczowe kafelki pokazują trudne miejsca.</p>` : ''}
      <div class="row wrap">
        ${hardFrom >= 0 && !this.byHand ? html`<button type="button" class="btn primary big" id="r-hard">${icon('restart')}<span>Przećwicz trudne miejsce</span></button>` : ''}
        <button type="button" class="btn ${hardFrom >= 0 && !this.byHand ? '' : 'primary'} big" id="r-again">${icon('restart')}<span>Jeszcze raz</span></button>
        ${next ? html`<a class="btn big" href="#/melodia/${next.id}">${icon('music')}<span>Dalej: ${next.title}</span></a>` : html`<a class="btn big" href="#/melodie">Inna melodia</a>`}
      </div>
    `);
    res.hidden = false;
    announce(this.byHand ? praise : `${praise} ${this.clean} z ${total} za pierwszym razem.`);
    $('#r-again', res).addEventListener('click', () => this.startPlay(0));
    const hard = $('#r-hard', res);
    if (hard) hard.addEventListener('click', () => { this.startPlay(hardFrom); toast('Ćwiczenie od trudnego miejsca, bez gwiazdek.'); });
    res.scrollIntoView({ behavior: 'smooth', block: 'center' });
  },

  leave() {
    stopMelody();
    if (this.lane) { this.lane.destroy(); this.lane = null; }
    if (this.playing) this.persistRun();
    this.playing = false;
    if (this.el) this.el.classList.remove('is-playing');
    if (this.offReading) this.offReading();
    if (this.offStatus) this.offStatus();
    if (this.offMicState) this.offMicState();
    this.offStatus = null; this.offReading = null; this.offMicState = null;
    stopMic();
  }
};
