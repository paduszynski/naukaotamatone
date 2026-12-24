// Poradnik: first steps, marking, techniques, the two-week plan, troubleshooting and sources.
// Checklists save every tick at once.
import { state, save } from '../store.js';
import { html, mount, $, $$, icon } from '../ui.js';
import { marksDone, marksTotal } from './mapa.js';
import { micHelpHTML } from './micpanel.js';

export const CHECKS = {
  start: ['s1', 's2', 's3', 's4', 's5', 's6', 's7'],
  granie: ['g1', 'g2', 'g3', 'g4'],
  plan: ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8']
};
export const countDone = ids => ids.filter(id => state.done[id]).length;

const item = (id, title, body) => html`<li><input type="checkbox" id="${id}" ${state.done[id] ? 'checked' : ''}><label for="${id}"><b>${title}</b> ${body}</label></li>`;

const PLAN = [
  ['d1', 'Dni 1–2.', 'Gama C-dur w górę i w dół: C, D, E, F, G, A, H, C. Powoli, ze stroikiem albo dźwiękiem wzorcowym.', 'gama'],
  ['d2', 'Dni 3–4.', '„Oda do radości” w wolnym tempie, razem z aplikacją.', 'oda'],
  ['d3', 'Dni 5–6.', '„Wlazł kotek na płotek”. Ćwicz osobno skoki C, E, G.', 'kotek'],
  ['d4', 'Dzień 7.', 'Gama bez patrzenia na stroik: w „Graj ze mną” włącz „Bez podpowiedzi”.', 'gama'],
  ['d5', 'Dni 8–9.', '„Jingle Bells”. Powtarzane nuty graj osobnymi naciśnięciami.', 'jingle'],
  ['d6', 'Dni 10–11.', 'Dodaj wah do znanych melodii. Otwieraj buzię na długich nutach.', null],
  ['d7', 'Dni 12–13.', '„Panie Janie” i vibrato na długich nutach.', 'panie'],
  ['d8', 'Dzień 14.', '„Cicha noc” w wolnym tempie. Potem dopisz własną piosenkę w „Moich melodiach”.', 'cicha']
];
export const planAction = id => (PLAN.find(p => p[0] === id) || [])[3];
export const planText = id => { const p = PLAN.find(x => x[0] === id); return p ? `${p[1]} ${p[2]}` : ''; };

export default {
  title: 'Poradnik',
  render(el, [section]) {
    mount(el, html`
      <header class="view-head">
        <h1>Poradnik</h1>
        <p class="lede">Od pudełka do pierwszej melodii. Odhaczaj kroki po kolei: wszystko zapisuje się w tym telefonie.</p>
      </header>
      <nav class="subnav" aria-label="Części poradnika">
        <a href="#/poradnik/start">1 Start</a><a href="#/poradnik/nuty">2 Nuty</a><a href="#/poradnik/granie">3 Granie</a><a href="#/poradnik/melodie">4 Melodie</a><a href="#/poradnik/plan">5 Plan</a><a href="#/poradnik/pomoc">Pomoc</a>
      </nav>

      <section class="card guide" id="g-start">
        <div class="sec-head"><span class="stage">Etap 1</span><h2>Pierwsze 10 minut</h2><span class="count" data-for="start"></span></div>
        <ol class="checks numbered">
          ${item('s1', 'Wyjmij wszystko z pudełka.', 'W zestawie są: Otamatone, pasek, 3 baterie AA i instrukcja. Jeśli w buzi jest pianka, wyjmij ją, bo tłumi dźwięk.')}
          ${item('s2', 'Włóż baterie.', 'Małym śrubokrętem odkręć klapkę z tyłu główki. Ułóż 3 baterie AA zgodnie z oznaczeniami, załóż klapkę i dokręć śrubkę.')}
          ${item('s3', 'Włącz.', 'Przekręć pokrętło w prawo, aż kliknie i zaświeci się dioda. To samo pokrętło reguluje głośność. Na początek ustaw je mniej więcej w połowie.')}
          ${item('s4', 'Ustaw przełącznik na Mid.', 'Low, Mid i Hi to trzy zakresy wysokości. Ucz się zawsze na tym samym.')}
          ${item('s5', 'Zaczep pasek.', 'Służą do tego dwa kółka, na górze i na dole instrumentu. Pasek odciąża ręce przy dłuższym graniu.')}
          ${item('s6', 'Zagraj pierwszy dźwięk.', 'Jedną ręką dociśnij czarną listwę na gryfie, drugą ściśnij policzki główki, żeby otworzyć buzię. Samo muśnięcie nie wystarczy. Dociskaj jak klawisz pianina.')}
          ${item('s7', 'Po graniu wyłącz.', 'Przekręć pokrętło w lewo, aż kliknie i dioda zgaśnie. Tak oszczędzasz baterie.')}
        </ol>
        <div class="aside">
          <p>Baterie z zestawu są tylko testowe, więc warto mieć w zapasie 3 alkaliczne AA. W części zestawów jest też kabel jack 3,5 mm.</p>
          <h3>Gniazda z tyłu główki</h3>
          <p>Jack 3,5 mm przyjmuje słuchawki albo głośnik. Według opinii kupujących głośnik Deluxe gra dalej także po podłączeniu słuchawek.</p>
          <p>Gniazdo zasilacza 5 V pozwala grać bez baterii. Zasilacza nie ma w zestawie. Odłącz go przed wymianą baterii.</p>
        </div>
      </section>

      <section class="card guide" id="g-nuty">
        <div class="sec-head"><span class="stage">Etap 2</span><h2>Oznacz nuty na gryfie</h2><span class="count">${marksDone()} z ${marksTotal()}</span></div>
        <p>Gryf nie ma progów ani klawiszy, więc bez oznaczeń trafiasz w dźwięki na ślepo. Oznaczenia robi się raz. Zarezerwuj około 20 minut i cichy pokój. Przygotuj wąską taśmę malarską i cienki marker albo małe naklejki z literami.</p>
        <p>Aplikacja poprowadzi Cię nuta po nucie: słucha przez mikrofon i mówi, kiedy palec jest dokładnie na nucie.</p>
        <a class="btn primary big" href="#/mapa">${icon('tape')}<span>${marksDone() ? 'Dokończ oznaczanie' : 'Oznacz nuty krok po kroku'}</span></a>
        <details class="fold-inline">
          <summary>Bez mikrofonu: jak oznaczyć nuty na słuch</summary>
          <ol class="tight">
            <li>Naklej taśmę wzdłuż gryfu, obok czarnej listwy, tak żeby jej nie zakrywać.</li>
            <li>W Stroiku włącz dźwięk wzorcowy C z opcją „Trzymaj dźwięk”.</li>
            <li>Dociśnij listwę blisko ogonka i przesuwaj palec po trochu w stronę główki, aż oba dźwięki zleją się w jeden.</li>
            <li>Zaznacz kreskę i literę. Tak samo znajdź D, E, F, G, A, H i wyższe C. Odstępy między nutami maleją w stronę główki.</li>
            <li>Sprawdź wynik nagraniem: w Stroiku jest „Sprawdź nutę z nagrania”.</li>
          </ol>
        </details>
      </section>

      <section class="card guide" id="g-granie">
        <div class="sec-head"><span class="stage">Etap 3</span><h2>Cztery sposoby grania</h2><span class="count" data-for="granie"></span></div>
        <p>Na gryfie graj tą ręką, którą Ci wygodniej. Druga trzyma główkę i otwiera buzię. Odhacz technikę, gdy wychodzi bez zastanowienia.</p>
        <ul class="checks">
          ${item('g1', 'Nacisk.', 'Jeden palec, pewny docisk, każda nuta osobno. Krótkie naciśnięcie daje krótki dźwięk, przytrzymanie długi. Powtarzaną nutę graj osobnymi naciśnięciami.')}
          ${item('g2', 'Ślizg.', 'Dociśnij listwę i przesuń palec bez odrywania. Dociskaj trochę mocniej niż zwykle, żeby dźwięk się nie rwał.')}
          ${item('g3', 'Wah.', 'W trakcie dźwięku ściskaj i puszczaj policzki. Otwieranie i zamykanie buzi daje efekt „łał-łał”.')}
          ${item('g4', 'Vibrato.', 'Przytrzymaj nutę i lekko potrząsaj gryfem. Dźwięk zaczyna drżeć jak głos śpiewaka.')}
        </ul>
      </section>

      <section class="card guide" id="g-melodie">
        <div class="sec-head"><span class="stage">Etap 4</span><h2>Melodie</h2></div>
        <p>Czternaście melodii od najłatwiejszej. Każdej możesz najpierw posłuchać, a potem zagrać z aplikacją: mikrofon słucha i przechodzi dalej, gdy trafisz w nutę. Za każdą melodię dostajesz do trzech gwiazdek.</p>
        <a class="btn primary big" href="#/melodie">${icon('music')}<span>Wybierz melodię</span></a>
      </section>

      <section class="card guide" id="g-plan">
        <div class="sec-head"><span class="stage">Etap 5</span><h2>Plan na dwa tygodnie</h2><span class="count" data-for="plan"></span></div>
        <p>Dziesięć minut dziennie wystarczy. Krótkie codzienne ćwiczenie utrwala położenie nut lepiej niż jedna długa sesja w tygodniu. Dni z melodią odhaczają się same, gdy zagrasz ją od początku do końca.</p>
        <ul class="checks plan">
          ${PLAN.map(([id, t, b, song]) => html`<li><input type="checkbox" id="${id}" ${state.done[id] ? 'checked' : ''}><label for="${id}"><b>${t}</b> ${b}</label>${song ? html`<a class="btn small-btn" href="#/melodia/${song}">Ćwicz</a>` : html`<a class="btn small-btn" href="#/poradnik/granie">Jak?</a>`}</li>`)}
        </ul>
      </section>

      <section class="card guide" id="g-pomoc">
        <div class="sec-head"><h2>Gdy coś nie działa</h2></div>
        <dl class="help">
          <div><dt>Cisza po włączeniu</dt><dd>Sprawdź, czy dioda świeci i czy baterie leżą zgodnie z oznaczeniami. Potem dociśnij listwę mocniej, bo lekki dotyk nie daje dźwięku.</dd></div>
          <div><dt>Gra bardzo cicho</dt><dd>Wyjmij piankę z buzi, jeśli tam jest, podkręć pokrętło i otwórz buzię. Jeśli na pełnej głośności nadal jest cicho, zgłoś reklamację.</dd></div>
          <div><dt>Dźwięk słabnie albo się rwie</dt><dd>Wymień baterie. Przy ślizgu dociskaj listwę mocniej.</dd></div>
          <div><dt>Słuchawki podłączone, a głośnik gra</dt><dd>Według opinii kupujących Deluxe tak działa. Do cichego ćwiczenia zostaje niska głośność i zamknięta buzia.</dd></div>
          <div><dt>Nuty nie zgadzają się z oznaczeniami</dt><dd>Sprawdź, czy przełącznik Low, Mid, Hi stoi tak samo jak przy oznaczaniu. Jeśli tak, przejdź gamę ze stroikiem i popraw kreski.</dd></div>
          <div><dt>Stroik nic nie pokazuje</dt><dd>Sprawdź, czy przeglądarka ma zgodę na mikrofon. ${micHelpHTML()} Graj bliżej telefonu, z otwartą buzią instrumentu.</dd></div>
          <div><dt>Stroik pokazuje złą nutę albo skacze</dt><dd>Graj w cichym pokoju, jedną nutę naraz, z otwartą buzią. Telewizor, rozmowy i szum wentylatora przeszkadzają. Jeśli „Graj ze mną” nie łapie powtarzanej nuty, unieś palec wyraźnie i dociśnij jeszcze raz.</dd></div>
          <div><dt>„Graj ze mną” jest za trudne</dt><dd>W Ustawieniach wybierz dokładność „Na luzie”. Wtedy wystarczy trafić bliżej tej nuty niż sąsiedniej. Zawsze możesz też pominąć nutę przyciskiem „Pomiń nutę”.</dd></div>
          <div><dt>Aplikacja nie wydaje dźwięku</dt><dd>Naciśnij przycisk głośności i podnieś suwak multimediów, bo to on steruje dźwiękiem aplikacji. Na iPhonie wyłącz też tryb cichy. Potem dotknij nuty jeszcze raz.</dd></div>
          <div><dt>Zniknął postęp</dt><dd>Postęp jest zapisany w tej przeglądarce na tym telefonie. Wyczyszczenie danych przeglądarki go usuwa. W Ustawieniach możesz zrobić kopię postępu i przenieść ją na inny telefon.</dd></div>
        </dl>
      </section>

      <section class="card guide" id="g-zrodla">
        <div class="sec-head"><h2>Źródła i dalsza nauka</h2></div>
        <ul class="links">
          <li><a href="https://otamatone.com/?p=3026" target="_blank" rel="noopener">Poradnik producenta dla początkujących</a> (po angielsku)</li>
          <li><a href="https://otamatone.com/?p=2250" target="_blank" rel="noopener">Poradnik producenta o szukaniu i oznaczaniu nut</a> (po angielsku)</li>
          <li><a href="https://images.static-thomann.de/pics/atg/atgdata/document/manual/428816_otamatone_deluxe_gb_final.pdf" target="_blank" rel="noopener">Instrukcja Otamatone Deluxe</a> (PDF po angielsku)</li>
          <li><a href="https://otamatone.com/wp-content/uploads/2023/10/otamatone-printable-pdf-instruction-page.pdf" target="_blank" rel="noopener">Instrukcja z ćwiczeniami do wydruku</a> (PDF po angielsku)</li>
        </ul>
        <p>Kolejne piosenki znajdziesz na YouTube: wpisz „otamatone tutorial” i tytuł utworu. Producent poleca lekcje Nelsona Silvy (@moshibass), muzyka i nauczyciela. Melodię zapisaną literami możesz dodać w „Moich melodiach”.</p>
        <p class="small soft">Informacje o modelu Deluxe pochodzą z instrukcji producenta i opinii kupujących, stan na grudzień 2026. Dźwięk Otamatone w aplikacji jest syntetyczny, odtworzony z pomiarów prawdziwego instrumentu (Oona Räisänen, windytan.com).</p>
      </section>
    `);

    const refresh = () => {
      $$('.count[data-for]', el).forEach(c => { const ids = CHECKS[c.dataset.for]; c.textContent = `${countDone(ids)} z ${ids.length}`; });
    };
    $$('.checks input', el).forEach(b => b.addEventListener('change', () => {
      if (b.checked) state.done[b.id] = true; else delete state.done[b.id];
      save();
      refresh();
    }));
    refresh();
    $$('.subnav a', el).forEach(a => a.setAttribute('aria-current', section && a.getAttribute('href').endsWith('/' + section) ? 'true' : 'false'));
    if (section) {
      const target = $('#g-' + section, el);
      if (target) requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
    }
  },
  leave() {}
};
