import type { IconName } from '@/constants/options';
import type { FocusTimerKind } from '@/providers/FocusTimerProvider';
import { FOCUS_DURATION_LIMITS, type FocusSettings } from '@/types/settings';

export interface TimerModeOption {
  value: FocusTimerKind;
  label: string;
  icon: IconName;
  description: string;
  group: 'focus' | 'break';
}

export const TIMER_MODE_OPTIONS: TimerModeOption[] = [
  {
    value: 'pomodoro',
    label: 'Pomodoro',
    icon: 'timer-outline',
    description: 'Focused work with automatic breaks',
    group: 'focus',
  },
  {
    value: 'custom',
    label: 'Custom',
    icon: 'hourglass-outline',
    description: 'A countdown you set yourself',
    group: 'focus',
  },
  {
    value: 'stopwatch',
    label: 'Stopwatch',
    icon: 'stopwatch-outline',
    description: 'Counts up until you finish',
    group: 'focus',
  },
  {
    value: 'short_break',
    label: 'Short break',
    icon: 'cafe-outline',
    description: 'A quick reset between sessions',
    group: 'break',
  },
  {
    value: 'long_break',
    label: 'Long break',
    icon: 'moon-outline',
    description: 'A longer rest after several pomodoros',
    group: 'break',
  },
];

export const TIMER_KIND_LABEL: Record<FocusTimerKind, string> = {
  pomodoro: 'Pomodoro',
  short_break: 'Short break',
  long_break: 'Long break',
  custom: 'Custom timer',
  stopwatch: 'Stopwatch',
};

export const TIMER_KIND_ICON: Record<FocusTimerKind, IconName> = {
  pomodoro: 'timer-outline',
  short_break: 'cafe-outline',
  long_break: 'moon-outline',
  custom: 'hourglass-outline',
  stopwatch: 'stopwatch-outline',
};

export const TIMER_DURATION_PRESETS: { label: string; seconds: number }[] = [
  { label: '5 min', seconds: 5 * 60 },
  { label: '15 min', seconds: 15 * 60 },
  { label: '25 min', seconds: 25 * 60 },
  { label: '45 min', seconds: 45 * 60 },
  { label: '1 hr', seconds: 60 * 60 },
  { label: '2 hr', seconds: 2 * 60 * 60 },
];

export function isBreakKind(kind: FocusTimerKind): boolean {
  return kind === 'short_break' || kind === 'long_break';
}

export function isCountdownKind(kind: FocusTimerKind): boolean {
  return kind !== 'stopwatch';
}

export function durationBoundsFor(kind: FocusTimerKind): { min: number; max: number } {
  switch (kind) {
    case 'pomodoro':
      return FOCUS_DURATION_LIMITS.pomodoroSeconds;
    case 'short_break':
      return FOCUS_DURATION_LIMITS.shortBreakSeconds;
    case 'long_break':
      return FOCUS_DURATION_LIMITS.longBreakSeconds;
    case 'custom':
      return FOCUS_DURATION_LIMITS.customSeconds;
    default:
      return { min: 0, max: 0 };
  }
}

export function durationForKind(kind: FocusTimerKind, settings: FocusSettings): number {
  switch (kind) {
    case 'pomodoro':
      return settings.pomodoroSeconds;
    case 'short_break':
      return settings.shortBreakSeconds;
    case 'long_break':
      return settings.longBreakSeconds;
    case 'custom':
      return settings.customSeconds;
    default:
      return 0;
  }
}

export function durationPatchFor(kind: FocusTimerKind, seconds: number): Partial<FocusSettings> {
  switch (kind) {
    case 'pomodoro':
      return { pomodoroSeconds: seconds };
    case 'short_break':
      return { shortBreakSeconds: seconds };
    case 'long_break':
      return { longBreakSeconds: seconds };
    case 'custom':
      return { customSeconds: seconds };
    default:
      return {};
  }
}
