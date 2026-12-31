import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { SchedulableTriggerInputTypes } from 'expo-notifications';
import { NOTIFICATION_COLOR } from '@/theme/tokens';

export const REMINDER_CHANNEL_ID = 'kairos-reminders';
export const FOCUS_CHANNEL_ID = 'kairos-focus';

let handlerConfigured = false;
let channelsReady = false;

/** Foreground presentation: the app shows its own completion UI, so only list entries are kept quietly. */
export function configureNotificationHandler(): void {
  if (handlerConfigured) return;
  handlerConfigured = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: false,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Not available on some platforms; local notifications simply won't present in foreground.
  }
}

export async function ensureChannels(): Promise<void> {
  if (Platform.OS !== 'android' || channelsReady) return;
  try {
    await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
      name: 'Reminders',
      description: 'Task, event, habit, goal and custom reminders',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: NOTIFICATION_COLOR,
      vibrationPattern: [0, 200, 120, 200],
      enableVibrate: true,
      sound: 'default',
      showBadge: true,
    });
    await Notifications.setNotificationChannelAsync(FOCUS_CHANNEL_ID, {
      name: 'Focus timer',
      description: 'Alerts when a focus session or break finishes',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: NOTIFICATION_COLOR,
      vibrationPattern: [0, 250, 150, 250],
      enableVibrate: true,
      sound: 'default',
      showBadge: false,
    });
    channelsReady = true;
  } catch {
    // Channels are recreated on next call if this failed.
  }
}

export type PermissionState = 'granted' | 'denied' | 'undetermined';

export interface PermissionInfo {
  status: PermissionState;
  canAskAgain: boolean;
}

function describePermission(perm: Notifications.NotificationPermissionsStatus): PermissionInfo {
  const status: PermissionState = perm.granted
    ? 'granted'
    : perm.status === 'undetermined'
      ? 'undetermined'
      : 'denied';
  return { status, canAskAgain: !!perm.canAskAgain };
}

export async function getPermissionInfo(): Promise<PermissionInfo> {
  if (Platform.OS === 'web') return { status: 'denied', canAskAgain: false };
  try {
    const perm = await Notifications.getPermissionsAsync();
    return describePermission(perm);
  } catch {
    return { status: 'denied', canAskAgain: false };
  }
}

export async function requestPermission(): Promise<PermissionInfo> {
  if (Platform.OS === 'web') return { status: 'denied', canAskAgain: false };
  await ensureChannels();
  try {
    const perm = await Notifications.requestPermissionsAsync();
    return describePermission(perm);
  } catch {
    return { status: 'denied', canAskAgain: false };
  }
}

export interface NotificationContent {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export type ReminderTrigger =
  | { kind: 'date'; at: number }
  | { kind: 'daily'; hour: number; minute: number }
  | { kind: 'weekly'; weekday: number; hour: number; minute: number };

export async function scheduleReminderNotification(
  content: NotificationContent,
  trigger: ReminderTrigger,
  channelId: string = REMINDER_CHANNEL_ID,
): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try {
    let input: Notifications.NotificationTriggerInput;
    if (trigger.kind === 'date') {
      if (trigger.at <= Date.now() + 1200) return null;
      input = { type: SchedulableTriggerInputTypes.DATE, date: new Date(trigger.at), channelId };
    } else if (trigger.kind === 'daily') {
      input = { type: SchedulableTriggerInputTypes.DAILY, hour: trigger.hour, minute: trigger.minute, channelId };
    } else {
      input = {
        type: SchedulableTriggerInputTypes.WEEKLY,
        weekday: trigger.weekday,
        hour: trigger.hour,
        minute: trigger.minute,
        channelId,
      };
    }
    return await Notifications.scheduleNotificationAsync({
      content: {
        title: content.title,
        body: content.body,
        data: content.data ?? {},
        sound: 'default',
        ...(Platform.OS === 'android' ? { color: NOTIFICATION_COLOR } : {}),
      },
      trigger: input,
    });
  } catch {
    return null;
  }
}

export async function cancelNotification(id: string | null | undefined): Promise<void> {
  if (!id) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch {
    // Already fired or removed; nothing to cancel.
  }
}

export async function sendTestNotification(title = 'KAIROS', body = 'Notifications are working. Own your moment.'): Promise<boolean> {
  await ensureChannels();
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: 'default',
        ...(Platform.OS === 'android' ? { color: NOTIFICATION_COLOR } : {}),
      },
      trigger: null,
    });
    return true;
  } catch {
    return false;
  }
}

/** Registers that tapping a notification should open the app; kept for completeness of the local flow. */
export function addNotificationResponseListener(
  listener: (response: Notifications.NotificationResponse) => void,
): { remove: () => void } {
  try {
    const sub = Notifications.addNotificationResponseReceivedListener(listener);
    return { remove: () => sub.remove() };
  } catch {
    return { remove: () => {} };
  }
}
