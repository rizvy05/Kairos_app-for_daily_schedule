import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useTheme, readableOn } from '@/theme';
import { useQuery } from '@/hooks/useQuery';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { IconButton } from '@/components/IconButton';
import { PageHeader, TabScreen } from '@/components/Screen';
import { SectionTitle } from '@/components/SectionTitle';
import { SegmentedControl } from '@/components/SegmentedControl';
import { ErrorBanner, LoadingState } from '@/components/EmptyState';
import { FadeInView } from '@/components/Animated';
import { eventCategoryMeta } from '@/constants/options';
import { listEvents } from '@/repositories/eventsRepository';
import type { EventOccurrence } from '@/types/models';
import { expandOccurrences, upcomingOccurrences } from '@/utils/recurrence';
import {
  MONTH_LONG,
  MONTH_SHORT,
  WEEKDAY_SHORT,
  addDaysToKey,
  addMonths,
  dateKeyEndMs,
  dateKeyStartMs,
  formatDateKey,
  formatDateKeyFull,
  formatTimestamp,
  fromDateKey,
  getMonthGrid,
  getWeekDays,
  toDateKey,
} from '@/utils/date';

type CalendarView = 'day' | 'week' | 'month' | 'year';

const VIEW_OPTIONS: { value: CalendarView; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
];

const GRID_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function occurrenceKey(occurrence: EventOccurrence): string {
  return `${occurrence.event.id}-${occurrence.occurrenceStart}`;
}

export function CalendarScreen() {
  const { theme } = useTheme();
  const { colors } = theme;
  const router = useRouter();
  const todayKey = toDateKey(new Date());
  const [anchorKey, setAnchorKey] = useState(todayKey);
  const [view, setView] = useState<CalendarView>('month');
  const { data: events, loading, refreshing, error, refresh } = useQuery(() => listEvents(), []);

  const anchorDate = useMemo(() => fromDateKey(anchorKey), [anchorKey]);
  const anchorYear = anchorDate.getFullYear();
  const anchorMonth = anchorDate.getMonth();
  const todayMs = Date.now();

  const openForm = (params: { id?: number; date?: string }) => {
    const query = params.id !== undefined ? `id=${params.id}` : params.date ? `date=${params.date}` : '';
    router.push(`/calendar/form${query ? `?${query}` : ''}` as Href);
  };

  const weekDays = useMemo(() => getWeekDays(anchorKey, 1), [anchorKey]);
  const monthGrid = useMemo(() => getMonthGrid(anchorYear, anchorMonth, 1), [anchorYear, anchorMonth]);

  const range = useMemo(() => {
    if (view === 'day') return { start: dateKeyStartMs(anchorKey), end: dateKeyEndMs(anchorKey) };
    if (view === 'week') return { start: dateKeyStartMs(weekDays[0]), end: dateKeyEndMs(weekDays[6]) };
    if (view === 'month') return { start: dateKeyStartMs(monthGrid[0]), end: dateKeyEndMs(monthGrid[41]) };
    return { start: new Date(anchorYear, 0, 1, 0, 0, 0, 0).getTime(), end: new Date(anchorYear, 11, 31, 23, 59, 59, 999).getTime() };
  }, [view, anchorKey, weekDays, monthGrid, anchorYear]);

  const occurrences = useMemo(
    () => (events ? expandOccurrences(events, range.start, range.end) : []),
    [events, range],
  );

  const byDay = useMemo(() => {
    const map = new Map<string, EventOccurrence[]>();
    for (const occurrence of occurrences) {
      const key = toDateKey(occurrence.occurrenceStart);
      const list = map.get(key);
      if (list) list.push(occurrence);
      else map.set(key, [occurrence]);
    }
    return map;
  }, [occurrences]);

  const yearMonthCounts = useMemo(() => {
    const counts = new Array<number>(12).fill(0);
    for (const occurrence of occurrences) counts[new Date(occurrence.occurrenceStart).getMonth()] += 1;
    return counts;
  }, [occurrences]);

  const upcoming = useMemo(() => (events ? upcomingOccurrences(events, Date.now(), 60, 8) : []), [events]);

  const step = (direction: -1 | 1) => {
    if (view === 'day') setAnchorKey(addDaysToKey(anchorKey, direction));
    else if (view === 'week') setAnchorKey(addDaysToKey(anchorKey, direction * 7));
    else if (view === 'month') setAnchorKey(toDateKey(addMonths(anchorDate, direction)));
    else setAnchorKey(toDateKey(new Date(anchorYear + direction, anchorMonth, Math.min(anchorDate.getDate(), 28))));
  };

  const rangeTitle = useMemo(() => {
    if (view === 'day') return formatDateKeyFull(anchorKey);
    if (view === 'week') {
      const first = fromDateKey(weekDays[0]);
      const last = fromDateKey(weekDays[6]);
      const firstLabel = `${MONTH_SHORT[first.getMonth()]} ${first.getDate()}`;
      const lastLabel =
        first.getFullYear() === last.getFullYear()
          ? `${MONTH_SHORT[last.getMonth()]} ${last.getDate()}, ${last.getFullYear()}`
          : `${MONTH_SHORT[last.getMonth()]} ${last.getDate()}, ${last.getFullYear()}`;
      return `${firstLabel} – ${lastLabel}`;
    }
    if (view === 'month') return `${MONTH_LONG[anchorMonth]} ${anchorYear}`;
    return String(anchorYear);
  }, [view, anchorKey, weekDays, anchorMonth, anchorYear]);

  const addDefaultDate = view === 'day' || view === 'month' ? anchorKey : todayKey;

  const renderAgenda = (occurrencesForDay: EventOccurrence[], emptyDateKey: string, compact = false) => {
    if (occurrencesForDay.length === 0) {
      return (
        <View style={{ alignItems: 'center', paddingVertical: compact ? 10 : 18, gap: 8 }}>
          <AppText variant="small" color="muted">
            No events scheduled
          </AppText>
          {!compact ? (
            <Button label="Add event" icon="add-outline" size="sm" variant="soft" onPress={() => openForm({ date: emptyDateKey })} />
          ) : null}
        </View>
      );
    }
    const timed = occurrencesForDay.filter((item) => !item.event.allDay);
    return occurrencesForDay.map((occurrence, index) => {
      const { event } = occurrence;
      const overlaps =
        !event.allDay &&
        timed.some(
          (other) =>
            occurrenceKey(other) !== occurrenceKey(occurrence) &&
            occurrence.occurrenceStart < other.occurrenceEnd &&
            occurrence.occurrenceEnd > other.occurrenceStart,
        );
      return (
        <Pressable
          key={occurrenceKey(occurrence)}
          onPress={() => openForm({ id: event.id })}
          accessibilityRole="button"
          accessibilityLabel={`${event.title}, ${event.allDay ? 'all day' : formatTimestamp(occurrence.occurrenceStart)}`}
          style={({ pressed }) => [
            styles.eventRow,
            {
              paddingVertical: compact ? 7 : 11,
              borderBottomWidth: index === occurrencesForDay.length - 1 ? 0 : StyleSheet.hairlineWidth,
              borderBottomColor: colors.divider,
              opacity: pressed ? 0.65 : 1,
            },
          ]}>
          <View style={[styles.eventTime, { borderLeftColor: event.color }]}>
            <AppText variant="caption" weight="700" color="primary" numberOfLines={1}>
              {event.allDay ? 'All day' : formatTimestamp(occurrence.occurrenceStart)}
            </AppText>
            {!event.allDay ? (
              <AppText variant="caption" color="muted" numberOfLines={1} style={{ fontSize: 10 }}>
                {formatTimestamp(occurrence.occurrenceEnd)}
              </AppText>
            ) : null}
          </View>
          <View style={styles.flex}>
            <AppText variant="body" weight="600" numberOfLines={2}>
              {event.title}
            </AppText>
            <View style={styles.metaRow}>
              <AppText variant="caption" color="secondary">
                {eventCategoryMeta(event.category).label}
                {event.location ? ` · ${event.location}` : ''}
              </AppText>
              {occurrence.isRecurring ? (
                <Ionicons name="repeat" size={11} color={colors.muted} />
              ) : null}
              {overlaps ? <Chip label="Overlaps" size="sm" color={colors.warning} /> : null}
            </View>
          </View>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: event.color }} />
        </Pressable>
      );
    });
  };

  return (
    <TabScreen refreshing={refreshing} onRefresh={refresh} bottomPadding={118}>
      <PageHeader
        title="Calendar"
        subtitle={rangeTitle}
        right={<IconButton icon="add" accessibilityLabel="Add event" backgroundColor={colors.primary} color={colors.onPrimary} onPress={() => openForm({ date: addDefaultDate })} />}
      />

      <SegmentedControl options={VIEW_OPTIONS} value={view} onChange={setView} accessibilityLabel="Calendar view" />

      <View style={styles.navRow}>
        <IconButton icon="chevron-back" accessibilityLabel="Previous period" onPress={() => step(-1)} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <AppText variant="subheading" align="center" numberOfLines={1}>
            {rangeTitle}
          </AppText>
        </View>
        <IconButton icon="chevron-forward" accessibilityLabel="Next period" onPress={() => step(1)} />
      </View>
      {anchorKey !== todayKey ? (
        <Pressable
          onPress={() => setAnchorKey(todayKey)}
          accessibilityRole="button"
          style={[styles.todayBtn, { backgroundColor: colors.primarySoft, borderRadius: theme.radii.full }]}>
          <Ionicons name="today-outline" size={14} color={colors.primary} />
          <AppText variant="label" color="primary">
            Jump to today
          </AppText>
        </Pressable>
      ) : null}

      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}

      {loading && !events ? (
        <Card>
          <LoadingState label="Loading your calendar…" />
        </Card>
      ) : events ? (
        <FadeInView key={`${view}-${anchorKey}`}>
          {view === 'day' ? (
            <Card padding={theme.layout.compact ? 12 : 16}>
              {renderAgenda(byDay.get(anchorKey) ?? [], anchorKey)}
            </Card>
          ) : null}

          {view === 'week' ? (
            <Card padding={theme.layout.compact ? 10 : 14}>
              {weekDays.map((dayKey, index) => {
                const dayOccurrences = byDay.get(dayKey) ?? [];
                const isToday = dayKey === todayKey;
                return (
                  <View
                    key={dayKey}
                    style={{
                      paddingTop: index === 0 ? 0 : 10,
                      marginTop: index === 0 ? 0 : 10,
                      borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
                      borderTopColor: colors.divider,
                    }}>
                    <Pressable
                      onPress={() => {
                        setAnchorKey(dayKey);
                        setView('day');
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${formatDateKeyFull(dayKey)}`}
                      style={styles.weekHeader}>
                      <View
                        style={[
                          styles.dayBadge,
                          { backgroundColor: isToday ? colors.primary : colors.surfaceSecondary, borderRadius: theme.radii.sm },
                        ]}>
                        <AppText variant="caption" style={{ color: isToday ? colors.onPrimary : colors.textSecondary, fontWeight: '700' }}>
                          {WEEKDAY_SHORT[fromDateKey(dayKey).getDay()]}
                        </AppText>
                        <AppText variant="subheading" style={{ color: isToday ? colors.onPrimary : colors.text }}>
                          {fromDateKey(dayKey).getDate()}
                        </AppText>
                      </View>
                      <AppText variant="label" color="secondary" style={{ flex: 1 }}>
                        {dayOccurrences.length === 0
                          ? 'No events'
                          : `${dayOccurrences.length} event${dayOccurrences.length === 1 ? '' : 's'}`}
                      </AppText>
                      <Ionicons name="chevron-forward" size={15} color={colors.muted} />
                    </Pressable>
                    {dayOccurrences.length > 0 ? (
                      <View style={{ marginTop: 4 }}>{renderAgenda(dayOccurrences, dayKey, true)}</View>
                    ) : null}
                  </View>
                );
              })}
            </Card>
          ) : null}

          {view === 'month' ? (
            <Card padding={theme.layout.compact ? 10 : 14}>
              <View style={styles.gridHeader}>
                {GRID_WEEKDAYS.map((label) => (
                  <AppText key={label} variant="caption" color="muted" align="center" style={styles.gridHeaderCell}>
                    {label}
                  </AppText>
                ))}
              </View>
              <View style={styles.monthGrid}>
                {monthGrid.map((dayKey) => {
                  const date = fromDateKey(dayKey);
                  const inMonth = date.getMonth() === anchorMonth;
                  const selected = dayKey === anchorKey;
                  const isToday = dayKey === todayKey;
                  const dayEvents = byDay.get(dayKey) ?? [];
                  return (
                    <Pressable
                      key={dayKey}
                      onPress={() => setAnchorKey(dayKey)}
                      onLongPress={() => openForm({ date: dayKey })}
                      accessibilityRole="button"
                      accessibilityLabel={`${formatDateKeyFull(dayKey)}, ${dayEvents.length} events`}
                      accessibilityState={{ selected }}
                      style={({ pressed }) => [
                        styles.monthCell,
                        {
                          backgroundColor: selected ? colors.primary : isToday ? colors.primarySoft : 'transparent',
                          borderRadius: theme.radii.sm,
                          opacity: pressed ? 0.65 : 1,
                        },
                      ]}>
                      <AppText
                        variant="small"
                        weight={isToday || selected ? '700' : '400'}
                        style={{
                          color: selected ? colors.onPrimary : inMonth ? colors.text : colors.muted,
                          opacity: inMonth ? 1 : 0.5,
                        }}>
                        {date.getDate()}
                      </AppText>
                      <View style={styles.dotsRow}>
                        {dayEvents.slice(0, 3).map((occurrence) => (
                          <View
                            key={occurrenceKey(occurrence)}
                            style={{
                              width: 5,
                              height: 5,
                              borderRadius: 2.5,
                              backgroundColor: selected ? colors.onPrimary : occurrence.event.color,
                            }}
                          />
                        ))}
                        {dayEvents.length > 3 ? (
                          <AppText variant="caption" style={{ fontSize: 8, color: selected ? colors.onPrimary : colors.muted }}>
                            +{dayEvents.length - 3}
                          </AppText>
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.divider, marginVertical: 10 }} />
              <View style={styles.selectedDayHeader}>
                <AppText variant="subheading" style={{ flex: 1 }}>
                  {formatDateKey(anchorKey, 'long')}
                </AppText>
                <Button label="Add" icon="add-outline" size="sm" variant="soft" onPress={() => openForm({ date: anchorKey })} />
              </View>
              <View style={{ marginTop: 4 }}>{renderAgenda(byDay.get(anchorKey) ?? [], anchorKey, true)}</View>
            </Card>
          ) : null}

          {view === 'year' ? (
            <View style={styles.yearGrid}>
              {MONTH_LONG.map((monthName, monthIndex) => {
                const count = yearMonthCounts[monthIndex];
                const isCurrentMonth = anchorYear === new Date().getFullYear() && monthIndex === new Date().getMonth();
                return (
                  <Pressable
                    key={monthName}
                    onPress={() => {
                      setAnchorKey(toDateKey(new Date(anchorYear, monthIndex, 1, 12)));
                      setView('month');
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${monthName} ${anchorYear}, ${count} events`}
                    style={({ pressed }) => [
                      theme.card,
                      styles.yearCell,
                      {
                        borderRadius: theme.radii.lg,
                        borderColor: isCurrentMonth ? colors.primary : 'transparent',
                        borderWidth: isCurrentMonth ? 1.5 : 0,
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}>
                    <AppText variant="subheading" color={isCurrentMonth ? 'primary' : 'text'}>
                      {MONTH_SHORT[monthIndex]}
                    </AppText>
                    <AppText variant="caption" color="secondary" style={{ marginTop: 4 }}>
                      {count === 0 ? 'No events' : `${count} event${count === 1 ? '' : 's'}`}
                    </AppText>
                    <View style={[styles.yearDots, { marginTop: 8 }]}>
                      {Array.from({ length: Math.min(4, count) }).map((_, index) => (
                        <View key={index} style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: colors.primary }} />
                      ))}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </FadeInView>
      ) : null}

      {events ? (
        <View style={{ gap: 10 }}>
          <SectionTitle title="Upcoming" subtitle="Next events from now" />
          <Card padding={theme.layout.compact ? 12 : 16}>
            {upcoming.length === 0 ? (
              <View style={{ alignItems: 'center', paddingVertical: 12, gap: 8 }}>
                <AppText variant="small" color="muted">
                  Nothing coming up. A clear calendar is room to breathe.
                </AppText>
              </View>
            ) : (
              upcoming.map((occurrence, index) => {
                const { event } = occurrence;
                const start = new Date(occurrence.occurrenceStart);
                const startKey = toDateKey(start);
                const today = toDateKey(new Date());
                const dayLabel =
                  startKey === today
                    ? 'Today'
                    : startKey === addDaysToKey(today, 1)
                      ? 'Tomorrow'
                      : formatDateKey(startKey, 'short');
                return (
                  <Pressable
                    key={occurrenceKey(occurrence)}
                    onPress={() => openForm({ id: event.id })}
                    accessibilityRole="button"
                    accessibilityLabel={`${event.title}, ${dayLabel}`}
                    style={({ pressed }) => [
                      styles.upcomingRow,
                      {
                        paddingVertical: theme.layout.compact ? 8 : 10,
                        borderBottomWidth: index === upcoming.length - 1 ? 0 : StyleSheet.hairlineWidth,
                        borderBottomColor: colors.divider,
                        opacity: pressed ? 0.65 : 1,
                      },
                    ]}>
                    <View style={[styles.upcomingDate, { backgroundColor: event.color, borderRadius: theme.radii.sm }]}>
                      <AppText variant="caption" style={{ color: readableOn(event.color), fontWeight: '700', fontSize: 10 }}>
                        {MONTH_SHORT[start.getMonth()].toUpperCase()}
                      </AppText>
                      <AppText variant="small" style={{ color: readableOn(event.color), fontWeight: '800' }}>
                        {start.getDate()}
                      </AppText>
                    </View>
                    <View style={styles.flex}>
                      <AppText variant="body" weight="600" numberOfLines={1}>
                        {event.title}
                      </AppText>
                      <AppText variant="caption" color="secondary" numberOfLines={1}>
                        {dayLabel} · {event.allDay ? 'All day' : formatTimestamp(occurrence.occurrenceStart)}
                        {event.recurrence !== 'none' ? ' · repeats' : ''}
                      </AppText>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                  </Pressable>
                );
              })
            )}
          </Card>
        </View>
      ) : null}
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  todayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  eventRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  eventTime: { width: 70, paddingLeft: 8, borderLeftWidth: 3, gap: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5, marginTop: 2 },
  weekHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dayBadge: { width: 44, paddingVertical: 4, alignItems: 'center' },
  gridHeader: { flexDirection: 'row', marginBottom: 4 },
  gridHeaderCell: { flex: 1 },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  monthCell: { width: '14.2857%', height: 52, alignItems: 'center', justifyContent: 'center', gap: 4 },
  dotsRow: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 8 },
  selectedDayHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  yearGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  yearCell: { width: '31%', flexGrow: 1, flexBasis: 96, padding: 14 },
  yearDots: { flexDirection: 'row', gap: 3, height: 5 },
  upcomingRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  upcomingDate: { width: 42, height: 44, alignItems: 'center', justifyContent: 'center' },
});
