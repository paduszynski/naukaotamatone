// "Zagraj na ekranie": an Otamatone on the phone screen. One finger slides along the strip, a second
// one on the head (or on the "Buzia" pad) opens the mouth. Good for trying glides, vibrato and wah
// before (or without) the real instrument, and for seeing where the notes lie.
import { synth, stopAll } from '../audio.js';
import { state, save, MAP_NOTES } from '../store.js';
import { html, mount, $, noteName, solfege, mapLabel, mapMidi } from '../ui.js';
import { otamatoneSVG, noteColor, relAtY, setFinger, setMouth, TAPE_LO, TAPE_HI } from '../stem.js';

export default {
  title: 'Zagraj na ekranie',
  render(el) {
    this.el = el;
    const h = Math.round(Math.max(420, Math.min(640, window.innerHeight - 300)));
    const marks = MAP_NOTES.map(n => ({ rel: mapMidi(n), label: mapLabel(n), cls: 'done', color: noteColor(mapMidi(n)) }));
    const snap = !!state.prefs.snap;
    mount(el, html`
      <header class="view-head">
        <h1>Zagraj na ekranie</h1>
        <p class="lede">Przesuwaj palec po czarnej listwie. Drugim palcem dotknij buzi albo przycisku „Buzia”: otworzy się i zaśpiewa.</p>
      </header>
      <section class="card vo-card">
        <div class="vo">
          <div class="vo-stem" id="v-stem">${otamatoneSVG({ lo: TAPE_LO, hi: TAPE_HI, height: h, marks, label: 'Otamatone na ekranie: przesuwaj palec po listwie' })}</div>
          <div class="vo-side">
            <div class="big-note tape" id="v-note">–</div>
            <p class="small soft" id="v-detail">Dotknij listwy</p>
            <button type="button" class="wah" id="v-wah" aria-label="Buzia: przytrzymaj, żeby otworzyć"><span>Buzia</span><small>przytrzymaj</small></button>
            <label class="switch small"><input type="checkbox" id="v-snap" ${snap ? 'checked' : ''}><span>Przyciągaj do nut</span></label>
          </div>
        </div>
      </section>
      <section class="card">
        <h2>Spróbuj</h2>
        <ul class="tries">
          <li><b>Zjeżdżalnia.</b> Przesuń palec powoli od ogonka do buzi. Tak brzmi charakterystyczne „łiiiu”.</li>
          <li><b>Wibrato.</b> Na długiej nucie pokołysz palcem o milimetr w górę i w dół. Dźwięk ożywa.</li>
          <li><b>Wah-wah.</b> Trzymaj nutę i otwieraj buzię w rytm: „ła-ła-ła”.</li>
          <li><b>Czyste skoki.</b> Unieś palec i postaw go od razu na następnej kresce, zamiast się ślizgać.</li>
        </ul>
      </section>
    `);

    const svg = $('#v-stem svg', el);
    const noteEl = $('#v-note', el), detail = $('#v-detail', el), wah = $('#v-wah', el), snapBox = $('#v-snap', el);
    const bot = Number(svg.dataset.bot);
    let voice = null, strip = null;
    const mouths = new Set();
    this.stopVoice = () => { if (voice) voice.stop(); voice = null; };
    const ensure = () => { if (!voice) voice = synth(); return voice; };
    const openness = () => (mouths.size ? 1 : 0);
    const svgY = e => { const r = svg.getBoundingClientRect(); return (e.clientY - r.top) * (Number(svg.viewBox.baseVal.height) / r.height); };

    const sound = e => {
      let rel = relAtY(svg, svgY(e));
      if (snapBox.checked) rel = Math.round(rel);
      const v = ensure();
      if (!v) { detail.textContent = 'Ta przeglądarka nie odtwarza dźwięku.'; return; }
      v.pitch(rel - 60 + state.map.base, snapBox.checked ? 0.008 : 0.012);
      const near = Math.round(rel);
      const cents = Math.round((rel - near) * 100);
      noteEl.textContent = noteName(near) + (near >= 72 ? '↑' : near < 60 ? '↓' : '');
      noteEl.style.setProperty('--c', noteColor(near));
      noteEl.classList.add('lit');
      detail.textContent = `${state.prefs.solfege ? solfege(near) + ' · ' : ''}${Math.abs(cents) <= 10 ? 'czysto' : (cents > 0 ? '+' : '−') + Math.abs(cents) + ' c'}`;
      setFinger(svg, rel, Math.abs(cents) <= 10);
    };
    const mouth = () => {
      const m = openness();
      setMouth(svg, strip ? 0.25 + 0.75 * m : m * 0.6);
      wah.classList.toggle('on', m > 0);
      if (voice) voice.mouth(m);
    };
    const release = () => {
      strip = null;
      if (voice) voice.end();
      setFinger(svg, null);
      noteEl.classList.remove('lit');
      detail.textContent = 'Dotknij listwy';
      mouth();
    };

    svg.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (svgY(e) > bot + 10) { mouths.add(e.pointerId); svg.setPointerCapture(e.pointerId); mouth(); return; }
      if (strip !== null) return;
      strip = e.pointerId;
      svg.setPointerCapture(e.pointerId);
      sound(e);
      const v = ensure();
      if (v) { v.mouth(openness()); v.start(); }
      mouth();
    });
    svg.addEventListener('pointermove', e => { if (e.pointerId === strip) sound(e); });
    const up = e => {
      if (mouths.delete(e.pointerId)) { mouth(); return; }
      if (e.pointerId === strip) release();
    };
    svg.addEventListener('pointerup', up);
    svg.addEventListener('pointercancel', up);
    svg.addEventListener('contextmenu', e => e.preventDefault());

    wah.addEventListener('pointerdown', e => { e.preventDefault(); mouths.add('w' + e.pointerId); wah.setPointerCapture(e.pointerId); mouth(); });
    const wahUp = e => { mouths.delete('w' + e.pointerId); mouth(); };
    wah.addEventListener('pointerup', wahUp);
    wah.addEventListener('pointercancel', wahUp);
    // keyboard: Space / Enter hold the mouth open too
    wah.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); mouths.add('k'); mouth(); } });
    wah.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') { mouths.delete('k'); mouth(); } });

    snapBox.addEventListener('change', () => { state.prefs.snap = snapBox.checked; save(); });
    setMouth(svg, 0);
  },
  leave() {
    if (this.stopVoice) this.stopVoice();
    stopAll();
  }
};
