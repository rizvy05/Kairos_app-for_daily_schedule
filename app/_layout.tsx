import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Stack, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { ThemeProvider, useTheme } from '@/theme';
import { SettingsProvider, useSettings } from '@/providers/SettingsProvider';
import { FeedbackProvider, useFeedback } from '@/providers/FeedbackProvider';
import { FocusTimerProvider } from '@/providers/FocusTimerProvider';
import { FocusShieldProvider } from '@/providers/FocusShieldProvider';
import { initializeDatabase } from '@/database/db';
import {
  addNotificationResponseListener,
  configureNotificationHandler,
  ensureChannels,
  getPermissionInfo,
  requestPermission,
} from '@/services/notifications';
import { requestReminderSync, startReminderAutoSync } from '@/services/reminderSync';
import { ScreenLoading } from '@/components/EmptyState';
import { Button } from '@/components/Button';
import { AppText } from '@/components/AppText';

function notificationRoute(source: unknown): string | null {
  switch (source) {
    case 'task':
      return '/(tabs)/tasks';
    case 'event':
      return '/(tabs)/calendar';
    case 'habit':
      return '/(tabs)/habits';
    case 'goal':
      return '/goals';
    case 'custom':
      return '/reminders';
    case 'focus':
      return '/(tabs)/focus';
    case 'shield':
      return '/focus-shield';
    default:
      return null;
  }
}

/** Boots the database and app-level services, then renders the navigation stack. */
function AppNavigator() {
  const { theme } = useTheme();
  const { ready: settingsReady, notifications, updateNotifications } = useSettings();
  const { toast } = useFeedback();
  const router = useRouter();
  const [dbState, setDbState] = useState<'loading' | 'ready' | 'error'>('loading');
  const booted = useRef(false);
  const handledResponse = useRef<string | null>(null);

  const bootDatabase = useCallback(async () => {
    setDbState('loading');
    try {
      await initializeDatabase();
      setDbState('ready');
    } catch {
      setDbState('error');
    }
  }, []);

  useEffect(() => {
    void bootDatabase();
  }, [bootDatabase]);

  const openFromNotification = useCallback(
    (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const id = response.notification.request.identifier;
      if (handledResponse.current === id) return;
      handledResponse.current = id;
      const data = response.notification.request.content.data as Record<string, unknown> | undefined;
      const path = notificationRoute(data?.source);
      if (path) router.push(path as Href);
    },
    [router],
  );

  useEffect(() => {
    if (dbState !== 'ready' || booted.current) return;
    booted.current = true;
    configureNotificationHandler();
    void ensureChannels();
    const stopAutoSync = startReminderAutoSync();
    void requestReminderSync(400);

    const subscription = addNotificationResponseListener((response) => openFromNotification(response));
    void Notifications.getLastNotificationResponseAsync()
      .then((response) => openFromNotification(response ?? null))
      .catch(() => {});
    return () => {
      subscription.remove();
      stopAutoSync();
    };
  }, [dbState, openFromNotification]);

  // Ask for notification permission at most once, and only when notifications are enabled.
  const askedRef = useRef(false);
  useEffect(() => {
    if (dbState !== 'ready' || !settingsReady || askedRef.current) return;
    if (notifications.askedOnce || !notifications.enabled) return;
    askedRef.current = true;
    void (async () => {
      try {
        const info = await getPermissionInfo();
        if (info.status === 'undetermined' && info.canAskAgain) {
          const result = await requestPermission();
          if (result.status !== 'granted') {
            toast('Notifications are off. You can enable them later in Settings.', 'default');
          }
        }
      } catch {
        // Permission prompts are best-effort; the app remains fully usable offline.
      } finally {
        updateNotifications({ askedOnce: true });
      }
    })();
  }, [dbState, settingsReady, notifications.askedOnce, notifications.enabled, updateNotifications, toast]);

  if (dbState === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background, alignItems: 'center', justifyContent: 'center' }}>
        <StatusBar style={theme.isDark ? 'light' : 'dark'} />
        <ScreenLoading label="Preparing KAIROS…" />
      </View>
    );
  }

  if (dbState === 'error') {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: theme.colors.background,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 28,
          gap: 12,
        }}>
        <StatusBar style={theme.isDark ? 'light' : 'dark'} />
        <AppText variant="heading" align="center">
          KAIROS could not open its local database
        </AppText>
        <AppText variant="body" color="secondary" align="center">
          Your data stays on this device. Please try again; if the problem continues, restart the app.
        </AppText>
        <Button label="Try again" icon="refresh-outline" onPress={() => void bootDatabase()} style={{ marginTop: 8 }} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: theme.motion ? 'slide_from_right' : 'none',
          contentStyle: { backgroundColor: theme.colors.background },
        }}>
        <Stack.Screen name="(tabs)" options={{ animation: theme.motion ? 'fade' : 'none' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <SettingsProvider>
            <FeedbackProvider>
              <FocusTimerProvider>
                <FocusShieldProvider>
                  <AppNavigator />
                </FocusShieldProvider>
              </FocusTimerProvider>
            </FeedbackProvider>
          </SettingsProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
