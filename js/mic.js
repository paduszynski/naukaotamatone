// Microphone listener shared by the tuner, the stem-marking wizard and "Graj ze mną".
// One stream at a time; views subscribe to readings. The mic is released whenever the page is
// hidden (phone locked, app switched) and, if it was on, started again when the page comes back.
import { Tracker, MIC_RANGE } from './pitch.js';
import { audio, selfSounding } from './audio.js';
import { addPractice } from './store.js';

const FRAME_MS = 40;

export const canListen = () => !!(window.isSecureContext && navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
  && window.top === window.self;

let run = null;           // { stream, source, analyser, timer, samples, tracker }
let status = 'off';       // off | starting | on | denied | error | paused | blocked
let wantOn = false;       // the user turned it on and has not turned it off
let wakeLock = null;
let seq = 0;              // bumped by every start and stop: a slow start that lost the race gives up
let practiceAcc = 0;
const subs = new Set();
const statusSubs = new Set();

function setStatus(s, detail) {
  status = s;
  statusSubs.forEach(fn => fn(s, detail));
}
export const micStatus = () => status;
export const micOn = () => status === 'on';

export function onReading(fn) { subs.add(fn); return () => subs.delete(fn); }
export function onStatus(fn) { statusSubs.add(fn); fn(status); return () => statusSubs.delete(fn); }

async function lockScreen() {
  if (!('wakeLock' in navigator) || wakeLock) return;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!run) { lock.release().catch(() => {}); return; } // the mic was turned off meanwhile
    wakeLock = lock;
    lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; });
  } catch (e) { wakeLock = null; }
}
function unlockScreen() { try { if (wakeLock) wakeLock.release(); } catch (e) {} wakeLock = null; }

export async function startMic() {
  wantOn = true;
  if (run) return status;
  if (status === 'starting') return status;
  if (!canListen()) { setStatus('blocked'); return status; }
  const c = audio();
  if (!c) { setStatus('error', 'noaudio'); return status; }
  setStatus('starting');
  const token = ++seq;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  } catch (e) {
    if (token !== seq) return status;
    wantOn = false;
    const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError' || e.name === 'PermissionDeniedError');
    setStatus(denied ? 'denied' : 'error', e && e.name);
    return status;
  }
  if (token !== seq || run) { stream.getTracks().forEach(t => t.stop()); return status; }
  if (!wantOn || document.hidden) { stream.getTracks().forEach(t => t.stop()); setStatus(document.hidden ? 'paused' : 'off'); return status; }
  if (c.state !== 'running') { try { await c.resume(); } catch (e) {} }
  if (token !== seq || run) { stream.getTracks().forEach(t => t.stop()); return status; }
  const source = c.createMediaStreamSource(stream);
  const analyser = c.createAnalyser();
  analyser.fftSize = 4096;
  analyser.smoothingTimeConstant = 0;
  source.connect(analyser); // never connected to the speakers: nothing is played back
  const r = run = { stream, source, analyser, samples: new Float32Array(analyser.fftSize), tracker: new Tracker({ ...MIC_RANGE, gateMin: 0.003 }), timer: 0, last: performance.now() };
  // if the track ends on its own (another app took the mic, Bluetooth switch), report it
  stream.getAudioTracks().forEach(t => t.addEventListener('ended', () => { if (run === r) { release(); wantOn = false; setStatus('error', 'ended'); } }));
  r.timer = setInterval(() => tick(r, c), FRAME_MS);
  lockScreen();
  setStatus(c.state === 'running' ? 'on' : 'paused');
  return status;
}

function tick(r, c) {
  if (run !== r) return;
  const now = performance.now();
  const dt = Math.min(0.2, (now - r.last) / 1000);
  r.last = now;
  if (c.state !== 'running') { if (status === 'on') setStatus('paused'); return; }
  if (status === 'paused') setStatus('on');
  r.analyser.getFloatTimeDomainData(r.samples);
  let reading;
  if (selfSounding()) {
    r.tracker.reset();
    reading = { voiced: false, muted: true, note: null, midi: null, cents: 0, stable: 0, rms: 0, onset: false };
  } else {
    reading = r.tracker.push(r.samples, c.sampleRate, now);
  }
  if (reading.voiced) {
    practiceAcc += dt;
    if (practiceAcc >= 5) { addPractice(practiceAcc); practiceAcc = 0; }
  }
  subs.forEach(fn => fn(reading, now));
}

function release() {
  if (!run) return;
  clearInterval(run.timer);
  run.stream.getTracks().forEach(t => t.stop());
  try { run.source.disconnect(); } catch (e) {}
  run = null;
  if (practiceAcc > 0.5) addPractice(practiceAcc);
  practiceAcc = 0;
  unlockScreen();
}

export function stopMic() {
  wantOn = false;
  seq++;
  release();
  if (status !== 'off') setStatus('off');
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (run) { release(); setStatus('paused'); }
    else if (status === 'starting') { seq++; setStatus('paused'); }
  } else if (wantOn && !run) {
    startMic();
  }
});
