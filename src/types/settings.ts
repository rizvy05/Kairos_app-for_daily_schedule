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
  pomodoroMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakEvery: number;
  customMinutes: number;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
}

export const DEFAULT_FOCUS_SETTINGS: FocusSettings = {
  pomodoroMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakEvery: 4,
  customMinutes: 45,
  soundEnabled: true,
  vibrationEnabled: true,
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
    typeof data[key] === 'boolean' ? (data[key] as boolean) : base[key];
  return {
    enabled: bool('enabled'),
    tasks: bool('tasks'),
    events: bool('events'),
    habits: bool('habits'),
    goals: bool('goals'),
    focusComplete: bool('focusComplete'),
    shieldComplete: bool('shieldComplete'),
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

export function sanitizeFocusSettings(raw: unknown): FocusSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_FOCUS_SETTINGS };
  const data = raw as Record<string, unknown>;
  const bool = (key: keyof FocusSettings): boolean =>
    typeof data[key] === 'boolean' ? (data[key] as boolean) : (DEFAULT_FOCUS_SETTINGS[key] as boolean);
  return {
    pomodoroMinutes: clampInt(data.pomodoroMinutes, 1, 180, DEFAULT_FOCUS_SETTINGS.pomodoroMinutes),
    shortBreakMinutes: clampInt(data.shortBreakMinutes, 1, 60, DEFAULT_FOCUS_SETTINGS.shortBreakMinutes),
    longBreakMinutes: clampInt(data.longBreakMinutes, 1, 120, DEFAULT_FOCUS_SETTINGS.longBreakMinutes),
    longBreakEvery: clampInt(data.longBreakEvery, 2, 8, DEFAULT_FOCUS_SETTINGS.longBreakEvery),
    customMinutes: clampInt(data.customMinutes, 1, 300, DEFAULT_FOCUS_SETTINGS.customMinutes),
    soundEnabled: bool('soundEnabled'),
    vibrationEnabled: bool('vibrationEnabled'),
  };
}
