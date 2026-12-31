import React, { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { toDateKey, fromDateKey, splitTimestamp } from '@/utils/date';
import { AppText } from './AppText';
import { Button } from './Button';

interface DateFieldProps {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  allowClear?: boolean;
  placeholder?: string;
  hint?: string;
  minimumDate?: Date;
}

/** Local-date picker. Value is a YYYY-MM-DD date key (or null). */
export function DateField({ label, value, onChange, allowClear = false, placeholder = 'Select date', hint, minimumDate }: DateFieldProps) {
  const { theme } = useTheme();
  const { colors } = theme;
  const [open, setOpen] = useState(false);
  const [temp, setTemp] = useState<Date>(() => (value ? fromDateKey(value) : new Date()));

  const show = () => {
    setTemp(value ? fromDateKey(value) : new Date());
    setOpen(true);
  };

  const commit = (date: Date) => {
    onChange(toDateKey(date));
  };

  const handleChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') {
      setOpen(false);
      if (event.type === 'set' && selected) commit(selected);
      return;
    }
    if (selected) setTemp(selected);
  };

  const display = value
    ? new Date(fromDateKey(value).getTime()).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    : placeholder;

  return (
    <View style={{ gap: 6 }}>
      <AppText variant="label" color="secondary">
        {label}
      </AppText>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable
          onPress={show}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${display}`}
          style={({ pressed }) => [
            styles.field,
            {
              backgroundColor: colors.surfaceSecondary,
              borderColor: colors.border,
              borderRadius: theme.radii.md,
              opacity: pressed ? 0.7 : 1,
            },
          ]}>
          <Ionicons name="calendar-outline" size={17} color={colors.muted} />
          <AppText variant="body" color={value ? 'text' : 'muted'} style={{ flex: 1 }} numberOfLines={1}>
            {display}
          </AppText>
        </Pressable>
        {allowClear && value ? (
          <Pressable
            onPress={() => onChange(null)}
            accessibilityRole="button"
            accessibilityLabel={`Clear ${label}`}
            style={[styles.clearBtn, { backgroundColor: colors.surfaceSecondary, borderRadius: theme.radii.md }]}>
            <Ionicons name="close" size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
      {hint ? (
        <AppText variant="caption" color="muted">
          {hint}
        </AppText>
      ) : null}

      {open && Platform.OS === 'android' ? (
        <DateTimePicker value={temp} mode="date" display="default" onChange={handleChange} minimumDate={minimumDate} />
      ) : null}

      {Platform.OS === 'ios' ? (
        <Modal visible={open} transparent animationType={theme.motion ? 'fade' : 'none'} onRequestClose={() => setOpen(false)}>
          <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
            <View style={[styles.sheet, { backgroundColor: colors.card, borderRadius: theme.radii.xl }]}>
              <AppText variant="subheading">{label}</AppText>
              <DateTimePicker value={temp} mode="date" display="spinner" onChange={handleChange} minimumDate={minimumDate} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button label="Cancel" variant="secondary" onPress={() => setOpen(false)} style={{ flex: 1 }} />
                <Button
                  label="Done"
                  onPress={() => {
                    commit(temp);
                    setOpen(false);
                  }}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

interface TimeFieldProps {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  allowClear?: boolean;
  placeholder?: string;
  hint?: string;
}

/** Local-time picker. Value is an HH:mm 24-hour string (or null). */
export function TimeField({ label, value, onChange, allowClear = false, placeholder = 'Select time', hint }: TimeFieldProps) {
  const { theme } = useTheme();
  const { colors } = theme;
  const [open, setOpen] = useState(false);
  const [temp, setTemp] = useState<Date>(() => {
    const d = new Date();
    if (value) {
      const parts = value.split(':');
      d.setHours(Number(parts[0]) || 0, Number(parts[1]) || 0, 0, 0);
    }
    return d;
  });

  const show = () => {
    const d = new Date();
    if (value) {
      const parts = value.split(':');
      d.setHours(Number(parts[0]) || 0, Number(parts[1]) || 0, 0, 0);
    } else {
      const now = splitTimestamp(Date.now());
      const parts = now.time.split(':');
      d.setHours(Number(parts[0]), Number(parts[1]), 0, 0);
    }
    setTemp(d);
    setOpen(true);
  };

  const commit = (date: Date) => {
    const h = String(date.getHours()).padStart(2, '0');
    const m = String(date.getMinutes()).padStart(2, '0');
    onChange(`${h}:${m}`);
  };

  const handleChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') {
      setOpen(false);
      if (event.type === 'set' && selected) commit(selected);
      return;
    }
    if (selected) setTemp(selected);
  };

  const display = (() => {
    if (!value) return placeholder;
    const parts = value.split(':');
    const d = new Date(2000, 0, 1, Number(parts[0]) || 0, Number(parts[1]) || 0);
    return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  })();

  return (
    <View style={{ gap: 6 }}>
      <AppText variant="label" color="secondary">
        {label}
      </AppText>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable
          onPress={show}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${display}`}
          style={({ pressed }) => [
            styles.field,
            {
              backgroundColor: colors.surfaceSecondary,
              borderColor: colors.border,
              borderRadius: theme.radii.md,
              opacity: pressed ? 0.7 : 1,
            },
          ]}>
          <Ionicons name="time-outline" size={17} color={colors.muted} />
          <AppText variant="body" color={value ? 'text' : 'muted'} style={{ flex: 1 }} numberOfLines={1}>
            {display}
          </AppText>
        </Pressable>
        {allowClear && value ? (
          <Pressable
            onPress={() => onChange(null)}
            accessibilityRole="button"
            accessibilityLabel={`Clear ${label}`}
            style={[styles.clearBtn, { backgroundColor: colors.surfaceSecondary, borderRadius: theme.radii.md }]}>
            <Ionicons name="close" size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
      {hint ? (
        <AppText variant="caption" color="muted">
          {hint}
        </AppText>
      ) : null}

      {open && Platform.OS === 'android' ? (
        <DateTimePicker value={temp} mode="time" is24Hour onChange={handleChange} />
      ) : null}

      {Platform.OS === 'ios' ? (
        <Modal visible={open} transparent animationType={theme.motion ? 'fade' : 'none'} onRequestClose={() => setOpen(false)}>
          <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
            <View style={[styles.sheet, { backgroundColor: colors.card, borderRadius: theme.radii.xl }]}>
              <AppText variant="subheading">{label}</AppText>
              <DateTimePicker value={temp} mode="time" display="spinner" onChange={handleChange} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button label="Cancel" variant="secondary" onPress={() => setOpen(false)} style={{ flex: 1 }} />
                <Button
                  label="Done"
                  onPress={() => {
                    commit(temp);
                    setOpen(false);
                  }}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    paddingHorizontal: 12,
    minHeight: 46,
  },
  clearBtn: { width: 46, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, justifyContent: 'center', padding: 20 },
  sheet: { padding: 18, gap: 10 },
});
