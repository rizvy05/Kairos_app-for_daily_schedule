import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_FOCUS_SETTINGS,
  DEFAULT_NOTIFICATION_PREFS,
  DEFAULT_PRIVACY,
  DEFAULT_PROFILE,
  type FocusSettings,
  type NotificationPreferences,
  type PrivacySettings,
  type ProfileSettings,
  sanitizeFocusSettings,
  sanitizeNotificationPrefs,
  sanitizePrivacy,
  sanitizeProfile,
} from '@/types/settings';
import { STORAGE_KEYS, readJson, writeJson } from '@/services/storage';
import { subscribeSettingsReload } from '@/stores/settingsEvents';

interface SettingsContextValue {
  ready: boolean;
  profile: ProfileSettings;
  notifications: NotificationPreferences;
  privacy: PrivacySettings;
  focusSettings: FocusSettings;
  updateProfile: (patch: Partial<ProfileSettings>) => void;
  updateNotifications: (patch: Partial<NotificationPreferences>) => void;
  updatePrivacy: (patch: Partial<PrivacySettings>) => void;
  updateFocusSettings: (patch: Partial<FocusSettings>) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

interface LoadedSettings {
  profile: ProfileSettings;
  notifications: NotificationPreferences;
  privacy: PrivacySettings;
  focusSettings: FocusSettings;
}

async function loadAllSettings(): Promise<LoadedSettings> {
  const [profile, notifications, privacy, focusSettings] = await Promise.all([
    readJson(STORAGE_KEYS.profile, DEFAULT_PROFILE, sanitizeProfile),
    readJson(STORAGE_KEYS.notifications, DEFAULT_NOTIFICATION_PREFS, sanitizeNotificationPrefs),
    readJson(STORAGE_KEYS.privacy, DEFAULT_PRIVACY, sanitizePrivacy),
    readJson(STORAGE_KEYS.focusSettings, DEFAULT_FOCUS_SETTINGS, sanitizeFocusSettings),
  ]);
  return { profile, notifications, privacy, focusSettings };
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<ProfileSettings>(DEFAULT_PROFILE);
  const [notifications, setNotifications] = useState<NotificationPreferences>(DEFAULT_NOTIFICATION_PREFS);
  const [privacy, setPrivacy] = useState<PrivacySettings>(DEFAULT_PRIVACY);
  const [focusSettings, setFocusSettings] = useState<FocusSettings>(DEFAULT_FOCUS_SETTINGS);
  const [ready, setReady] = useState(false);
  const hydrated = useRef(false);

  const hydrate = useCallback(async () => {
    const loaded = await loadAllSettings();
    setProfile(loaded.profile);
    setNotifications(loaded.notifications);
    setPrivacy(loaded.privacy);
    setFocusSettings(loaded.focusSettings);
    hydrated.current = true;
    setReady(true);
  }, []);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => subscribeSettingsReload(() => void hydrate()), [hydrate]);

  useEffect(() => {
    if (!hydrated.current) return;
    void writeJson(STORAGE_KEYS.profile, profile);
  }, [profile]);

  useEffect(() => {
    if (!hydrated.current) return;
    void writeJson(STORAGE_KEYS.notifications, notifications);
  }, [notifications]);

  useEffect(() => {
    if (!hydrated.current) return;
    void writeJson(STORAGE_KEYS.privacy, privacy);
  }, [privacy]);

  useEffect(() => {
    if (!hydrated.current) return;
    void writeJson(STORAGE_KEYS.focusSettings, focusSettings);
  }, [focusSettings]);

  const updateProfile = useCallback((patch: Partial<ProfileSettings>) => {
    setProfile((prev) => sanitizeProfile({ ...prev, ...patch }));
  }, []);

  const updateNotifications = useCallback((patch: Partial<NotificationPreferences>) => {
    setNotifications((prev) => sanitizeNotificationPrefs({ ...prev, ...patch }));
  }, []);

  const updatePrivacy = useCallback((patch: Partial<PrivacySettings>) => {
    setPrivacy((prev) => sanitizePrivacy({ ...prev, ...patch }));
  }, []);

  const updateFocusSettings = useCallback((patch: Partial<FocusSettings>) => {
    setFocusSettings((prev) => sanitizeFocusSettings({ ...prev, ...patch }));
  }, []);

  const value = useMemo<SettingsContextValue>(
    () => ({
      ready,
      profile,
      notifications,
      privacy,
      focusSettings,
      updateProfile,
      updateNotifications,
      updatePrivacy,
      updateFocusSettings,
    }),
    [ready, profile, notifications, privacy, focusSettings, updateProfile, updateNotifications, updatePrivacy, updateFocusSettings],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
