// Songs from songs.js plus the user's own melodies, parsed once and cached.
import { SONGS } from './songs.js';
import { parseMelody, notesUsed } from './music.js';
import { state, MAP_NOTES } from './store.js';
import { mapMidi } from './ui.js';

const cache = new Map();

export function getSong(id) {
  const builtin = SONGS.find(s => s.id === id);
  const custom = !builtin && state.custom.find(c => c.id === id);
  const src = builtin || custom;
  if (!src) return null;
  const key = id + '|' + src.bars + '|' + (src.title || '');
  if (cache.has(key)) return cache.get(key);
  const { notes, errors } = parseMelody(src.bars);
  let syl = null;
  if (src.lyrics) {
    const parts = src.lyrics.split(/\s+/).filter(Boolean);
    if (parts.length === notes.filter(n => n.midi !== null).length) syl = parts;
  }
  let k = 0;
  notes.forEach(n => { if (n.midi !== null && syl) n.syl = syl[k++]; });
  const song = { ...src, custom: !!custom, notes, errors, used: notesUsed(notes), playable: notes.filter(n => n.midi !== null).length };
  cache.set(key, song);
  return song;
}

export function allSongs() {
  return [...SONGS.map(s => getSong(s.id)), ...state.custom.map(c => getSong(c.id))].filter(Boolean);
}

// Map notes a song needs that are not marked on the tape yet (only notes the map covers)
export function missingMarks(song) {
  return MAP_NOTES.filter(n => !state.map.marks[n] && song.used.includes(mapMidi(n)));
}

export function songRecord(id) {
  if (!state.songs[id]) state.songs[id] = { stars: 0, best: 0, plays: 0, last: 0 };
  return state.songs[id];
}

export function totalStars() {
  return Object.values(state.songs).reduce((s, r) => s + (r.stars || 0), 0);
}
