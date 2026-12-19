// Sound output: one shared AudioContext, a buzzy reference voice, held drones and melody playback.
import { midiToHz } from './pitch.js';
import { state } from './store.js';

let ctx = null;
let master = null;
const quietListeners = new Set();
let busyUntil = 0; // performance.now() until which our own sound may still be ringing

export function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { return null; }
    master = ctx.createGain();
    master.connect(ctx.destination);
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

function voice(midi, c) {
  const osc = c.createOscillator();
  const osc2 = c.createOscillator();
  const mix = c.createGain();
  const filter = c.createBiquadFilter();
  const gain = c.createGain();
  osc.type = 'sawtooth';
  osc2.type = 'square';
  const hz = midiToHz(midi);
  osc.frequency.value = hz;
  osc2.frequency.value = hz;
  osc2.detune.value = 3;
  const g2 = c.createGain();
  g2.gain.value = 0.35;
  filter.type = 'lowpass';
  filter.frequency.value = Math.min(4000, 900 + hz * 2.2);
  filter.Q.value = 2;
  gain.gain.value = 0.0001;
  osc.connect(mix);
  osc2.connect(g2); g2.connect(mix);
  mix.connect(filter); filter.connect(gain); gain.connect(master);
  return {
    gain, osc, osc2, filter,
    start: t => { osc.start(t); osc2.start(t); },
    stop: t => { try { osc.stop(t); osc2.stop(t); } catch (e) {} }
  };
}

// One note of the given length. Returns false when the browser cannot play sound.
export function tone(midi, seconds, when = 0) {
  const c = audio();
  if (!c) return false;
  const v = voice(midi, c);
  const start = Math.max(c.currentTime + 0.01, when || 0);
  const peak = 0.22;
  const end = start + seconds;
  v.gain.gain.setValueAtTime(0.0001, start);
  v.gain.gain.exponentialRampToValueAtTime(peak, start + 0.025);
  v.gain.gain.setValueAtTime(peak, Math.max(start + 0.03, end - 0.07));
  v.gain.gain.exponentialRampToValueAtTime(0.0001, end);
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
  let hz = midiToHz(60), mouth = 0, on = false, dead = false;
  v.gain.gain.setValueAtTime(0.0001, now());
  v.start(now());
  const level = () => 0.16 + mouth * 0.08;
  const shape = () => {
    v.filter.frequency.setTargetAtTime(Math.min(6000, hz * (1.4 + mouth * 5.5) + 200), now(), 0.035);
    v.filter.Q.setTargetAtTime(1.5 + mouth * 5, now(), 0.05);
  };
  shape();
  return {
    pitch(midi, glide = 0.012) {
      if (dead) return;
      hz = midiToHz(midi);
      v.osc.frequency.setTargetAtTime(hz, now(), glide);
      v.osc2.frequency.setTargetAtTime(hz, now(), glide);
      shape();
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
  v.gain.gain.exponentialRampToValueAtTime(0.18, t + 0.05);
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
  d.v.gain.gain.setValueAtTime(0.18, t);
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
  for (let i = from; i < notes.length; i++) {
    const n = notes[i];
    const len = n.beats * beat;
    if (n.midi !== null) tone(n.midi + transpose, Math.max(0.08, len * 0.9), t);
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
    master = ctx.createGain();
    master.gain.value = state.prefs.volume;
    master.connect(ctx.destination);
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
