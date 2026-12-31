import React from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { AppText } from './AppText';

interface StepperProps {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  label?: string;
  suffix?: string;
  /** Allow typing an exact value. */
  editable?: boolean;
}

export function Stepper({ value, onChange, min, max, step = 1, label, suffix, editable = false }: StepperProps) {
  const { theme } = useTheme();
  const { colors } = theme;

  const set = (next: number) => {
    const clamped = Math.max(min, Math.min(max, Math.round(next)));
    onChange(clamped);
  };

  return (
    <View style={styles.wrap}>
      {label ? (
        <AppText variant="label" color="secondary">
          {label}
        </AppText>
      ) : null}
      <View style={styles.controls}>
        <Pressable
          onPress={() => set(value - step)}
          disabled={value <= min}
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${label ?? 'value'}`}
          style={({ pressed }) => [
            styles.btn,
            {
              backgroundColor: colors.surfaceSecondary,
              borderRadius: theme.radii.sm,
              opacity: value <= min ? 0.35 : pressed ? 0.6 : 1,
            },
          ]}>
          <Ionicons name="remove" size={18} color={colors.text} />
        </Pressable>
        {editable ? (
          <TextInput
            value={String(value)}
            onChangeText={(text) => {
              const parsed = Number(text.replace(/[^0-9]/g, ''));
              if (Number.isFinite(parsed)) set(parsed);
            }}
            keyboardType="number-pad"
            selectTextOnFocus
            accessibilityLabel={label}
            style={[
              styles.valueBox,
              {
                color: colors.text,
                backgroundColor: colors.surfaceSecondary,
                borderRadius: theme.radii.sm,
                fontFamily: theme.typography.fontFamily,
              },
            ]}
          />
        ) : (
          <View style={styles.value}>
            <AppText variant="subheading">
              {value}
              {suffix ? ` ${suffix}` : ''}
            </AppText>
          </View>
        )}
        <Pressable
          onPress={() => set(value + step)}
          disabled={value >= max}
          accessibilityRole="button"
          accessibilityLabel={`Increase ${label ?? 'value'}`}
          style={({ pressed }) => [
            styles.btn,
            {
              backgroundColor: colors.surfaceSecondary,
              borderRadius: theme.radii.sm,
              opacity: value >= max ? 0.35 : pressed ? 0.6 : 1,
            },
          ]}>
          <Ionicons name="add" size={18} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  btn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  value: { minWidth: 56, alignItems: 'center' },
  valueBox: {
    minWidth: 64,
    height: 40,
    paddingHorizontal: 8,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '700',
  },
});
