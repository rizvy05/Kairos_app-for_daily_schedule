import { isClockColorId, type ClockColorId } from '@/theme/tokens';

/** Tones available for in-app timer completion alerts and notification channels. */
export type FocusAlertTone = 'chime' | 'bell' | 'alarm' | 'soft';
export type ReminderAlertTone = FocusAlertTone | 'system';

export const FOCUS_ALERT_TONES: readonly FocusAlertTone[] = ['chime', 'bell', 'alarm', 'soft'];
export const REMINDER_ALERT_TONES: readonly ReminderAlertTone[] = ['bell', 'chime', 'alarm', 'soft', 'system'];

export interface ProfileSettings {
  displayName: string;
  bio: string;
  avatarUri: string | null;
  /** Daily focus goal in minutes, used by the dashboard and productivity score. */
  dailyFocusGoalMin: number;
  /** Daily completed-task goal, used by the productivity score. */
  dailyTaskGoal: number;
}

export const DEFAULT_PROFILE: ProfileSettings = {
  displayName: '',
  bio: '',
  avatarUri: null,
  dailyFocusGoalMin: 120,
  dailyTaskGoal: 5,
};

export interface NotificationPreferences {
  enabled: boolean;
  tasks: boolean;
  events: boolean;
  habits: boolean;
  goals: boolean;
  focusComplete: boolean;
  shieldComplete: boolean;
  /** Ringtone played for scheduled task, event, habit, goal and custom reminders. */
  reminderTone: ReminderAlertTone;
  /** True once the OS permission prompt has been shown, so we never nag on every launch. */
  askedOnce: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  enabled: true,
  tasks: true,
  events: true,
  habits: true,
  goals: true,
  focusComplete: true,
  shieldComplete: true,
  reminderTone: 'bell',
  askedOnce: false,
};

export interface PrivacySettings {
  /** Replace reminder text with a generic message in notifications (lock-screen privacy). */
  hideNotificationDetails: boolean;
}

export const DEFAULT_PRIVACY: PrivacySettings = {
  hideNotificationDetails: false,
};

export interface FocusSettings {
  /** Focus timer lengths stored in seconds so hours, minutes and seconds can be configured. */
  pomodoroSeconds: number;
  shortBreakSeconds: number;
  longBreakSeconds: number;
  longBreakEvery: number;
  customSeconds: number;
  soundEnabled: boolean;
  /** Alert tone played when a timer or break finishes. */
  alertTone: FocusAlertTone;
  /** Short sound effects on start, pause, reset and the final three seconds. */
  cueSoundsEnabled: boolean;
  vibrationEnabled: boolean;
  /** Keep the display on while the full-screen timer or Focus Shield is open. */
  fullScreenKeepAwake: boolean;
  /** Colour of the countdown clock in full-screen mode. */
  fullScreenClockColor: ClockColorId;
}

export const FOCUS_DURATION_LIMITS = {
  pomodoroSeconds: { min: 60, max: 3 * 60 * 60 },
  shortBreakSeconds: { min: 60, max: 60 * 60 },
  longBreakSeconds: { min: 60, max: 3 * 60 * 60 },
  customSeconds: { min: 60, max: 10 * 60 * 60 },
} as const;

export const DEFAULT_FOCUS_SETTINGS: FocusSettings = {
  pomodoroSeconds: 25 * 60,
  shortBreakSeconds: 5 * 60,
  longBreakSeconds: 15 * 60,
  longBreakEvery: 4,
  customSeconds: 45 * 60,
  soundEnabled: true,
  alertTone: 'chime',
  cueSoundsEnabled: true,
  vibrationEnabled: true,
  fullScreenKeepAwake: true,
  fullScreenClockColor: 'auto',
};

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function str(value: unknown, fallback: string, maxLength: number): string {
  return typeof value === 'string' ? value.slice(0, maxLength) : fallback;
}

export function sanitizeProfile(raw: unknown): ProfileSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PROFILE };
  const data = raw as Record<string, unknown>;
  return {
    displayName: str(data.displayName, DEFAULT_PROFILE.displayName, 40).trim(),
    bio: str(data.bio, DEFAULT_PROFILE.bio, 140).trim(),
    avatarUri: typeof data.avatarUri === 'string' && data.avatarUri.length > 0 ? data.avatarUri : null,
    dailyFocusGoalMin: clampInt(data.dailyFocusGoalMin, 15, 600, DEFAULT_PROFILE.dailyFocusGoalMin),
    dailyTaskGoal: clampInt(data.dailyTaskGoal, 1, 20, DEFAULT_PROFILE.dailyTaskGoal),
  };
}

export function sanitizeNotificationPrefs(raw: unknown): NotificationPreferences {
  const base = { ...DEFAULT_NOTIFICATION_PREFS };
  if (!raw || typeof raw !== 'object') return base;
  const data = raw as Record<string, unknown>;
  const bool = (key: keyof NotificationPreferences): boolean =>
    typeof data[key] === 'boolean' ? (data[key] as boolean) : (base[key] as boolean);
  return {
    enabled: bool('enabled'),
    tasks: bool('tasks'),
    events: bool('events'),
    habits: bool('habits'),
    goals: bool('goals'),
    focusComplete: bool('focusComplete'),
    shieldComplete: bool('shieldComplete'),
    reminderTone: REMINDER_ALERT_TONES.includes(data.reminderTone as ReminderAlertTone)
      ? (data.reminderTone as ReminderAlertTone)
      : base.reminderTone,
    askedOnce: bool('askedOnce'),
  };
}

export function sanitizePrivacy(raw: unknown): PrivacySettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PRIVACY };
  const data = raw as Record<string, unknown>;
  return {
    hideNotificationDetails:
      typeof data.hideNotificationDetails === 'boolean' ? data.hideNotificationDetails : DEFAULT_PRIVACY.hideNotificationDetails,
  };
}

function durationSetting(
  secondsValue: unknown,
  legacyMinutesValue: unknown,
  fallback: number,
  limits: { min: number; max: number },
): number {
  if (typeof secondsValue === 'number' && Number.isFinite(secondsValue)) {
    return clampInt(secondsValue, limits.min, limits.max, fallback);
  }
  // Migrate older saved preferences that stored lengths in whole minutes.
  if (typeof legacyMinutesValue === 'number' && Number.isFinite(legacyMinutesValue)) {
    return clampInt(legacyMinutesValue * 60, limits.min, limits.max, fallback);
  }
  return fallback;
}

export function sanitizeFocusSettings(raw: unknown): FocusSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_FOCUS_SETTINGS };
  const data = raw as Record<string, unknown>;
  const bool = (key: keyof FocusSettings): boolean =>
    typeof data[key] === 'boolean' ? (data[key] as boolean) : (DEFAULT_FOCUS_SETTINGS[key] as boolean);
  return {
    pomodoroSeconds: durationSetting(
      data.pomodoroSeconds,
      data.pomodoroMinutes,
      DEFAULT_FOCUS_SETTINGS.pomodoroSeconds,
      FOCUS_DURATION_LIMITS.pomodoroSeconds,
    ),
    shortBreakSeconds: durationSetting(
      data.shortBreakSeconds,
      data.shortBreakMinutes,
      DEFAULT_FOCUS_SETTINGS.shortBreakSeconds,
      FOCUS_DURATION_LIMITS.shortBreakSeconds,
    ),
    longBreakSeconds: durationSetting(
      data.longBreakSeconds,
      data.longBreakMinutes,
      DEFAULT_FOCUS_SETTINGS.longBreakSeconds,
      FOCUS_DURATION_LIMITS.longBreakSeconds,
    ),
    longBreakEvery: clampInt(data.longBreakEvery, 2, 8, DEFAULT_FOCUS_SETTINGS.longBreakEvery),
    customSeconds: durationSetting(
      data.customSeconds,
      data.customMinutes,
      DEFAULT_FOCUS_SETTINGS.customSeconds,
      FOCUS_DURATION_LIMITS.customSeconds,
    ),
    soundEnabled: bool('soundEnabled'),
    alertTone: FOCUS_ALERT_TONES.includes(data.alertTone as FocusAlertTone)
      ? (data.alertTone as FocusAlertTone)
      : DEFAULT_FOCUS_SETTINGS.alertTone,
    cueSoundsEnabled: bool('cueSoundsEnabled'),
    vibrationEnabled: bool('vibrationEnabled'),
    fullScreenKeepAwake: bool('fullScreenKeepAwake'),
    fullScreenClockColor: isClockColorId(data.fullScreenClockColor)
      ? data.fullScreenClockColor
      : DEFAULT_FOCUS_SETTINGS.fullScreenClockColor,
  };
}
