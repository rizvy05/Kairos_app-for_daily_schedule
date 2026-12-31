import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useTheme, readableOn, DATA_COLOR_DEFAULT } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { useFeedback } from '@/providers/FeedbackProvider';
import { StackScreen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { TextField } from '@/components/TextField';
import { SwitchRow } from '@/components/SwitchRow';
import { Chip } from '@/components/Chip';
import { Button } from '@/components/Button';
import { SegmentedControl } from '@/components/SegmentedControl';
import { ColorField, HabitIconField } from '@/components/Pickers';
import { TimeField } from '@/components/FormPickers';
import { ErrorBanner, LoadingState } from '@/components/EmptyState';
import { AppText } from '@/components/AppText';
import { HABIT_DAYS, HABIT_ICONS, HABIT_TYPE_META, asIconName, type IconName } from '@/constants/options';
import {
  createHabit,
  deleteHabit,
  getHabit,
  setHabitArchived,
  updateHabit,
} from '@/repositories/habitsRepository';
import type { HabitFrequency, HabitInput, HabitType } from '@/types/models';
import { errorMessage } from '@/utils/id';

const DEFAULT_ICON: IconName = HABIT_ICONS[0];

export function HabitFormScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const params = useLocalSearchParams<{ id?: string }>();
  const habitId = params.id ? Number(params.id) : null;
  const isEditing = habitId !== null && Number.isFinite(habitId);

  const { data, loading, error, refresh } = useQuery(
    async () => (isEditing && habitId !== null ? { habit: await getHabit(habitId) } : { habit: null }),
    [habitId, isEditing],
  );

  const [initialized, setInitialized] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<HabitType>('build');
  const [icon, setIcon] = useState<IconName>(DEFAULT_ICON);
  const [color, setColor] = useState<string>(DATA_COLOR_DEFAULT);
  const [frequency, setFrequency] = useState<HabitFrequency>('daily');
  const [targetDays, setTargetDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState<string | null>('09:00');
  const [notes, setNotes] = useState('');
  const [archived, setArchived] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!data || initialized) return;
    const habit = data.habit;
    if (habit) {
      setName(habit.name);
      setType(habit.type);
      setIcon(asIconName(habit.icon, DEFAULT_ICON));
      setColor(habit.color);
      setFrequency(habit.frequency);
      setTargetDays(habit.targetDays.length > 0 ? habit.targetDays : [1, 2, 3, 4, 5]);
      setReminderEnabled(habit.reminderEnabled);
      setReminderTime(habit.reminderTime ?? '09:00');
      setNotes(habit.notes);
      setArchived(habit.archived);
    }
    setInitialized(true);
  }, [data, initialized]);

  const toggleDay = (day: number) => {
    setTargetDays((prev) =>
      prev.includes(day) ? prev.filter((item) => item !== day) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const handleSave = async () => {
    if (saving) return;
    setFormError(null);
    const cleanName = name.trim();
    if (!cleanName) {
      setFormError('Give your habit a name.');
      return;
    }
    if (frequency === 'weekly' && targetDays.length === 0) {
      setFormError('Choose at least one weekday for a weekly habit.');
      return;
    }
    if (reminderEnabled && !reminderTime) {
      setFormError('Choose a reminder time, or turn the reminder off.');
      return;
    }
    const input: HabitInput = {
      name: cleanName,
      icon,
      color,
      type,
      frequency,
      targetDays: frequency === 'weekly' ? targetDays : [0, 1, 2, 3, 4, 5, 6],
      reminderEnabled,
      reminderTime: reminderEnabled ? reminderTime : null,
      notes: notes.trim(),
    };
    setSaving(true);
    try {
      if (isEditing && habitId !== null) {
        await updateHabit(habitId, input);
        toast('Habit updated.', 'success');
        if (router.canGoBack()) router.back();
        else router.replace(`/habits/${habitId}` as Href);
      } else {
        const id = await createHabit(input);
        toast('Habit created.', 'success');
        router.replace(`/habits/${id}` as Href);
      }
    } catch (e) {
      setFormError(errorMessage(e, 'Could not save this habit.'));
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!isEditing || habitId === null) return;
    try {
      await setHabitArchived(habitId, !archived);
      setArchived(!archived);
      toast(!archived ? 'Habit archived. Its history is kept.' : 'Habit restored.', 'success');
    } catch (e) {
      toast(errorMessage(e, 'Could not update this habit.'), 'error');
    }
  };

  const handleDelete = async () => {
    if (!isEditing || habitId === null) return;
    const ok = await confirm({
      title: 'Delete habit?',
      message: `“${name.trim() || 'This habit'}” and all of its completion history will be permanently removed.`,
      confirmLabel: 'Delete habit',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteHabit(habitId);
      toast('Habit deleted.', 'success');
      router.replace('/(tabs)/habits' as Href);
    } catch (e) {
      toast(errorMessage(e, 'Could not delete this habit.'), 'error');
    }
  };

  if (isEditing && loading && !data) {
    return (
      <StackScreen title="Edit habit">
        <Card>
          <LoadingState label="Loading habit…" />
        </Card>
      </StackScreen>
    );
  }

  if (isEditing && !loading && !error && !data?.habit) {
    return (
      <StackScreen title="Habit not found">
        <Card>
          <AppText variant="body" color="secondary">
            This habit no longer exists. It may have been deleted from another screen.
          </AppText>
          <Button label="Back to habits" onPress={() => router.replace('/(tabs)/habits' as Href)} style={{ marginTop: 14 }} />
        </Card>
      </StackScreen>
    );
  }

  return (
    <StackScreen
      title={isEditing ? 'Edit habit' : 'New habit'}
      subtitle={isEditing ? 'Changes apply from today onward' : 'Small actions, repeated deliberately'}
      refreshing={false}
      onRefresh={refresh}
      footer={
        <Button
          label={isEditing ? 'Save changes' : 'Create habit'}
          icon="checkmark-outline"
          size="lg"
          fullWidth
          loading={saving}
          disabled={saving}
          onPress={() => void handleSave()}
        />
      }>
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
      {formError ? <ErrorBanner message={formError} /> : null}

      <Card>
        <View style={{ gap: 14 }}>
          <View style={[styles.previewRow]}>
            <View style={[styles.previewIcon, { backgroundColor: color, borderRadius: theme.radii.lg }]}>
              <Ionicons name={icon} size={26} color={readableOn(color)} />
            </View>
            <View style={styles.flex}>
              <AppText variant="label" color="secondary">
                Preview
              </AppText>
              <AppText variant="subheading" numberOfLines={1}>
                {name.trim() || 'Your new habit'}
              </AppText>
              <AppText variant="caption" color="secondary" numberOfLines={1}>
                {HABIT_TYPE_META[type].label}
              </AppText>
            </View>
          </View>
          <TextField
            label="Habit name"
            value={name}
            onChangeText={(value) => {
              setName(value);
              setFormError(null);
            }}
            placeholder="e.g. Read 20 pages"
            maxLength={80}
            required
            autoFocus={!isEditing}
          />
          <View style={{ gap: 8 }}>
            <AppText variant="label" color="secondary">
              Intent
            </AppText>
            <View style={styles.chipWrap}>
              {(Object.keys(HABIT_TYPE_META) as HabitType[]).map((key) => {
                const meta = HABIT_TYPE_META[key];
                const selected = type === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => setType(key)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    accessibilityLabel={meta.label}
                    style={({ pressed }) => [
                      styles.typeCard,
                      {
                        flex: 1,
                        backgroundColor: selected ? colors.primarySoft : colors.surfaceSecondary,
                        borderColor: selected ? colors.primary : colors.border,
                        borderRadius: theme.radii.md,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}>
                    <Ionicons name={meta.icon} size={18} color={selected ? colors.primary : colors.textSecondary} />
                    <View style={styles.flex}>
                      <AppText variant="small" weight="700" color={selected ? 'primary' : 'text'}>
                        {meta.label}
                      </AppText>
                      <AppText variant="caption" color="secondary" numberOfLines={1}>
                        {meta.hint}
                      </AppText>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </Card>

      <Card>
        <View style={{ gap: 14 }}>
          <AppText variant="subheading">Look</AppText>
          <HabitIconField label="Icon" value={icon} onChange={setIcon} />
          <ColorField label="Colour" value={color} onChange={setColor} />
        </View>
      </Card>

      <Card>
        <View style={{ gap: 14 }}>
          <AppText variant="subheading">Schedule</AppText>
          <SegmentedControl
            options={[
              { value: 'daily', label: 'Every day' },
              { value: 'weekly', label: 'Specific days' },
            ]}
            value={frequency}
            onChange={(value) => {
              setFrequency(value);
              setFormError(null);
            }}
            accessibilityLabel="Habit frequency"
          />
          {frequency === 'weekly' ? (
            <View style={{ gap: 8 }}>
              <AppText variant="label" color="secondary">
                Repeat on
              </AppText>
              <View style={styles.dayRow}>
                {HABIT_DAYS.map((day) => (
                  <Chip
                    key={day.value}
                    label={day.label}
                    size="sm"
                    selected={targetDays.includes(day.value)}
                    onPress={() => {
                      toggleDay(day.value);
                      setFormError(null);
                    }}
                    accessibilityLabel={`${day.label}${targetDays.includes(day.value) ? ' selected' : ''}`}
                  />
                ))}
              </View>
              <AppText variant="caption" color="muted">
                Streaks only count the weekdays you choose. Other days are rest days and never break a streak.
              </AppText>
            </View>
          ) : (
            <AppText variant="caption" color="muted">
              Every day counts toward this habit. You can switch to specific weekdays at any time.
            </AppText>
          )}
        </View>
      </Card>

      <Card>
        <View style={{ gap: 10 }}>
          <SwitchRow
            title="Daily reminder"
            description="A local notification on the days this habit is scheduled"
            icon="notifications-outline"
            value={reminderEnabled}
            onValueChange={setReminderEnabled}
          />
          {reminderEnabled ? (
            <TimeField
              label="Reminder time"
              value={reminderTime}
              onChange={(value) => {
                setReminderTime(value);
                setFormError(null);
              }}
              placeholder="Select time"
              hint="Delivered by your device. Make sure notifications are allowed in Settings."
            />
          ) : null}
        </View>
      </Card>

      <Card>
        <TextField
          label="Notes"
          value={notes}
          onChangeText={setNotes}
          placeholder="Why this habit matters, or a cue that helps you keep it"
          multiline
          maxLength={1000}
        />
      </Card>

      {isEditing ? (
        <View style={{ gap: 10 }}>
          <Button
            label={archived ? 'Restore habit' : 'Archive habit'}
            icon={archived ? 'refresh-outline' : 'archive-outline'}
            variant="secondary"
            onPress={() => void handleArchive()}
            fullWidth
          />
          <Button label="Delete habit" icon="trash-outline" variant="danger" onPress={() => void handleDelete()} fullWidth />
        </View>
      ) : null}
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  previewIcon: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 10,
    minWidth: 140,
  },
  dayRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
