// "Moje melodie" editor: type letters or tap the tape keys. The draft is saved as you go,
// so closing the app halfway through loses nothing.
import { parseMelody, tileLabel, formatNote } from '../music.js';
import { state, save, MAP_NOTES } from '../store.js';
import { tone, playMelody, stopMelody, isPlaying } from '../audio.js';
import { html, mount, $, $$, icon, seg, toast, mapLabel, mapMidi, confirmBox } from '../ui.js';

const LENGTHS = [{ value: 0.5, label: '½ krótka' }, { value: 1, label: '1 zwykła' }, { value: 2, label: '2 długa' }, { value: 4, label: '4' }];

export default {
  title: 'Moja melodia',
  render(el, [id]) {
    const existing = id && id !== 'nowa' ? state.custom.find(c => c.id === id) : null;
    if (id && id !== 'nowa' && !existing) { location.replace('#/edytor/nowa'); return; }
    const key = existing ? existing.id : 'nowa';
    const d = state.drafts[key] || null;
    this.key = key;
    this.len = this.len || 1;
    const title = d ? d.title : existing ? existing.title : '';
    const bars = d ? d.bars : existing ? existing.bars : '';
    mount(el, html`
      <header class="view-head">
        <a class="back" href="${existing ? '#/melodia/' + existing.id : '#/melodie'}">${icon('back')}<span>${existing ? existing.title : 'Melodie'}</span></a>
        <h1>${existing ? 'Edytuj melodię' : 'Nowa melodia'}</h1>
        <p class="lede">Wpisz nuty literami albo dotykaj klawiszy poniżej. ${d ? 'Wracasz do niezapisanej wersji.' : ''}</p>
      </header>
      <section class="card">
        <label class="field"><span>Tytuł</span><input type="text" id="e-title" maxlength="60" placeholder="np. Kolęda od babci" value="${title}" autocomplete="off"></label>
        <label class="field"><span>Nuty</span><textarea id="e-bars" rows="4" spellcheck="false" autocapitalize="characters" placeholder="np. C D E C | E F G:2">${bars}</textarea></label>
        <p class="small warn-text" id="e-err" role="status"></p>
        <div class="row wrap"><span class="label">Długość nuty</span><span id="e-len"></span></div>
        <div class="keys wide" id="e-keys">
          ${MAP_NOTES.map(n => html`<button type="button" class="key tape" data-n="${n}"><span>${mapLabel(n)}</span></button>`)}
        </div>
        <div class="row wrap">
          <button type="button" class="btn" id="e-rest">Pauza</button>
          <button type="button" class="btn" id="e-bar">Kreska taktowa |</button>
          <button type="button" class="btn" id="e-back">⌫ Cofnij</button>
        </div>
        <details class="small">
          <summary>Jak zapisywać nuty</summary>
          <ul class="tight">
            <li><b>C D E F G A H</b>: nuty od pierwszego C na taśmie w górę.</li>
            <li><b>C+</b> albo <b>C'</b>: o oktawę wyżej (C↑). <b>G-</b>: o oktawę niżej (G↓).</li>
            <li><b>E:2</b>: nuta dwa razy dłuższa. <b>D:.5</b>: dwa razy krótsza. Bez dwukropka nuta trwa jedną miarę.</li>
            <li><b>Cis Dis Fis Gis B</b>: krzyżyki i B. Działają też Des, Es, Ges, As.</li>
            <li><b>P</b>: pauza. <b>|</b>: kreska taktowa, tylko dla czytelności.</li>
          </ul>
        </details>
      </section>
      <section class="card">
        <h2>Podgląd</h2>
        <div class="bars" id="e-preview"></div>
        <div class="row wrap">
          <button type="button" class="btn" id="e-listen">${icon('play')}<span>Posłuchaj</span></button>
          <button type="button" class="btn primary big" id="e-save">${icon('check')}<span>Zapisz</span></button>
          ${d ? html`<button type="button" class="btn text" id="e-discard">Odrzuć zmiany</button>` : ''}
        </div>
      </section>
    `);
    const titleEl = $('#e-title', el), barsEl = $('#e-bars', el);
    const update = (persist = true) => {
      const { notes, errors } = parseMelody(barsEl.value);
      const prev = $('#e-preview', el);
      let barNode = null, last = -1;
      prev.innerHTML = '';
      notes.forEach(n => {
        if (n.bar !== last) { barNode = document.createElement('div'); barNode.className = 'bar'; prev.append(barNode); last = n.bar; }
        const s = document.createElement('span');
        s.className = 'note tape' + (n.midi === null ? ' rest' : '');
        s.style.setProperty('--b', n.beats);
        s.textContent = tileLabel(n);
        barNode.append(s);
      });
      if (!notes.length) prev.innerHTML = '<p class="small soft">Tu pojawią się nuty.</p>';
      $('#e-err', el).textContent = errors.length ? `Nie rozumiem: ${errors.slice(0, 6).join(' ')}${errors.length > 6 ? '…' : ''}` : '';
      if (persist) {
        const unchanged = existing && titleEl.value === existing.title && barsEl.value === existing.bars;
        if (unchanged || (!existing && !titleEl.value && !barsEl.value)) delete state.drafts[key];
        else state.drafts[key] = { title: titleEl.value, bars: barsEl.value };
        save();
      }
      return { notes, errors };
    };
    update(false);
    titleEl.addEventListener('input', () => update());
    barsEl.addEventListener('input', () => update());

    $('#e-len', el).replaceWith(seg(LENGTHS, this.len, v => { this.len = v; }, 'Długość nuty'));
    const append = token => {
      const v = barsEl.value.replace(/\s+$/, '');
      barsEl.value = (v ? v + ' ' : '') + token;
      update();
    };
    $$('#e-keys .key', el).forEach(k => k.addEventListener('click', () => {
      const n = k.dataset.n;
      tone(mapMidi(n) - 60 + state.map.base, 0.5);
      append(formatNote({ midi: mapMidi(n), label: n[0], octave: n.endsWith('+') ? 1 : n.endsWith('-') ? -1 : 0, beats: this.len }));
    }));
    $('#e-rest', el).addEventListener('click', () => append(this.len === 1 ? 'P' : `P:${String(this.len).replace(/^0\./, '.')}`));
    $('#e-bar', el).addEventListener('click', () => append('|'));
    $('#e-back', el).addEventListener('click', () => {
      barsEl.value = barsEl.value.replace(/\s*\S+\s*$/, '');
      update();
    });
    $('#e-listen', el).addEventListener('click', () => {
      const btn = $('#e-listen', el);
      if (isPlaying()) { stopMelody(); return; }
      const { notes } = update(false);
      if (!notes.length) { toast('Najpierw wpisz kilka nut.'); return; }
      playMelody(notes, state.prefs.tempo, { transpose: state.map.base - 60, onEnd: () => mount(btn, html`${icon('play')}<span>Posłuchaj</span>`) });
      mount(btn, html`${icon('stop')}<span>Zatrzymaj</span>`);
    });
    $('#e-save', el).addEventListener('click', () => {
      const { notes, errors } = update(false);
      const t = titleEl.value.trim();
      if (!notes.some(n => n.midi !== null)) { toast('Melodia potrzebuje przynajmniej jednej nuty.'); barsEl.focus(); return; }
      if (errors.length) { toast('Popraw zapisy, których nie rozumiem (są wypisane pod polem).'); barsEl.focus(); return; }
      const name = t || 'Moja melodia ' + (state.custom.length + 1);
      let target = existing;
      if (target) { target.title = name; target.bars = barsEl.value.trim(); }
      else {
        target = { id: 'm' + Date.now().toString(36), title: name, bars: barsEl.value.trim() };
        state.custom.push(target);
      }
      if (existing && state.songs[existing.id]) delete state.songs[existing.id].run; // notes changed: old position is meaningless
      delete state.drafts[key];
      save();
      toast('Zapisano');
      this.saved = true;
      location.hash = '#/melodia/' + target.id;
    });
    const discard = $('#e-discard', el);
    if (discard) discard.addEventListener('click', async () => {
      if (!(await confirmBox('Odrzucić niezapisane zmiany?', 'Odrzuć', 'Anuluj', true))) return;
      delete state.drafts[key]; save();
      this.render(el, [id]);
    });
    if (!existing && !d) titleEl.focus({ preventScroll: true });
  },
  leave() { stopMelody(); }
};
