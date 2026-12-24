// "Oznacz nuty": a step-by-step wizard for putting tape marks on the stem.
// The mic listens, and once the target note is held cleanly the app says "mark it here".
// Progress is saved per note, so it can be done over several sittings.
import { onReading, stopMic, startMic, canListen, micStatus } from '../mic.js';
import { tone, startDrone, stopDrone, chime } from '../audio.js';
import { nearestOfClass } from '../pitch.js';
import { state, save, saveNow, MAP_NOTES } from '../store.js';
import { html, mount, $, $$, icon, meterHTML, setMeter, mapLabel, mapMidi, noteName, confirmBox, seg, toast, announce } from '../ui.js';
import { tapeSVG, setFinger, setTarget, setMouth, noteColor } from '../stem.js';
import { prevRoute } from '../nav.js';
import { micPanel } from './micpanel.js';
import { describe } from './tuner.js';
import { plural } from '../music.js';

const LOCK_CENTS = 12;      // how clean the note must be to be marked
// F↓ is the very end of the strip: the finger cannot go any lower to correct it, so be lenient there
const lockCents = n => (n === 'F-' ? 50 : LOCK_CENTS);
const LOCK_MS = 700;        // and for how long
const LOWEST_MS = 900;

export const marksDone = () => MAP_NOTES.filter(n => state.map.marks[n]).length;
export const marksTotal = () => MAP_NOTES.filter(n => !state.map.skipped[n]).length;
export const nextTarget = () => MAP_NOTES.find(n => !state.map.marks[n] && !state.map.skipped[n]) || null;

// Picks the C that becomes "C" on the tape from the lowest note the stem can play (absolute midi).
export function baseFor(lowest) {
  let base = Math.ceil((lowest - 0.5 + 5) / 12) * 12;  // smallest C with low G above the lowest note
  if (base - 5 - lowest > 7) base -= 12;                // too far up the stem: start lower, skip the low notes
  return Math.max(36, Math.min(84, base));
}

// Starts listening straight away when the browser already allows the mic (no prompt, no extra tap)
async function autoMic() {
  if (!canListen() || micStatus() === 'on' || micStatus() === 'starting') return;
  try {
    const p = navigator.permissions && await navigator.permissions.query({ name: 'microphone' });
    if (p && p.state === 'granted') startMic();
  } catch (e) {}
}

export default {
  title: 'Oznacz nuty',
  render(el) {
    this.el = el;
    this.phase = this.phase || null;
    mount(el, html`
      <header class="view-head">
        <a class="back" href="${prevRoute('#/poradnik/nuty').href}">${icon('back')}<span>${prevRoute('#/poradnik/nuty').label}</span></a>
        <h1>Oznacz nuty na gryfie</h1>
        <p class="lede" ${state.map.started ? 'hidden' : ''}>Gryf nie ma progów ani klawiszy. Kreski na taśmie pokażą Ci, gdzie leży każda nuta. Robi się je raz, a postęp się zapisuje, więc możesz przerwać w dowolnym momencie.</p>
      </header>
      <div class="grid-2">
        <section class="card wizard" id="m-wiz"></section>
        <section class="card">
          <div class="row between"><h2>Twoja taśma</h2><span class="count" id="m-count"></span></div>
          <div class="oto-col center" id="m-stem"></div>
          <div class="chips" id="m-chips" role="group" aria-label="Nuty do oznaczenia"></div>
          <p class="small soft">Dotknij nuty, żeby do niej przejść albo oznaczyć ją jeszcze raz.</p>
        </section>
      </div>
      <section class="card">
        <h2>Dobrze wiedzieć</h2>
        <div class="aside">
          <p><b>Czego potrzebujesz:</b> wąskiej taśmy malarskiej i cienkiego markera albo małych naklejek. Naklej taśmę wzdłuż gryfu, obok czarnej listwy, tak żeby jej nie zakrywać.</p>
          <p><b>Strzałki.</b> C↑ to C o oktawę wyżej, G↓ to G o oktawę niżej. Na taśmie możesz pisać np. „C'” albo zaznaczyć wyższe nuty innym kolorem.</p>
          <p><b>H czy B?</b> W Polsce nuta nad A nazywa się H. Zagraniczne materiały i tunery nazywają ją B. To ta sama nuta.</p>
          <p><b>Low, Mid, Hi.</b> Oznaczaj na jednym ustawieniu przełącznika i na nim graj. Na innym ustawieniu nuty wypadną gdzie indziej.</p>
          <p><b>Nie musi być idealnie.</b> Lekko fałszujący głos to znak rozpoznawczy tego instrumentu.</p>
        </div>
        <button type="button" class="btn danger-text" id="m-reset">${icon('restart')}<span>Zacznij oznaczanie od nowa</span></button>
      </section>
    `);
    $('#m-reset', el).addEventListener('click', async () => {
      if (!(await confirmBox('Usunąć zapisane kreski i zacząć oznaczanie od początku? Zdejmij też starą taśmę z gryfu.', 'Zacznij od nowa', 'Anuluj', true))) return;
      state.map.marks = {}; state.map.skipped = {}; state.map.lowest = null; state.map.base = 60; state.map.started = false;
      save();
      this.phase = null;
      this.target = null;
      stopMic();
      this.refresh();
    });
    this.offReading = onReading((r, now) => this.onReading(r, now));
    this.refresh();
  },

  refresh() {
    const el = this.el;
    const target = nextTarget();
    if (!this.phase) {
      const fresh = !Object.keys(state.map.marks).length && state.map.lowest == null;
      this.phase = !state.map.started ? 'intro' : fresh && canListen() ? 'lowest' : target ? 'note' : 'done';
    }
    if (this.phase === 'note' && !this.target) this.target = target;
    if (this.phase === 'note' && !this.target) this.phase = 'done';
    // stem + chips
    const inWizard = this.phase === 'note' && canListen();
    const stemBox = $('#m-stem', el);
    stemBox.hidden = inWizard;
    mount(stemBox, inWizard ? '' : tapeSVG({ height: 380, highlight: this.phase === 'note' || this.phase === 'marked' ? this.target : null }));
    this.stem = $('#m-stem svg', el);
    $('#m-count', el).textContent = `${marksDone()} z ${marksTotal()}`;
    const chips = $('#m-chips', el);
    mount(chips, html`${MAP_NOTES.map(n => html`<button type="button" class="chip ${state.map.marks[n] ? 'done' : state.map.skipped[n] ? 'skip' : ''} ${this.phase === 'note' && this.target === n ? 'cur' : ''}" data-n="${n}" aria-label="${mapLabel(n)}${state.map.marks[n] ? ', oznaczone' : state.map.skipped[n] ? ', pominięte' : ''}">${mapLabel(n)}</button>`)}`);
    $$('.chip', chips).forEach(c => c.addEventListener('click', () => {
      state.map.started = true;
      this.target = c.dataset.n;
      delete state.map.skipped[this.target];
      save();
      this.go('note');
    }));
    this.renderWizard();
  },

  go(phase) {
    this.phase = phase;
    this.lock = null;
    this.locked = false;
    this.lowestRun = null;
    stopDrone();
    this.refresh();
  },

  renderWizard() {
    const wiz = $('#m-wiz', this.el);
    if (this.offStatus) { this.offStatus(); this.offStatus = null; }
    const phase = this.phase;
    if (phase === 'done' || phase === 'intro') stopMic();
    if (phase === 'intro') {
      mount(wiz, html`
        <h2>Zanim zaczniesz</h2>
        <ol class="steps">
          <li>Usiądź w cichym pokoju. Telefon połóż blisko instrumentu.</li>
          <li>Naklej taśmę wzdłuż gryfu, obok czarnej listwy.</li>
          <li>Ustaw pokrętło głośności mniej więcej w połowie.</li>
          <li>Wybierz zakres na przełączniku z tyłu główki. Na początek najlepszy jest Mid.</li>
        </ol>
        <div class="row wrap"><span class="label">Przełącznik</span><span id="m-range"></span></div>
        <p>${canListen() ? 'Aplikacja będzie słuchać przez mikrofon i powie, kiedy palec jest dokładnie na nucie.' : 'Mikrofon nie jest tu dostępny, więc nuty znajdziesz na słuch, z dźwiękiem wzorcowym.'}</p>
        <button type="button" class="btn primary big" id="m-go">Zaczynamy</button>
      `);
      $('#m-range', wiz).replaceWith(seg([{ value: 'low', label: 'Low' }, { value: 'mid', label: 'Mid' }, { value: 'hi', label: 'Hi' }], state.map.range, v => { state.map.range = v; save(); }, 'Ustawienie przełącznika'));
      $('#m-go', wiz).addEventListener('click', () => {
        state.map.started = true;
        save();
        this.go(canListen() && state.map.lowest == null ? 'lowest' : 'note');
      });
      return;
    }
    if (phase === 'lowest') {
      mount(wiz, html`
        <p class="step-no">Krok 1 · najniższy dźwięk</p>
        <h2>Zagraj najniższy dźwięk</h2>
        <p>Dociśnij czarną listwę na samej górze gryfu, tuż przy ogonku. Ściśnij policzki główki, żeby otworzyć buzię, i trzymaj dźwięk, aż pasek się zapełni. Na tej podstawie aplikacja ustali, od której nuty zaczniesz.</p>
        <div class="hold-bar"><span id="m-hold"></span></div>
        <p class="hint" id="m-hint">&nbsp;</p>
        <div id="m-mic"></div>
        <button type="button" class="btn text" id="m-skip">Pomiń ten krok</button>
      `);
      this.offStatus = micPanel($('#m-mic', wiz), { onText: 'Włącz mikrofon', offText: 'Wyłącz mikrofon' });
      autoMic();
      $('#m-skip', wiz).addEventListener('click', () => this.go('note'));
      return;
    }
    if (phase === 'note') {
      const n = this.target;
      const idx = MAP_NOTES.indexOf(n);
      const prev = MAP_NOTES.slice(0, idx).reverse().find(p => state.map.marks[p]);
      const where = n === 'F-' ? 'To najniższy dźwięk. Dociśnij sam koniec listwy, tuż przy ogonku.'
        : n === 'G-' ? 'Zacznij od końca listwy przy ogonku i przesuń palec kawałek w stronę główki. Dalej nuty są coraz bliżej siebie.' : !prev ? (idx <= 4 ? 'Zacznij blisko ogonka, na górze gryfu, i przesuwaj palec powoli w stronę główki.' : 'Przesuwaj palec powoli w stronę główki.')
        : `Zacznij od kreski ${mapLabel(prev)} i przesuwaj palec powoli w stronę główki.`;
      const mic = canListen();
      mount(wiz, html`
        <p class="step-no">Nuta ${idx + 1} z ${MAP_NOTES.length}</p>
        ${mic ? html`
          <div class="oto-stage">
            <div class="oto-col" id="m-wstem">${tapeSVG({ height: 400, highlight: n })}</div>
            <div class="stage-side">
              <div class="big-note tape lit" style="--c:${noteColor(mapMidi(n))}">${mapLabel(n)}</div>
              <h2>Znajdź ${mapLabel(n)}</h2>
              <p class="small">${where}</p>
              <div class="tuner-text"><div class="verdict" id="m-verdict">Zagraj i przytrzymaj</div><div class="small soft" id="m-detail">&nbsp;</div></div>
              ${meterHTML('m-meter', true)}
              <div class="hold-bar"><span id="m-hold"></span></div>
            </div>
          </div>
          <p class="hint" id="m-hint">Złota obwódka to miejsce, w którym nuta powinna mniej więcej leżeć. Gdy trafisz, przytrzymaj: pasek się zapełni.</p>
          <div id="m-mic"></div>
        ` : html`
          <div class="target-row">
            <div class="big-note tape lit" style="--c:${noteColor(mapMidi(n))}">${mapLabel(n)}</div>
            <div><h2>Znajdź ${mapLabel(n)}</h2><p>${where}</p></div>
          </div>
          <p>Włącz „Trzymaj dźwięk wzorcowy” i przesuwaj palec po listwie, aż oba dźwięki zleją się w jeden i zniknie dudnienie.</p>`}
        <div class="row wrap">
          <button type="button" class="btn" id="m-listen">${icon('ear')}<span>${mic ? 'Posłuchaj' : 'Trzymaj dźwięk wzorcowy'}</span></button>
          ${mic ? '' : html`<button type="button" class="btn primary" id="m-mark">${icon('check')}<span>Zaznaczone, dalej</span></button>`}
        </div>
        <div class="row wrap">
          <button type="button" class="btn text" id="m-skip">Pomiń tę nutę</button>
          ${idx >= 9 ? html`<button type="button" class="btn text" id="m-end">Dalej się nie da, kończę</button>` : ''}
        </div>
      `);
      const abs = mapMidi(n) - 60 + state.map.base;
      if (mic) {
        this.offStatus = micPanel($('#m-mic', wiz), { onText: 'Włącz mikrofon', offText: 'Wyłącz mikrofon' });
        this.wstem = $('#m-wstem svg', wiz);
        setTarget(this.wstem, mapMidi(n));
        autoMic();
        $('#m-listen', wiz).addEventListener('click', () => tone(abs, 1.2));
      } else {
        const lb = $('#m-listen', wiz);
        lb.addEventListener('click', () => {
          if (lb.classList.contains('on')) { stopDrone(); return; }
          if (startDrone(abs, () => lb.classList.remove('on'))) lb.classList.add('on');
        });
        $('#m-mark', wiz).addEventListener('click', () => this.markDone(n, abs));
      }
      $('#m-skip', wiz).addEventListener('click', () => { state.map.skipped[n] = true; save(); this.target = null; this.advance(); });
      const end = $('#m-end', wiz);
      if (end) end.addEventListener('click', () => {
        MAP_NOTES.slice(idx).forEach(m => { if (!state.map.marks[m]) state.map.skipped[m] = true; });
        save();
        this.target = null;
        this.go('done');
      });
      return;
    }
    if (phase === 'marked') {
      const n = this.target;
      mount(wiz, html`
        <div class="target-row">
          <div class="big-note tape ok">${icon('check')}</div>
          <div><h2>Jest ${mapLabel(n)}!</h2><p>Nie ruszaj palca. Narysuj kreskę na taśmie w tym miejscu i napisz obok „${mapLabel(n)}”.</p></div>
        </div>
        <div class="row wrap">
          <button type="button" class="btn primary big" id="m-next">${icon('check')}<span>Zaznaczone, dalej</span></button>
          <button type="button" class="btn" id="m-again">Jeszcze raz</button>
        </div>
      `);
      $('#m-next', wiz).addEventListener('click', () => { this.target = null; this.advance(); });
      $('#m-again', wiz).addEventListener('click', () => { delete state.map.marks[n]; save(); this.go('note'); });
      $('#m-next', wiz).focus({ preventScroll: true });
      return;
    }
    // done
    const done = marksDone();
    const skipped = MAP_NOTES.filter(n => state.map.skipped[n]);
    mount(wiz, html`
      <h2>${done ? 'Taśma gotowa!' : 'Nic jeszcze nie oznaczono'}</h2>
      <p>${done ? `Oznaczono ${done} ${plural(done, 'nutę', 'nuty', 'nut')}.` : 'Wybierz nutę z listy przy taśmie albo zacznij od nowa.'} ${skipped.length ? `Pominięte: ${skipped.map(mapLabel).join(', ')}. Możesz do nich wrócić, dotykając ich przy taśmie.` : ''}</p>
      ${done ? html`<p>Sprawdź oznaczenia: zagraj gamę z aplikacją. Jeśli któraś nuta brzmi fałszywie, popraw jej kreskę.</p>
      <div class="row wrap"><a class="btn primary big" href="#/melodia/gama">${icon('mic')}<span>Zagraj gamę</span></a><a class="btn" href="#/melodie">Wybierz melodię</a></div>` : ''}
    `);
  },

  advance() {
    const t = nextTarget();
    if (t) { this.target = t; this.go('note'); } else this.go('done');
  },

  markDone(n, midi) {
    state.map.marks[n] = { midi: Math.round(midi * 100) / 100, at: Date.now() };
    delete state.map.skipped[n];
    saveNow();
    announce(`Jest ${mapLabel(n)}. Zaznacz kreskę.`);
    this.phase = 'marked';
    this.refresh();
  },

  onReading(r, now) {
    if (micStatus() !== 'on') return;
    const wiz = this.el && $('#m-wiz', this.el);
    if (!wiz) return;
    const holdEl = $('#m-hold', wiz), hint = $('#m-hint', wiz);
    if (this.phase === 'lowest') {
      if (!r.voiced) {
        if (this.lowestRun && now - this.lowestRun.last > 250) { this.lowestRun = null; holdEl.style.width = '0'; }
        return;
      }
      const run = this.lowestRun;
      if (!run || Math.abs(r.midi - run.midi) > 0.6) this.lowestRun = { midi: r.midi, since: now, last: now, vals: [r.midi] };
      else { run.last = now; run.vals.push(r.midi); run.midi = r.midi; }
      const lr = this.lowestRun;
      const p = Math.min(1, (now - lr.since) / LOWEST_MS);
      holdEl.style.width = (p * 100) + '%';
      hint.textContent = `Słyszę ${noteName(r.note)}. Trzymaj…`;
      if (p >= 1) {
        const vals = [...lr.vals].sort((a, b) => a - b);
        const lowest = vals[vals.length >> 1];
        state.map.lowest = Math.round(lowest * 100) / 100;
        state.map.base = baseFor(lowest);
        // notes below the lowest playable one cannot be marked
        MAP_NOTES.forEach(m => { if (mapMidi(m) - 60 + state.map.base < lowest - 0.5) state.map.skipped[m] = true; });
        save();
        chime();
        const first = nextTarget();
        toast(`Najniższy dźwięk to ${noteName(Math.round(lowest))}. Zaczynamy od ${first ? mapLabel(first) : 'C'}.`, 4000);
        this.target = first;
        this.go('note');
      }
      return;
    }
    if (this.phase !== 'note' || !this.target) return;
    const verdict = $('#m-verdict', wiz), detail = $('#m-detail', wiz), meter = $('#m-meter', wiz);
    if (!verdict) return;
    const target = mapMidi(this.target) - 60 + state.map.base;
    if (r.muted) { verdict.textContent = 'Gra dźwięk wzorcowy…'; setMeter(meter, 0, false, false); this.mutedShown = true; return; }
    if (!r.voiced) {
      if (this.mutedShown) { verdict.textContent = 'Zagraj i przytrzymaj'; this.mutedShown = false; }
      if (this.lock && now - this.lock.last > 200) { this.lock = null; holdEl.style.width = '0'; }
      setFinger(this.stem, null); setFinger(this.wstem, null); setMouth(this.wstem, 0);
      return;
    }
    this.mutedShown = false;
    setFinger(this.stem, r.midi - state.map.base + 60);
    setFinger(this.wstem, r.midi - state.map.base + 60, Math.abs(r.midi - target) * 100 <= lockCents(this.target));
    setMouth(this.wstem, Math.min(1, 0.45 + r.rms * 10));
    const near = nearestOfClass(target, r.midi);
    const cents = Math.round((r.midi - near) * 100);
    const octaveOff = Math.abs(cents) <= 60 && near !== target ? Math.round((near - target) / 12) : 0;
    // The right note in another octave. Before the first mark that means the guess of the first C
    // was wrong (e.g. the lowest-note step was skipped): after a clean hold, move the whole tape.
    if (octaveOff && !marksDone() && Math.abs(cents) <= LOCK_CENTS) {
      if (!this.octLock || this.octLock.k !== octaveOff) this.octLock = { k: octaveOff, since: now };
      if (now - this.octLock.since > 1200 && state.map.base + 12 * octaveOff >= 36 && state.map.base + 12 * octaveOff <= 84) {
        state.map.base += 12 * octaveOff;
        save();
        this.octLock = null;
        toast('Dopasowano wysokość do Twojego instrumentu.');
      }
    } else this.octLock = null;
    if (Math.abs(cents) > 60 || octaveOff) {
      this.lock = null;
      holdEl.style.width = '0';
      const up = target > r.midi;
      verdict.textContent = octaveOff ? `To ${mapLabel(this.target)[0]}, ale o oktawę za ${octaveOff > 0 ? 'wysoko' : 'nisko'}` : `Słyszę ${noteName(r.note)}`;
      detail.textContent = '\u00a0';
      hint.textContent = up ? 'Szukaj wyżej: przesuń palec w stronę główki.' : 'Szukaj niżej: przesuń palec w stronę ogonka.';
      setMeter(meter, up ? -50 : 50, false);
      return;
    }
    const d = describe(near, cents);
    verdict.textContent = Math.abs(cents) <= lockCents(this.target) ? `${mapLabel(this.target)} – czysto!` : `${mapLabel(this.target)} – ${d.verdict.toLowerCase()}`;
    detail.textContent = `${cents > 0 ? '+' : cents < 0 ? '−' : ''}${Math.abs(cents)} c`;
    setMeter(meter, cents, Math.abs(cents) <= lockCents(this.target));
    if (Math.abs(cents) <= lockCents(this.target)) {
      if (!this.lock) this.lock = { since: now, last: now, vals: [] };
      this.lock.last = now;
      this.lock.vals.push(r.midi);
      const p = Math.min(1, (now - this.lock.since) / LOCK_MS);
      holdEl.style.width = (p * 100) + '%';
      hint.textContent = 'Trzymaj…';
      if (p >= 1) {
        const vals = this.lock.vals.sort((a, b) => a - b);
        chime();
        if (navigator.vibrate) try { navigator.vibrate(60); } catch (e) {}
        this.markDone(this.target, vals[vals.length >> 1]);
      }
    } else {
      if (this.lock && now - this.lock.last > 200) { this.lock = null; holdEl.style.width = '0'; }
      hint.textContent = d.hint;
    }
  },

  leave() {
    if (this.offReading) this.offReading();
    if (this.offStatus) this.offStatus();
    this.offStatus = null;
    stopMic();
    stopDrone();
    // coming back recomputes where to resume (lowest-note step, next note or done)
    if (this.phase === 'lowest' || this.phase === 'done') this.phase = null;
  }
};
