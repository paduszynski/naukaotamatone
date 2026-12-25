// Sound output: one shared AudioContext, the Otamatone voice (see voice.js), held drones and melody playback.
import { midiToHz } from './pitch.js';
import { state } from './store.js';
import { dutyFor, harmonics, loudness, headImpulse } from './voice.js';

let ctx = null;
let master = null;
let head = null;
const PEAK = 0.1; // loudness (RMS) of a held note
const quietListeners = new Set();
let busyUntil = 0; // performance.now() until which our own sound may still be ringing

export function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { return null; }
    newMaster();
  }
  master.gain.value = state.prefs.volume;
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  return ctx;
}

export const audioState = () => (ctx ? ctx.state : 'none');

// True while the app itself is making sound (or just stopped). Listeners ignore the mic then,
// so the tuner does not "hear" the reference tone coming out of the phone's speaker.
export const selfSounding = () => performance.now() < busyUntil || !!drone;
function markBusy(seconds) { busyUntil = Math.max(busyUntil, performance.now() + seconds * 1000 + 180); }

// Everything the "instrument" plays goes through the head (speaker + mouth), then the volume
let headBuffer = null;
function newMaster() {
  master = ctx.createGain();
  master.gain.value = state.prefs.volume;
  master.connect(ctx.destination);
  if (!headBuffer) {
    const ir = headImpulse(ctx.sampleRate);
    headBuffer = ctx.createBuffer(1, ir.length, ctx.sampleRate);
    headBuffer.getChannelData(0).set(ir);
  }
  head = ctx.createConvolver();
  head.normalize = false;
  head.buffer = headBuffer;
  head.connect(master);
}

const waves = new Map(); // one wave per semitone: the pulse gets narrower toward the head
function waveFor(midi) {
  const m = Math.round(midi), key = m + '/' + state.map.base;
  if (!waves.has(key)) {
    const amps = harmonics(dutyFor(m, state.map.base));
    waves.set(key, { wave: ctx.createPeriodicWave(amps, new Float32Array(amps.length), { disableNormalization: true }), level: 1 / loudness(m, amps) });
  }
  return { key, ...waves.get(key) };
}

const OPEN = 9000; // the mouth filter when wide open: nothing removed
function voice(midi, c) {
  const osc = c.createOscillator(), even = c.createGain(), filter = c.createBiquadFilter(), gain = c.createGain();
  const w = waveFor(midi);
  let key = w.key;
  osc.setPeriodicWave(w.wave);
  osc.frequency.value = midiToHz(midi);
  even.gain.value = w.level;           // every note equally loud
  filter.type = 'lowpass';
  filter.frequency.value = OPEN;
  filter.Q.value = 1;
  gain.gain.value = 0.0001;
  osc.connect(even); even.connect(filter); filter.connect(gain); gain.connect(head);
  return {
    gain, osc, filter,
    retune(m) { // follow a sliding finger
      const n = waveFor(m);
      if (n.key === key) return;
      key = n.key;
      osc.setPeriodicWave(n.wave);
      even.gain.setTargetAtTime(n.level, c.currentTime, 0.01);
    },
    start: t => osc.start(t),
    stop: t => { try { osc.stop(t); } catch (e) {} }
  };
}

// One note of the given length. Returns false when the browser cannot play sound.
// The pitch slides up into the note and the mouth opens ("ła"), like on the real thing.
// slide: where the pitch starts, as a fraction of the note (1 = no slide).
// sing: long notes also get vibrato (melodies only: a reference note must stay steady).
export function tone(midi, seconds, when = 0, sing = false, slide = 0.95) {
  const c = audio();
  if (!c) return false;
  const v = voice(midi, c);
  const hz = midiToHz(midi);
  const start = Math.max(c.currentTime + 0.01, when || 0);
  const end = start + seconds;
  v.osc.frequency.setValueAtTime(hz * slide, start);
  v.osc.frequency.exponentialRampToValueAtTime(hz, start + Math.min(0.08, seconds * 0.3));
  v.filter.frequency.setValueAtTime(900, start);
  v.filter.frequency.exponentialRampToValueAtTime(OPEN, start + Math.min(0.09, seconds * 0.4));
  v.gain.gain.setValueAtTime(0.0001, start);
  v.gain.gain.exponentialRampToValueAtTime(PEAK, start + 0.02);
  v.gain.gain.setValueAtTime(PEAK, Math.max(start + 0.03, end - 0.05));
  v.gain.gain.exponentialRampToValueAtTime(0.0001, end);
  if (sing && seconds > 0.6) {
    const lfo = c.createOscillator(), depth = c.createGain();
    lfo.frequency.value = 5.5;
    depth.gain.setValueAtTime(0, start + 0.25);
    depth.gain.linearRampToValueAtTime(22, start + 0.55); // cents
    lfo.connect(depth); depth.connect(v.osc.detune);
    lfo.start(start); lfo.stop(end + 0.05);
  }
  v.start(start);
  v.stop(end + 0.05);
  markBusy(end - c.currentTime);
  return true;
}

// A playable voice for the on-screen instrument. It glides between pitches like a finger on the
// strip; the mouth (0 closed … 1 open) opens the filter, from a nasal "mmm" to a bright "łaaa".
export function synth() {
  const c = audio();
  if (!c) return null;
  const v = voice(60, c);
  const now = () => c.currentTime;
  let mouth = 0, on = false, dead = false;
  v.gain.gain.setValueAtTime(0.0001, now());
  v.start(now());
  const level = () => PEAK * (0.8 + mouth * 0.2);
  const shape = () => {
    v.filter.frequency.setTargetAtTime(1100 * Math.pow(OPEN / 1100, mouth), now(), 0.035);
    v.filter.Q.setTargetAtTime(5 - mouth * 4, now(), 0.05);
  };
  shape();
  return {
    pitch(midi, glide = 0.012) {
      if (dead) return;
      v.osc.frequency.setTargetAtTime(midiToHz(midi), now(), glide);
      v.retune(midi);
    },
    start() { if (dead) return; on = true; v.gain.gain.cancelScheduledValues(now()); v.gain.gain.setTargetAtTime(level(), now(), 0.012); },
    end() { if (dead) return; on = false; v.gain.gain.cancelScheduledValues(now()); v.gain.gain.setTargetAtTime(0.0001, now(), 0.035); },
    mouth(m) { if (dead) return; mouth = m; shape(); if (on) v.gain.gain.setTargetAtTime(level(), now(), 0.04); },
    stop() { if (dead) return; dead = true; v.gain.gain.cancelScheduledValues(now()); v.gain.gain.setTargetAtTime(0.0001, now(), 0.02); v.stop(now() + 0.2); }
  };
}

// A held note for tuning by ear. Plays until stopDrone(), at most 2 minutes.
let drone = null;
export function startDrone(midi, onEnd) {
  stopDrone();
  const c = audio();
  if (!c) return false;
  const v = voice(midi, c);
  const t = c.currentTime + 0.01;
  v.gain.gain.setValueAtTime(0.0001, t);
  v.gain.gain.exponentialRampToValueAtTime(PEAK, t + 0.05);
  v.start(t);
  drone = { v, midi, onEnd, timer: setTimeout(stopDrone, 120000) };
  return true;
}
export function stopDrone() {
  if (!drone) return;
  const d = drone;
  drone = null;
  clearTimeout(d.timer);
  const t = ctx.currentTime;
  d.v.gain.gain.cancelScheduledValues(t);
  d.v.gain.gain.setValueAtTime(PEAK, t);
  d.v.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
  d.v.stop(t + 0.12);
  markBusy(0.12);
  if (d.onEnd) d.onEnd();
}
export const droneMidi = () => (drone ? drone.midi : null);

// Plays a list of { midi, beats } at bpm, calling onNote(index) as each starts and onEnd() at the end.
// Notes are scheduled on the audio clock in small batches, so timing stays steady.
let playback = null;
export function playMelody(notes, bpm, { onNote, onEnd, from = 0, transpose = 0 } = {}) {
  stopMelody();
  const c = audio();
  if (!c) return false;
  const beat = 60 / bpm;
  const run = playback = { timers: [], onEnd };
  let t = c.currentTime + 0.12;
  let prev = null;
  for (let i = from; i < notes.length; i++) {
    const n = notes[i];
    const len = n.beats * beat;
    // a repeated note is pressed in the same place, so it does not slide; other notes slide only a
    // little, because a full slide on every note makes a melody sound flat
    if (n.midi !== null) tone(n.midi + transpose, Math.max(0.08, len * 0.9), t, true, n.midi === prev ? 1 : 0.98);
    prev = n.midi;
    const delay = (t - c.currentTime) * 1000;
    run.timers.push(setTimeout(() => { if (playback === run && onNote) onNote(i); }, delay));
    t += len;
  }
  run.timers.push(setTimeout(() => { if (playback === run) { playback = null; if (onEnd) onEnd(true); } }, (t - c.currentTime) * 1000 + 50));
  return true;
}
export function stopMelody() {
  if (!playback) return;
  const run = playback;
  playback = null;
  run.timers.forEach(clearTimeout);
  // silence whatever is already scheduled
  if (master && ctx) {
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(0, t + 0.04);
    master.gain.setValueAtTime(0, t + 0.05);
    // a fresh master for new sounds; the old one (with its scheduled notes) is cut off
    const old = master;
    setTimeout(() => { try { old.disconnect(); } catch (e) {} }, 80);
    newMaster();
    if (drone) { /* drone was on the old master: restart it on the new one */ const m = drone.midi, cb = drone.onEnd; drone = null; startDrone(m, cb); }
  }
  busyUntil = performance.now() + 150;
  if (run.onEnd) run.onEnd(false);
}
export const isPlaying = () => !!playback;

// A short two-note "got it" sound
export function chime(up = true) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + 0.01;
  [0, 1].forEach(k => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle';
    o.frequency.value = up ? [880, 1318.5][k] : [440, 349.2][k];
    g.gain.setValueAtTime(0.0001, t + k * 0.09);
    g.gain.exponentialRampToValueAtTime(0.12, t + k * 0.09 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + k * 0.09 + 0.25);
    o.connect(g); g.connect(master);
    o.start(t + k * 0.09); o.stop(t + k * 0.09 + 0.3);
  });
  markBusy(0.4);
}

export function stopAll() { stopMelody(); stopDrone(); }

export function setVolume(v) {
  if (master) master.gain.value = v;
}

quietListeners.clear();
