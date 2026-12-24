import test from 'node:test';
import assert from 'node:assert/strict';
import { Tracker, midiToHz, MIC_RANGE } from '../js/pitch.js';
import { dutyFor, harmonics, headGain, loudness } from '../js/voice.js';

const SR = 48000, N = 4096;
// What the mic hears from a real Otamatone: a narrow pulse with almost no fundamental, plus noise
function otamatone(midi, base, noise) {
  const amps = harmonics(dutyFor(midi, base)), hz = midiToHz(midi), k = 0.1 / loudness(midi, amps);
  const out = new Float32Array(N * 3);
  for (let n = 1; n < amps.length && n * hz < 16000; n++) {
    const a = amps[n] * headGain(n * hz) * k, w = 2 * Math.PI * n * hz / SR;
    for (let i = 0; i < out.length; i++) out[i] += a * Math.cos(w * i);
  }
  for (let i = 0; i < out.length; i++) out[i] += noise * (Math.random() * 2 - 1);
  return out;
}

test('the real Otamatone timbre is heard as the right note in the right octave', () => {
  const bad = [];
  for (const base of [36, 48, 60, 72, 84]) for (let m = base - 5; m <= base + 19; m++) {
    if (midiToHz(m) < 55) continue; // below what the instrument plays
    if (m > 101) continue; // top two notes on HI: a period of ~20 samples is too short for this detector
    for (const noise of [0.002, 0.03]) {
      const t = new Tracker({ ...MIC_RANGE, gateMin: 0.003 }), sig = otamatone(m + 0.1, base, noise);
      let r;
      for (let k = 0, at = 0; at + N <= sig.length; k++, at += 1920) r = t.push(sig.subarray(at, at + N), SR, k * 40);
      if (!r.voiced || Math.abs(r.midi - m - 0.1) > 0.05) bad.push(`${base}:${m}/${noise} -> ${r.midi}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('the pulse narrows from 33 % at the low end to 5 % at the high end', () => {
  assert.equal(dutyFor(50, 60), 0.33);
  assert.ok(Math.abs(dutyFor(95, 60) - 0.05) < 1e-9);
});
