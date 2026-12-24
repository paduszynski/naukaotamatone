// Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { yin, Tracker, hzToMidi, midiToHz, nearestOfClass, fits, stillRinging } from '../js/pitch.js';

const SR = 48000, N = 4096;

// Buzzy tone like an Otamatone: many harmonics, optional weak fundamental, noise and vibrato.
function tone(hz, { n = N, sr = SR, fund = 1, noise = 0.01, vib = 0, start = 0, amp = 0.3 } = {}) {
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = (start + i) / sr;
    const f = hz * Math.pow(2, vib * Math.sin(2 * Math.PI * 5.5 * t) / 1200);
    phase += 2 * Math.PI * f / sr;
    let s = fund * Math.sin(phase);
    for (let h = 2; h <= 12; h++) s += Math.sin(h * phase) / h * (h % 2 ? 1 : 0.6);
    out[i] = amp * s / 2 + noise * (Math.random() * 2 - 1);
  }
  return out;
}

test('yin finds buzzy tones across the Otamatone range within 3 cents', () => {
  for (let midi = 40; midi <= 88; midi += 1) {
    const hz = midiToHz(midi);
    const r = yin(tone(hz), SR, 70, 1600);
    assert.ok(r, `no pitch for midi ${midi}`);
    const err = (hzToMidi(r.hz) - midi) * 100;
    assert.ok(Math.abs(err) < 3, `midi ${midi}: ${err.toFixed(1)} cents`);
  }
});

test('yin is not fooled by a weak fundamental', () => {
  for (const midi of [48, 55, 60, 67, 72]) {
    const r = yin(tone(midiToHz(midi), { fund: 0.25 }), SR, 70, 1600);
    assert.ok(r);
    assert.ok(Math.abs(hzToMidi(r.hz) - midi) < 0.1, `midi ${midi} read as ${hzToMidi(r.hz).toFixed(2)}`);
  }
});

test('yin returns null for noise', () => {
  const noise = new Float32Array(N).map(() => (Math.random() * 2 - 1) * 0.2);
  assert.equal(yin(noise, SR, 70, 1600), null);
});

test('tracker settles on the note, holds it through vibrato and reports onsets', () => {
  const t = new Tracker();
  const silence = new Float32Array(N).map(() => (Math.random() * 2 - 1) * 0.001);
  let now = 0, onsets = 0, last;
  for (let k = 0; k < 10; k++) { last = t.push(silence, SR, now); now += 40; }
  assert.equal(last.voiced, false);
  for (let k = 0; k < 25; k++) {
    last = t.push(tone(midiToHz(64), { vib: 25, start: k * 1920 }), SR, now); now += 40;
    if (last.onset) onsets++;
  }
  assert.equal(last.note, 64);
  assert.ok(last.stable >= 800, `stable ${last.stable}`);
  assert.equal(onsets, 1);
  // silence then the same note again counts as a new onset
  for (let k = 0; k < 3; k++) { t.push(silence, SR, now); now += 40; }
  last = t.push(tone(midiToHz(64)), SR, now);
  assert.equal(last.onset, true);
});

test('tracker follows a note change quickly', () => {
  const t = new Tracker();
  let now = 0, last;
  for (let k = 0; k < 10; k++) { last = t.push(tone(midiToHz(60)), SR, now); now += 40; }
  assert.equal(last.note, 60);
  let frames = 0;
  do { last = t.push(tone(midiToHz(62)), SR, now); now += 40; frames++; } while (last.note !== 62 && frames < 20);
  assert.ok(frames <= 3, `took ${frames} frames`);
});

test('nearestOfClass picks the octave closest to what was played', () => {
  assert.equal(nearestOfClass(60, 71), 72);
  assert.equal(nearestOfClass(60, 65), 60);
  assert.equal(nearestOfClass(72, 50), 48);
  assert.equal(nearestOfClass(67, 61), 67);
});

// A continuous signal cut into 40 ms frames of 4096 samples (newest samples last), like the analyser gives.
function stream(segments) {
  const total = segments.reduce((n, s) => n + Math.round(s.ms * SR / 1000), 0);
  const sig = new Float32Array(total);
  let pos = 0, phase = 0;
  for (const seg of segments) {
    const n = Math.round(seg.ms * SR / 1000);
    for (let i = 0; i < n; i++) {
      let v = (Math.random() * 2 - 1) * 0.001;
      if (seg.midi) {
        phase += 2 * Math.PI * midiToHz(seg.midi) / SR;
        let s = Math.sin(phase);
        for (let h = 2; h <= 10; h++) s += Math.sin(h * phase) / h;
        const wah = seg.wah ? 1 - seg.wah * (0.5 + 0.5 * Math.sin(2 * Math.PI * 3 * (pos + i) / SR)) : 1;
        v += 0.15 * s * (seg.amp || 1) * wah;
      }
      sig[pos + i] = v;
    }
    pos += n;
  }
  const frames = [];
  for (let end = N; end <= total; end += 1920) frames.push(sig.subarray(end - N, end));
  return frames;
}

test('a quick lift and re-press (30 ms gap) is an onset; a steady note is not', () => {
  const t = new Tracker();
  let onsets = 0, now = 0;
  for (const f of stream([{ ms: 300 }, { midi: 64, ms: 600 }, { ms: 30 }, { midi: 64, ms: 600 }])) {
    const r = t.push(f, SR, now); now += 40;
    if (r.onset) onsets++;
  }
  assert.equal(onsets, 2);
  const t2 = new Tracker();
  onsets = 0;
  for (const f of stream([{ ms: 300 }, { midi: 64, ms: 1500 }, { midi: 64, ms: 500, amp: 0.5 }])) {
    const r = t2.push(f, SR, now); now += 40;
    if (r.onset) onsets++;
  }
  assert.equal(onsets, 1, 'a softer stretch (mouth half closed) is not a new note');
});

test('wah (mouth opening and closing on one held note) is not a re-press', () => {
  for (const depth of [0.5, 0.8, 0.95]) {
    const t = new Tracker();
    let onsets = 0, now = 0;
    for (const f of stream([{ ms: 300 }, { midi: 64, ms: 3000, wah: depth }])) {
      const r = t.push(f, SR, now); now += 40;
      if (r.onset) onsets++;
    }
    assert.equal(onsets, 1, `depth ${depth}: ${onsets} onsets`);
  }
});

test('repeated notes with 40, 80 and 130 ms gaps: one onset per press', () => {
  for (const gap of [40, 80, 130]) {
    const t = new Tracker();
    let onsets = 0, now = 0;
    const segs = [{ ms: 500 }];
    for (let k = 0; k < 6; k++) segs.push({ midi: 64, ms: 300 }, { ms: gap });
    for (const f of stream(segs)) { if (t.push(f, SR, now).onset) onsets++; now += 40; }
    assert.equal(onsets, 6, `gap ${gap} ms: ${onsets} onsets`);
  }
});

test('fits is generous between whole tones but never crosses into the neighbouring note', () => {
  assert.ok(fits(67, -90, 100) && fits(67, 90, 100), 'G has a whole tone on both sides');
  assert.ok(fits(64, -90, 100) && fits(64, 45, 100));
  assert.ok(!fits(64, 60, 100), 'E played 60 cents high is F');
  assert.ok(!fits(65, -85, 100), 'a slightly sharp E is not F');
  assert.ok(!fits(67, -60, 100, [66, 67]), 'F sharp in the melody narrows G');
  assert.ok(!fits(67, 40, 35), 'strict settings still apply');
});

test('stillRinging: the accepted note does not count again until the pitch moves', () => {
  assert.equal(stillRinging(null, 64), false);
  assert.equal(stillRinging(64.45, 64.6), true);
  assert.equal(stillRinging(64, 65), false);
});
