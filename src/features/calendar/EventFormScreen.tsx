import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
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
import { DateField, TimeField } from '@/components/FormPickers';
import { ColorField } from '@/components/Pickers';
import { ErrorBanner, LoadingState } from '@/components/EmptyState';
import { AppText } from '@/components/AppText';
import { EVENT_CATEGORIES, EVENT_RECURRENCES, REMINDER_OFFSETS, eventCategoryMeta } from '@/constants/options';
import {
  createEvent,
  deleteEvent,
  getEvent,
  listEvents,
  updateEvent,
} from '@/repositories/eventsRepository';
import type { EventCategory, EventInput, EventItem, EventRecurrence } from '@/types/models';
import {
  combineDateAndTime,
  dateKeyEndMs,
  dateKeyStartMs,
  formatDateKey,
  formatTimestamp,
  splitTimestamp,
  toDateKey,
} from '@/utils/date';
import { findEventConflicts, type EventConflict } from '@/utils/recurrence';
import { errorMessage } from '@/utils/id';

function defaultTimes(): { startTime: string; endTime: string } {
  const now = new Date();
  const start = new Date(now);
  start.setMinutes(now.getMinutes() > 30 ? 60 : 30, 0, 0);
  const end = new Date(start.getTime() + 60 * 60_000);
  const fmt = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return { startTime: fmt(start), endTime: fmt(end) };
}

interface FormQuery {
  event: EventItem | null;
  allEvents: EventItem[];
}

export function EventFormScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { toast, confirm } = useFeedback();
  const params = useLocalSearchParams<{ id?: string; date?: string }>();
  const eventId = params.id ? Number(params.id) : null;
  const isEditing = eventId !== null && Number.isFinite(eventId);

  const { data, loading, error, refresh } = useQuery<FormQuery>(async () => {
    const [event, allEvents] = await Promise.all([
      isEditing && eventId !== null ? getEvent(eventId) : Promise.resolve(null),
      listEvents(),
    ]);
    return { event, allEvents };
  }, [eventId, isEditing]);

  const [initialized, setInitialized] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<EventCategory>('personal');
  const [color, setColor] = useState(eventCategoryMeta('personal').color);
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [startDate, setStartDate] = useState<string | null>(toDateKey(new Date()));
  const [startTime, setStartTime] = useState<string | null>(() => defaultTimes().startTime);
  const [endDate, setEndDate] = useState<string | null>(toDateKey(new Date()));
  const [endTime, setEndTime] = useState<string | null>(() => defaultTimes().endTime);
  const [recurrence, setRecurrence] = useState<EventRecurrence>('none');
  const [recurrenceEnd, setRecurrenceEnd] = useState<string | null>(null);
  const [reminderMinutes, setReminderMinutes] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!data || initialized) return;
    if (data.event) {
      const event = data.event;
      const start = splitTimestamp(event.startAt);
      const end = splitTimestamp(event.endAt);
      setTitle(event.title);
      setCategory(event.category);
      setColor(event.color);
      setLocation(event.location);
      setNotes(event.notes);
      setAllDay(event.allDay);
      setStartDate(start.dateKey);
      setStartTime(start.time);
      setEndDate(end.dateKey);
      setEndTime(end.time);
      setRecurrence(event.recurrence);
      setRecurrenceEnd(event.recurrenceEnd);
      setReminderMinutes(event.reminderMinutes);
    } else if (params.date) {
      setStartDate(params.date);
      setEndDate(params.date);
    }
    setInitialized(true);
  }, [data, initialized, params.date]);

  const startAt = useMemo(() => {
    if (!startDate) return null;
    if (allDay) return dateKeyStartMs(startDate);
    if (!startTime) return null;
    return combineDateAndTime(startDate, startTime);
  }, [startDate, startTime, allDay]);

  const endAt = useMemo(() => {
    const finalEndDate = endDate ?? startDate;
    if (!finalEndDate) return null;
    if (allDay) return dateKeyEndMs(finalEndDate);
    if (!endTime) return null;
    return combineDateAndTime(finalEndDate, endTime);
  }, [endDate, endTime, startDate, allDay]);

  const conflicts = useMemo<EventConflict[]>(() => {
    if (startAt === null || endAt === null || endAt <= startAt) return [];
    return findEventConflicts(
      {
        id: isEditing && eventId !== null ? eventId : undefined,
        title: title.trim() || 'Untitled',
        startAt,
        endAt,
        allDay,
        recurrence,
        recurrenceEnd: recurrence === 'none' ? null : recurrenceEnd,
      },
      data?.allEvents ?? [],
    );
  }, [startAt, endAt, title, allDay, recurrence, recurrenceEnd, data, isEditing, eventId]);

  const handleCategory = (next: EventCategory) => {
    setCategory(next);
    setColor(eventCategoryMeta(next).color);
  };

  const handleSave = async () => {
    setFormError(null);
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFormError('Give your event a title.');
      return;
    }
    if (!startDate) {
      setFormError('Choose a start date.');
      return;
    }
    const finalEndDate = endDate ?? startDate;
    if (finalEndDate < startDate) {
      setFormError('The end date cannot be before the start date.');
      return;
    }
    if (startAt === null || endAt === null) {
      setFormError(allDay ? 'Choose valid dates.' : 'Choose both a start time and an end time.');
      return;
    }
    if (endAt <= startAt) {
      setFormError('The end time must be after the start time.');
      return;
    }
    if (recurrence !== 'none' && recurrenceEnd && recurrenceEnd < startDate) {
      setFormError('The repeat-until date cannot be before the event date.');
      return;
    }
    if (conflicts.length > 0) {
      const ok = await confirm({
        title: 'Overlapping event',
        message: `This event overlaps with “${conflicts[0].title}” (${formatTimestamp(conflicts[0].occurrenceStart, true)}). Save anyway?`,
        confirmLabel: 'Save anyway',
        cancelLabel: 'Adjust',
      });
      if (!ok) return;
    }
    const input: EventInput = {
      title: cleanTitle,
      notes: notes.trim(),
      category,
      color,
      location: location.trim(),
      allDay,
      startAt,
      endAt,
      recurrence,
      recurrenceEnd: recurrence === 'none' ? null : recurrenceEnd,
      reminderMinutes,
    };
    setSaving(true);
    try {
      if (isEditing && eventId !== null) {
        await updateEvent(eventId, input);
        toast('Event updated.', 'success');
      } else {
        await createEvent(input);
        toast('Event added.', 'success');
      }
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)/calendar' as Href);
    } catch (e) {
      setFormError(errorMessage(e, 'Could not save this event.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!isEditing || eventId === null) return;
    const ok = await confirm({
      title: 'Delete event?',
      message: `“${title || 'This event'}” will be permanently removed.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteEvent(eventId);
      toast('Event deleted.', 'success');
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)/calendar' as Href);
    } catch (e) {
      toast(errorMessage(e, 'Could not delete this event.'), 'error');
    }
  };

  return (
    <StackScreen
      title={isEditing ? 'Edit event' : 'New event'}
      subtitle={isEditing ? 'Update the details' : 'Set aside time for what matters'}
      refreshing={false}
      onRefresh={refresh}>
      {error ? <ErrorBanner message={error} onRetry={() => void refresh()} /> : null}
      {loading && !data ? (
        <Card>
          <LoadingState />
        </Card>
      ) : (
        <>
          <Card>
            <View style={{ gap: 14 }}>
              <TextField
                label="Title"
                value={title}
                onChangeText={setTitle}
                placeholder="e.g. Design review"
                required
                maxLength={140}
                error={formError === 'Give your event a title.' ? formError : null}
              />
              <View style={{ gap: 8 }}>
                <AppText variant="label" color="secondary">
                  Category
                </AppText>
                <View style={styles.chipWrap}>
                  {EVENT_CATEGORIES.map((item) => (
                    <Chip
                      key={item.value}
                      label={item.label}
                      icon={item.icon}
                      color={item.color}
                      selected={category === item.value}
                      onPress={() => handleCategory(item.value)}
                    />
                  ))}
                </View>
              </View>
            </View>
          </Card>

          <Card>
            <View style={{ gap: 14 }}>
              <AppText variant="subheading">When</AppText>
              <SwitchRow
                title="All-day event"
                description="Takes the whole day rather than a time slot"
                value={allDay}
                onValueChange={setAllDay}
                icon="sunny-outline"
              />
              <View style={{ gap: 12 }}>
                <DateField
                  label={allDay ? 'Start date' : 'Starts on'}
                  value={startDate}
                  onChange={(next) => {
                    if (!next) return;
                    setStartDate(next);
                    if (!endDate || endDate < next) setEndDate(next);
                  }}
                />
                {!allDay ? (
                  <TimeField label="Start time" value={startTime} onChange={setStartTime} />
                ) : null}
              </View>
              <View style={{ gap: 12 }}>
                <DateField
                  label={allDay ? 'End date' : 'Ends on'}
                  value={endDate ?? startDate}
                  onChange={(next) => {
                    if (next) setEndDate(next);
                  }}
                  minimumDate={startDate ? new Date(dateKeyStartMs(startDate)) : undefined}
                />
                {!allDay ? <TimeField label="End time" value={endTime} onChange={setEndTime} /> : null}
              </View>
            </View>
          </Card>

          <Card>
            <View style={{ gap: 14 }}>
              <AppText variant="subheading">Repeats</AppText>
              <View style={styles.chipWrap}>
                {EVENT_RECURRENCES.map((item) => (
                  <Chip
                    key={item.value}
                    label={item.label}
                    selected={recurrence === item.value}
                    onPress={() => {
                      setRecurrence(item.value);
                      if (item.value === 'none') setRecurrenceEnd(null);
                    }}
                  />
                ))}
              </View>
              {recurrence !== 'none' ? (
                <DateField
                  label="Repeat until (optional)"
                  value={recurrenceEnd}
                  onChange={setRecurrenceEnd}
                  allowClear
                  placeholder="No end date"
                  minimumDate={startDate ? new Date(dateKeyStartMs(startDate)) : undefined}
                />
              ) : null}
            </View>
          </Card>

          <Card>
            <View style={{ gap: 14 }}>
              <AppText variant="subheading">Reminder</AppText>
              <View style={styles.chipWrap}>
                {REMINDER_OFFSETS.map((item) => (
                  <Chip
                    key={String(item.value)}
                    label={item.label}
                    selected={reminderMinutes === item.value}
                    onPress={() => setReminderMinutes(item.value)}
                  />
                ))}
              </View>
              <TextField
                label="Location"
                value={location}
                onChangeText={setLocation}
                placeholder="Add a place or link"
                icon="location-outline"
                maxLength={160}
              />
              <TextField
                label="Notes"
                value={notes}
                onChangeText={setNotes}
                placeholder="Agenda, links, anything to remember"
                multiline
                maxLength={4000}
              />
              <ColorField label="Event colour" value={color} onChange={setColor} />
            </View>
          </Card>

          {conflicts.length > 0 ? (
            <Card style={{ backgroundColor: theme.colors.warningSoft }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <AppText variant="subheading" color="warning">
                  Schedule overlap
                </AppText>
              </View>
              <AppText variant="small" color="secondary" style={{ marginTop: 4 }}>
                This event overlaps with:
              </AppText>
              {conflicts.map((conflict) => (
                <AppText key={`${conflict.eventId}-${conflict.occurrenceStart}`} variant="small" color="text" style={{ marginTop: 4 }}>
                  • {conflict.title} — {formatDateKey(toDateKey(conflict.occurrenceStart), 'short')},{' '}
                  {formatTimestamp(conflict.occurrenceStart)}–{formatTimestamp(conflict.occurrenceEnd)}
                </AppText>
              ))}
            </Card>
          ) : null}

          {formError ? <ErrorBanner message={formError} /> : null}

          <Button
            label={isEditing ? 'Save changes' : 'Add event'}
            icon="checkmark-outline"
            onPress={() => void handleSave()}
            loading={saving}
            fullWidth
            size="lg"
          />

          {isEditing ? (
            <Button label="Delete event" icon="trash-outline" variant="danger" onPress={() => void handleDelete()} fullWidth />
          ) : null}
        </>
      )}
    </StackScreen>
  );
}

const styles = StyleSheet.create({
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
