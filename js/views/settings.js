// Ustawienia: listening accuracy, display, sound, theme, backup and reset.
import { state, save, exportText, importText, resetAll, storageOk } from '../store.js';
import { setVolume, tone } from '../audio.js';
import { html, mount, $, icon, seg, toast, confirmBox, noteName } from '../ui.js';
import { install } from '../install.js';
import { applyTheme, VERSION } from '../env.js';

export default {
  title: 'Ustawienia',
  render(el) {
    mount(el, html`
      <header class="view-head">
        <h1>Ustawienia</h1>
      </header>
      ${!storageOk ? html`<div class="notice warn"><p><b>Ta przeglądarka nie zapisuje postępu</b> (np. tryb prywatny). Po zamknięciu wszystko zniknie. Otwórz aplikację w zwykłym oknie.</p></div>` : ''}
      <div class="grid-2">
        <section class="card">
          <h2>Granie z aplikacją</h2>
          <div class="field"><span class="label">Dokładność w „Graj ze mną”</span><span id="st-tol"></span>
            <p class="small soft">„Na luzie” zalicza nutę, gdy jesteś bliżej niej niż sąsiedniej. „Mistrz” wymaga prawie idealnego stroju.</p></div>
          <div class="field"><span class="label">Przełącznik na instrumencie</span><span id="st-range"></span>
            <p class="small soft">Ustawienie, na którym oznaczono nuty. Pierwsze C na taśmie to ${noteName(state.map.base)} (${state.map.base === 60 ? 'środkowe C, jak na pianinie' : state.map.base < 60 ? 'niżej niż środkowe C' : 'wyżej niż środkowe C'}).</p></div>
          <label class="switch"><input type="checkbox" id="st-sol" ${state.prefs.solfege ? 'checked' : ''}><span>Pokazuj też solmizację (do, re, mi) w stroiku</span></label>
          <label class="switch"><input type="checkbox" id="st-lyr" ${state.prefs.lyrics ? 'checked' : ''}><span>Pokazuj słowa pod nutami</span></label>
        </section>
        <section class="card">
          <h2>Wygląd i dźwięk</h2>
          <div class="field"><span class="label">Wygląd</span><span id="st-theme"></span></div>
          <div class="field"><span class="label">Kolor Otamatone na rysunkach</span><span id="st-color"></span></div>
          <label class="field"><span class="label">Głośność dźwięków aplikacji</span>
            <input type="range" id="st-vol" min="0.1" max="1" step="0.05" value="${state.prefs.volume}"></label>
          ${install.available() ? html`<button type="button" class="btn" id="st-install">${icon('download')}<span>Zainstaluj aplikację</span></button>` : install.standalone() ? html`<p class="small soft">Aplikacja jest zainstalowana.</p>` : ''}
        </section>
        <section class="card">
          <h2>Kopia postępu</h2>
          <p class="small">Postęp jest zapisany w tej przeglądarce. Żeby przenieść go na inny telefon, skopiuj kod i wklej go tam w tym samym miejscu.</p>
          <div class="row wrap">
            <button type="button" class="btn" id="st-copy">Skopiuj kod postępu</button>
            <button type="button" class="btn" id="st-paste">Wklej kod postępu</button>
          </div>
          <textarea id="st-code" rows="3" hidden spellcheck="false" aria-label="Kod postępu"></textarea>
          <button type="button" class="btn primary" id="st-load" hidden>Wczytaj ten kod</button>
        </section>
        <section class="card">
          <h2>Zacznij od zera</h2>
          <p class="small">Usuwa odhaczone kroki, kreski, gwiazdki, własne melodie i ustawienia.</p>
          <button type="button" class="btn danger-text" id="st-reset">${icon('trash')}<span>Wyczyść cały postęp</span></button>
          <p class="small soft">Wersja ${VERSION}. Aplikacja działa bez internetu i niczego nie wysyła: mikrofon jest analizowany tylko w telefonie.</p>
        </section>
      </div>
    `);
    $('#st-tol', el).replaceWith(seg([{ value: 100, label: 'Na luzie' }, { value: 60, label: 'Normalnie' }, { value: 35, label: 'Dokładnie' }, { value: 15, label: 'Mistrz' }], state.prefs.tol, v => { state.prefs.tol = v; save(); }, 'Dokładność'));
    $('#st-range', el).replaceWith(seg([{ value: 'low', label: 'Low' }, { value: 'mid', label: 'Mid' }, { value: 'hi', label: 'Hi' }], state.map.range, v => { state.map.range = v; save(); }, 'Przełącznik'));
    $('#st-theme', el).replaceWith(seg([{ value: 'dark', label: 'Wieczór (ciemny)' }, { value: 'light', label: 'Dzień (jasny)' }], state.prefs.theme, v => { state.prefs.theme = v; save(); applyTheme(); }, 'Wygląd'));
    $('#st-color', el).replaceWith(seg([{ value: 'pink', label: 'Różowy' }, { value: 'white', label: 'Biały' }, { value: 'black', label: 'Czarny' }, { value: 'blue', label: 'Niebieski' }], state.prefs.color, v => { state.prefs.color = v; save(); applyTheme(); }, 'Kolor Otamatone'));
    $('#st-sol', el).addEventListener('change', e => { state.prefs.solfege = e.target.checked; save(); });
    $('#st-lyr', el).addEventListener('change', e => { state.prefs.lyrics = e.target.checked; save(); });
    const vol = $('#st-vol', el);
    vol.addEventListener('input', () => { state.prefs.volume = Number(vol.value); setVolume(state.prefs.volume); save(); });
    vol.addEventListener('change', () => tone(state.map.base + 7, 0.4));
    const ib = $('#st-install', el);
    if (ib) ib.addEventListener('click', async () => { await install.prompt(); this.render(el); });

    const code = $('#st-code', el), load = $('#st-load', el);
    $('#st-copy', el).addEventListener('click', async () => {
      const text = exportText();
      code.hidden = false; load.hidden = true;
      code.value = text;
      try { await navigator.clipboard.writeText(text); toast('Skopiowano. Wklej kod w notatce albo wiadomości do siebie.'); }
      catch (e) { code.select(); toast('Zaznacz kod i skopiuj go ręcznie.'); }
    });
    $('#st-paste', el).addEventListener('click', async () => {
      code.hidden = false; load.hidden = false;
      code.value = '';
      try { const t = await navigator.clipboard.readText(); if (t && t.trim().startsWith('{')) code.value = t.trim(); } catch (e) {}
      code.focus();
    });
    load.addEventListener('click', async () => {
      if (!(await confirmBox('Zastąpić obecny postęp tym z kodu?', 'Zastąp', 'Anuluj', true))) return;
      try { importText(code.value.trim()); applyTheme(); toast('Postęp wczytany'); location.hash = '#/'; }
      catch (e) { toast('Ten kod jest niepełny albo uszkodzony. Skopiuj go jeszcze raz, w całości.', 4000); }
    });
    $('#st-reset', el).addEventListener('click', async () => {
      if (!(await confirmBox('Na pewno wyczyścić cały postęp? Tego nie da się cofnąć.', 'Wyczyść', 'Anuluj', true))) return;
      resetAll(); applyTheme(); toast('Postęp wyczyszczony'); location.hash = '#/';
    });
  },
  leave() {}
};
