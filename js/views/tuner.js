// Stroik: live tuner, reference tones and (as a fallback) checking a note from a recording.
import { onReading, stopMic, canListen } from '../mic.js';
import { tone, startDrone, stopDrone, droneMidi, audio } from '../audio.js';
import { yin, hzToMidi } from '../pitch.js';
import { state, save } from '../store.js';
import { html, mount, $, $$, icon, meterHTML, setMeter, noteName, solfege, mapNoteOf, mapLabel, seg } from '../ui.js';
import { tapeSVG, setFinger, setMouth, noteColor } from '../stem.js';
import { micPanel } from './micpanel.js';

const KEYS = [0, 2, 4, 5, 7, 9, 11, 12];

// Reading -> what the big display shows
export function describe(note, cents) {
  const off = Math.abs(cents);
  const good = off <= 10;
  const name = noteName(note);
  const black = name.length > 1;
  let verdict, hint = '';
  if (good) verdict = 'Czysto!';
  else if (off <= 25) verdict = cents < 0 ? 'Odrobinę za nisko' : 'Odrobinę za wysoko';
  else verdict = cents < 0 ? 'Za nisko' : 'Za wysoko';
  if (!good) hint = cents < 0 ? 'Przesuń palec odrobinę w stronę główki.' : 'Przesuń palec odrobinę w stronę ogonka.';
  if (black) {
    const below = noteName(note - 1), above = noteName(note + 1);
    hint = `${name} leży między ${below} a ${above}. Do ${below} przesuń palec w stronę ogonka, do ${above} w stronę główki.`;
  }
  return { name, good, black, verdict, hint };
}

export default {
  title: 'Stroik',
  render(el) {
    const base = state.map.base;
    mount(el, html`
      <header class="view-head">
        <h1>Stroik</h1>
        <p class="lede">Zagraj i przytrzymaj nutę: zobaczysz, co to za nuta, czy brzmi czysto i gdzie leży na gryfie.</p>
      </header>
      <div class="grid-2">
        <section class="card tuner" aria-labelledby="tuner-h">
          <h2 id="tuner-h" class="vh">Stroik na żywo</h2>
          <div class="oto-stage">
            <div class="oto-col" id="t-oto">${tapeSVG({ height: 410 })}</div>
            <div class="stage-side">
              <div class="big-note tape" id="t-note" aria-live="off">–</div>
              <div class="tuner-text">
                <div class="verdict" id="t-verdict">Włącz stroik i zagraj</div>
                <div class="small soft" id="t-detail">&nbsp;</div>
              </div>
              ${meterHTML('t-meter')}
              <p class="hint" id="t-hint">&nbsp;</p>
            </div>
          </div>
          <div id="t-mic"></div>
          <p class="small soft">Kropka na gryfie pokazuje, gdzie jest palec. Do około 10 centów (setnych części półtonu) nuta brzmi czysto.</p>
        </section>

        <section class="card" aria-labelledby="ref-h">
          <h2 id="ref-h">Dźwięki wzorcowe</h2>
          <p>Dotknij nuty i poszukaj tego samego dźwięku na gryfie. Z opcją „Trzymaj dźwięk” nuta gra bez przerwy: przesuwaj palec, aż oba dźwięki zleją się w jeden i zniknie dudnienie.</p>
          <div class="keys" id="keys">
            ${KEYS.map(k => html`<button type="button" class="key tape" data-step="${k}"><span>${k === 12 ? 'C↑' : noteName(60 + k)}</span><small>${solfege(60 + k)}</small></button>`)}
          </div>
          <div class="row wrap">
            <span class="label" id="oct-l">Wysokość</span>
            <span id="oct"></span>
            <button type="button" class="toggle" id="hold" aria-pressed="${state.prefs.hold}">Trzymaj dźwięk</button>
          </div>
          <p class="small soft">„Jak instrument” to wysokość ustalona przy oznaczaniu nut (${base === 60 ? 'środkowe C' : noteName(base)}). Nic nie słychać? Podgłośnij multimedia w telefonie. Na iPhonie wyłącz tryb cichy.</p>
          <a class="btn wide" href="#/mapa">${icon('tape')}<span>Oznacz nuty na gryfie krok po kroku</span></a>
        </section>
      </div>

      <details class="card fold" id="rec">
        <summary><h2>Nie działa mikrofon? Sprawdź nutę z nagrania</h2></summary>
        <p>Przytrzymaj jedną nutę przez 2–3 sekundy i nagraj ją dyktafonem. Aplikacja rozpozna, jaka to nuta i czy jest czysta.</p>
        <div class="row wrap">
          <input type="file" id="rec-capture" class="vh" accept="audio/*" capture>
          <label class="btn primary" for="rec-capture">Nagraj nutę</label>
          <input type="file" id="rec-file" class="vh" accept="audio/*">
          <label class="btn" for="rec-file">Wybierz plik</label>
        </div>
        <p class="small" id="rec-msg" role="status"></p>
        <div id="rec-result" hidden>
          <div class="tuner-top">
            <div class="big-note tape" id="r-note"></div>
            <div class="tuner-text"><div class="verdict" id="r-verdict"></div><div class="small soft" id="r-detail"></div></div>
          </div>
          ${meterHTML('r-meter')}
          <p class="hint" id="r-hint"></p>
        </div>
      </details>
    `);

    // ---- live tuner ----
    const noteEl = $('#t-note', el), verdictEl = $('#t-verdict', el), detailEl = $('#t-detail', el), hintEl = $('#t-hint', el);
    const meterEl = $('#t-meter', el), stem = $('#t-oto svg', el);
    let silentSince = 0, listening = false;
    const idle = text => { verdictEl.textContent = text; setMeter(meterEl, 0, false, false); };
    this.offStatus = micPanel($('#t-mic', el), {
      onText: 'Włącz stroik', offText: 'Wyłącz stroik',
      onChange: s => {
        listening = s === 'on';
        if (s === 'on') { idle('Słucham… zagraj nutę'); hintEl.textContent = '\u00a0'; }
        else if (s !== 'starting') { noteEl.textContent = '–'; noteEl.classList.remove('dim', 'lit'); idle(canListen() ? 'Stroik wyłączony' : 'Stroik niedostępny'); detailEl.textContent = '\u00a0'; hintEl.textContent = '\u00a0'; setFinger(stem, null); setMouth(stem, 0); }
      }
    });
    this.offReading = onReading((r, now) => {
      if (!listening) return;
      if (r.muted) { idle('Gra dźwięk wzorcowy…'); setFinger(stem, null); setMouth(stem, 0); return; }
      if (!r.voiced) {
        if (!silentSince) silentSince = now;
        setMouth(stem, 0);
        if (now - silentSince > 700) { noteEl.classList.add('dim'); idle('Słucham… zagraj nutę'); setFinger(stem, null); }
        return;
      }
      silentSince = 0;
      noteEl.classList.remove('dim');
      const d = describe(r.note, r.cents);
      const rel = r.midi - state.map.base + 60;
      const mark = mapNoteOf(r.note - state.map.base + 60);
      noteEl.textContent = d.name;
      noteEl.style.setProperty('--c', noteColor(r.note));
      noteEl.classList.add('lit');
      verdictEl.textContent = d.verdict;
      const hz = 440 * Math.pow(2, (r.midi - 69) / 12);
      detailEl.textContent = `${state.prefs.solfege ? solfege(r.note) + ' · ' : ''}${r.cents > 0 ? '+' : r.cents < 0 ? '−' : ''}${Math.abs(r.cents)} c · ${hz.toFixed(1).replace('.', ',')} Hz${mark ? ' · na taśmie ' + mapLabel(mark) : ''}`;
      hintEl.textContent = d.good && !d.black ? (state.map.marks[mark] || !mark ? 'Tak trzymaj!' : 'Możesz tu zaznaczyć kreskę ' + mapLabel(mark) + '.') : d.hint;
      setMeter(meterEl, r.cents, d.good);
      setFinger(stem, rel, d.good);
      setMouth(stem, Math.min(1, 0.45 + r.rms * 10));
    });

    // ---- reference tones ----
    const octWrap = $('#oct', el);
    const octSeg = seg([{ value: -12, label: 'Niżej' }, { value: 0, label: 'Jak instrument' }, { value: 12, label: 'Wyżej' }], this.oct || 0, v => { this.oct = v; stopDrone(); }, 'Wysokość dźwięków wzorcowych');
    octWrap.replaceWith(octSeg);
    const holdBtn = $('#hold', el);
    const keys = $$('.key', el);
    const clearKeys = () => keys.forEach(k => k.classList.remove('on'));
    holdBtn.addEventListener('click', () => {
      state.prefs.hold = !state.prefs.hold;
      holdBtn.setAttribute('aria-pressed', String(state.prefs.hold));
      save();
      if (!state.prefs.hold) stopDrone();
    });
    keys.forEach(k => k.addEventListener('click', () => {
      const midi = state.map.base + (this.oct || 0) + Number(k.dataset.step);
      if (!state.prefs.hold) { tone(midi, 1.3); k.classList.add('on'); setTimeout(() => k.classList.remove('on'), 300); return; }
      if (droneMidi() === midi && k.classList.contains('on')) { stopDrone(); return; }
      clearKeys();
      if (startDrone(midi, clearKeys)) k.classList.add('on');
    }));

    // ---- recording fallback ----
    ['rec-capture', 'rec-file'].forEach(id => {
      const input = $('#' + id, el);
      input.addEventListener('change', () => checkRecording(input, el));
    });
  },
  leave() {
    if (this.offReading) this.offReading();
    if (this.offStatus) this.offStatus();
    stopMic();
    stopDrone();
  }
};

const REC_ERRORS = {
  big: 'To nagranie jest za długie. Wystarczą 2–3 sekundy jednej nuty.',
  short: 'To nagranie jest za krótkie. Przytrzymaj nutę przez 2–3 sekundy.',
  quiet: 'W nagraniu jest prawie cisza. Nagraj bliżej instrumentu i podkręć jego głośność.',
  unclear: 'Nie słychać wyraźnej nuty. Nagraj w cichym pokoju jedną długą nutę, z otwartą buzią instrumentu.',
  several: 'W nagraniu słychać kilka różnych dźwięków. Nagraj jedną nutę, bez przesuwania palca.',
  noaudio: 'Ta przeglądarka nie potrafi odczytać nagrania. Otwórz stronę w Chrome.'
};

// Finds the one note held in a decoded recording. Returns { midi } (fractional) or { error }.
export function analyseBuffer(data, sr) {
  const N = 4096, hop = 2048;
  const limit = Math.min(data.length, Math.floor(sr * 30));
  const frames = [];
  for (let i = 0; i + N <= limit; i += hop) {
    let energy = 0;
    for (let j = i; j < i + N; j += 4) energy += data[j] * data[j];
    frames.push({ i, rms: Math.sqrt(energy / (N / 4)) });
  }
  if (frames.length < 3) return { error: 'short' };
  const peak = frames.reduce((m, f) => Math.max(m, f.rms), 0);
  if (peak < 0.003) return { error: 'quiet' };
  let loud = frames.filter(f => f.rms >= peak * 0.4);
  if (loud.length > 40) { const step = loud.length / 40; loud = Array.from({ length: 40 }, (_, k) => loud[Math.floor(k * step)]); }
  const pitches = [];
  loud.forEach(f => { const r = yin(data.subarray(f.i, f.i + N), sr, 60, 2000); if (r && r.clarity > 0.8) pitches.push(hzToMidi(r.hz)); });
  if (pitches.length < Math.min(2, loud.length) || pitches.length < loud.length * 0.3) return { error: 'unclear' };
  pitches.sort((a, b) => a - b);
  const at = share => pitches[Math.min(pitches.length - 1, Math.floor(pitches.length * share))];
  if (at(0.8) - at(0.2) > 0.7) return { error: 'several' };
  return { midi: at(0.5) };
}

async function checkRecording(input, el) {
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  const msg = $('#rec-msg', el), result = $('#rec-result', el);
  result.hidden = true;
  msg.textContent = 'Sprawdzam nagranie…';
  try {
    if (file.size > 30 * 1024 * 1024) throw new Error('big');
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const decoder = Offline ? new Offline(1, 1, 44100) : audio();
    if (!decoder) throw new Error('noaudio');
    const bytes = await file.arrayBuffer();
    const buffer = await new Promise((resolve, reject) => {
      const p = decoder.decodeAudioData(bytes, resolve, reject);
      if (p && p.catch) p.catch(reject);
    });
    const found = analyseBuffer(buffer.getChannelData(0), buffer.sampleRate);
    if (found.error) throw new Error(found.error);
    msg.textContent = '';
    const note = Math.round(found.midi);
    const cents = Math.round((found.midi - note) * 100);
    const d = describe(note, cents);
    $('#r-note', el).textContent = d.name;
    $('#r-verdict', el).textContent = d.verdict;
    $('#r-detail', el).textContent = `${cents > 0 ? '+' : cents < 0 ? '−' : ''}${Math.abs(cents)} c · ${(440 * Math.pow(2, (found.midi - 69) / 12)).toFixed(1).replace('.', ',')} Hz`;
    $('#r-hint', el).textContent = d.good && !d.black ? 'Zaznacz to miejsce kreską i literą.' : d.hint + (d.black ? '' : ' Nagraj jeszcze raz.');
    setMeter($('#r-meter', el), cents, d.good);
    result.hidden = false;
  } catch (e) {
    msg.textContent = REC_ERRORS[e.message] || 'Nie udało się odczytać tego pliku. Ustaw w dyktafonie format MP3, M4A albo WAV i nagraj jeszcze raz.';
  }
}
