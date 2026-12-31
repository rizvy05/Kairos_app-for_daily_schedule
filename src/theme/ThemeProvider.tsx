import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SystemUI from 'expo-system-ui';
import { subscribeSettingsReload } from '@/stores/settingsEvents';
import {
  AppearancePreferences,
  DEFAULT_APPEARANCE,
  Theme,
  buildTheme,
  resolveThemeMode,
  sanitizeAppearance,
} from './tokens';

const STORAGE_KEY = 'kairos.appearance.v1';

/** Re-reads persisted appearance (used after backup restore or data reset). */
async function loadStoredAppearance(): Promise<AppearancePreferences | null> {
  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    if (!stored) return null;
    const parsed: unknown = JSON.parse(stored);
    return sanitizeAppearance(parsed);
  } catch {
    return null;
  }
}

interface ThemeContextValue {
  theme: Theme;
  ready: boolean;
  updateAppearance: (patch: Partial<AppearancePreferences>) => void;
  resetAppearance: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [preferences, setPreferences] = useState<AppearancePreferences>(DEFAULT_APPEARANCE);
  const [ready, setReady] = useState(false);
  const [clock, setClock] = useState(() => Date.now());
  const skipFirstSave = useRef(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = await loadStoredAppearance();
      if (!cancelled) {
        if (stored) setPreferences(stored);
        skipFirstSave.current = false;
        setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(
    () =>
      subscribeSettingsReload(() => {
        void loadStoredAppearance().then((stored) => {
          setPreferences(stored ?? { ...DEFAULT_APPEARANCE });
        });
      }),
    [],
  );

  useEffect(() => {
    if (!ready) return;
    if (skipFirstSave.current) {
      skipFirstSave.current = false;
      return;
    }
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(preferences)).catch(() => {
      // Persistence failure should never break the UI; the in-memory theme still applies.
    });
  }, [preferences, ready]);

  const timed = preferences.scheduleEnabled || preferences.autoDayNight;
  useEffect(() => {
    if (!timed) return;
    const tick = () => setClock(Date.now());
    tick();
    const interval = setInterval(tick, 20000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick();
    });
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [timed]);

  const resolvedMode = useMemo(
    () => resolveThemeMode(preferences, systemScheme, new Date(clock)),
    [preferences, systemScheme, clock],
  );

  const theme = useMemo(() => buildTheme(preferences, resolvedMode), [preferences, resolvedMode]);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.colors.background).catch(() => {});
  }, [theme.colors.background]);

  const updateAppearance = useCallback((patch: Partial<AppearancePreferences>) => {
    setPreferences((prev) => sanitizeAppearance({ ...prev, ...patch }));
  }, []);

  const resetAppearance = useCallback(() => {
    setPreferences({ ...DEFAULT_APPEARANCE });
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_APPEARANCE)).catch(() => {});
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, ready, updateAppearance, resetAppearance }),
    [theme, ready, updateAppearance, resetAppearance],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
