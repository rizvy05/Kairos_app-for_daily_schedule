import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import type { FocusAlertTone, ReminderAlertTone } from '@/types/settings';
import type { IconName } from '@/constants/options';

/**
 * Bundled alert tones and timer sound effects. The WAV files are synthesized by
 * `scripts/generate-sounds.mjs`, bundled with the app for in-app playback through expo-audio,
 * and registered with expo-notifications in `app.config.ts` as native notification sounds.
 */
interface ToneDefinition {
  label: string;
  description: string;
  icon: IconName;
  /** File name copied into Android `res/raw` and the iOS bundle by the notifications plugin. */
  file: string;
  asset: number;
  durationMs: number;
}

const AUDIO_ASSETS = {
  chime: require('../../assets/sounds/kairos_chime.wav') as number,
  bell: require('../../assets/sounds/kairos_bell.wav') as number,
  alarm: require('../../assets/sounds/kairos_alarm.wav') as number,
  soft: require('../../assets/sounds/kairos_soft.wav') as number,
  cue: require('../../assets/sounds/kairos_cue.wav') as number,
  tick: require('../../assets/sounds/kairos_tick.wav') as number,
};

const TONE_LIBRARY: Record<FocusAlertTone, ToneDefinition> = {
  chime: {
    label: 'Warm chime',
    description: 'Gentle three-note rise',
    icon: 'musical-notes-outline',
    file: 'kairos_chime.wav',
    asset: AUDIO_ASSETS.chime,
    durationMs: 2200,
  },
  bell: {
    label: 'Ringing bell',
    description: 'Clear double strike',
    icon: 'notifications-outline',
    file: 'kairos_bell.wav',
    asset: AUDIO_ASSETS.bell,
    durationMs: 2800,
  },
  alarm: {
    label: 'Digital alarm',
    description: 'Bright repeating beeps',
    icon: 'alarm-outline',
    file: 'kairos_alarm.wav',
    asset: AUDIO_ASSETS.alarm,
    durationMs: 2900,
  },
  soft: {
    label: 'Soft rise',
    description: 'Calm marimba-like swell',
    icon: 'leaf-outline',
    file: 'kairos_soft.wav',
    asset: AUDIO_ASSETS.soft,
    durationMs: 2400,
  },
};

export const TONE_LABEL: Record<ReminderAlertTone, string> = {
  chime: TONE_LIBRARY.chime.label,
  bell: TONE_LIBRARY.bell.label,
  alarm: TONE_LIBRARY.alarm.label,
  soft: TONE_LIBRARY.soft.label,
  system: 'System default',
};

export interface ToneOption<T extends string> {
  id: T;
  label: string;
  description: string;
  icon: IconName;
  previewable: boolean;
}

export const FOCUS_TONE_OPTIONS: ToneOption<FocusAlertTone>[] = (
  ['chime', 'bell', 'alarm', 'soft'] as FocusAlertTone[]
).map((id) => ({
  id,
  label: TONE_LIBRARY[id].label,
  description: TONE_LIBRARY[id].description,
  icon: TONE_LIBRARY[id].icon,
  previewable: true,
}));

export const REMINDER_TONE_OPTIONS: ToneOption<ReminderAlertTone>[] = [
  ...(['bell', 'chime', 'alarm', 'soft'] as FocusAlertTone[]).map((id) => ({
    id: id as ReminderAlertTone,
    label: TONE_LIBRARY[id].label,
    description: TONE_LIBRARY[id].description,
    icon: TONE_LIBRARY[id].icon,
    previewable: true,
  })),
  {
    id: 'system',
    label: TONE_LABEL.system,
    description: 'Use your device notification sound',
    icon: 'phone-portrait-outline',
    previewable: false,
  },
];

/** Native notification sound name for a reminder tone. */
export function notificationSoundForTone(tone: ReminderAlertTone): string {
  return tone === 'system' ? 'default' : TONE_LIBRARY[tone].file;
}

export type TimerCue = 'start' | 'pause' | 'resume' | 'reset' | 'tick';

const CUE_DURATION_MS = 1200;
const TICK_DURATION_MS = 600;

let activePlayer: AudioPlayer | null = null;
let cleanupTimer: ReturnType<typeof setTimeout> | null = null;
let audioModeRequested = false;

function configureAudioMode(): void {
  if (audioModeRequested) return;
  audioModeRequested = true;
  // Play alert tones even when the device is on silent, and blend with any music that is playing.
  void setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => {
    // Audio is optional feedback; ignore unavailable audio stacks.
  });
}

function releaseActivePlayer(): void {
  if (cleanupTimer) {
    clearTimeout(cleanupTimer);
    cleanupTimer = null;
  }
  if (activePlayer) {
    try {
      activePlayer.remove();
    } catch {
      // Player already released.
    }
    activePlayer = null;
  }
}

function playAsset(asset: number, durationMs: number, volume: number): void {
  try {
    configureAudioMode();
    releaseActivePlayer();
    const player = createAudioPlayer(asset);
    activePlayer = player;
    player.volume = volume;
    player.play();
    cleanupTimer = setTimeout(() => {
      if (activePlayer === player) {
        try {
          player.remove();
        } catch {
          // Player already released.
        }
        activePlayer = null;
        cleanupTimer = null;
      }
    }, durationMs);
  } catch {
    // Audio is optional feedback; timers and notifications must never crash without it.
  }
}

/** Plays the chosen alert tone once. */
export function playAlertTone(tone: FocusAlertTone): void {
  const definition = TONE_LIBRARY[tone] ?? TONE_LIBRARY.chime;
  playAsset(definition.asset, definition.durationMs, 0.95);
}

/** Plays a preview of a reminder tone; the system default option has nothing to preview in-app. */
export function previewReminderTone(tone: ReminderAlertTone): void {
  if (tone === 'system') return;
  playAlertTone(tone);
}

/** Plays a subtle timer cue or the short final-seconds tick. */
export function playTimerCue(cue: TimerCue): void {
  if (cue === 'tick') {
    playAsset(AUDIO_ASSETS.tick, TICK_DURATION_MS, 0.5);
    return;
  }
  playAsset(AUDIO_ASSETS.cue, CUE_DURATION_MS, 0.7);
}

/** Stops any preview or alert currently playing. */
export function stopActiveSound(): void {
  releaseActivePlayer();
}
