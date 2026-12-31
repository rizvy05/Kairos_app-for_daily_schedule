import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useTheme } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { useFeedback } from '@/providers/FeedbackProvider';
import { StackScreen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { TextField } from '@/components/TextField';
import { Chip } from '@/components/Chip';
import { Button } from '@/components/Button';
import { SegmentedControl } from '@/components/SegmentedControl';
import { DateField, TimeField } from '@/components/FormPickers';
import { ErrorBanner, LoadingState } from '@/components/EmptyState';
import { AppText } from '@/components/AppText';
import { HABIT_DAYS, REMINDER_REPEATS } from '@/constants/options';
import {
  createCustomReminder,
  deleteCustomReminder,
  getCustomReminder,
  updateCustomReminder,
} from '@/repositories/remindersRepository';
import { getPermissionInfo, type PermissionInfo } from '@/services/notifications';
import { requestReminderSync } from '@/services/reminderSync';
import type { CustomReminderInput, Reminder, ReminderRepeat } from '@/types/models';
import { combineDateAndTime, splitTimestamp, toDateKey } from '@/utils/date';
import { errorMessage } from '@/utils/id';

const REPEAT_HINT: Record<ReminderRepeat, string> = {
  none: 'Fires once at the date and time you choose.',
  daily: 'Fires every day at this time, starting today or tomorrow.',
  weekly: 'Fires each selected weekday at this time.',
};

export function ReminderFormScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const params = useLocalSearchParams<{ id?: string }>();
  const reminderId = params.id ? Number(params.id) : null;
  const isEditing = reminderId !== null && Number.isFinite(reminderId);

  const { data, loading, error, refresh } = useQuery<Reminder | null>(
    () => (isEditing && reminderId !== null ? getCustomReminder(reminderId) : Promise.resolve(null)),
    [reminderId, isEditing],
  );

  const [initialized, setInitialized] = useState(false);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [dateKey, setDateKey] = useState<string | null>(toDateKey(new Date()));
  const [time, setTime] = useState<string | null>(() => {
    const next = new Date(Date.now() + 60 * 60 * 1000);
    return splitTimestamp(next.getTime()).time;
  });
  const [repeatRule, setRepeatRule] = useState<ReminderRepeat>('none');
  const [repeatDays, setRepeatDays] = useState<number[]>([]);
  const [permission, setPermission] = useState<PermissionInfo | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    void getPermissionInfo()
      .then(setPermission)
      .catch(() => setPermission(null));
  }, []);

  useEffect(() => {
    if (!data || initialized) return;
    const split = splitTimestamp(data.triggerAt);
    setTitle(data.title);
    setBody(data.body);
    setDateKey(split.dateKey);
    setTime(data.timeOfDay ?? split.time);
    setRepeatRule(data.repeatRule);
    setRepeatDays(data.repeatDays);
    setInitialized(true);
  }, [data, initialized]);

  const toggleDay = (day: number) => {
    setRepeatDays((prev) => (prev.includes(day) ? prev.filter((item) => item !== day) : [...prev, day].sort((a, b) => a - b)));
  };

  const handleSave = async () => {
    if (saving) return;
    setFormError(null);
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Give the reminder a title.');
      return;
    }
    if (!dateKey) {
      setFormError('Choose a date for the reminder.');
      return;
    }
    if (!time) {
      setFormError('Choose a time for the reminder.');
      return;
    }
    if (repeatRule === 'weekly' && repeatDays.length === 0) {
      setFormError('Choose at least one weekday for a weekly reminder.');
      return;
    }
    const triggerAt = combineDateAndTime(dateKey, time);
    if (repeatRule === 'none' && triggerAt <= Date.now() + 5000) {
      setFormError('Choose a date and time in the future for a one-time reminder.');
      return;
    }
    const input: CustomReminderInput = {
      title: cleanTitle,
      body: body.trim(),
      triggerAt,
      repeatRule,
      repeatDays: repeatRule === 'weekly' ? repeatDays : [],
    };
    setSaving(true);
    try {
      if (isEditing && reminderId !== null) {
        await updateCustomReminder(reminderId, input);
      } else {
        await createCustomReminder(input);
      }
      requestReminderSync(60);
      toast(isEditing ? 'Reminder updated.' : 'Reminder saved.', 'success');
      if (router.canGoBack()) router.back();
      else router.replace('/reminders' as Href);
    } catch (e) {
      setFormError(errorMessage(e, 'Could not save this reminder.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!isEditing || reminderId === null) return;
    const ok = await confirm({
      title: 'Delete reminder?',
      message: `“${title.trim() || 'This reminder'}” will be removed and its notification cancelled.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteCustomReminder(reminderId);
      requestReminderSync(60);
      toast('Reminder deleted.', 'success');
      if (router.canGoBack()) router.back();
      else router.replace('/reminders' as Href);
    } catch (e) {
      toast(errorMessage(e, 'Could not delete this reminder.'), 'error');
    }
  };

  if (isEditing && loading && !data) {
    return (
      <StackScreen title="Edit reminder">
        <Card>
          <LoadingState label="Loading reminder…" />
        </Card>
      </StackScreen>
    );
  }

  if (isEditing && !loading && !error && !data) {
    return (
      <StackScreen title="Reminder not found">
        <Card>
          <AppText variant="body" color="secondary">
            This reminder no longer exists. It may have been deleted.
          </AppText>
          <Button label="Back to reminders" onPress={() => router.replace('/reminders' as Href)} style={{ marginTop: 14 }} />
        </Card>
      </StackScreen>
    );
  }

  const futurePreview =
    dateKey && time && repeatRule === 'none' && combineDateAndTime(dateKey, time) <= Date.now() + 5000
      ? 'This time has already passed. Pick a future date or time.'
      : null;

  return (
    <StackScreen
      title={isEditing ? 'Edit reminder' : 'New reminder'}
      subtitle={isEditing ? 'Changes reschedule the notification' : 'A local notification on this device'}
      footer={
        <Button
          label={isEditing ? 'Save changes' : 'Create reminder'}
          icon="checkmark-outline"
          size="lg"
          fullWidth
          loading={saving}
          disabled={saving}
          onPress={() => void handleSave()}
        />
      }>
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

      {permission && permission.status !== 'granted' ? (
        <Card padding={theme.layout.compact ? 12 : 14}>
          <View style={styles.noticeRow}>
            <Ionicons name="notifications-outline" size={18} color={colors.warning} />
            <View style={styles.flex}>
              <AppText variant="small" weight="600">
                Notifications are not allowed yet
              </AppText>
              <AppText variant="caption" color="secondary" style={{ marginTop: 2 }}>
                You can still save this reminder. It will fire once notifications are allowed in Settings.
              </AppText>
            </View>
            <Button label="Settings" size="sm" variant="soft" onPress={() => router.push('/settings/notifications' as Href)} />
          </View>
        </Card>
      ) : null}

      {formError ? <ErrorBanner message={formError} /> : null}

      <Card>
        <View style={{ gap: 12 }}>
          <TextField
            label="Title"
            value={title}
            onChangeText={(value) => {
              setTitle(value);
              setFormError(null);
            }}
            placeholder="e.g. Call the dentist"
            maxLength={120}
            required
            autoFocus={!isEditing}
            returnKeyType="next"
          />
          <TextField
            label="Details"
            value={body}
            onChangeText={setBody}
            placeholder="Optional note shown in the notification"
            maxLength={500}
            multiline
            numberOfLines={2}
            hint="Keep it short — it appears on your lock screen unless hidden in Privacy settings."
          />
        </View>
      </Card>

      <Card>
        <AppText variant="label" color="secondary" style={{ marginBottom: 10 }}>
          When
        </AppText>
        <SegmentedControl
          options={REMINDER_REPEATS.map((item) => ({ value: item.value, label: item.label }))}
          value={repeatRule}
          onChange={(value) => {
            setRepeatRule(value);
            setFormError(null);
          }}
          accessibilityLabel="Reminder repeat"
        />
        <AppText variant="caption" color="muted" style={{ marginTop: 8, marginBottom: 12 }}>
          {REPEAT_HINT[repeatRule]}
        </AppText>

        <View style={{ gap: 12 }}>
          <DateField
            label={repeatRule === 'none' ? 'Date' : 'First day'}
            value={dateKey}
            onChange={(value) => {
              setDateKey(value);
              setFormError(null);
            }}
            placeholder="Select date"
            hint={repeatRule === 'none' ? undefined : 'Repeating reminders use only the time from this setup; the date is stored as the start reference.'}
          />
          <TimeField
            label="Time"
            value={time}
            onChange={(value) => {
              setTime(value);
              setFormError(null);
            }}
            placeholder="Select time"
          />
        </View>

        {futurePreview ? (
          <AppText variant="caption" color="danger" style={{ marginTop: 10 }}>
            {futurePreview}
          </AppText>
        ) : null}

        {repeatRule === 'weekly' ? (
          <View style={{ marginTop: 16 }}>
            <AppText variant="label" color="secondary" style={{ marginBottom: 8 }}>
              Repeat on
            </AppText>
            <View style={styles.dayRow}>
              {HABIT_DAYS.map((day) => (
                <Chip
                  key={day.value}
                  label={day.label}
                  size="sm"
                  selected={repeatDays.includes(day.value)}
                  onPress={() => toggleDay(day.value)}
                  accessibilityLabel={`${day.label}${repeatDays.includes(day.value) ? ' selected' : ''}`}
                />
              ))}
            </View>
            {repeatDays.length === 0 ? (
              <AppText variant="caption" color="muted" style={{ marginTop: 8 }}>
                Pick the weekdays this reminder should fire.
              </AppText>
            ) : null}
          </View>
        ) : null}
      </Card>

      <Card padding={theme.layout.compact ? 12 : 14}>
        <View style={styles.tipRow}>
          <Ionicons name="information-circle-outline" size={17} color={colors.muted} />
          <AppText variant="caption" color="secondary" style={styles.flex}>
            Reminders are scheduled locally on this device — nothing is sent to a server and no account is needed.
            Deliveries can be delayed by battery optimisation or Do Not Disturb.
          </AppText>
        </View>
      </Card>

      {isEditing ? (
        <Button label="Delete reminder" icon="trash-outline" variant="danger" onPress={() => void handleDelete()} fullWidth />
      ) : null}
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  noticeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tipRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  dayRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
