import test from 'node:test';
import assert from 'node:assert/strict';
import { SONGS, PLAN_SONGS } from '../js/songs.js';
import { parseMelody, formatMelody, plural } from '../js/music.js';

test('every song parses without errors and has a known level', () => {
  const ids = new Set();
  for (const s of SONGS) {
    const { notes, errors } = parseMelody(s.bars);
    assert.deepEqual(errors, [], s.id);
    assert.ok(notes.length > 5, s.id);
    assert.ok([1, 2, 3].includes(s.level), s.id);
    assert.ok(!ids.has(s.id), 'duplicate id ' + s.id);
    ids.add(s.id);
  }
});

test('lyrics have exactly one syllable per note', () => {
  for (const s of SONGS.filter(x => x.lyrics)) {
    const sounding = parseMelody(s.bars).notes.filter(n => n.midi !== null).length;
    assert.equal(s.lyrics.split(/\s+/).length, sounding, s.id);
  }
});

test('songs stay inside the marked range G↓..G↑', () => {
  for (const s of SONGS) for (const n of parseMelody(s.bars).notes) if (n.midi !== null) assert.ok(n.midi >= 55 && n.midi <= 79, `${s.id} ${n.label}`);
});

test('every bar has the same length (the first may be a pickup, the last may be shorter)', () => {
  for (const s of SONGS) {
    const bars = [];
    parseMelody(s.bars).notes.forEach(n => { bars[n.bar] = (bars[n.bar] || 0) + n.beats; });
    const full = bars[1];
    bars.forEach((b, i) => assert.ok(b === full || ((i === 0 || i === bars.length - 1) && b < full), `${s.id} bar ${i + 1}: ${b}`));
    assert.ok(s.bpm >= 60 && s.bpm <= 160, s.id);
  }
});

test('plan days point at real songs', () => {
  for (const id of Object.values(PLAN_SONGS)) assert.ok(SONGS.some(s => s.id === id), id);
});

test('notation: octaves, lengths, accidentals, rests, aliases and errors', () => {
  const { notes, errors } = parseMelody("c d: C+ G- E:2 D:.5 Fis B Es P:2 c' g, X9 E:0");
  assert.deepEqual(errors, ['d:', 'X9', 'E:0']);
  assert.deepEqual(notes.map(n => n.midi), [60, 72, 55, 64, 62, 66, 70, 63, null, 72, 55]);
  assert.deepEqual(notes.map(n => n.beats), [1, 1, 1, 2, 0.5, 1, 1, 1, 2, 1, 1]);
});

test('formatMelody round-trips', () => {
  const src = 'C D:.5 E+ | G-:2 P Fis';
  assert.equal(formatMelody(parseMelody(src).notes), src);
});

test('Polish plurals', () => {
  assert.equal(plural(1, 'nuta', 'nuty', 'nut'), 'nuta');
  assert.equal(plural(3, 'nuta', 'nuty', 'nut'), 'nuty');
  assert.equal(plural(12, 'nuta', 'nuty', 'nut'), 'nut');
  assert.equal(plural(22, 'nuta', 'nuty', 'nut'), 'nuty');
  assert.equal(plural(25, 'nuta', 'nuty', 'nut'), 'nut');
});
