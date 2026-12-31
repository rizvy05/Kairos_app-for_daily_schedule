import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useTheme } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { IconButton } from '@/components/IconButton';
import { ProgressBar } from '@/components/Progress';
import { StackScreen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/EmptyState';
import { FadeInView } from '@/components/Animated';
import { goalCategoryMeta } from '@/constants/options';
import { listGoals } from '@/repositories/goalsRepository';
import type { Goal } from '@/types/models';
import { differenceInCalendarDays, formatDateKey, toDateKey } from '@/utils/date';

type GoalFilter = 'all' | 'active' | 'done';

function goalProgress(goal: Goal): number {
  if (goal.targetValue <= 0) return 0;
  return Math.max(0, Math.min(1, goal.currentValue / goal.targetValue));
}

function formatValue(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100);
}

export function GoalsScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const [filter, setFilter] = useState<GoalFilter>('all');
  const { data: goals, loading, refreshing, error, refresh } = useQuery(() => listGoals(), []);
  const todayKey = toDateKey(new Date());

  const stats = useMemo(() => {
    const list = goals ?? [];
    const done = list.filter((goal) => goalProgress(goal) >= 1).length;
    return { all: list.length, done, active: list.length - done };
  }, [goals]);

  const filtered = useMemo(() => {
    const list = goals ?? [];
    return list.filter((goal) => {
      const done = goalProgress(goal) >= 1;
      if (filter === 'active') return !done;
      if (filter === 'done') return done;
      return true;
    });
  }, [goals, filter]);

  return (
    <StackScreen
      title="Goals"
      subtitle="What you are moving toward"
      refreshing={refreshing}
      onRefresh={refresh}
      right={
        <IconButton
          icon="add"
          accessibilityLabel="New goal"
          backgroundColor={colors.primary}
          color={colors.onPrimary}
          onPress={() => router.push('/goals/form' as Href)}
        />
      }>
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

      {(goals?.length ?? 0) > 0 ? (
        <SegmentedControl
          options={[
            { value: 'all', label: `All (${stats.all})` },
            { value: 'active', label: `In progress (${stats.active})` },
            { value: 'done', label: `Achieved (${stats.done})` },
          ]}
          value={filter}
          onChange={setFilter}
        />
      ) : null}

      {loading && !goals ? (
        <Card>
          <LoadingState label="Loading goals…" />
        </Card>
      ) : (goals?.length ?? 0) === 0 ? (
        <Card>
          <EmptyState
            icon="flag-outline"
            title="No goals yet"
            message="Set a target, track progress in your own units, and break it into milestones along the way."
            actionLabel="Create a goal"
            onAction={() => router.push('/goals/form' as Href)}
          />
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            compact
            icon="flag-outline"
            title={filter === 'done' ? 'Nothing achieved yet' : 'All goals achieved'}
            message={filter === 'done' ? 'Keep showing up — progress adds up.' : 'Create a new goal to keep moving forward.'}
            actionLabel={filter === 'active' ? 'New goal' : undefined}
            onAction={filter === 'active' ? () => router.push('/goals/form' as Href) : undefined}
          />
        </Card>
      ) : (
        <FadeInView key={filter} style={{ gap: 12 }}>
          {filtered.map((goal) => {
            const meta = goalCategoryMeta(goal.category);
            const ratio = goalProgress(goal);
            const done = ratio >= 1;
            const daysLeft = goal.deadline ? differenceInCalendarDays(goal.deadline, todayKey) : null;
            const milestonesDone = goal.milestones.filter((milestone) => milestone.completed).length;
            return (
              <Card key={goal.id} onPress={() => router.push(`/goals/${goal.id}` as Href)} accessibilityLabel={`Open goal ${goal.title}`}>
                <View style={styles.topRow}>
                  <View style={[styles.iconWrap, { backgroundColor: meta.color, borderRadius: theme.radii.md }]}>
                    <Ionicons name={meta.icon} size={20} color={colors.card} />
                  </View>
                  <View style={styles.flex}>
                    <AppText variant="subheading" numberOfLines={2}>
                      {goal.title}
                    </AppText>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 5 }}>
                      <Chip label={meta.label} size="sm" color={meta.color} />
                      {done ? <Chip label="Achieved" size="sm" color={colors.success} selected /> : null}
                      {goal.deadline ? (
                        <Chip
                          label={
                            daysLeft === null
                              ? formatDateKey(goal.deadline, 'short')
                              : done
                                ? formatDateKey(goal.deadline, 'short')
                                : daysLeft < 0
                                  ? `${Math.abs(daysLeft)}d overdue`
                                  : daysLeft === 0
                                    ? 'Due today'
                                    : `${daysLeft}d left`
                          }
                          size="sm"
                          color={!done && daysLeft !== null && daysLeft < 0 ? colors.danger : undefined}
                          selected={!done && daysLeft !== null && daysLeft <= 3}
                        />
                      ) : null}
                    </View>
                  </View>
                </View>

                <View style={{ marginTop: 14 }}>
                  <View style={styles.progressRow}>
                    <AppText variant="caption" color="secondary">
                      {formatValue(goal.currentValue)} / {formatValue(goal.targetValue)} {goal.unit}
                    </AppText>
                    <AppText variant="label" color="primary">
                      {Math.round(ratio * 100)}%
                    </AppText>
                  </View>
                  <ProgressBar progress={ratio} color={meta.color} style={{ marginTop: 6 }} />
                </View>

                {goal.milestones.length > 0 ? (
                  <View style={[styles.milestoneRow, { marginTop: 10 }]}>
                    <Ionicons name="checkmark-done-outline" size={14} color={colors.muted} />
                    <AppText variant="caption" color="secondary">
                      {milestonesDone} of {goal.milestones.length} milestones complete
                    </AppText>
                  </View>
                ) : null}
              </Card>
            );
          })}
        </FadeInView>
      )}
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconWrap: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  milestoneRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
});
