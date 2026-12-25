// Built-in melodies, easiest first. All are traditional or public domain.
// Notation: see music.js. Lyrics (optional) give one syllable per note, rests skipped.
// level: 1 = na początek, 2 = dalej, 3 = wyzwanie. bpm: the "Średnio" tempo.

export const LEVELS = {
  1: { name: 'Na początek', desc: 'Mało nut, prawie same sąsiednie.' },
  2: { name: 'Dalej', desc: 'Więcej nut, skoki i nuty poniżej pierwszego C.' },
  3: { name: 'Wyzwanie', desc: 'Szeroki zakres, szybkie nuty i duże skoki.' }
};

export const SONGS = [
  {
    id: 'gama', level: 1, bpm: 84, title: 'Gama C-dur',
    meta: 'Ćwiczenie · wszystkie białe nuty w górę i w dół',
    tip: 'Graj powoli i słuchaj, czy każda nuta jest czysta. To najlepsza rozgrzewka.',
    bars: 'C D E F | G A H C+ | C+ H A G | F E D C',
    lyrics: 'do re mi fa sol la si do do si la sol fa mi re do'
  },
  {
    id: 'buns', level: 1, bpm: 100, title: 'Hot Cross Buns',
    meta: 'Angielska przyśpiewka · tylko 3 nuty: E D C',
    tip: 'Najprostsza melodia na świecie. Szybkie nuty w środku graj krótkimi naciśnięciami.',
    bars: 'E D C:2 | E D C:2 | C:.5 C:.5 C:.5 C:.5 D:.5 D:.5 D:.5 D:.5 | E D C:2',
    lyrics: 'Hot cross buns, hot cross buns, one a pen- ny, two a pen- ny, hot cross buns'
  },
  {
    id: 'mary', level: 1, bpm: 112, title: 'Mary Had a Little Lamb',
    meta: 'Melodia tradycyjna · nuty C D E G',
    tip: 'Prawie cała na trzech sąsiednich nutach. Uważaj na skok do G w czwartym takcie.',
    bars: 'E D C D | E E E:2 | D D D:2 | E G G:2 | E D C D | E E E E | D D E D | C:4',
    lyrics: 'Ma- ry had a lit- tle lamb, lit- tle lamb, lit- tle lamb, Ma- ry had a lit- tle lamb, its fleece was white as snow'
  },
  {
    id: 'kotek', level: 1, bpm: 108, title: 'Wlazł kotek na płotek',
    meta: 'Melodia ludowa · nuty C D E F G · skoki przez jedną nutę',
    tip: 'Ćwicz osobno skoki C–E–G. Powtarzane nuty graj osobnymi naciśnięciami.',
    bars: 'G E E | F D D | C E G | G E E | F D D | C E C',
    lyrics: 'Wlazł ko- tek na pło- tek i mru- ga, ład- na to pio- sen- ka nie- dłu- ga.'
  },
  {
    id: 'oda', level: 1, bpm: 112, title: 'Oda do radości',
    meta: 'Ludwig van Beethoven · nuty od niskiego G do G · prawie same sąsiednie dźwięki',
    tip: 'Pierwsze dwie linijki to tylko C D E F G. Środkowa część schodzi raz do niskiego G.',
    bars: 'E E F G | G F E D | C C D E | E:1.5 D:.5 D:2 | E E F G | G F E D | C C D E | D:1.5 C:.5 C:2 | D D E C | D E:.5 F:.5 E C | D E:.5 F:.5 E D | C D G-:2 | E E F G | G F E D | C C D E | D:1.5 C:.5 C:2'
  },
  {
    id: 'twinkle', level: 1, bpm: 104, title: 'Twinkle, Twinkle, Little Star',
    meta: 'Melodia francuska (Mozart pisał do niej wariacje) · nuty od C do A',
    tip: 'Pierwszy skok, z C do G, jest duży. Potem melodia schodzi krok po kroku.',
    bars: 'C C G G | A A G:2 | F F E E | D D C:2 | G G F F | E E D:2 | G G F F | E E D:2 | C C G G | A A G:2 | F F E E | D D C:2',
    lyrics: 'Twin- kle, twin- kle, lit- tle star, how I won- der what you are! Up a- bove the world so high, like a dia- mond in the sky. Twin- kle, twin- kle, lit- tle star, how I won- der what you are!'
  },
  {
    id: 'panie', level: 2, bpm: 112, title: 'Panie Janie',
    meta: 'Melodia tradycyjna · nuty od niskiego G do A · szybkie krótkie nuty',
    tip: 'Na końcu jest niskie G pod pierwszym C. Oznacz je na taśmie przed graniem.',
    bars: 'C D E C | C D E C | E F G:2 | E F G:2 | G:.5 A:.5 G:.5 F:.5 E C | G:.5 A:.5 G:.5 F:.5 E C | C G- C:2 | C G- C:2',
    lyrics: 'Pa- nie Ja- nie, Pa- nie Ja- nie, ra- no wstań, ra- no wstań, wszyst- kie dzwo- ny bi- ją, wszyst- kie dzwo- ny bi- ją, bim bam bom, bim bam bom.'
  },
  {
    id: 'jingle', level: 2, bpm: 144, title: 'Jingle Bells, refren',
    meta: 'James Lord Pierpont · nuty C D E F G · dużo powtarzanych nut',
    tip: 'Każde E w „jingle bells” to osobne naciśnięcie. Nie przesuwaj palca, tylko unoś i dociskaj.',
    bars: 'E E E:2 | E E E:2 | E G C:1.5 D:.5 | E:4 | F F F:1.5 F:.5 | F E E E:.5 E:.5 | E D D E | D:2 G:2 | E E E:2 | E E E:2 | E G C:1.5 D:.5 | E:4 | F F F:1.5 F:.5 | F E E E:.5 E:.5 | G G F D | C:4',
    lyrics: 'Jin- gle bells, jin- gle bells, jin- gle all the way! Oh, what fun it is to ride in a one- horse o- pen sleigh, hey! Jin- gle bells, jin- gle bells, jin- gle all the way! Oh, what fun it is to ride in a one- horse o- pen sleigh!'
  },
  {
    id: 'london', level: 2, bpm: 120, title: 'London Bridge',
    meta: 'Melodia tradycyjna · nuty od C do A',
    tip: 'Melodia chodzi falą w górę i w dół. Na końcu jest skok z D do G.',
    bars: 'G:1.5 A:.5 G F | E F G:2 | D E F:2 | E F G:2 | G:1.5 A:.5 G F | E F G:2 | D:2 G:2 | E C:3',
    lyrics: 'Lon- don Bridge is fall- ing down, fall- ing down, fall- ing down, Lon- don Bridge is fall- ing down, my fair la- dy.'
  },
  {
    id: 'donald', level: 2, bpm: 126, title: 'Stary Donald farmę miał',
    meta: 'Melodia tradycyjna · nuty od D do H',
    tip: 'Zaczyna się od G. W środkowej części („mu mu tu”) skaczesz między G a niższym D, więc przećwicz ten skok osobno.',
    bars: 'G G G D | E E D:2 | H H A A | G:2 P:2 | G G G D | E E D:2 | H H A A | G:2 P:2 | G G G D | G G G D | G D G D | G G E D | G G G D | E E D:2 | H H A A | G:2',
    lyrics: 'Sta- ry Do- nald far- mę miał, i- ja i- ja o! A na far- mie krów- kę miał, i- ja i- ja o! Mu mu tu i mu mu tam i tu mu, tam mu, wszę- dzie mu mu! Sta- ry Do- nald far- mę miał, i- ja i- ja o!'
  },
  {
    id: 'birthday', level: 3, bpm: 100, title: 'Happy Birthday',
    meta: 'Mildred i Patty Hill · od niskiego G do G · duży skok o oktawę',
    tip: 'Trzecia linijka skacze z niskiego G do zwykłego G. To najtrudniejsze miejsce, przećwicz je osobno.',
    bars: 'G-:.75 G-:.25 | A- G- C | H-:2 G-:.75 G-:.25 | A- G- D | C:2 G-:.75 G-:.25 | G E C | H- A- F:.75 F:.25 | E C D | C:3'
  },
  {
    id: 'wewish', level: 3, bpm: 132, title: 'We Wish You a Merry Christmas',
    meta: 'Kolęda angielska · od niskiego G do F · szybkie nuty',
    tip: 'Każda linijka zaczyna się wyżej niż poprzednia. Szybkie nuty graj krótko i lekko.',
    bars: 'G- | C C:.5 D:.5 C:.5 H-:.5 | A- A- A- | D D:.5 E:.5 D:.5 C:.5 | H- G- G- | E E:.5 F:.5 E:.5 D:.5 | C A- G-:.5 G-:.5 | A- D H- | C:2',
    lyrics: 'We wish you a mer- ry Christ- mas, we wish you a mer- ry Christ- mas, we wish you a mer- ry Christ- mas and a hap- py new year!'
  },
  {
    id: 'korobeiniki', level: 3, bpm: 120, title: 'Korobeiniki',
    meta: 'Rosyjska pieśń ludowa, znana z gry Tetris · od niskiego A do A',
    tip: 'Melodia w tonacji molowej (a-moll): zaczyna się od E i schodzi do niskiego A. Zacznij w wolnym tempie.',
    bars: 'E H-:.5 C:.5 D C:.5 H-:.5 | A- A-:.5 C:.5 E D:.5 C:.5 | H-:1.5 C:.5 D E | C A- A-:2 | D:1.5 F:.5 A G:.5 F:.5 | E:1.5 C:.5 E D:.5 C:.5 | H- H-:.5 C:.5 D E | C A- A-:2'
  },
  {
    id: 'cicha', level: 3, bpm: 84, title: 'Cicha noc',
    meta: 'Franz Xaver Gruber · rytm do polskich słów · od C do wysokiego F · duże skoki',
    tip: 'Najwyższe nuty leżą blisko główki, gdzie kreski leżą blisko siebie. Graj wolno i celuj dokładnie.',
    bars: 'G:1.5 A:.5 G | E:3 | G:1.5 A:.5 G | E:3 | D+:2 D+ | H:2 H | C+:2 C+ | G:3 | A:2 A | C+:1.5 H:.5 A | G:1.5 A:.5 G | E:2 E | A:2 A | C+:1.5 H:.5 A | G:1.5 A:.5 G | E:2 E | D+:2 D+ | F+:1.5 D+:.5 H | C+:3 | E+:3 | C+ G E | G:1.5 F:.5 D | C:3'
  }
];

// Which plan days are ticked automatically by finishing a song (see app.js)
export const PLAN_SONGS = { d1: 'gama', d2: 'oda', d3: 'kotek', d4: 'gama', d5: 'jingle', d7: 'panie', d8: 'cicha' };
