// Generates KAIROS' synthesized alert tones and timer cues as small 16-bit mono WAV files.
// The files are bundled both as app assets (expo-audio) and as native notification sounds
// through the expo-notifications config plugin in app.config.ts.
// Run with: node scripts/generate-sounds.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', 'assets', 'sounds');
const SAMPLE_RATE = 22050;

function writeWav(filename, samples) {
  const sampleCount = samples.length;
  const dataSize = sampleCount * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < sampleCount; i += 1) {
    const value = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(value * 32767), 44 + i * 2);
  }
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, filename), buffer);
  console.log(`generated ${filename} (${(buffer.length / 1024).toFixed(1)} KB)`);
}

function synthesize(durationSeconds, render) {
  const count = Math.floor(SAMPLE_RATE * durationSeconds);
  const samples = new Float32Array(count);
  let peak = 0;
  for (let i = 0; i < count; i += 1) {
    const t = i / SAMPLE_RATE;
    const value = render(t, durationSeconds);
    samples[i] = value;
    const abs = Math.abs(value);
    if (abs > peak) peak = abs;
  }
  if (peak > 0.85) {
    const scale = 0.85 / peak;
    for (let i = 0; i < count; i += 1) samples[i] *= scale;
  }
  return samples;
}

function layeredNotes(notes, partial = (freq, local) => Math.sin(2 * Math.PI * freq * local)) {
  return (t) => {
    let sample = 0;
    for (const note of notes) {
      const local = t - note.start;
      if (local < 0 || local > note.length) continue;
      const attack = Math.min(1, local / (note.attack ?? 0.012));
      const release = Math.min(1, Math.max(0, (note.length - local) / 0.04));
      const decay = Math.exp(-local * (note.decay ?? 3.4));
      sample += note.gain * attack * release * decay * partial(note.freq, local, note);
    }
    return sample;
  };
}

// Warm three-note completion chime.
writeWav(
  'kairos_chime.wav',
  synthesize(
    1.8,
    layeredNotes(
      [
        { freq: 880.0, start: 0.0, length: 1.1, gain: 0.3 },
        { freq: 1108.73, start: 0.2, length: 1.2, gain: 0.28 },
        { freq: 1318.51, start: 0.42, length: 1.3, gain: 0.3 },
      ],
      (freq, local) => {
        const fundamental = Math.sin(2 * Math.PI * freq * local);
        const harmonic = 0.25 * Math.sin(2 * Math.PI * freq * 2 * local) * Math.exp(-local * 7);
        return fundamental + harmonic;
      },
    ),
  ),
);

// Clear double-strike bell for reminders.
writeWav(
  'kairos_bell.wav',
  synthesize(2.3, (t) => {
    let sample = 0;
    const strikes = [0, 0.72];
    const partials = [
      { ratio: 1, amp: 1, decay: 2.1 },
      { ratio: 2.01, amp: 0.5, decay: 2.9 },
      { ratio: 2.76, amp: 0.28, decay: 3.7 },
      { ratio: 5.41, amp: 0.12, decay: 6.4 },
    ];
    for (const start of strikes) {
      const local = t - start;
      if (local < 0 || local > 1.5) continue;
      const attack = Math.min(1, local / 0.004);
      for (const partial of partials) {
        const freq = 784 * partial.ratio;
        sample +=
          0.2 *
          partial.amp *
          attack *
          Math.exp(-local * partial.decay) *
          Math.sin(2 * Math.PI * freq * local);
      }
    }
    return sample;
  }),
);

// Classic digital alarm: two groups of three pulses.
writeWav(
  'kairos_alarm.wav',
  synthesize(2.4, (t) => {
    const groupStarts = [0, 1.05];
    const beepStarts = [0, 0.22, 0.44];
    const beepLength = 0.15;
    let sample = 0;
    for (const group of groupStarts) {
      for (let index = 0; index < beepStarts.length; index += 1) {
        const local = t - (group + beepStarts[index]);
        if (local < 0 || local > beepLength) continue;
        const attack = Math.min(1, local / 0.006);
        const release = Math.min(1, Math.max(0, (beepLength - local) / 0.03));
        const freq = index % 2 === 0 ? 988 : 1245;
        const env = attack * release;
        sample +=
          0.3 *
          env *
          (Math.sin(2 * Math.PI * freq * local) + 0.22 * Math.sin(2 * Math.PI * freq * 3 * local));
      }
    }
    return sample;
  }),
);

// Soft marimba-like rise for gentle focus sessions.
writeWav(
  'kairos_soft.wav',
  synthesize(
    1.9,
    layeredNotes(
      [
        { freq: 523.25, start: 0.0, length: 1.0, gain: 0.26, decay: 2.9, attack: 0.015 },
        { freq: 659.25, start: 0.2, length: 1.05, gain: 0.25, decay: 2.9, attack: 0.015 },
        { freq: 783.99, start: 0.4, length: 1.1, gain: 0.25, decay: 3.0, attack: 0.015 },
        { freq: 1046.5, start: 0.62, length: 1.2, gain: 0.24, decay: 3.2, attack: 0.015 },
      ],
      (freq, local) => {
        const fundamental = Math.sin(2 * Math.PI * freq * local);
        const warm = 0.16 * Math.sin(2 * Math.PI * freq * 2 * local) * Math.exp(-local * 6);
        return fundamental + warm;
      },
    ),
  ),
);

// Short subtle cue for start / pause / resume / reset.
writeWav(
  'kairos_cue.wav',
  synthesize(0.42, (t) => {
    let sample = 0;
    const ticks = [
      { start: 0, freq: 880, length: 0.14 },
      { start: 0.13, freq: 1174.66, length: 0.16 },
    ];
    for (const tick of ticks) {
      const local = t - tick.start;
      if (local < 0 || local > tick.length) continue;
      const attack = Math.min(1, local / 0.004);
      const decay = Math.exp(-local * 26);
      sample +=
        0.24 *
        attack *
        decay *
        (Math.sin(2 * Math.PI * tick.freq * local) + 0.18 * Math.sin(2 * Math.PI * tick.freq * 2 * local));
    }
    return sample;
  }),
);

// Short soft tick for the final three seconds of a countdown.
writeWav(
  'kairos_tick.wav',
  synthesize(0.16, (t) => {
    const attack = Math.min(1, t / 0.003);
    const decay = Math.exp(-t * 38);
    return (
      0.3 *
      attack *
      decay *
      (Math.sin(2 * Math.PI * 1046.5 * t) + 0.15 * Math.sin(2 * Math.PI * 2093 * t))
    );
  }),
);
