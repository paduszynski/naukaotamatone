// "Powtórz za mną": the app plays a few notes, the player repeats them on the Otamatone.
// Ear training plus finding notes on the stem without reading. Best streaks are saved per level.
import { onReading, stopMic, startMic, canListen, micStatus } from '../mic.js';
import { tone, stopMelody, chime, selfSounding } from '../audio.js';
import { nearestOfClass, fits, stillRinging } from '../pitch.js';
import { state, save } from '../store.js';
import { html, mount, $, icon, seg, noteName, setMeter, meterHTML, announce } from '../ui.js';
import { micPanel } from './micpanel.js';
import { plural } from '../music.js';

const POOLS = {
  ce: { label: 'C D E', notes: [60, 62, 64] },
  cg: { label: 'C do G', notes: [60, 62, 64, 65, 67] },
  scale: { label: 'Cała gama', notes: [60, 62, 64, 65, 67, 69, 71, 72] }
};
const LENGTHS = [1, 2, 3];
const HOLD_MS = 150, WRONG_MS = 380, GAP = 0.75;

const label = m => (m >= 72 ? noteName(m) + '↑' : noteName(m));

export default {
  title: 'Powtórz za mną',
  render(el) {
    this.el = el;
    const pref = state.echo.pref || { pool: 'ce', len: 1 };
    this.pool = POOLS[pref.pool] ? pref.pool : 'ce';
    this.len = LENGTHS.includes(pref.len) ? pref.len : 1;
    this.streak = 0;
    mount(el, html`
      <header class="view-head">
        <a class="back" href="#/melodie">${icon('back')}<span>Melodie</span></a>
        <h1>Powtórz za mną</h1>
        <p class="lede">Aplikacja zagra kilka nut. Posłuchaj i zagraj je po kolei na Otamatone. To ćwiczy słuch i trafianie w nuty bez patrzenia w zapis.</p>
      </header>
      <section class="card">
        <div class="row wrap"><span class="label">Nuty</span><span id="e-pool"></span></div>
        <div class="row wrap"><span class="label">Ile naraz</span><span id="e-len"></span></div>
      </section>
      <section class="card echo">
        <div class="row between"><h2 id="e-title">Gotowe?</h2><span class="count" id="e-score"></span></div>
        <div class="echo-tiles" id="e-tiles"></div>
        <div class="verdict" id="e-verdict">&nbsp;</div>
        <p class="hint" id="e-hint">${canListen() ? 'Dotknij „Zagraj nuty”. Za pierwszym razem przeglądarka zapyta o mikrofon.' : 'Tutaj mikrofon nie działa, a ta zabawa go potrzebuje.'}</p>
        ${meterHTML('e-meter', true)}
        <div class="row wrap">
          <button type="button" class="btn primary big" id="e-go">${icon('play')}<span>Zagraj nuty</span></button>
          <button type="button" class="btn" id="e-show">Pokaż nuty</button>
        </div>
        <div id="e-mic"></div>
      </section>
    `);
    const savePref = () => { state.echo.pref = { pool: this.pool, len: this.len }; save(); };
    $('#e-pool', el).replaceWith(seg(Object.entries(POOLS).map(([k, p]) => ({ value: k, label: p.label })), this.pool, v => { this.pool = v; savePref(); this.newRound(false); }, 'Nuty'));
    $('#e-len', el).replaceWith(seg(LENGTHS.map(n => ({ value: n, label: `${n} ${plural(n, 'nuta', 'nuty', 'nut')}` })), this.len, v => { this.len = v; savePref(); this.newRound(false); }, 'Ile nut naraz'));
    this.offStatus = micPanel($('#e-mic', el), { onText: 'Włącz mikrofon', offText: 'Wyłącz mikrofon' });
    $('#e-go', el).addEventListener('click', () => {
      if (!this.pattern || this.done) this.newRound(true); else this.playPattern();
    });
    $('#e-show', el).addEventListener('click', () => { this.revealed = true; this.drawTiles(); });
    this.offReading = onReading((r, now) => this.onReading(r, now));
    this.updateScore();
    this.newRound(false);
  },

  key() { return `${this.pool}-${this.len}`; },

  updateScore() {
    const best = (state.echo.best || {})[this.key()] || 0;
    $('#e-score', this.el).textContent = `Seria: ${this.streak} · rekord: ${best}`;
  },

  newRound(play) {
    const pool = POOLS[this.pool].notes;
    const p = [];
    for (let tries = 0; p.length < this.len; tries++) {
      const m = pool[Math.floor(Math.random() * pool.length)];
      if (tries < 60) {
        if (p.length && m % 12 === p[p.length - 1] % 12) continue; // no same note twice in a row (C, C↑ included)
        if (!p.length && this.pattern && this.len === 1 && m === this.pattern[0]) continue;
      }
      p.push(m);
    }
    this.pattern = p;
    this.pos = 0;
    this.done = false;
    this.failed = false;
    this.revealed = false;
    this.hold = 0; this.wrong = 0; this.wrongNote = null; this.anchor = null; this.lastNow = 0;
    $('#e-title', this.el).textContent = `Runda: ${this.len} ${plural(this.len, 'nuta', 'nuty', 'nut')}`;
    $('#e-verdict', this.el).textContent = '\u00a0';
    this.drawTiles();
    if (play) this.playPattern();
  },

  drawTiles() {
    mount($('#e-tiles', this.el), html`${this.pattern.map((m, i) => {
      const shown = this.revealed || i < this.pos || this.done;
      const cls = i < this.pos ? 'hit' : this.done && this.failed && i === this.pos ? 'miss' : i === this.pos && !this.done ? 'cur' : '';
      return html`<span class="note tape big-tile ${cls}">${shown ? label(m) : '?'}</span>`;
    })}`);
  },

  playPattern() {
    stopMelody();
    if (canListen() && micStatus() !== 'on') startMic();
    this.pos = 0; this.hold = 0; this.wrong = 0; this.wrongNote = null; this.anchor = null;
    this.drawTiles();
    const base = state.map.base - 60;
    (this.noteTimers || []).forEach(clearTimeout);
    this.noteTimers = this.pattern.map((m, i) => setTimeout(() => tone(m + base, GAP * 0.85), i * GAP * 1000));
    $('#e-verdict', this.el).textContent = 'Słuchaj…';
    $('#e-hint', this.el).textContent = '\u00a0';
    clearTimeout(this.turnTimer);
    this.turnTimer = setTimeout(() => {
      if (this.done) return;
      $('#e-verdict', this.el).textContent = 'Teraz Ty!';
      $('#e-hint', this.el).textContent = this.len > 1 ? 'Zagraj nuty po kolei, każdą osobnym naciśnięciem.' : 'Znajdź tę nutę na gryfie i przytrzymaj ją.';
    }, this.pattern.length * GAP * 1000 + 150);
  },

  onReading(r, now) {
    if (!this.pattern || this.done || micStatus() !== 'on' || r.muted || selfSounding()) { this.lastNow = now; return; }
    const dt = this.lastNow ? Math.min(120, now - this.lastNow) : 40;
    this.lastNow = now;
    const meter = $('#e-meter', this.el);
    if (!r.voiced) { this.hold = 0; this.wrong = 0; setMeter(meter, 0, false, false); return; }
    if (r.onset) this.anchor = null;
    if (stillRinging(this.anchor, r.midi)) { this.hold = 0; this.wrong = 0; return; }
    const target = this.pattern[this.pos] - 60 + state.map.base;
    const near = nearestOfClass(target, r.midi);
    const cents = Math.round((r.midi - near) * 100);
    if (fits(target, cents, state.prefs.tol, this.pattern)) {
      this.wrong = 0;
      this.hold += dt;
      setMeter(meter, cents, Math.abs(cents) <= 10);
      if (this.hold >= HOLD_MS) {
        this.pos++;
        this.hold = 0;
        this.anchor = r.midi;
        if (this.pos >= this.pattern.length) this.win(); else this.drawTiles();
      }
      return;
    }
    // the previous (correct) note still ringing is fine
    if (this.pos > 0 && ((r.note - (this.pattern[this.pos - 1] - 60 + state.map.base)) % 12 + 12) % 12 === 0) return;
    this.hold = 0;
    setMeter(meter, Math.abs(cents) <= 100 ? cents : (near > r.midi ? -50 : 50), false);
    if (this.wrongNote !== r.note) { this.wrongNote = r.note; this.wrong = 0; }
    this.wrong += dt;
    if (this.wrong >= WRONG_MS) this.lose(r.note, near > r.midi);
  },

  win() {
    this.done = true;
    this.streak++;
    const best = state.echo.best || (state.echo.best = {});
    const k = this.key();
    const record = this.streak > (best[k] || 0);
    if (record) { best[k] = this.streak; save(); }
    chime();
    this.drawTiles();
    $('#e-verdict', this.el).textContent = record && this.streak > 1 ? `Brawo! Nowy rekord: ${this.streak}!` : 'Brawo!';
    announce($('#e-verdict', this.el).textContent);
    $('#e-hint', this.el).textContent = 'Zaraz następna runda…';
    this.updateScore();
    clearTimeout(this.nextTimer);
    this.nextTimer = setTimeout(() => { if (this.el && this.el.isConnected) this.newRound(true); }, 1600);
  },

  lose(played, higher) {
    this.done = true;
    this.failed = true;
    this.streak = 0;
    this.drawTiles();
    const want = this.pattern[this.pos];
    $('#e-verdict', this.el).textContent = `To było ${noteName(played)}, a miało być ${label(want)}.`;
    announce($('#e-verdict', this.el).textContent);
    $('#e-hint', this.el).textContent = `${label(want)} jest ${higher ? 'wyżej, w stronę główki' : 'niżej, w stronę ogonka'}. Dotknij „Zagraj nuty”, żeby spróbować nowej rundy.`;
    this.updateScore();
  },

  leave() {
    (this.noteTimers || []).forEach(clearTimeout);
    clearTimeout(this.nextTimer);
    clearTimeout(this.turnTimer);
    if (this.offReading) this.offReading();
    if (this.offStatus) this.offStatus();
    this.offStatus = null;
    stopMic();
  }
};
