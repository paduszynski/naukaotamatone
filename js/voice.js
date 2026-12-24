// The Otamatone's voice as numbers, no DOM or audio context: tests run it in Node.
// Measurements: Oona Räisänen, "In pursuit of Otama's tone" (windytan.com, 2017). The circuit makes
// a pulse wave, 33 % wide at the low end of the stem and 5 % at the high end; the small speaker and
// the head then remove most of the fundamental and boost 3-4 kHz, which gives the nasal sound.
import { midiToHz } from './pitch.js';

// Pulse width for a note. Only the two ends were published; in between we assume a smooth curve.
export function dutyFor(midi, base = 60) {
  const u = Math.max(0, Math.min(1, (midi - (base - 7)) / 34));
  return 0.33 * Math.pow(0.05 / 0.33, u);
}

// Speaker and head with the mouth open: [Hz, dB], read off the published filter curve
const HEAD = [[20, -86], [50, -61], [100, -51], [270, -37], [550, -10], [1060, -3], [1640, 2], [1830, 0], [2150, -3], [2350, 0],
  [2600, -3], [2930, 0], [3200, 6], [3480, 9], [4000, -3], [4600, -7], [5400, -21], [7000, 3], [7800, -15], [8500, -3],
  [9900, -32], [10700, -10], [12500, -28], [13700, -10], [15000, -18], [15600, -8], [20000, -87]];
export function headGain(hz) {
  let i = 1;
  while (i < HEAD.length - 1 && HEAD[i][0] < hz) i++;
  const [f0, d0] = HEAD[i - 1], [f1, d1] = HEAD[i];
  const u = Math.max(0, Math.min(1, Math.log(Math.max(1, hz) / f0) / Math.log(f1 / f0)));
  return Math.pow(10, (d0 + (d1 - d0) * u) / 20);
}

// Cosine amplitudes of a pulse wave, index = harmonic number
export function harmonics(duty, count = 160) {
  const a = new Float32Array(count + 1);
  for (let n = 1; n <= count; n++) a[n] = 2 / (n * Math.PI) * Math.sin(n * Math.PI * duty);
  return a;
}

// How loud the note is after the head, so that all notes can be played equally loud
export function loudness(midi, amps) {
  const hz = midiToHz(midi);
  let sum = 0;
  for (let n = 1; n < amps.length && n * hz < 16000; n++) sum += (amps[n] * headGain(n * hz)) ** 2 / 2;
  return Math.sqrt(sum);
}

// The head as a short impulse response for a ConvolverNode (frequency sampling, Hann window)
export function headImpulse(sampleRate, size = 1024) {
  const out = new Float32Array(size), half = size / 2;
  const gains = Array.from({ length: half + 1 }, (_, k) => headGain(k * sampleRate / size));
  for (let i = 0; i < size; i++) {
    let v = gains[0];
    for (let k = 1; k <= half; k++) v += (k === half ? 1 : 2) * gains[k] * Math.cos(2 * Math.PI * k * (i - half) / size);
    out[i] = v / size * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / size));
  }
  return out;
}
