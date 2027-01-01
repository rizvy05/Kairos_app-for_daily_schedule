import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { SchedulableTriggerInputTypes } from 'expo-notifications';
import { NOTIFICATION_COLOR } from '@/theme/tokens';
import {
  DEFAULT_NOTIFICATION_PREFS,
  type FocusAlertTone,
  type ReminderAlertTone,
} from '@/types/settings';
import { TONE_LABEL, notificationSoundForTone } from './sounds';

export const REMINDER_CHANNEL_ID = 'kairos-reminders';
export const FOCUS_CHANNEL_ID = 'kairos-focus';

/**
 * Android notification channel settings (including the sound) are immutable once created.
 * Each selectable tone therefore gets its own stable channel id so switching tones always works.
 */
export function reminderChannelId(tone: ReminderAlertTone): string {
  return tone === 'system' ? REMINDER_CHANNEL_ID : `${REMINDER_CHANNEL_ID}-${tone}`;
}

export function focusChannelId(tone: FocusAlertTone): string {
  return `${FOCUS_CHANNEL_ID}-${tone}`;
}

let handlerConfigured = false;
const ensuredChannels = new Set<string>();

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

async function ensureAndroidChannel(
  id: string,
  name: string,
  description: string,
  sound: string,
  showBadge: boolean,
  vibrationPattern: number[],
): Promise<void> {
  if (Platform.OS !== 'android' || ensuredChannels.has(id)) return;
  try {
    await Notifications.setNotificationChannelAsync(id, {
      name,
      description,
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: NOTIFICATION_COLOR,
      vibrationPattern,
      enableVibrate: true,
      sound,
      showBadge,
    });
    ensuredChannels.add(id);
  } catch {
    // Channels are recreated on the next call if this failed.
  }
}

/** Ensures the fallback reminder channel exists (also used by the manifest default channel). */
export async function ensureChannels(): Promise<void> {
  await ensureAndroidChannel(
    REMINDER_CHANNEL_ID,
    'Reminders',
    'Task, event, habit, goal and custom reminders',
    'default',
    true,
    [0, 200, 120, 200],
  );
}

/** Ensures the Android channel for the selected reminder tone and returns its channel id. */
export async function ensureReminderChannel(tone: ReminderAlertTone): Promise<string> {
  await ensureChannels();
  const id = reminderChannelId(tone);
  if (tone === 'system') return id;
  await ensureAndroidChannel(
    id,
    `Reminders · ${TONE_LABEL[tone]}`,
    `Reminders with the ${TONE_LABEL[tone].toLowerCase()} ringtone`,
    notificationSoundForTone(tone),
    true,
    [0, 200, 120, 200],
  );
  return id;
}

/** Ensures the Android channel for the selected focus completion tone and returns its channel id. */
export async function ensureFocusChannel(tone: FocusAlertTone): Promise<string> {
  const id = focusChannelId(tone);
  await ensureAndroidChannel(
    id,
    `Focus timer · ${TONE_LABEL[tone]}`,
    `Focus sessions and breaks ending with the ${TONE_LABEL[tone].toLowerCase()} tone`,
    notificationSoundForTone(tone),
    false,
    [0, 250, 150, 250],
  );
  return id;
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
  /** Native sound name or `'default'`; Android also relies on the matching channel. */
  sound?: string;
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
        sound: content.sound ?? 'default',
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

export async function sendTestNotification(
  title = 'KAIROS',
  body = 'Notifications are working. Own your moment.',
  tone: ReminderAlertTone = DEFAULT_NOTIFICATION_PREFS.reminderTone,
): Promise<boolean> {
  const channelId = await ensureReminderChannel(tone);
  const sound = notificationSoundForTone(tone);
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound,
        ...(Platform.OS === 'android' ? { color: NOTIFICATION_COLOR } : {}),
      },
      trigger:
        Platform.OS === 'web'
          ? null
          : {
              type: SchedulableTriggerInputTypes.TIME_INTERVAL,
              seconds: 1,
              repeats: false,
              channelId,
            },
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
