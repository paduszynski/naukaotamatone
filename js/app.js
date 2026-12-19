// App shell: hash router, navigation, "last place" memory, service worker.
import { load, state, save, flush, onSaveError, askPersist } from './store.js';
import { stopAll, isPlaying } from './audio.js';
import { stopMic, micOn } from './mic.js';
import { $, $$, toast } from './ui.js';
import { applyTheme, VERSION } from './env.js';
import { getSong } from './library.js';
import { trackRoute } from './nav.js';
import { playableIndex } from './views/song.js';
import home from './views/home.js';
import tuner from './views/tuner.js';
import mapa from './views/mapa.js';
import songs from './views/songs.js';
import song from './views/song.js';
import editor from './views/editor.js';
import guide from './views/guide.js';
import settings from './views/settings.js';
import echo from './views/echo.js';
import play from './views/play.js';

load();
applyTheme();

const ROUTES = { '': home, stroik: tuner, mapa, melodie: songs, melodia: song, edytor: editor, poradnik: guide, ustawienia: settings, echo, zagraj: play };
const NAV = { '': 'start', stroik: 'stroik', mapa: 'stroik', melodie: 'melodie', melodia: 'melodie', edytor: 'melodie', echo: 'melodie', zagraj: 'zagraj', poradnik: 'poradnik', ustawienia: 'ustawienia' };

let current = null;
const viewEl = $('#view');

function parse() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').map(p => { try { return decodeURIComponent(p); } catch (e) { return ''; } });
  const name = parts[0] || '';
  return { name: ROUTES[name] ? name : '', params: parts.slice(1).filter(Boolean) };
}

// Where "Wróć" on the Start screen takes you next time
function remember(name, params, view) {
  let label = null;
  if (name === 'melodia') {
    const s = getSong(params[0]);
    if (s) {
      const run = state.songs[s.id] && state.songs[s.id].run;
      label = s.title + (run ? ` · od nuty ${playableIndex(s, run.pos) + 1}` : '');
    }
  } else if (name === 'mapa') label = 'Oznaczanie nut na gryfie';
  else if (name === 'stroik') label = 'Stroik';
  else if (name === 'poradnik') label = 'Poradnik' + (params[0] ? ' · ' + ({ start: 'Pierwsze 10 minut', nuty: 'Oznacz nuty', granie: 'Sposoby grania', melodie: 'Melodie', plan: 'Plan na dwa tygodnie', pomoc: 'Gdy coś nie działa' }[params[0]] || '') : '');
  else if (name === 'edytor') label = 'Moja melodia (edycja)';
  else if (name === 'echo') label = 'Powtórz za mną';
  else if (name === 'zagraj') label = 'Zagraj na ekranie';
  if (label) { state.last = { route: location.hash, label, at: Date.now() }; save(); }
  void view;
}

function route() {
  // in-page anchors (not "#/...") are not screens
  if (location.hash && !location.hash.startsWith('#/') && current) return;
  const { name, params } = parse();
  trackRoute(location.hash || '#/');
  if (current) { try { current.leave(); } catch (e) { console.error(e); } }
  stopAll();
  stopMic();
  const view = ROUTES[name];
  current = view;
  viewEl.innerHTML = '';
  viewEl.dataset.view = name || 'start';
  try { view.render(viewEl, params); }
  catch (e) {
    console.error(e);
    viewEl.innerHTML = '<div class="card"><h1>Coś poszło nie tak</h1><p>Odśwież stronę. Jeśli to się powtarza, wróć do ekranu Start.</p><a class="btn primary" href="#/">Start</a></div>';
  }
  const tab = NAV[name];
  $$('.nav a').forEach(a => a.setAttribute('aria-current', a.dataset.tab === tab ? 'page' : 'false'));
  document.title = (view.title && name ? view.title + ' · ' : '') + 'Otamatone po polsku';
  if (!(name === 'poradnik' && params[0])) window.scrollTo(0, 0);
  remember(name, params, view);
  // move focus to the new heading for screen readers, without scrolling
  const h1 = viewEl.querySelector('h1');
  if (h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
}

window.addEventListener('hashchange', route);

// Keep progress safe when the app is closed or switched away from
document.addEventListener('visibilitychange', () => { if (document.hidden) { flush(); stopAll(); } });
window.addEventListener('pagehide', flush);

let warned = false;
onSaveError(() => { if (!warned) { warned = true; toast('Nie udało się zapisać postępu. Pamięć przeglądarki jest pełna albo zablokowana.', 5000); } });

// First real interaction: ask the browser to keep our data
window.addEventListener('pointerdown', askPersist, { once: true });

// A new version installs itself in the background; switch to it at the next screen change
// (or when the app comes back from the background), never in the middle of playing.
let updateReady = false;
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js').then(reg => {
    // check for a new version whenever the app is opened again
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) updateReady = true; });
}
window.addEventListener('hashchange', () => { if (updateReady) location.reload(); }, true);
document.addEventListener('visibilitychange', () => { if (!document.hidden && updateReady && !micOn() && !isPlaying()) location.reload(); });

$('#version').textContent = 'v' + VERSION;
route();
