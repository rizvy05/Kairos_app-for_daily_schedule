import { createAudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';

/**
 * A short, gentle three-note chime, synthesized on-device as a PCM WAV file so the app
 * ships no binary audio assets and works fully offline.
 */
const SAMPLE_RATE = 44100;
const DURATION_SECONDS = 1.8;
const NOTES: { freq: number; start: number; length: number; gain: number }[] = [
  { freq: 880.0, start: 0.0, length: 1.1, gain: 0.3 },
  { freq: 1108.73, start: 0.2, length: 1.2, gain: 0.28 },
  { freq: 1318.51, start: 0.42, length: 1.3, gain: 0.3 },
];

let chimeFileUri: string | null = null;
let modeConfigured = false;

function buildChimeWav(): Uint8Array {
  const sampleCount = Math.floor(SAMPLE_RATE * DURATION_SECONDS);
  const dataSize = sampleCount * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeString = (offset: number, text: string): void => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < sampleCount; i += 1) {
    const t = i / SAMPLE_RATE;
    let sample = 0;
    for (const note of NOTES) {
      const local = t - note.start;
      if (local < 0 || local > note.length) continue;
      const attack = Math.min(1, local / 0.012);
      const decay = Math.exp(-local * 3.4);
      const envelope = attack * decay;
      const fundamental = Math.sin(2 * Math.PI * note.freq * local);
      const harmonic = 0.25 * Math.sin(2 * Math.PI * note.freq * 2 * local) * Math.exp(-local * 7);
      sample += note.gain * envelope * (fundamental + harmonic);
    }
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }
  return new Uint8Array(buffer);
}

async function ensureChimeFile(): Promise<string | null> {
  if (chimeFileUri) return chimeFileUri;
  try {
    const file = new File(Paths.cache, 'kairos-chime.wav');
    if (!file.exists) {
      file.create({ overwrite: true });
      await file.write(buildChimeWav());
    }
    chimeFileUri = file.uri;
    return chimeFileUri;
  } catch {
    return null;
  }
}

/** Plays the completion chime once. Failures are silent so timers never crash. */
export async function playCompletionChime(): Promise<void> {
  try {
    const uri = await ensureChimeFile();
    if (!uri) return;
    if (!modeConfigured) {
      modeConfigured = true;
    }
    const player = createAudioPlayer(uri);
    player.volume = 0.9;
    player.play();
    setTimeout(() => {
      try {
        player.remove();
      } catch {
        // Player already released.
      }
    }, 2600);
  } catch {
    // Audio is optional feedback; ignore unavailable audio stacks.
  }
}
