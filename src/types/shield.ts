export type ShieldStatus = 'idle' | 'active' | 'break' | 'completed';

/** State mirrored from the native Focus Shield store (SharedPreferences). */
export interface NativeShieldState {
  status: ShieldStatus;
  sessionId: string | null;
  bagId: number | null;
  bagName: string;
  plannedSeconds: number;
  startedAt: number | null;
  endsAt: number | null;
  breakEndsAt: number | null;
  breaksUsed: number;
  breakSeconds: number;
  breaksToday: number;
  completedAt: number | null;
  blockedPackages: string[];
}

export const IDLE_SHIELD_STATE: NativeShieldState = {
  status: 'idle',
  sessionId: null,
  bagId: null,
  bagName: '',
  plannedSeconds: 0,
  startedAt: null,
  endsAt: null,
  breakEndsAt: null,
  breaksUsed: 0,
  breakSeconds: 0,
  breaksToday: 0,
  completedAt: null,
  blockedPackages: [],
};

export interface InstalledApp {
  packageName: string;
  appName: string;
  iconBase64: string | null;
}

export interface ShieldStartConfig {
  sessionId: string;
  bagId: number | null;
  bagName: string;
  packages: string[];
  plannedSeconds: number;
}

export const MAX_BAG_APPS = 5;
export const MAX_BREAKS_PER_DAY = 3;
export const BREAK_MINUTES = [2, 5, 10] as const;

export interface ShieldDurationOption {
  key: string;
  label: string;
  minutes: number;
}

export const SHIELD_PRESETS: ShieldDurationOption[] = [
  { key: '15', label: '15 min', minutes: 15 },
  { key: '45', label: '45 min', minutes: 45 },
  { key: '180', label: '3 hours', minutes: 180 },
];

export const SHIELD_MIN_CUSTOM_MINUTES = 30;
export const SHIELD_MAX_CUSTOM_MINUTES = 600;
