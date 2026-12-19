// Melodie: the song list, grouped by level, plus the user's own melodies.
import { LEVELS } from '../songs.js';
import { allSongs, missingMarks } from '../library.js';
import { state } from '../store.js';
import { html, mount, icon, starsHTML, noteName } from '../ui.js';
import { tileLabel, plural } from '../music.js';
import { marksDone, marksTotal, nextTarget } from './mapa.js';
import { noteColor } from '../stem.js';

function card(song) {
  const rec = state.songs[song.id] || {};
  const missing = missingMarks(song);
  const names = song.used.map(m => ({ m, t: tileLabel({ midi: m, label: noteName(m), octave: Math.floor((m - 60) / 12) }) }));
  const inProgress = rec.run && rec.run.pos > 0;
  return html`<a class="song-card" href="#/melodia/${song.id}">
    <div class="row between top"><h3>${song.title}</h3>${starsHTML(rec.stars || 0)}</div>
    <p class="small soft">${song.custom ? `Moja melodia · ${song.playable} ${plural(song.playable, 'nuta', 'nuty', 'nut')}` : song.meta}</p>
    <div class="mini-notes" aria-label="Nuty w melodii">${names.map(n => html`<span class="tape mini" style="--c:${noteColor(n.m)}">${n.t}</span>`)}</div>
    ${inProgress ? html`<p class="small tag">W trakcie: nuta ${rec.run.pos + 1}</p>` : ''}
    ${missing.length && marksDone() > 0 ? html`<p class="small soft">${icon('tape', 'tiny')} brakuje ${missing.length} ${missing.length === 1 ? 'kreski' : 'kresek'}</p>` : ''}
  </a>`;
}

export default {
  title: 'Melodie',
  render(el) {
    const songs = allSongs();
    const mine = songs.filter(s => s.custom);
    mount(el, html`
      <header class="view-head">
        <h1>Melodie</h1>
        <p class="lede">Od najłatwiejszej. Posłuchaj albo zagraj z aplikacją: mikrofon słucha i idzie dalej, gdy trafisz w nutę.</p>
      </header>
      ${marksDone() === 0 ? html`<div class="notice"><p><b>Najpierw oznacz nuty na gryfie.</b> Z kreskami na taśmie od razu trafisz w dobre miejsca.</p><a class="btn primary" href="#/mapa">${icon('tape')}<span>Oznacz nuty</span></a></div>`
        : nextTarget() ? html`<div class="notice"><p>Na taśmie jest ${marksDone()} z ${marksTotal()} kresek. Niektóre melodie potrzebują nut, których jeszcze nie ma.</p><a class="btn" href="#/mapa">${icon('tape')}<span>Dokończ oznaczanie</span></a></div>` : ''}
      <a class="card continue" href="#/echo"><span class="continue-ic">${icon('ear')}</span><span><b>Powtórz za mną</b><br><span class="small soft">Aplikacja gra kilka nut, a Ty je powtarzasz. Dobra rozgrzewka przed melodiami.</span></span><span class="btn">Graj</span></a>
      ${Object.entries(LEVELS).map(([lvl, info]) => html`
        <section class="level">
          <div class="level-head"><h2>${info.name}</h2><p class="small soft">${info.desc}</p></div>
          <div class="song-grid">${songs.filter(s => !s.custom && String(s.level) === lvl).map(card)}</div>
        </section>`)}
      <section class="level">
        <div class="level-head"><h2>Moje melodie</h2><p class="small soft">Wpisz literami piosenkę, którą znasz, np. z YouTube albo z zeszytu do muzyki.</p></div>
        <div class="song-grid">
          ${mine.map(card)}
          <a class="song-card add" href="#/edytor/nowa">${icon('plus')}<span>Nowa melodia</span></a>
        </div>
      </section>
    `);
  },
  leave() {}
};
