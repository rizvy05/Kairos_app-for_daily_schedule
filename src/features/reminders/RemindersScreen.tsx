import React, { useMemo } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useTheme } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { useSettings } from '@/providers/SettingsProvider';
import { useFeedback } from '@/providers/FeedbackProvider';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { StackScreen } from '@/components/Screen';
import { SectionTitle } from '@/components/SectionTitle';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/EmptyState';
import { FadeInView } from '@/components/Animated';
import { HABIT_DAYS, type IconName } from '@/constants/options';
import {
  deleteCustomReminder,
  listCustomReminders,
  listSyncedReminders,
  setCustomReminderEnabled,
} from '@/repositories/remindersRepository';
import type { Reminder, ReminderSource } from '@/types/models';
import { formatDateKey, formatTimeString, splitTimestamp } from '@/utils/date';
import { errorMessage } from '@/utils/id';

const SOURCE_META: Record<Exclude<ReminderSource, 'custom'>, { label: string; icon: IconName }> = {
  task: { label: 'Task', icon: 'checkbox-outline' },
  event: { label: 'Event', icon: 'calendar-outline' },
  habit: { label: 'Habit', icon: 'leaf-outline' },
  goal: { label: 'Goal', icon: 'flag-outline' },
};

interface RemindersData {
  custom: Reminder[];
  synced: Reminder[];
}

async function loadReminders(): Promise<RemindersData> {
  const [custom, synced] = await Promise.all([listCustomReminders(), listSyncedReminders()]);
  return { custom, synced };
}

export function describeReminder(reminder: Reminder): string {
  const time = formatTimeString(reminder.timeOfDay ?? splitTimestamp(reminder.triggerAt).time);
  if (reminder.repeatRule === 'daily') return `Every day · ${time}`;
  if (reminder.repeatRule === 'weekly') {
    const days = HABIT_DAYS.filter((day) => reminder.repeatDays.includes(day.value)).map((day) => day.label);
    if (days.length === 7) return `Every day · ${time}`;
    return `Weekly · ${days.join(', ') || 'No days'} · ${time}`;
  }
  return `Once · ${formatDateKey(splitTimestamp(reminder.triggerAt).dateKey, 'medium')} · ${time}`;
}

export function RemindersScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const { notifications } = useSettings();
  const { data, loading, refreshing, error, refresh } = useQuery(() => loadReminders(), []);

  const now = Date.now();
  const custom = data?.custom ?? [];
  const synced = data?.synced ?? [];

  const upcomingSynced = useMemo(
    () => synced.slice().sort((a, b) => a.triggerAt - b.triggerAt),
    [synced],
  );
  const activeCustomCount = custom.filter((item) => item.enabled).length;

  const handleToggle = async (reminder: Reminder, enabled: boolean) => {
    try {
      await setCustomReminderEnabled(reminder.id, enabled);
    } catch (e) {
      toast(errorMessage(e, 'Could not update this reminder.'), 'error');
    }
  };

  const handleDelete = async (reminder: Reminder) => {
    const ok = await confirm({
      title: 'Delete reminder?',
      message: `“${reminder.title}” will be removed and its notification cancelled.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteCustomReminder(reminder.id);
      toast('Reminder deleted.', 'success');
    } catch (e) {
      toast(errorMessage(e, 'Could not delete this reminder.'), 'error');
    }
  };

  return (
    <StackScreen
      title="Reminders"
      subtitle="Gentle nudges, scheduled on this device"
      refreshing={refreshing}
      onRefresh={refresh}
      right={
        <IconButton
          icon="add"
          accessibilityLabel="New reminder"
          backgroundColor={colors.primary}
          color={colors.onPrimary}
          onPress={() => router.push('/reminders/form' as Href)}
        />
      }>
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

      {!notifications.enabled ? (
        <Card padding={theme.layout.compact ? 12 : 14}>
          <View style={styles.noticeRow}>
            <Ionicons name="notifications-off-outline" size={18} color={colors.warning} />
            <View style={styles.flex}>
              <AppText variant="small" weight="600">
                Notifications are turned off
              </AppText>
              <AppText variant="caption" color="secondary" style={{ marginTop: 2 }}>
                Reminders are saved and scheduled, but nothing will ring until you enable notifications.
              </AppText>
            </View>
            <Button label="Open" size="sm" variant="soft" onPress={() => router.push('/settings/notifications' as Href)} />
          </View>
        </Card>
      ) : null}

      <View style={{ gap: 10 }}>
        <SectionTitle
          title="Your reminders"
          subtitle={
            custom.length > 0
              ? `${activeCustomCount} active of ${custom.length} custom reminder${custom.length === 1 ? '' : 's'}`
              : 'Anything you want to be nudged about'
          }
        />
        {loading && !data ? (
          <Card>
            <LoadingState label="Loading reminders…" />
          </Card>
        ) : custom.length === 0 ? (
          <Card>
            <EmptyState
              icon="alarm-outline"
              title="No custom reminders yet"
              message="Create a reminder for anything — medication, a call, a weekly review — and KAIROS will send a local notification on time."
              actionLabel="New reminder"
              onAction={() => router.push('/reminders/form' as Href)}
            />
          </Card>
        ) : (
          <FadeInView style={{ gap: 10 }}>
            {custom.map((reminder) => {
              const isPast = reminder.repeatRule === 'none' && reminder.triggerAt <= now;
              const enabled = reminder.enabled && !isPast;
              return (
                <Card
                  key={reminder.id}
                  padding={theme.layout.compact ? 12 : 15}
                  onPress={() => router.push(`/reminders/form?id=${reminder.id}` as Href)}
                  accessibilityLabel={`Edit reminder ${reminder.title}`}>
                  <View style={styles.reminderRow}>
                    <View
                      style={[
                        styles.reminderIcon,
                        {
                          backgroundColor: reminder.enabled && !isPast ? colors.primarySoft : colors.surfaceSecondary,
                          borderRadius: theme.radii.md,
                        },
                      ]}>
                      <Ionicons
                        name={
                          reminder.repeatRule === 'none'
                            ? 'alarm-outline'
                            : reminder.repeatRule === 'daily'
                              ? 'today-outline'
                              : 'repeat-outline'
                        }
                        size={19}
                        color={reminder.enabled && !isPast ? colors.primary : colors.muted}
                      />
                    </View>
                    <View style={styles.flex}>
                      <AppText
                        variant="body"
                        weight="600"
                        numberOfLines={1}
                        color={reminder.enabled && !isPast ? 'text' : 'secondary'}>
                        {reminder.title}
                      </AppText>
                      <AppText variant="caption" color="secondary" numberOfLines={1} style={{ marginTop: 2 }}>
                        {isPast ? 'Past · one-time reminder already passed' : describeReminder(reminder)}
                      </AppText>
                      {reminder.body ? (
                        <AppText variant="caption" color="muted" numberOfLines={2} style={{ marginTop: 2 }}>
                          {reminder.body}
                        </AppText>
                      ) : null}
                    </View>
                    <Switch
                      value={reminder.enabled && !isPast}
                      disabled={isPast}
                      onValueChange={(value) => void handleToggle(reminder, value)}
                      trackColor={{ false: colors.border, true: colors.primary }}
                      thumbColor={colors.card}
                      accessibilityLabel={`${reminder.enabled ? 'Disable' : 'Enable'} reminder ${reminder.title}`}
                    />
                    <IconButton
                      icon="trash-outline"
                      accessibilityLabel={`Delete reminder ${reminder.title}`}
                      size={32}
                      iconSize={16}
                      color={colors.muted}
                      backgroundColor="transparent"
                      onPress={() => void handleDelete(reminder)}
                    />
                  </View>
                </Card>
              );
            })}
          </FadeInView>
        )}
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle
          title="Scheduled from your plans"
          subtitle="Automatic reminders from tasks, events, habits and goals"
        />
        <Card padding={theme.layout.compact ? 12 : 15}>
          {upcomingSynced.length === 0 ? (
            <EmptyState
              compact
              icon="calendar-clear-outline"
              title="Nothing scheduled yet"
              message="Add a reminder time to a task or event, turn on a habit reminder, or enable a goal deadline reminder and it will appear here automatically."
            />
          ) : (
            upcomingSynced.map((reminder, index) => {
              const meta =
                reminder.sourceType === 'custom'
                  ? { label: 'Reminder', icon: 'alarm-outline' as IconName }
                  : SOURCE_META[reminder.sourceType];
              const fire = splitTimestamp(reminder.triggerAt);
              return (
                <View key={`synced-${reminder.id}-${reminder.notificationId ?? index}`}>
                  <View style={[styles.syncedRow, { paddingVertical: theme.layout.compact ? 8 : 10 }]}>
                    <View
                      style={[
                        styles.syncedIcon,
                        { backgroundColor: colors.surfaceSecondary, borderRadius: theme.radii.sm },
                      ]}>
                      <Ionicons name={meta.icon} size={16} color={colors.textSecondary} />
                    </View>
                    <View style={styles.flex}>
                      <AppText variant="small" weight="600" numberOfLines={1}>
                        {reminder.title}
                      </AppText>
                      <AppText variant="caption" color="secondary" numberOfLines={1}>
                        {meta.label} · {reminder.body}
                      </AppText>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <AppText variant="caption" weight="600" color="secondary">
                        {formatTimeString(fire.time)}
                      </AppText>
                      <AppText variant="caption" color="muted">
                        {formatDateKey(fire.dateKey, 'short')}
                      </AppText>
                    </View>
                  </View>
                  {index < upcomingSynced.length - 1 ? (
                    <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.divider }} />
                  ) : null}
                </View>
              );
            })
          )}
        </Card>
        <AppText variant="caption" color="muted">
          Automatic reminders refresh whenever you change a task, event, habit or goal. To change or remove one, edit the
          item it came from. Notification timing depends on your device&apos;s battery and do-not-disturb settings.
        </AppText>
      </View>
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  noticeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  reminderRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  reminderIcon: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  syncedRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  syncedIcon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
});
