import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CLOCK_COLOR_OPTIONS, readableOn, resolveClockColor, useTheme, type ClockColorId } from '@/theme';
import { hapticTap } from '@/services/feedback';

interface ClockColorPickerProps {
  value: ClockColorId;
  onChange: (value: ClockColorId) => void;
}

/** Row of colour dots for choosing the full-screen countdown clock colour. */
export function ClockColorPicker({ value, onChange }: ClockColorPickerProps) {
  const { theme } = useTheme();
  const { colors } = theme;
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {CLOCK_COLOR_OPTIONS.map((option) => {
        const selected = option.id === value;
        const swatch = resolveClockColor(option.id, theme.isDark) ?? colors.primary;
        return (
          <Pressable
            key={option.id}
            onPress={() => {
              if (selected) return;
              hapticTap();
              onChange(option.id);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`Clock color: ${option.label}${
              option.id === 'auto' ? ' (follows the active timer mode)' : ''
            }`}
            hitSlop={6}
            style={[
              styles.ring,
              {
                borderColor: selected ? colors.text : 'transparent',
                borderRadius: theme.radii.full,
              },
            ]}>
            <View
              style={[
                styles.swatch,
                { backgroundColor: swatch, borderRadius: theme.radii.full },
              ]}>
              {selected ? <Ionicons name="checkmark" size={15} color={readableOn(swatch)} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  ring: { borderWidth: 2, padding: 3 },
  swatch: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center' },
});
