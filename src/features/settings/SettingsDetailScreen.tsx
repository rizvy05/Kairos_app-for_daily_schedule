import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import Constants from 'expo-constants';
import { StackScreen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { AppText } from '@/components/AppText';
import { SwitchRow } from '@/components/SwitchRow';
import { Button } from '@/components/Button';
import { SectionTitle } from '@/components/SectionTitle';
import { TonePicker } from '@/components/TonePicker';
import { useSettings } from '@/providers/SettingsProvider';
import { useFeedback } from '@/providers/FeedbackProvider';
import {
  getPermissionInfo,
  requestPermission,
  sendTestNotification,
  type PermissionState,
} from '@/services/notifications';
import { REMINDER_TONE_OPTIONS, previewReminderTone } from '@/services/sounds';
import { requestReminderSync } from '@/services/reminderSync';
import { createBackupFile, shareBackupFile, pickBackupFile, restoreBackup, resetAllAppData } from '@/services/backup';
import type { NotificationPreferences } from '@/types/settings';

const PERMISSION_LABEL: Record<PermissionState | 'checking', string> = {
  checking: 'Checking...',
  granted: 'Granted',
  denied: 'Denied',
  undetermined: 'Not requested yet',
};

const NOTIFICATION_SWITCHES: {
  key: keyof Pick<
    NotificationPreferences,
    'tasks' | 'events' | 'habits' | 'goals' | 'focusComplete' | 'shieldComplete'
  >;
  title: string;
  description: string;
  icon: string;
}[] = [
  { key: 'tasks', title: 'Task reminders', description: 'Due tasks with a reminder time', icon: 'checkbox-outline' },
  { key: 'events', title: 'Calendar events', description: 'Upcoming events and meetings', icon: 'calendar-outline' },
  { key: 'habits', title: 'Habit reminders', description: 'Daily and weekly check-ins', icon: 'repeat-outline' },
  { key: 'goals', title: 'Goal reminders', description: 'Goal deadline notifications', icon: 'flag-outline' },
  { key: 'focusComplete', title: 'Focus completion', description: 'Focus and break timer alerts', icon: 'timer-outline' },
  {
    key: 'shieldComplete',
    title: 'Focus Shield completion',
    description: 'When a shielding session ends',
    icon: 'shield-checkmark-outline',
  },
];

export function SettingsDetailScreen({ page }: { page: 'notifications' | 'privacy' | 'about' }) {
  const { notifications, updateNotifications, privacy, updatePrivacy } = useSettings();
  const { toast, confirm } = useFeedback();
  const [permission, setPermission] = useState<PermissionState | 'checking'>('checking');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (page !== 'notifications') return;
    let cancelled = false;
    void getPermissionInfo().then((info) => {
      if (!cancelled) setPermission(info.status);
    });
    return () => {
      cancelled = true;
    };
  }, [page]);

  const title = ({ notifications: 'Notifications', privacy: 'Privacy & backup', about: 'About KAIROS' })[page];

  const updatePrefs = (patch: Partial<NotificationPreferences>) => {
    updateNotifications(patch);
    // Reminder schedules store the channel/sound, so re-register them after the new choice is persisted.
    requestReminderSync(500);
  };

  const handleRequestPermission = async () => {
    const result = await requestPermission();
    setPermission(result.status);
    toast(`Permission: ${result.status}`);
    if (result.status === 'granted') requestReminderSync(0);
  };

  const handleSendTest = async () => {
    const ok = await sendTestNotification(
      'KAIROS',
      'This is how your reminder ringtone sounds.',
      notifications.reminderTone,
    );
    toast(ok ? 'Test notification scheduled.' : 'Could not send test notification.');
  };

  const exportBackup = async () => {
    try {
      setBusy(true);
      const file = await createBackupFile();
      const ok = await shareBackupFile(file.uri);
      toast(ok ? 'Backup ready to share.' : 'Sharing is unavailable.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Backup failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const restore = async () => {
    try {
      const file = await pickBackupFile();
      if (!file) return;
      const ok = await confirm({
        title: 'Restore backup?',
        message: `Restore ${file.fileName}? Current data will be replaced.`,
        confirmLabel: 'Restore',
        destructive: true,
      });
      if (!ok) return;
      setBusy(true);
      await restoreBackup(file.payload);
      toast('Backup restored.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Restore failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    const ok = await confirm({
      title: 'Reset all data?',
      message:
        'This permanently deletes your local tasks, projects, habits, goals, events and focus history.',
      confirmLabel: 'Reset everything',
      destructive: true,
    });
    if (!ok) return;
    try {
      setBusy(true);
      await resetAllAppData();
      toast('KAIROS data reset.', 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Reset failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <StackScreen title={title} subtitle="Preferences are saved on this device">
      {page === 'notifications' ? (
        <>
          <View style={{ gap: 10 }}>
            <SectionTitle title="System permission" subtitle="KAIROS only sends local notifications from this device." />
            <Card>
              <View style={{ gap: 10 }}>
                <AppText
                  variant="label"
                  color={permission === 'granted' ? 'success' : permission === 'denied' ? 'warning' : 'secondary'}>
                  System permission: {PERMISSION_LABEL[permission]}
                </AppText>
                <Button
                  label="Request notification permission"
                  icon="notifications-outline"
                  variant="secondary"
                  onPress={() => void handleRequestPermission()}
                />
              </View>
            </Card>
          </View>

          <View style={{ gap: 10 }}>
            <SectionTitle title="Deliver alerts" subtitle="Choose which reminders and alerts you receive." />
            <Card>
              <SwitchRow
                title="Notifications enabled"
                description="Reminders and timer completion alerts"
                icon="notifications-outline"
                value={notifications.enabled}
                onValueChange={(value) => updatePrefs({ enabled: value })}
              />
              {NOTIFICATION_SWITCHES.map((item) => (
                <SwitchRow
                  key={item.key}
                  title={item.title}
                  description={item.description}
                  icon={item.icon}
                  value={notifications[item.key]}
                  onValueChange={(value) => {
                    const patch: Partial<NotificationPreferences> = {};
                    patch[item.key] = value;
                    updatePrefs(patch);
                  }}
                  disabled={!notifications.enabled}
                />
              ))}
            </Card>
          </View>

          <View style={{ gap: 10 }}>
            <SectionTitle title="Reminder ringtone" subtitle="Used for task, event, habit, goal and custom reminders." />
            <Card>
              <TonePicker
                value={notifications.reminderTone}
                options={REMINDER_TONE_OPTIONS}
                onChange={(tone) => updatePrefs({ reminderTone: tone })}
                onPreview={previewReminderTone}
              />
              <AppText variant="caption" color="muted" style={{ marginTop: 10 }}>
                Tap play to preview. Custom tones also ring for scheduled notifications when the app is in the
                background.
              </AppText>
            </Card>
          </View>

          <Button
            label="Send test notification"
            icon="notifications-outline"
            variant="secondary"
            onPress={() => void handleSendTest()}
            fullWidth
          />
        </>
      ) : null}

      {page === 'privacy' ? (
        <>
          <Card>
            <SwitchRow
              title="Hide notification details"
              description="Use generic text on your lock screen."
              value={privacy.hideNotificationDetails}
              onValueChange={(value) => {
                updatePrivacy({ hideNotificationDetails: value });
                requestReminderSync(500);
              }}
            />
          </Card>
          <Card>
            <AppText variant="subheading">Your data</AppText>
            <AppText variant="caption" color="secondary" style={{ marginTop: 4 }}>
              Create a portable JSON backup, restore a previous backup, or erase local app data.
            </AppText>
            <View style={{ gap: 10, marginTop: 12 }}>
              <Button label="Export backup" icon="download-outline" onPress={() => void exportBackup()} loading={busy} />
              <Button
                label="Restore backup"
                icon="cloud-upload-outline"
                variant="secondary"
                onPress={() => void restore()}
                disabled={busy}
              />
              <Button
                label="Reset all data"
                icon="trash-outline"
                variant="danger"
                onPress={() => void reset()}
                disabled={busy}
              />
            </View>
          </Card>
        </>
      ) : null}

      {page === 'about' ? (
        <Card>
          <View style={{ gap: 6 }}>
            <AppText variant="display">KAIROS</AppText>
            <AppText variant="subheading" color="primary">
              Own Your Moment.
            </AppText>
            <AppText variant="body" color="secondary">
              Version {Constants.expoConfig?.version ?? '1.0.0'}
            </AppText>
            <AppText variant="body" color="secondary">
              An offline-first personal productivity workspace. Your core information is stored locally on this
              device.
            </AppText>
            <AppText variant="caption" color="secondary">
              Native Android Focus Shield requires a custom development build and platform permission setup. Expo Go
              does not support native app blocking.
            </AppText>
          </View>
        </Card>
      ) : null}
    </StackScreen>
  );
}
