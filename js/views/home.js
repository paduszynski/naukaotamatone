// Start: one clear "what next", the way back to whatever was going on last time, and the overall path.
import { state, save, today, streak } from '../store.js';
import { html, mount, $, icon, mapLabel } from '../ui.js';
import { CHECKS, countDone, planAction, planText } from './guide.js';
import { marksDone, marksTotal, nextTarget } from './mapa.js';
import { totalStars, getSong } from '../library.js';
import { SONGS } from '../songs.js';
import { plural } from '../music.js';
import { install } from '../install.js';
import { playableIndex } from './song.js';

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Dobry wieczór' : h < 11 ? 'Dzień dobry' : h < 18 ? 'Cześć' : 'Dobry wieczór';
}

export function journey() {
  const startDone = countDone(CHECKS.start), startAll = CHECKS.start.length;
  const marks = marksDone(), marksAll = marksTotal();
  const played = Object.values(state.songs).some(r => r.stars > 0);
  const planDone = countDone(CHECKS.plan), planAll = CHECKS.plan.length;
  const later = marks > 0 || played || Object.values(state.songs).some(r => r.run);
  return [
    // someone already marking notes or playing clearly has the instrument working
    { key: 'start', title: 'Przygotuj instrument', desc: 'Baterie, włączanie, pierwszy dźwięk.', done: startDone === startAll || later, progress: startDone === startAll || !later ? `${startDone} z ${startAll}` : 'gotowe', href: '#/poradnik/start' },
    { key: 'map', title: 'Oznacz nuty na gryfie', desc: 'Kreski na taśmie, z pomocą mikrofonu.', done: marks > 0 && !nextTarget(), progress: `${marks} z ${marksAll}`, href: '#/mapa' },
    { key: 'song', title: 'Zagraj pierwszą melodię', desc: 'Z aplikacją, która słucha i podpowiada.', done: played, progress: played ? 'zrobione' : '', href: '#/melodia/buns' },
    { key: 'plan', title: 'Plan na dwa tygodnie', desc: 'Po 10 minut dziennie.', done: planDone === planAll, progress: `${planDone} z ${planAll}`, href: '#/poradnik/plan' }
  ];
}

// The single most useful next thing to do, from what is saved
export function whatNext() {
  const runs = Object.entries(state.songs).filter(([id, r]) => r.run && getSong(id)).sort((a, b) => (b[1].run.at || 0) - (a[1].run.at || 0));
  if (runs.length) {
    const [id, r] = runs[0];
    const s = getSong(id);
    return { title: `Dokończ „${s.title}”`, desc: `Zatrzymano na nucie ${playableIndex(s, r.run.pos) + 1} z ${s.playable}.`, href: `#/melodia/${id}`, cta: 'Kontynuuj', ic: 'mic' };
  }
  const marks = marksDone(), target = nextTarget();
  if (state.map.started && target && marks > 0) {
    return { title: 'Dokończ oznaczanie nut', desc: `Następna nuta: ${mapLabel(target)}. Na taśmie jest już ${marks} z ${marksTotal()}.`, href: '#/mapa', cta: 'Dalej', ic: 'tape' };
  }
  const steps = journey();
  if (!steps[0].done && !state.map.started) return { title: 'Przygotuj instrument', desc: 'Baterie, włączanie i pierwszy dźwięk. Zajmie to około 10 minut.', href: '#/poradnik/start', cta: 'Zaczynamy', ic: 'book' };
  if (!steps[1].done) return { title: 'Oznacz nuty na gryfie', desc: 'Aplikacja poprowadzi Cię nuta po nucie i powie, gdzie narysować kreskę.', href: '#/mapa', cta: marks ? 'Dokończ' : 'Zaczynamy', ic: 'tape' };
  if (!steps[2].done) return { title: 'Zagraj pierwszą melodię', desc: '„Hot Cross Buns” ma tylko trzy nuty: E, D i C. Mikrofon słucha i przechodzi dalej, gdy trafisz.', href: '#/melodia/buns', cta: 'Graj', ic: 'mic' };
  const day = CHECKS.plan.find(id => !state.done[id]);
  if (day) {
    const song = planAction(day);
    return { title: 'Dzisiejsze ćwiczenie', desc: planText(day), href: song ? `#/melodia/${song}` : '#/poradnik/granie', cta: 'Ćwicz', ic: song ? 'mic' : 'book' };
  }
  const nextSong = SONGS.find(s => ((state.songs[s.id] || {}).stars || 0) < 3);
  if (nextSong) return { title: `Spróbuj: ${nextSong.title}`, desc: 'Zdobądź trzy gwiazdki w każdej melodii.', href: `#/melodia/${nextSong.id}`, cta: 'Graj', ic: 'mic' };
  return { title: 'Wszystkie melodie na trzy gwiazdki!', desc: 'Dopisz własną piosenkę w „Moich melodiach”.', href: '#/edytor/nowa', cta: 'Nowa melodia', ic: 'plus' };
}

export default {
  title: 'Start',
  render(el) {
    const steps = journey();
    const secs = state.practice[today()] || 0;
    const mins = Math.floor(secs / 60);
    const st = streak();
    const stars = totalStars();
    const anyData = stars > 0 || st > 0 || Object.keys(state.practice).length > 0;
    const next = whatNext();
    const last = state.last && state.last.route && state.last.route !== '#/' ? state.last : null;
    let lastOk = !!last && last.route !== next.href, lastLabel = last ? last.label : '';
    if (last && last.route.startsWith('#/melodia/')) {
      let sid = '';
      try { sid = decodeURIComponent(last.route.split('/')[2] || ''); } catch (e) {}
      const s = getSong(sid);
      lastOk = lastOk && !!s;
      if (s) { const run = state.songs[s.id] && state.songs[s.id].run; lastLabel = s.title + (run ? ` · od nuty ${playableIndex(s, run.pos) + 1}` : ''); }
    }
    if (last && last.route.startsWith('#/edytor/')) lastOk = lastOk && Object.keys(state.drafts).length > 0;
    const inst = install.available() && !state.dismissed.install;
    const iosHint = install.iosHint() && !state.dismissed.install;

    mount(el, html`
      <div class="home-grid">
        <div class="home-col">
          <header class="view-head hero">
            <p class="eyebrow">Otamatone · nauka gry po polsku</p>
            <h1>${greeting()}!</h1>
            ${anyData ? html`<div class="stats">
              <div class="stat"><b>${mins}</b><span>${plural(mins, 'minuta', 'minuty', 'minut')} grania dziś</span></div>
              <div class="stat"><b>${st}</b><span>${st === 1 ? 'dzień' : 'dni'} z rzędu</span></div>
              <div class="stat"><b>${stars}</b><span>${plural(stars, 'gwiazdka', 'gwiazdki', 'gwiazdek')}</span></div>
            </div>` : html`<p class="lede">Stroik, oznaczanie nut na gryfie i melodie, które grasz razem z aplikacją. Wszystko zapisuje się w tym telefonie, więc możesz przerwać i wrócić w dowolnym momencie.</p>`}
          </header>
          <a class="card next-card" href="${next.href}">
            <span class="small soft">Co dalej?</span>
            <span class="next-title">${next.title}</span>
            <span>${next.desc}</span>
            <span class="btn primary big">${icon(next.ic)}<span>${next.cta}</span></span>
          </a>
          ${lastOk ? html`<a class="card continue small-card" href="${last.route}">
            <span class="continue-ic">${icon('restart')}</span>
            <span><span class="small soft">Ostatnio otwarte</span><br><b>${lastLabel}</b></span>
          </a>` : ''}
        </div>

        <section class="card home-col">
          <h2>Twoja droga</h2>
          <ol class="journey">
            ${steps.map((s, i) => html`<li class="${s.done ? 'done' : ''}">
              <span class="j-dot">${s.done ? icon('check') : String(i + 1)}</span>
              <a class="j-body" href="${s.href}">
                <span class="j-title"><b>${s.title}</b><span class="small soft">${s.progress}</span></span>
                <span class="small soft">${s.desc}</span>
              </a>
            </li>`)}
          </ol>
        </section>

        <div class="stack home-col">
          <section class="tiles">
            <a class="tile" href="#/stroik">${icon('tuner')}<b>Stroik</b><span class="small soft">Jaka to nuta?</span></a>
            <a class="tile" href="#/mapa">${icon('tape')}<b>Oznacz nuty</b><span class="small soft">${marksDone()} z ${marksTotal()} kresek</span></a>
            <a class="tile" href="#/melodie">${icon('music')}<b>Melodie</b><span class="small soft">${stars} ★ zdobyte</span></a>
            <a class="tile" href="#/echo">${icon('ear')}<b>Powtórz za mną</b><span class="small soft">Zabawa na słuch</span></a>
            <a class="tile" href="#/edytor/nowa">${icon('plus')}<b>Moja melodia</b><span class="small soft">Wpisz literami</span></a>
            <a class="tile" href="#/poradnik">${icon('book')}<b>Poradnik</b><span class="small soft">Krok po kroku</span></a>
          </section>
          ${inst ? html`<section class="card install">
            <p><b>Zainstaluj aplikację.</b> Będzie pod ręką na ekranie głównym i zadziała też bez internetu.</p>
            <div class="row wrap"><button type="button" class="btn primary" id="h-install">${icon('download')}<span>Zainstaluj</span></button><button type="button" class="btn text" id="h-noinst">Nie teraz</button></div>
          </section>` : iosHint ? html`<section class="card install">
            <p><b>Dodaj do ekranu początkowego.</b> W Safari dotknij „Udostępnij” (kwadrat ze strzałką), a potem „Do ekranu początkowego”. Aplikacja zadziała też bez internetu.</p>
            <button type="button" class="btn text" id="h-noinst">Rozumiem</button>
          </section>` : ''}
        </div>
      </div>
    `);
    const ib = $('#h-install', el);
    if (ib) ib.addEventListener('click', async () => { await install.prompt(); this.render(el); });
    const nb = $('#h-noinst', el);
    if (nb) nb.addEventListener('click', () => { state.dismissed.install = true; save(); this.render(el); });
  },
  leave() {}
};
