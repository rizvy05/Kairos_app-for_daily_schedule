import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useTheme } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { useFeedback } from '@/providers/FeedbackProvider';
import { StackScreen } from '@/components/Screen';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { IconButton } from '@/components/IconButton';
import { ProgressBar, RingProgress } from '@/components/Progress';
import { TextField } from '@/components/TextField';
import { ErrorBanner, LoadingState } from '@/components/EmptyState';
import { AppText } from '@/components/AppText';
import { SectionTitle } from '@/components/SectionTitle';
import { goalCategoryMeta } from '@/constants/options';
import {
  getGoal,
  setMilestoneCompleted,
  updateGoalProgress,
} from '@/repositories/goalsRepository';
import type { Goal } from '@/types/models';
import { differenceInCalendarDays, formatDateKey, toDateKey } from '@/utils/date';
import { errorMessage } from '@/utils/id';

function formatValue(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
}

export function GoalDetailScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const { toast } = useFeedback();
  const params = useLocalSearchParams<{ id?: string }>();
  const goalId = Number(params.id);
  const { data: goal, loading, refreshing, error, refresh } = useQuery<Goal | null>(
    () => (Number.isFinite(goalId) ? getGoal(goalId) : Promise.resolve(null)),
    [goalId],
  );

  const [progressText, setProgressText] = useState('');
  const [savingProgress, setSavingProgress] = useState(false);

  useEffect(() => {
    if (goal) setProgressText(String(goal.currentValue));
  }, [goal?.id, goal?.currentValue]);

  const ratio = goal && goal.targetValue > 0 ? Math.max(0, Math.min(1, goal.currentValue / goal.targetValue)) : 0;
  const achieved = ratio >= 1;
  const todayKey = toDateKey(new Date());
  const daysLeft = goal?.deadline ? differenceInCalendarDays(goal.deadline, todayKey) : null;
  const step = useMemo(() => {
    if (!goal) return 1;
    const target = goal.targetValue;
    if (target <= 10) return 1;
    if (target <= 100) return 5;
    if (target <= 1000) return 25;
    return Math.max(1, Math.round((target * 0.05) / 10) * 10);
  }, [goal]);

  if (loading && !goal) {
    return (
      <StackScreen title="Goal" refreshing={false} onRefresh={refresh}>
        <Card>
          <LoadingState label="Loading goal…" />
        </Card>
      </StackScreen>
    );
  }

  if (!goal) {
    return (
      <StackScreen title="Goal" refreshing={refreshing} onRefresh={refresh}>
        {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
        <Card>
          <AppText variant="subheading">Goal not found</AppText>
          <AppText variant="small" color="secondary" style={{ marginTop: 6 }}>
            This goal may have been deleted.
          </AppText>
          <Button label="Back to goals" onPress={() => router.replace('/goals' as Href)} style={{ marginTop: 14 }} />
        </Card>
      </StackScreen>
    );
  }

  const meta = goalCategoryMeta(goal.category);

  const applyProgress = async (nextValue: number, successMessage: string) => {
    if (!Number.isFinite(nextValue)) {
      toast('Enter a valid number for progress.', 'error');
      return;
    }
    setSavingProgress(true);
    try {
      await updateGoalProgress(goal.id, nextValue);
      toast(successMessage, 'success');
    } catch (e) {
      toast(errorMessage(e, 'Could not update progress.'), 'error');
    } finally {
      setSavingProgress(false);
    }
  };

  const parsed = Number(progressText.replace(',', '.'));
  const progressChanged = Number.isFinite(parsed) && Math.abs(parsed - goal.currentValue) > 0.0001;

  const handleMilestone = async (milestoneId: number, completed: boolean) => {
    try {
      await setMilestoneCompleted(milestoneId, completed);
    } catch (e) {
      toast(errorMessage(e, 'Could not update this milestone.'), 'error');
    }
  };

  const milestoneCount = goal.milestones.length;
  const milestonesDone = goal.milestones.filter((milestone) => milestone.completed).length;

  return (
    <StackScreen
      title="Goal"
      subtitle={meta.label}
      refreshing={refreshing}
      onRefresh={refresh}
      right={<IconButton icon="create-outline" accessibilityLabel="Edit goal" onPress={() => router.push(`/goals/form?id=${goal.id}` as Href)} />}>
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

      <Card>
        <View style={styles.hero}>
          <RingProgress
            progress={ratio}
            size={136}
            strokeWidth={11}
            color={meta.color}
            label={`${Math.round(ratio * 100)}%`}
            sublabel="complete"
          />
          <View style={styles.flex}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={[styles.iconBadge, { backgroundColor: meta.color, borderRadius: theme.radii.md }]}>
                <Ionicons name={meta.icon} size={18} color={colors.card} />
              </View>
              <Chip label={meta.label} size="sm" color={meta.color} />
            </View>
            <AppText variant="heading" style={{ marginTop: 10 }}>
              {goal.title}
            </AppText>
            <AppText variant="small" color="secondary" style={{ marginTop: 4 }}>
              {formatValue(goal.currentValue)} of {formatValue(goal.targetValue)} {goal.unit}
            </AppText>
          </View>
        </View>
        {goal.description ? (
          <AppText variant="body" color="secondary" style={{ marginTop: 14 }}>
            {goal.description}
          </AppText>
        ) : null}
        <View style={styles.metaRow}>
          {goal.startDate ? (
            <View style={styles.metaItem}>
              <Ionicons name="play-outline" size={14} color={colors.muted} />
              <AppText variant="caption" color="secondary">
                Started {formatDateKey(goal.startDate, 'medium')}
              </AppText>
            </View>
          ) : null}
          {goal.deadline ? (
            <View style={styles.metaItem}>
              <Ionicons name="flag-outline" size={14} color={colors.muted} />
              <AppText variant="caption" color={daysLeft !== null && daysLeft < 0 && !achieved ? 'danger' : 'secondary'}>
                {achieved
                  ? `Deadline ${formatDateKey(goal.deadline, 'medium')}`
                  : daysLeft === null
                    ? formatDateKey(goal.deadline, 'medium')
                    : daysLeft < 0
                      ? `${Math.abs(daysLeft)} day${Math.abs(daysLeft) === 1 ? '' : 's'} overdue`
                      : daysLeft === 0
                        ? 'Due today'
                        : `${daysLeft} day${daysLeft === 1 ? '' : 's'} left`}
              </AppText>
            </View>
          ) : null}
          {goal.reminderEnabled && goal.deadline ? (
            <View style={styles.metaItem}>
              <Ionicons name="notifications-outline" size={14} color={colors.muted} />
              <AppText variant="caption" color="secondary">
                Reminder on deadline
              </AppText>
            </View>
          ) : null}
        </View>
      </Card>

      <Card>
        <View style={{ gap: 12 }}>
          <SectionTitle title="Update progress" subtitle="Adjust manually whenever something changes" />
          <View style={styles.stepRow}>
            <Pressable
              onPress={() => setProgressText(String(Math.max(0, goal.currentValue - step)))}
              accessibilityRole="button"
              accessibilityLabel={`Decrease by ${step}`}
              style={[styles.stepBtn, { backgroundColor: colors.surfaceSecondary, borderRadius: theme.radii.sm }]}>
              <Ionicons name="remove" size={18} color={colors.text} />
            </Pressable>
            <View style={styles.flex}>
              <TextField
                value={progressText}
                onChangeText={setProgressText}
                keyboardType="decimal-pad"
                placeholder={String(goal.currentValue)}
                accessibilityLabel={`Current progress in ${goal.unit}`}
              />
            </View>
            <Pressable
              onPress={() => setProgressText(String(Math.min(goal.targetValue, goal.currentValue + step)))}
              accessibilityRole="button"
              accessibilityLabel={`Increase by ${step}`}
              style={[styles.stepBtn, { backgroundColor: colors.surfaceSecondary, borderRadius: theme.radii.sm }]}>
              <Ionicons name="add" size={18} color={colors.text} />
            </Pressable>
          </View>
          <View style={styles.quickRow}>
            <Button
              label={`-${step}`}
              size="sm"
              variant="secondary"
              onPress={() => void applyProgress(goal.currentValue - step, 'Progress updated.')}
              disabled={goal.currentValue <= 0 || savingProgress}
              style={{ flex: 1 }}
            />
            <Button
              label="Save progress"
              size="sm"
              icon="checkmark-outline"
              onPress={() => void applyProgress(parsed, 'Progress updated.')}
              disabled={!progressChanged || savingProgress}
              loading={savingProgress}
              style={{ flex: 1.4 }}
            />
            <Button
              label={`+${step}`}
              size="sm"
              variant="soft"
              onPress={() => void applyProgress(goal.currentValue + step, 'Progress updated.')}
              disabled={goal.currentValue >= goal.targetValue || savingProgress}
              style={{ flex: 1 }}
            />
          </View>
          {!achieved ? (
            <Button
              label="Mark as achieved"
              icon="trophy-outline"
              variant="success"
              size="sm"
              onPress={() => void applyProgress(goal.targetValue, 'Goal achieved. Congratulations!')}
              disabled={savingProgress}
            />
          ) : (
            <View style={[styles.achievedBanner, { backgroundColor: colors.successSoft, borderRadius: theme.radii.md }]}>
              <Ionicons name="trophy-outline" size={18} color={colors.success} />
              <AppText variant="small" color="success" style={{ flex: 1, fontWeight: '600' }}>
                Goal achieved — take a moment to appreciate it.
              </AppText>
            </View>
          )}
          <ProgressBar progress={ratio} color={meta.color} />
        </View>
      </Card>

      <Card>
        <View style={{ gap: 10 }}>
          <SectionTitle
            title="Milestones"
            subtitle={milestoneCount === 0 ? 'No milestones yet' : `${milestonesDone} of ${milestoneCount} complete`}
          />
          {milestoneCount === 0 ? (
            <AppText variant="small" color="muted">
              Edit this goal to add milestones that break the journey into checkpoints.
            </AppText>
          ) : (
            goal.milestones.map((milestone, index) => (
              <View key={milestone.id}>
                <Pressable
                  onPress={() => void handleMilestone(milestone.id, !milestone.completed)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: milestone.completed }}
                  accessibilityLabel={`Toggle milestone ${milestone.title}`}
                  style={({ pressed }) => [styles.milestoneRow, { opacity: pressed ? 0.65 : 1 }]}>
                  <View
                    style={[
                      styles.check,
                      {
                        borderColor: milestone.completed ? meta.color : colors.border,
                        backgroundColor: milestone.completed ? meta.color : 'transparent',
                      },
                    ]}>
                    {milestone.completed ? <Ionicons name="checkmark" size={14} color={colors.card} /> : null}
                  </View>
                  <AppText
                    variant="body"
                    style={[
                      styles.flex,
                      milestone.completed ? { textDecorationLine: 'line-through', color: colors.muted } : undefined,
                    ]}>
                    {milestone.title}
                  </AppText>
                </Pressable>
                {index < goal.milestones.length - 1 ? (
                  <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.divider }} />
                ) : null}
              </View>
            ))
          )}
        </View>
      </Card>
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  iconBadge: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 14 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  quickRow: { flexDirection: 'row', gap: 8 },
  achievedBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  milestoneRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 9, minHeight: 42 },
  check: { width: 23, height: 23, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
