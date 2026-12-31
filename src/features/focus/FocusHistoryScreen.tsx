import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { useFeedback } from '@/providers/FeedbackProvider';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { IconButton } from '@/components/IconButton';
import { StackScreen } from '@/components/Screen';
import { SectionTitle } from '@/components/SectionTitle';
import { EmptyState, ErrorBanner, LoadingState } from '@/components/EmptyState';
import { FadeInView } from '@/components/Animated';
import { FOCUS_MODE_LABEL } from '@/constants/options';
import { deleteFocusSession, FOCUS_TYPES, listFocusSessions } from '@/repositories/focusRepository';
import type { FocusSession } from '@/types/models';
import {
  addDaysToKey,
  dayEndMs,
  dayStartMs,
  formatDateKey,
  formatDuration,
  formatTimestamp,
  startOfWeekMs,
  toDateKey,
} from '@/utils/date';
import { errorMessage } from '@/utils/id';

function sessionIcon(session: FocusSession): keyof typeof Ionicons.glyphMap {
  switch (session.sessionType) {
    case 'stopwatch':
      return 'stopwatch-outline';
    case 'short_break':
      return 'cafe-outline';
    case 'long_break':
      return 'moon-outline';
    case 'custom':
      return 'hourglass-outline';
    default:
      return 'timer-outline';
  }
}

function sessionTitle(session: FocusSession): string {
  return session.taskTitle || session.projectName || session.label || FOCUS_MODE_LABEL[session.sessionType] || 'Focus session';
}

export function FocusHistoryScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const { confirm, toast } = useFeedback();
  const { data: sessions, loading, refreshing, error, refresh } = useQuery(() => listFocusSessions(400), []);

  const stats = useMemo(() => {
    const list = sessions ?? [];
    const now = Date.now();
    const todayStart = dayStartMs(now);
    const todayEnd = dayEndMs(now);
    const weekStart = startOfWeekMs(now);
    const focusList = list.filter((session) => FOCUS_TYPES.includes(session.sessionType));
    const focusSeconds = focusList.reduce((sum, session) => sum + session.actualSeconds, 0);
    const todaySeconds = focusList
      .filter((session) => session.endedAt >= todayStart && session.endedAt <= todayEnd)
      .reduce((sum, session) => sum + session.actualSeconds, 0);
    const weekSeconds = focusList
      .filter((session) => session.endedAt >= weekStart)
      .reduce((sum, session) => sum + session.actualSeconds, 0);
    return {
      focusSeconds,
      todaySeconds,
      weekSeconds,
      focusCount: focusList.length,
      breakCount: list.length - focusList.length,
    };
  }, [sessions]);

  const groups = useMemo(() => {
    const list = sessions ?? [];
    const map = new Map<string, FocusSession[]>();
    for (const session of list) {
      const key = toDateKey(session.endedAt);
      const existing = map.get(key);
      if (existing) existing.push(session);
      else map.set(key, [session]);
    }
    return Array.from(map.entries()).sort(([a], [b]) => (a < b ? 1 : -1));
  }, [sessions]);

  const todayKey = toDateKey(new Date());
  const yesterdayKey = addDaysToKey(todayKey, -1);

  const handleDelete = async (session: FocusSession) => {
    const ok = await confirm({
      title: 'Delete session?',
      message: `${sessionTitle(session)} · ${formatDuration(session.actualSeconds, { compact: true })} will be removed from your history and analytics.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteFocusSession(session.id);
      toast('Session deleted.', 'success');
    } catch (e) {
      toast(errorMessage(e, 'Could not delete this session.'), 'error');
    }
  };

  return (
    <StackScreen title="Focus history" subtitle="Every recorded session, stored on this device" refreshing={refreshing} onRefresh={refresh}>
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

      <Card>
        <View style={styles.statsGrid}>
          <View style={[styles.statBox, { backgroundColor: colors.surfaceSecondary, borderRadius: theme.radii.md }]}>
            <AppText variant="heading">{formatDuration(stats.todaySeconds, { compact: true })}</AppText>
            <AppText variant="caption" color="secondary">
              Today
            </AppText>
          </View>
          <View style={[styles.statBox, { backgroundColor: colors.surfaceSecondary, borderRadius: theme.radii.md }]}>
            <AppText variant="heading">{formatDuration(stats.weekSeconds, { compact: true })}</AppText>
            <AppText variant="caption" color="secondary">
              This week
            </AppText>
          </View>
          <View style={[styles.statBox, { backgroundColor: colors.surfaceSecondary, borderRadius: theme.radii.md }]}>
            <AppText variant="heading">{formatDuration(stats.focusSeconds, { compact: true })}</AppText>
            <AppText variant="caption" color="secondary">
              All time
            </AppText>
          </View>
        </View>
        <AppText variant="caption" color="muted" style={{ marginTop: 12 }}>
          {stats.focusCount} focus session{stats.focusCount === 1 ? '' : 's'} · {stats.breakCount} break{stats.breakCount === 1 ? '' : 's'} recorded. Breaks are saved but not counted toward focus totals. Focus Shield sessions are listed under Focus Shield history.
        </AppText>
      </Card>

      {loading && !sessions ? (
        <Card>
          <LoadingState label="Loading focus history…" />
        </Card>
      ) : (sessions?.length ?? 0) === 0 ? (
        <Card>
          <EmptyState
            icon="timer-outline"
            title="No focus sessions yet"
            message="Finish a timer or stopwatch session and it will be saved here with its duration and context."
          />
        </Card>
      ) : (
        <FadeInView style={{ gap: 14 }}>
          {groups.map(([dateKey, items]) => {
            const dayTotal = items
              .filter((session) => FOCUS_TYPES.includes(session.sessionType))
              .reduce((sum, session) => sum + session.actualSeconds, 0);
            const label = dateKey === todayKey ? 'Today' : dateKey === yesterdayKey ? 'Yesterday' : formatDateKey(dateKey, 'medium');
            return (
              <View key={dateKey} style={{ gap: 8 }}>
                <SectionTitle title={label} subtitle={`${formatDuration(dayTotal, { compact: true })} focused`} />
                <Card padding={theme.layout.compact ? 10 : 14}>
                  {items.map((session, index) => {
                    const isFocus = FOCUS_TYPES.includes(session.sessionType);
                    return (
                      <View key={session.id}>
                        <View style={[styles.sessionRow, { paddingVertical: theme.layout.compact ? 9 : 11 }]}>
                          <View
                            style={[
                              styles.sessionIcon,
                              { backgroundColor: isFocus ? colors.primarySoft : colors.surfaceSecondary, borderRadius: theme.radii.md },
                            ]}>
                            <Ionicons name={sessionIcon(session)} size={18} color={isFocus ? colors.primary : colors.muted} />
                          </View>
                          <View style={styles.flex}>
                            <AppText variant="body" weight="600" numberOfLines={1}>
                              {sessionTitle(session)}
                            </AppText>
                            <AppText variant="caption" color="secondary" numberOfLines={1} style={{ marginTop: 2 }}>
                              {FOCUS_MODE_LABEL[session.sessionType] ?? 'Focus'} · {formatTimestamp(session.startedAt)} – {formatTimestamp(session.endedAt)}
                            </AppText>
                            {session.taskTitle && (session.projectName || session.label) ? (
                              <AppText variant="caption" color="muted" numberOfLines={1}>
                                {session.projectName ?? session.label}
                              </AppText>
                            ) : null}
                          </View>
                          <View style={{ alignItems: 'flex-end', gap: 2 }}>
                            <AppText variant="label" color={isFocus ? 'primary' : 'secondary'}>
                              {formatDuration(session.actualSeconds, { compact: true })}
                            </AppText>
                            {session.plannedSeconds > 0 ? (
                              <AppText variant="caption" color="muted">
                                of {formatDuration(session.plannedSeconds, { compact: true })}
                              </AppText>
                            ) : (
                              <AppText variant="caption" color="muted">
                                open
                              </AppText>
                            )}
                          </View>
                          <IconButton
                            icon="trash-outline"
                            accessibilityLabel={`Delete ${sessionTitle(session)} session`}
                            size={32}
                            iconSize={16}
                            color={colors.muted}
                            backgroundColor="transparent"
                            onPress={() => void handleDelete(session)}
                          />
                        </View>
                        {index < items.length - 1 ? (
                          <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.divider }} />
                        ) : null}
                      </View>
                    );
                  })}
                </Card>
              </View>
            );
          })}
        </FadeInView>
      )}
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  statsGrid: { flexDirection: 'row', gap: 10 },
  statBox: { flex: 1, alignItems: 'center', paddingVertical: 14, paddingHorizontal: 6, gap: 2 },
  sessionRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sessionIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
});
