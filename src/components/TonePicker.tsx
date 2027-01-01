import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { hapticTap } from '@/services/feedback';
import type { ToneOption } from '@/services/sounds';
import { AppText } from './AppText';

interface TonePickerProps<T extends string> {
  value: T;
  options: readonly ToneOption<T>[];
  onChange: (value: T) => void;
  /** When provided, each previewable option gets a small play button. */
  onPreview?: (value: T) => void;
}

/** Radio-style list of alert tones with optional in-app preview. */
export function TonePicker<T extends string>({ value, options, onChange, onPreview }: TonePickerProps<T>) {
  const { theme } = useTheme();
  const { colors } = theme;
  return (
    <View style={{ gap: 8 }} accessibilityRole="radiogroup">
      {options.map((option) => {
        const selected = option.id === value;
        return (
          <View
            key={option.id}
            style={[
              styles.row,
              {
                backgroundColor: selected ? colors.primarySoft : colors.surfaceSecondary,
                borderColor: selected ? colors.primary : colors.border,
                borderRadius: theme.radii.md,
              },
            ]}>
            <Pressable
              onPress={() => {
                if (selected) return;
                hapticTap();
                onChange(option.id);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`${option.label}: ${option.description}`}
              style={styles.main}>
              <Ionicons
                name={selected ? 'radio-button-on' : 'radio-button-off'}
                size={18}
                color={selected ? colors.primary : colors.muted}
              />
              <View style={styles.iconWrap}>
                <Ionicons name={option.icon} size={16} color={selected ? colors.primary : colors.textSecondary} />
              </View>
              <View style={styles.flex}>
                <AppText variant="small" weight="700" color="text">
                  {option.label}
                </AppText>
                <AppText variant="caption" color="secondary" numberOfLines={1}>
                  {option.description}
                </AppText>
              </View>
            </Pressable>
            {onPreview && option.previewable ? (
              <Pressable
                onPress={() => {
                  hapticTap();
                  onPreview(option.id);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Preview ${option.label}`}
                hitSlop={6}
                style={[
                  styles.preview,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    borderRadius: theme.radii.full,
                  },
                ]}>
                <Ionicons name="play" size={13} color={colors.primary} />
              </Pressable>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingRight: 8,
    minHeight: 54,
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 11,
    paddingVertical: 8,
  },
  iconWrap: { width: 26, alignItems: 'center' },
  preview: {
    width: 34,
    height: 34,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
});
