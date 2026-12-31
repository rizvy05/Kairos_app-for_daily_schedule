import AsyncStorage from '@react-native-async-storage/async-storage';

export const STORAGE_KEYS = {
  appearance: 'kairos.appearance.v1',
  profile: 'kairos.profile.v1',
  notifications: 'kairos.notifications.v1',
  privacy: 'kairos.privacy.v1',
  focusSettings: 'kairos.focus.settings.v1',
  focusTimer: 'kairos.focus.timer.v1',
  shieldSelectedBag: 'kairos.shield.selectedBag.v1',
} as const;

/** Keys included in a backup file. The live timer state is intentionally excluded. */
export const BACKUP_SETTING_KEYS: string[] = [
  STORAGE_KEYS.appearance,
  STORAGE_KEYS.profile,
  STORAGE_KEYS.notifications,
  STORAGE_KEYS.privacy,
  STORAGE_KEYS.focusSettings,
];

export async function readJson<T>(key: string, fallback: T, sanitize?: (raw: unknown) => T): Promise<T> {
  try {
    const stored = await AsyncStorage.getItem(key);
    if (!stored) return fallback;
    const parsed: unknown = JSON.parse(stored);
    return sanitize ? sanitize(parsed) : (parsed as T);
  } catch {
    return fallback;
  }
}

export async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Persistence failures must never crash the UI; in-memory state still applies.
  }
}

export async function removeKeys(keys: string[]): Promise<void> {
  try {
    await AsyncStorage.multiRemove(keys);
  } catch {
    // Ignore storage removal failures.
  }
}
