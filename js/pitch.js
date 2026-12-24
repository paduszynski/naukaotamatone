// Pitch detection: YIN on one frame of samples, plus a small tracker that smooths
// frame-by-frame readings into a steady note. Pure functions, no DOM: tests run them in Node.

// Polish names: the black key between A and H is B (B flat), H is the English B.
export const NAMES = ['C', 'Cis', 'D', 'Dis', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'B', 'H'];
export const SOLFEGE = ['do', 'do♯', 're', 're♯', 'mi', 'fa', 'fa♯', 'sol', 'sol♯', 'la', 'si♭', 'si'];

export const hzToMidi = hz => 69 + 12 * Math.log2(hz / 440);
export const midiToHz = midi => 440 * Math.pow(2, (midi - 69) / 12);
// What the mic listens for: from the lowest note on LO (about 55 Hz) to the top G on HI (2489 Hz)
export const MIC_RANGE = { minHz: 53, maxHz: 2700 };
export const pitchClass = midi => ((Math.round(midi) % 12) + 12) % 12;

// Root mean square of every 2nd sample: cheap loudness.
export function rms(frame) {
  let sum = 0, n = 0;
  for (let i = 0; i < frame.length; i += 2) { sum += frame[i] * frame[i]; n++; }
  return n ? Math.sqrt(sum / n) : 0;
}

// YIN (de Cheveigné & Kawahara 2002). Returns { hz, clarity } or null when no clear pitch.
// minHz/maxHz bound the search; the frame must hold at least two periods of minHz.
const scratch = { d: null };
export function yin(frame, sampleRate, minHz = 70, maxHz = 1600, threshold = 0.15) {
  const half = frame.length >> 1;
  const tauMax = Math.min(half - 1, Math.floor(sampleRate / minHz));
  const tauMin = Math.max(2, Math.floor(sampleRate / maxHz));
  if (tauMax <= tauMin + 2) return null;
  if (!scratch.d || scratch.d.length < tauMax + 2) scratch.d = new Float32Array(tauMax + 2);
  const d = scratch.d;
  d[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax + 1 && tau < half; tau++) {
    let sum = 0;
    for (let i = 0; i < half; i++) { const x = frame[i] - frame[i + tau]; sum += x * x; }
    running += sum;
    d[tau] = running ? sum * tau / running : 1;
  }
  let best = -1;
  for (let tau = tauMin; tau <= tauMax; tau++) {
    if (d[tau] < threshold) {
      while (tau + 1 <= tauMax && d[tau + 1] < d[tau]) tau++;
      best = tau;
      break;
    }
  }
  if (best < 0) return null;
  // parabolic interpolation around the dip for sub-sample accuracy
  const a = d[best - 1], b = d[best], c = d[best + 1];
  const bend = a - 2 * b + c;
  const shift = bend > 0 ? Math.max(-1, Math.min(1, (a - c) / (2 * bend))) : 0;
  return { hz: sampleRate / (best + shift), clarity: 1 - b };
}

// Turns a stream of frames into a steady reading. Feed it every frame with push(frame, sampleRate, now).
// It returns the current state: { voiced, midi, note, cents, stable, rms, onset }.
//  - voiced: a clear pitch is sounding now
//  - midi: smoothed fractional midi number (median of recent frames)
//  - note: the displayed note (integer midi) with hysteresis, so it does not flicker between neighbours
//  - stable: how many ms the note has stayed within half a semitone
//  - onset: true on the frame where a new sound starts (after silence, or a clear re-attack)
export class Tracker {
  constructor(opts = {}) {
    this.minHz = opts.minHz || 70;
    this.maxHz = opts.maxHz || 1600;
    this.gateMin = opts.gateMin || 0.004;   // absolute floor for "something is sounding"
    this.history = [];
    this.floor = 0.002;                     // running estimate of background noise loudness
    this.peak = 0;                          // loudness of the current sound
    this.note = null;
    this.since = 0;
    this.lastVoiced = false;
    this.unvoicedFrames = 0;
    this.dipped = false;
    this.hopMs = opts.hopMs || 40;          // how often push() is called: the newest hopMs of samples are new
    this.bpeak = 0;                         // loudest 10 ms block of the current sound
    this.lastOnset = -1e9;
    this.quietFrames = 1;
  }

  // Looks at the newest samples in 10 ms blocks for a near-silent gap followed by sound again:
  // a quick lift and re-press of the finger, too short to show up in the 85 ms pitch window.
  reattack(frame, sampleRate, gate, elapsedMs) {
    const blk = Math.max(64, Math.round(sampleRate * 0.01));
    // exactly the samples that are new since the previous call (timers jitter, so use the real elapsed
    // time); no overlap, or the end of the last call's dip would be read again as a fresh re-press
    const fresh = Math.min(frame.length - (frame.length % blk), Math.max(1, Math.round(sampleRate * elapsedMs / 1000 / blk)) * blk);
    // A lifted finger cuts the sound off almost completely and it comes straight back when pressed;
    // closing the mouth (wah) only muffles it, slowly. So: a deep dip (near silence, under 3% of
    // the note's loudness), then a rise to half the loudness within 30 ms.
    let found = false;
    for (let start = frame.length - fresh; start + blk <= frame.length; start += blk) {
      let sum = 0;
      for (let i = start; i < start + blk; i++) sum += frame[i] * frame[i];
      const level = Math.sqrt(sum / blk);
      const deep = level < Math.max(gate * 1.5, this.bpeak * 0.03);
      if (deep) { this.dipped = true; this.dipBlocks = (this.dipBlocks || 0) + 1; this.rise = 0; }
      else if (this.dipped) {
        this.rise = (this.rise || 0) + 1;
        if (level > this.bpeak * 0.5) { if (this.rise <= 3) found = true; this.dipped = false; this.dipBlocks = 0; this.rise = 0; }
        else if (this.rise > 3) { this.dipped = false; this.dipBlocks = 0; this.rise = 0; }
      }
      this.bpeak = Math.max(this.bpeak * 0.995, level);
    }
    return found;
  }

  reset() {
    this.history.length = 0;
    this.note = null;
    this.lastVoiced = false;
    this.unvoicedFrames = 0;
    this.quietFrames = 1;   // after a reset (e.g. our own sound) the next note counts as a new press
    this.peak = 0;
    this.bpeak = 0;
    this.dipped = false;
  }

  push(frame, sampleRate, now) {
    const level = rms(frame);
    // background noise: falls fast, rises slowly, so speech or a held note does not inflate it much
    // (a held note is far louder than the floor, so it does not drag the floor up; a fan switched on is close to it and does)
    if (level < this.floor) this.floor = level;
    else if (level < this.floor * 3) this.floor += (level - this.floor) * 0.01;
    const gate = Math.max(this.gateMin, this.floor * 2.5);
    let reading = level > gate ? yin(frame, sampleRate, this.minHz, this.maxHz) : null;
    if (reading && reading.clarity < 0.8) reading = null;
    const elapsed = this.lastPush != null && now > this.lastPush ? now - this.lastPush : this.hopMs;
    this.lastPush = now;
    // a re-press seen in an unclear frame (half gap, half sound) is kept for the next clear one
    if (this.reattack(frame, sampleRate, gate, elapsed)) this.pendingOnset = true;

    let onset = false;
    // "silence" means really quiet, not just a muffled or unclear stretch of the same sound
    if (level < gate * 1.5) this.quietFrames = (this.quietFrames || 0) + 1;
    if (!reading) {
      this.unvoicedFrames++;
      // forget the note, but keep the dip state: a gap in the sound is exactly what a re-press looks like
      if (this.unvoicedFrames >= 2) { this.history.length = 0; this.note = null; this.peak = 0; }
      this.lastVoiced = false;
      return { voiced: false, midi: null, note: this.note, cents: 0, stable: 0, rms: level, onset };
    }

    const midi = hzToMidi(reading.hz);
    // a big jump (new note, slide end, octave slip) starts a fresh history
    if (this.history.length) {
      const sorted = [...this.history].sort((x, y) => x - y);
      const med = sorted[sorted.length >> 1];
      if (Math.abs(midi - med) > 0.8) this.history.length = 0;
    }
    // one lift of the finger can show up in two frames; presses closer than 120 ms count once
    if (((!this.lastVoiced && this.quietFrames >= 1) || this.pendingOnset) && now - this.lastOnset > 120) { onset = true; this.lastOnset = now; }
    this.pendingOnset = false;
    this.quietFrames = 0;
    this.peak = Math.max(this.peak * 0.995, level);

    this.unvoicedFrames = 0;
    this.lastVoiced = true;
    this.history.push(midi);
    if (this.history.length > 5) this.history.shift();
    const sorted = [...this.history].sort((x, y) => x - y);
    const smooth = sorted[sorted.length >> 1];

    // hysteresis: keep the current note until the pitch is clearly closer to another one
    const nearest = Math.round(smooth);
    if (this.note === null || Math.abs(smooth - this.note) > 0.62) {
      if (this.note !== nearest) { this.note = nearest; this.since = now; }
    }
    const cents = Math.round((smooth - this.note) * 100);
    return { voiced: true, midi: smooth, note: this.note, cents, stable: now - this.since, rms: level, onset };
  }
}

// Which octave of a pitch class lies nearest to a played pitch. Used to say "higher" or "lower".
export function nearestOfClass(targetMidi, playedMidi) {
  const pc = ((targetMidi % 12) + 12) % 12;
  let m = Math.round(playedMidi / 12) * 12 + pc;
  while (m - playedMidi > 6) m -= 12;
  while (playedMidi - m > 6) m += 12;
  return m;
}

// Does a pitch this many cents off still count as the target? The stem has no frets, so the limit
// can be wide, but never past the midpoint to a neighbouring note (E and F are only 100 cents apart).
// Neighbours are the natural notes plus any others the melody uses.
export function fits(targetMidi, cents, tolerance, melody = []) {
  const pcs = new Set([0, 2, 4, 5, 7, 9, 11, ...melody.map(m => ((m % 12) + 12) % 12)]);
  const dir = cents < 0 ? -1 : 1;
  let gap = 1;
  while (gap < 12 && !pcs.has((((targetMidi + dir * gap) % 12) + 12) % 12)) gap++;
  return Math.abs(cents) <= Math.min(tolerance, gap * 50);
}

// The note just accepted may ring on or wobble; until the pitch moves this far it is still that note
export const stillRinging = (anchor, midi) => anchor !== null && Math.abs(midi - anchor) < 0.4;
