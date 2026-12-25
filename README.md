# Otamatone po polsku

Aplikacja do nauki gry na Otamatone (Deluxe i zwykłym), po polsku, działająca jako strona GitHub Pages i instalowana na telefonie jak aplikacja (PWA, działa bez internetu).

**https://paduszynski.github.io/naukaotamatone/**

## Co potrafi

- **Stroik** na żywo z mikrofonu: nuta (polskie nazwy, H i B), odchyłka w centach, wskazówka „w stronę główki / ogonka” i pozycja na taśmie. Dźwięki wzorcowe z opcją trzymania dźwięku. Bez mikrofonu: sprawdzanie nuty z nagrania. Dźwięki aplikacji brzmią jak Otamatone (`js/voice.js`, z pomiarów z windytan.com).
- **Oznacz nuty na gryfie**: kreator krok po kroku. Mierzy najniższy dźwięk instrumentu, dobiera pierwsze C, a potem dla każdej nuty (F↓ … G↑) słucha i mówi „zaznacz tutaj”, gdy nuta jest czysta. Postęp zapisuje się po każdej nucie.
- **Melodie** (14, od „Hot Cross Buns” po „Cichą noc”): odtwarzanie w trzech tempach (dobranych do każdej piosenki) i tryb **„Graj ze mną”**, w którym mikrofon słucha i przechodzi dalej, gdy trafisz w nutę. Powtarzaną nutę trzeba zagrać osobnym naciśnięciem. Gwiazdki, trudne miejsca na pomarańczowo, kontynuacja od miejsca przerwania.
- **Powtórz za mną**: aplikacja gra 1–3 nuty, a gracz powtarza je na instrumencie (zabawa na słuch, rekordy serii).
- **Moje melodie**: edytor melodii literami albo klawiszami, z podglądem i odsłuchem; szkic zapisuje się sam.
- **Poradnik**: pierwsze 10 minut, techniki, plan na dwa tygodnie (dni z melodią odhaczają się same), rozwiązywanie problemów.
- Ekran **Start** pamięta, co robiłeś ostatnio, i pokazuje następny krok. Kopia postępu do przeniesienia na inny telefon.

Wszystko jest zapisane w `localStorage` (klucz `otamatone.v1`). Dźwięk z mikrofonu jest analizowany tylko w przeglądarce.

## Zapis melodii

`C D E F G A H` (od pierwszego C na taśmie), `C+`/`C'` oktawa wyżej, `G-`/`g,` oktawa niżej, `E:2` długość w miarach, `Cis Dis Fis Gis B` (oraz `Des Es Ges As`), `P` pauza, `|` kreska taktowa.

## Rozwój

Bez budowania: czyste ES moduły. Lokalnie dowolny serwer statyczny, np. `python3 -m http.server` i `http://localhost:8000/`. Mikrofon działa tylko przez https albo na localhost.

- Testy: `npm test` (Node 20+, bez zależności): wykrywanie wysokości, śledzenie nut, zapis melodii, dane piosenek.
- Przy każdej zmianie podbij wersję w `js/env.js`, `index.html` (`meta version`) i `sw.js` (`CACHE`), a nowe pliki dopisz do `ASSETS` w `sw.js`.
- Czcionki Bricolage Grotesque i Figtree (SIL Open Font License) są w `fonts/`.
