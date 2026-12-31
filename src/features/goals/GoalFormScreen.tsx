import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useTheme } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { useFeedback } from '@/providers/FeedbackProvider';
import { StackScreen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { TextField } from '@/components/TextField';
import { SwitchRow } from '@/components/SwitchRow';
import { Chip } from '@/components/Chip';
import { Button } from '@/components/Button';
import { IconButton } from '@/components/IconButton';
import { DateField } from '@/components/FormPickers';
import { ErrorBanner, LoadingState } from '@/components/EmptyState';
import { AppText } from '@/components/AppText';
import { GOAL_CATEGORIES } from '@/constants/options';
import { createGoal, deleteGoal, getGoal, updateGoal } from '@/repositories/goalsRepository';
import type { GoalCategory, GoalInput } from '@/types/models';
import { dateKeyStartMs } from '@/utils/date';
import { errorMessage } from '@/utils/id';

interface DraftMilestone {
  key: string;
  title: string;
  completed: boolean;
}

export function GoalFormScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const params = useLocalSearchParams<{ id?: string }>();
  const goalId = params.id ? Number(params.id) : null;
  const isEditing = goalId !== null && Number.isFinite(goalId);

  const { data, loading, error, refresh } = useQuery(async () => {
    if (!isEditing || goalId === null) return { goal: null };
    return { goal: await getGoal(goalId) };
  }, [goalId, isEditing]);

  const [initialized, setInitialized] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<GoalCategory>('personal');
  const [targetText, setTargetText] = useState('100');
  const [currentText, setCurrentText] = useState('0');
  const [unit, setUnit] = useState('%');
  const [startDate, setStartDate] = useState<string | null>(null);
  const [deadline, setDeadline] = useState<string | null>(null);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [milestones, setMilestones] = useState<DraftMilestone[]>([]);
  const [newMilestone, setNewMilestone] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!data || initialized) return;
    if (data.goal) {
      const goal = data.goal;
      setTitle(goal.title);
      setDescription(goal.description);
      setCategory(goal.category);
      setTargetText(String(goal.targetValue));
      setCurrentText(String(goal.currentValue));
      setUnit(goal.unit);
      setStartDate(goal.startDate);
      setDeadline(goal.deadline);
      setReminderEnabled(goal.reminderEnabled);
      setMilestones(goal.milestones.map((milestone) => ({ key: `m-${milestone.id}`, title: milestone.title, completed: milestone.completed })));
    }
    setInitialized(true);
  }, [data, initialized]);

  const addMilestone = () => {
    const text = newMilestone.trim();
    if (!text) return;
    setMilestones((prev) => [...prev, { key: `new-${Date.now()}-${prev.length}`, title: text, completed: false }]);
    setNewMilestone('');
  };

  const handleSave = async () => {
    setFormError(null);
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Give your goal a title.');
      return;
    }
    const targetValue = Number(targetText.replace(',', '.'));
    const currentValue = Number(currentText.replace(',', '.'));
    if (!Number.isFinite(targetValue) || targetValue <= 0) {
      setFormError('Target value must be a number greater than zero.');
      return;
    }
    if (!Number.isFinite(currentValue) || currentValue < 0) {
      setFormError('Current progress must be zero or more.');
      return;
    }
    if (currentValue > targetValue) {
      setFormError('Current progress cannot be greater than the target value.');
      return;
    }
    if (startDate && deadline && deadline < startDate) {
      setFormError('The deadline cannot be before the start date.');
      return;
    }
    const input: GoalInput = {
      title: cleanTitle,
      description: description.trim(),
      category,
      targetValue,
      currentValue,
      unit: unit.trim() || '%',
      startDate,
      deadline,
      reminderEnabled: reminderEnabled && deadline !== null,
      milestones: milestones.map((milestone) => ({ title: milestone.title, completed: milestone.completed })),
    };
    setSaving(true);
    try {
      if (isEditing && goalId !== null) {
        await updateGoal(goalId, input);
        toast('Goal updated.', 'success');
      } else {
        await createGoal(input);
        toast('Goal created.', 'success');
      }
      if (router.canGoBack()) router.back();
      else router.replace('/goals' as Href);
    } catch (e) {
      setFormError(errorMessage(e, 'Could not save this goal.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!isEditing || goalId === null) return;
    const ok = await confirm({
      title: 'Delete goal?',
      message: `“${title || 'This goal'}” and its milestones will be permanently removed.`,
      confirmLabel: 'Delete goal',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteGoal(goalId);
      toast('Goal deleted.', 'success');
      router.replace('/goals' as Href);
    } catch (e) {
      toast(errorMessage(e, 'Could not delete this goal.'), 'error');
    }
  };

  return (
    <StackScreen title={isEditing ? 'Edit goal' : 'New goal'} subtitle="Define what success looks like" refreshing={false} onRefresh={refresh}>
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
      {loading && !data ? (
        <Card>
          <LoadingState />
        </Card>
      ) : (
        <>
          <Card>
            <View style={{ gap: 14 }}>
              <TextField label="Goal title" value={title} onChangeText={setTitle} placeholder="e.g. Read 24 books" required maxLength={120} />
              <TextField
                label="Why it matters"
                value={description}
                onChangeText={setDescription}
                placeholder="A short note to your future self"
                multiline
                maxLength={2000}
              />
              <View style={{ gap: 8 }}>
                <AppText variant="label" color="secondary">
                  Category
                </AppText>
                <View style={styles.chipWrap}>
                  {GOAL_CATEGORIES.map((item) => (
                    <Chip
                      key={item.value}
                      label={item.label}
                      icon={item.icon}
                      color={item.color}
                      selected={category === item.value}
                      onPress={() => setCategory(item.value)}
                    />
                  ))}
                </View>
              </View>
            </View>
          </Card>

          <Card>
            <View style={{ gap: 14 }}>
              <AppText variant="subheading">Measurement</AppText>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TextField
                  containerStyle={{ flex: 1 }}
                  label="Target"
                  value={targetText}
                  onChangeText={setTargetText}
                  keyboardType="decimal-pad"
                  placeholder="100"
                  required
                />
                <TextField
                  containerStyle={{ flex: 1 }}
                  label="Current"
                  value={currentText}
                  onChangeText={setCurrentText}
                  keyboardType="decimal-pad"
                  placeholder="0"
                />
              </View>
              <TextField
                label="Unit"
                value={unit}
                onChangeText={setUnit}
                placeholder="%, books, km, pages…"
                maxLength={12}
                hint="Examples: %, pages, sessions, km, saved."
              />
              <AppText variant="caption" color="muted">
                You can update current progress any time from the goal screen.
              </AppText>
            </View>
          </Card>

          <Card>
            <View style={{ gap: 14 }}>
              <AppText variant="subheading">Timeline</AppText>
              <DateField label="Start date" value={startDate} onChange={setStartDate} allowClear placeholder="No start date" />
              <DateField
                label="Deadline"
                value={deadline}
                onChange={(next) => {
                  setDeadline(next);
                  if (!next) setReminderEnabled(false);
                }}
                allowClear
                placeholder="No deadline"
                minimumDate={startDate ? new Date(dateKeyStartMs(startDate)) : undefined}
              />
              <SwitchRow
                title="Deadline reminder"
                description={deadline ? 'Notify on the morning of your deadline' : 'Add a deadline to enable a reminder'}
                icon="notifications-outline"
                value={reminderEnabled}
                onValueChange={setReminderEnabled}
                disabled={!deadline}
              />
            </View>
          </Card>

          <Card>
            <View style={{ gap: 12 }}>
              <AppText variant="subheading">Milestones</AppText>
              {milestones.length === 0 ? (
                <AppText variant="caption" color="muted">
                  Break the goal into checkpoints (optional).
                </AppText>
              ) : (
                milestones.map((milestone, index) => (
                  <View key={milestone.key} style={styles.milestoneRow}>
                    <Pressable
                      onPress={() =>
                        setMilestones((prev) =>
                          prev.map((item, i) => (i === index ? { ...item, completed: !item.completed } : item)),
                        )
                      }
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: milestone.completed }}
                      accessibilityLabel={`Toggle milestone ${milestone.title}`}
                      hitSlop={8}
                      style={[
                        styles.check,
                        {
                          borderColor: milestone.completed ? theme.colors.primary : theme.colors.border,
                          backgroundColor: milestone.completed ? theme.colors.primary : 'transparent',
                        },
                      ]}>
                      {milestone.completed ? <Ionicons name="checkmark" size={13} color={theme.colors.onPrimary} /> : null}
                    </Pressable>
                    <AppText
                      variant="small"
                      style={[
                        styles.flex,
                        milestone.completed ? { textDecorationLine: 'line-through', color: theme.colors.muted } : undefined,
                      ]}>
                      {milestone.title}
                    </AppText>
                    <IconButton
                      icon="close-outline"
                      accessibilityLabel={`Remove milestone ${milestone.title}`}
                      size={30}
                      iconSize={16}
                      color={theme.colors.muted}
                      backgroundColor="transparent"
                      onPress={() => setMilestones((prev) => prev.filter((_, i) => i !== index))}
                    />
                  </View>
                ))
              )}
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
                <TextField
                  containerStyle={{ flex: 1 }}
                  value={newMilestone}
                  onChangeText={setNewMilestone}
                  placeholder="Add a milestone…"
                  maxLength={100}
                  returnKeyType="done"
                  onSubmitEditing={addMilestone}
                />
                <Button label="Add" icon="add-outline" variant="soft" onPress={addMilestone} disabled={!newMilestone.trim()} />
              </View>
            </View>
          </Card>

          {formError ? <ErrorBanner message={formError} /> : null}
          <Button
            label={isEditing ? 'Save changes' : 'Create goal'}
            icon="checkmark-outline"
            size="lg"
            onPress={() => void handleSave()}
            loading={saving}
            fullWidth
          />
          {isEditing ? (
            <Button label="Delete goal" icon="trash-outline" variant="danger" onPress={() => void handleDelete()} fullWidth />
          ) : null}
        </>
      )}
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  milestoneRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 38 },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
