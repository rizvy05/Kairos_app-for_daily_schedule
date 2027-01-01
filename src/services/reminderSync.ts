import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { subscribeData, emitSyncCompleted } from '@/stores/dataBus';
import { DEFAULT_NOTIFICATION_PREFS, DEFAULT_PRIVACY, sanitizeNotificationPrefs, sanitizePrivacy } from '@/types/settings';
import { DAY_MS, combineDateAndTime, toDateKey } from '@/utils/date';
import { eventOccurrencesInRange } from '@/utils/recurrence';
import {
  ensureReminderChannel,
  getPermissionInfo,
  scheduleReminderNotification,
  type NotificationContent,
  type ReminderTrigger,
} from './notifications';
import { notificationSoundForTone } from './sounds';
import { STORAGE_KEYS, readJson } from './storage';
import { listTasks } from '@/repositories/tasksRepository';
import { listEvents } from '@/repositories/eventsRepository';
import { listHabits } from '@/repositories/habitsRepository';
import { listGoals } from '@/repositories/goalsRepository';
import {
  listCustomReminders,
  replaceSyncedReminders,
  setCustomReminderNotificationIds,
  type SyncedReminderRow,
} from '@/repositories/remindersRepository';

const MAX_OCCURRENCES_PER_EVENT = 6;
const EVENT_HORIZON_MS = 30 * DAY_MS;

type SyncListener = () => void;
const resyncListeners = new Set<SyncListener>();

/** Providers (like the Focus timer) re-register their own notification after every full reschedule. */
export function onRemindersResynced(listener: SyncListener): () => void {
  resyncListeners.add(listener);
  return () => {
    resyncListeners.delete(listener);
  };
}

function notifyListeners(): void {
  resyncListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Listener failures must never break reminder scheduling.
    }
  });
}

async function cancelEverything(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // Nothing scheduled or notifications unavailable.
  }
}

function privateContent(hideDetails: boolean, title: string, body: string, source: string): NotificationContent {
  if (hideDetails) {
    return { title: 'KAIROS reminder', body: 'Open KAIROS to see what needs your attention.', data: { source } };
  }
  return { title, body, data: { source } };
}

function parseTime(value: string | null | undefined): { hour: number; minute: number } | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return { hour, minute };
}

async function doSync(): Promise<void> {
  const now = Date.now();
  const [prefs, privacy, permission] = await Promise.all([
    readJson(STORAGE_KEYS.notifications, DEFAULT_NOTIFICATION_PREFS, sanitizeNotificationPrefs),
    readJson(STORAGE_KEYS.privacy, DEFAULT_PRIVACY, sanitizePrivacy),
    getPermissionInfo(),
  ]);
  const hideDetails = privacy.hideNotificationDetails;
  const canSchedule = prefs.enabled && permission.status === 'granted';

  // Always start from a clean slate so deleted records never leave ghost notifications behind.
  await cancelEverything();

  if (!canSchedule) {
    await replaceSyncedReminders([]);
    const customs = await listCustomReminders();
    for (const reminder of customs) {
      if (reminder.notificationId) await setCustomReminderNotificationIds(reminder.id, []);
    }
    emitSyncCompleted();
    notifyListeners();
    return;
  }

  const channelId = await ensureReminderChannel(prefs.reminderTone);
  const sound = notificationSoundForTone(prefs.reminderTone);
  const scheduleOne = (
    content: NotificationContent,
    trigger: ReminderTrigger,
  ): Promise<string | null> => scheduleReminderNotification({ ...content, sound }, trigger, channelId);

  const synced: SyncedReminderRow[] = [];

  // ----- Tasks -----
  if (prefs.tasks) {
    const tasks = await listTasks();
    for (const task of tasks) {
      if (task.completed || !task.dueDate || task.reminderMinutes === null) continue;
      const baseAt = combineDateAndTime(task.dueDate, task.dueTime ?? '09:00');
      const fireAt = baseAt - task.reminderMinutes * 60_000;
      if (fireAt <= now + 1500) continue;
      const id = await scheduleOne(
        privateContent(hideDetails, 'Task reminder', task.title, 'task'),
        { kind: 'date', at: fireAt },
      );
      if (id) {
        synced.push({
          title: task.title,
          body: 'Task reminder',
          triggerAt: fireAt,
          sourceType: 'task',
          sourceId: task.id,
          notificationId: id,
        });
      }
    }
  }

  // ----- Events -----
  if (prefs.events) {
    const events = await listEvents();
    for (const event of events) {
      if (event.reminderMinutes === null) continue;
      const offsetMs = event.reminderMinutes * 60_000;
      const isRecurring = event.recurrence !== 'none';
      const occurrenceStarts: number[] = [];
      if (isRecurring) {
        const occurrences = eventOccurrencesInRange(event, now - DAY_MS, now + EVENT_HORIZON_MS);
        for (const occ of occurrences) {
          occurrenceStarts.push(occ.occurrenceStart);
          if (occurrenceStarts.length >= MAX_OCCURRENCES_PER_EVENT) break;
        }
      } else if (event.startAt >= now - DAY_MS) {
        occurrenceStarts.push(event.startAt);
      }
      for (const occStart of occurrenceStarts) {
        const baseAt = event.allDay ? combineDateAndTime(toDateKey(occStart), '09:00') : occStart;
        const fireAt = baseAt - offsetMs;
        if (fireAt <= now + 1500) continue;
        const location = event.location ? ` · ${event.location}` : '';
        const content = privateContent(hideDetails, 'Event reminder', `${event.title}${location}`, 'event');
        const id = await scheduleOne(content, { kind: 'date', at: fireAt });
        if (id) {
          synced.push({
            title: event.title,
            body: event.location || 'Event reminder',
            triggerAt: fireAt,
            sourceType: 'event',
            sourceId: event.id,
            notificationId: id,
          });
        }
      }
    }
  }

  // ----- Habits -----
  if (prefs.habits) {
    const habits = await listHabits();
    for (const habit of habits) {
      if (!habit.reminderEnabled) continue;
      const time = parseTime(habit.reminderTime);
      if (!time) continue;
      const content = privateContent(hideDetails, 'Habit reminder', habit.name, 'habit');
      if (habit.frequency === 'daily') {
        const id = await scheduleOne(content, { kind: 'daily', hour: time.hour, minute: time.minute });
        if (id) {
          const next = new Date();
          next.setHours(time.hour, time.minute, 0, 0);
          if (next.getTime() <= now) next.setDate(next.getDate() + 1);
          synced.push({
            title: habit.name,
            body: 'Habit reminder',
            triggerAt: next.getTime(),
            sourceType: 'habit',
            sourceId: habit.id,
            notificationId: id,
          });
        }
      } else {
        for (const day of habit.targetDays) {
          // expo-notifications uses 1 = Sunday ... 7 = Saturday.
          const id = await scheduleOne(content, {
            kind: 'weekly',
            weekday: day + 1,
            hour: time.hour,
            minute: time.minute,
          });
          if (id) {
            const next = new Date();
            next.setHours(time.hour, time.minute, 0, 0);
            const diff = (day - next.getDay() + 7) % 7;
            next.setDate(next.getDate() + diff);
            if (next.getTime() <= now) next.setDate(next.getDate() + 7);
            synced.push({
              title: habit.name,
              body: 'Habit reminder',
              triggerAt: next.getTime(),
              sourceType: 'habit',
              sourceId: habit.id,
              notificationId: id,
            });
          }
        }
      }
    }
  }

  // ----- Goals -----
  if (prefs.goals) {
    const goals = await listGoals();
    for (const goal of goals) {
      if (!goal.reminderEnabled || !goal.deadline) continue;
      const fireAt = combineDateAndTime(goal.deadline, '09:00');
      if (fireAt <= now + 1500) continue;
      const content = privateContent(hideDetails, 'Goal deadline', `${goal.title} is due today.`, 'goal');
      const id = await scheduleOne(content, { kind: 'date', at: fireAt });
      if (id) {
        synced.push({
          title: goal.title,
          body: 'Goal deadline',
          triggerAt: fireAt,
          sourceType: 'goal',
          sourceId: goal.id,
          notificationId: id,
        });
      }
    }
  }

  // ----- Custom reminders -----
  const customs = await listCustomReminders();
  for (const reminder of customs) {
    if (!reminder.enabled) {
      if (reminder.notificationId) await setCustomReminderNotificationIds(reminder.id, []);
      continue;
    }
    const time = parseTime(reminder.timeOfDay);
    if (!time) {
      await setCustomReminderNotificationIds(reminder.id, []);
      continue;
    }
    const content = privateContent(
      hideDetails,
      reminder.title,
      reminder.body || 'Reminder',
      'custom',
    );
    const ids: string[] = [];
    if (reminder.repeatRule === 'none') {
      if (reminder.triggerAt > now + 1500) {
        const id = await scheduleOne(content, { kind: 'date', at: reminder.triggerAt });
        if (id) ids.push(id);
      }
    } else if (reminder.repeatRule === 'daily') {
      const id = await scheduleOne(content, { kind: 'daily', hour: time.hour, minute: time.minute });
      if (id) ids.push(id);
    } else {
      for (const day of reminder.repeatDays) {
        const id = await scheduleOne(content, {
          kind: 'weekly',
          weekday: day + 1,
          hour: time.hour,
          minute: time.minute,
        });
        if (id) ids.push(id);
      }
    }
    await setCustomReminderNotificationIds(reminder.id, ids);
  }

  await replaceSyncedReminders(synced);
  emitSyncCompleted();
  notifyListeners();
}

// ----- serialized execution with debouncing -----

let running: Promise<void> | null = null;
let pending = false;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

/** Runs a complete reschedule immediately, serializing overlapping requests. */
export async function syncRemindersNow(): Promise<void> {
  if (running) {
    pending = true;
    await running;
    return;
  }
  running = (async () => {
    try {
      await doSync();
    } catch {
      // Notification scheduling must never crash the app; it retries on the next data change.
    }
  })();
  await running;
  running = null;
  if (pending) {
    pending = false;
    await syncRemindersNow();
  }
}

/** Debounced reschedule used for bursts of database changes. */
export function requestReminderSync(delayMs = 650): void {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void syncRemindersNow();
  }, delayMs);
}

/**
 * Keeps scheduled local notifications in sync with the database and app foreground state.
 * Returns an unsubscribe function.
 */
export function startReminderAutoSync(): () => void {
  const unsubscribeData = subscribeData(() => requestReminderSync());
  const appStateSub = AppState.addEventListener('change', (state) => {
    if (state === 'active') requestReminderSync(250);
  });
  return () => {
    unsubscribeData();
    appStateSub.remove();
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  };
}
