import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { hapticTap } from '@/services/feedback';
import { pad2, splitClockSeconds } from '@/utils/date';
import { AppText } from './AppText';

interface DurationPickerProps {
  /** Duration in seconds. */
  value: number;
  onChange: (seconds: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
}

const UNITS: { key: 'hours' | 'minutes' | 'seconds'; label: string; step: number }[] = [
  { key: 'hours', label: 'Hours', step: 3600 },
  { key: 'minutes', label: 'Minutes', step: 60 },
  { key: 'seconds', label: 'Seconds', step: 1 },
];

/**
 * Structured hour / minute / second duration picker.
 * Adjusts the duration as a single total in seconds so carrying between units is automatic.
 */
export function DurationPicker({ value, onChange, min = 60, max = 10 * 60 * 60, disabled = false }: DurationPickerProps) {
  const { theme } = useTheme();
  const { colors } = theme;
  const parts = splitClockSeconds(value);

  const adjust = (delta: number) => {
    if (disabled) return;
    const next = Math.max(min, Math.min(max, value + delta));
    if (next === value) return;
    hapticTap();
    onChange(next);
  };

  return (
    <View
      style={[
        styles.wrap,
        {
          backgroundColor: colors.surfaceSecondary,
          borderRadius: theme.radii.md,
          opacity: disabled ? 0.55 : 1,
        },
      ]}>
      {UNITS.map((unit) => {
        const increase = Math.max(min, Math.min(max, value + unit.step));
        const decrease = Math.max(min, Math.min(max, value - unit.step));
        const canIncrease = !disabled && increase !== value;
        const canDecrease = !disabled && decrease !== value;
        return (
          <View key={unit.key} style={styles.column}>
            <AppText variant="overline" color="secondary" numberOfLines={1}>
              {unit.label}
            </AppText>
            <Pressable
              onPress={() => adjust(unit.step)}
              disabled={!canIncrease}
              accessibilityRole="button"
              accessibilityLabel={`Increase ${unit.label.toLowerCase()}`}
              accessibilityState={{ disabled: !canIncrease }}
              hitSlop={4}
              style={({ pressed }) => [
                styles.stepButton,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderRadius: theme.radii.sm,
                  opacity: canIncrease ? (pressed ? 0.65 : 1) : 0.32,
                },
              ]}>
              <Ionicons name="add" size={18} color={colors.text} />
            </Pressable>
            <AppText
              variant="number"
              numberOfLines={1}
              style={[styles.value, { color: colors.text }]}
              accessibilityLabel={`${parts[unit.key]} ${unit.label.toLowerCase()}`}>
              {pad2(parts[unit.key])}
            </AppText>
            <Pressable
              onPress={() => adjust(-unit.step)}
              disabled={!canDecrease}
              accessibilityRole="button"
              accessibilityLabel={`Decrease ${unit.label.toLowerCase()}`}
              accessibilityState={{ disabled: !canDecrease }}
              hitSlop={4}
              style={({ pressed }) => [
                styles.stepButton,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderRadius: theme.radii.sm,
                  opacity: canDecrease ? (pressed ? 0.65 : 1) : 0.32,
                },
              ]}>
              <Ionicons name="remove" size={18} color={colors.text} />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', padding: 12, gap: 8 },
  column: { flex: 1, alignItems: 'center', gap: 6 },
  stepButton: {
    width: '100%',
    maxWidth: 64,
    height: 34,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: { fontSize: 26, lineHeight: 32, letterSpacing: 0, fontVariant: ['tabular-nums'] },
});
