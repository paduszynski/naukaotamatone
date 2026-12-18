// Microphone on/off button with every state explained in plain Polish. Used by the tuner,
// the stem-marking wizard and "Graj ze mną".
import { startMic, stopMic, onStatus, canListen } from '../mic.js';
import { audio } from '../audio.js';
import { html, mount, icon } from '../ui.js';

const SITE = 'paduszynski.github.io/naukaotamatone';

export function micHelpHTML() {
  return html`<ul class="small tight">
    <li><b>Telefon z Androidem (Chrome):</b> dotknij ikony obok adresu strony › Uprawnienia › Mikrofon › Zezwól. W zainstalowanej aplikacji: menu ⋮ › Ustawienia witryny › Mikrofon.</li>
    <li><b>iPhone:</b> Ustawienia › Aplikacje › Safari › Mikrofon › Pytaj albo Zezwalaj. Potem odśwież stronę.</li>
    <li><b>Komputer:</b> kliknij ikonę obok adresu strony i zezwól na mikrofon.</li>
  </ul>`;
}

// el: container. opts: { onText, offText, onChange(status) }
export function micPanel(el, opts = {}) {
  const onText = opts.onText || 'Włącz mikrofon';
  const offText = opts.offText || 'Wyłącz mikrofon';
  if (!canListen()) {
    mount(el, html`<div class="notice warn" role="status">
      <p><b>Tutaj mikrofon nie zadziała.</b> Otwórz aplikację w przeglądarce Chrome albo Safari pod adresem <b>${SITE}</b>. Aplikacje typu Messenger otwierają strony we własnym okienku, które nie ma dostępu do mikrofonu.</p>
    </div>`);
    if (opts.onChange) opts.onChange('blocked');
    return () => {};
  }
  mount(el, html`<div class="mic-panel">
    <button type="button" class="btn primary big mic-btn">${icon('mic')}<span>${onText}</span></button>
    <div class="mic-msg" role="status" aria-live="polite"></div>
  </div>`);
  const btn = el.querySelector('.mic-btn');
  const label = btn.querySelector('span');
  const msg = el.querySelector('.mic-msg');
  let current = 'off';
  btn.addEventListener('click', () => {
    if (current === 'on') stopMic();
    else if (current === 'paused') { audio(); startMic(); }
    else if (current !== 'starting') startMic();
  });
  const off = onStatus((s, detail) => {
    current = s;
    btn.classList.toggle('on', s === 'on');
    btn.setAttribute('aria-pressed', String(s === 'on'));
    btn.disabled = s === 'starting';
    label.textContent = s === 'on' ? offText : s === 'paused' ? 'Wznów słuchanie' : s === 'starting' ? 'Uruchamiam…' : onText;
    let m = '';
    if (s === 'starting') m = html`<p class="small soft">Jeśli przeglądarka zapyta o mikrofon, wybierz „Zezwól”. Dźwięk jest analizowany tylko w telefonie i nigdzie nie jest wysyłany.</p>`;
    else if (s === 'denied') m = html`<div class="notice warn"><p><b>Brak zgody na mikrofon.</b> Bez niego aplikacja nie usłyszy instrumentu. Jak to zmienić:</p>${micHelpHTML()}<p class="small">Potem dotknij przycisku jeszcze raz.</p></div>`;
    else if (s === 'error') m = html`<div class="notice warn"><p><b>Mikrofon się nie uruchomił.</b> ${detail === 'ended' ? 'Inna aplikacja zabrała mikrofon albo zmieniły się słuchawki.' : 'Sprawdź, czy nie używa go inna aplikacja, np. dyktafon albo rozmowa.'} Dotknij przycisku, żeby spróbować jeszcze raz.</p></div>`;
    else if (s === 'paused') m = html`<p class="small">Słuchanie wstrzymane. Dotknij „Wznów słuchanie”.</p>`;
    else if (s === 'blocked') m = html`<div class="notice warn"><p>Ta przeglądarka nie daje dostępu do mikrofonu.</p></div>`;
    mount(msg, m || '');
    if (opts.onChange) opts.onChange(s);
  });
  return off;
}
