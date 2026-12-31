import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { asIconName, type IconName } from '@/constants/options';
import { hapticTap } from '@/services/feedback';
import { AppText } from './AppText';

export interface SegmentOption<T extends string | number> {
  value: T;
  label: string;
  icon?: IconName | string;
}

interface SegmentedControlProps<T extends string | number> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  scrollable?: boolean;
  size?: 'sm' | 'md';
  accessibilityLabel?: string;
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  scrollable = false,
  size = 'md',
  accessibilityLabel,
}: SegmentedControlProps<T>) {
  const { theme } = useTheme();
  const { colors } = theme;
  const height = size === 'sm' ? 34 : 40;

  const items = options.map((option) => {
    const selected = option.value === value;
    return (
      <Pressable
        key={String(option.value)}
        onPress={() => {
          if (selected) return;
          hapticTap();
          onChange(option.value);
        }}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={option.label}
        style={({ pressed }) => [
          styles.item,
          {
            height,
            paddingHorizontal: size === 'sm' ? 10 : 10,
            backgroundColor: selected ? colors.card : 'transparent',
            borderRadius: theme.radii.sm,
            opacity: pressed ? 0.75 : 1,
          },
          selected && { shadowColor: colors.shadow, shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
          !scrollable && styles.flex,
        ]}>
        {option.icon ? (
          <Ionicons
            name={asIconName(option.icon)}
            size={size === 'sm' ? 13 : 15}
            color={selected ? colors.primary : colors.muted}
          />
        ) : null}
        <AppText
          numberOfLines={1}
          style={{
            fontSize: size === 'sm' ? 12 : 13,
            lineHeight: size === 'sm' ? 16 : 18,
            fontWeight: '600',
            color: selected ? colors.text : colors.textSecondary,
            flexShrink: 1,
          }}>
          {option.label}
        </AppText>
      </Pressable>
    );
  });

  if (scrollable) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityLabel={accessibilityLabel}
        contentContainerStyle={{
          backgroundColor: colors.surfaceSecondary,
          borderRadius: theme.radii.md,
          padding: 3,
          gap: 3,
        }}>
        {items}
      </ScrollView>
    );
  }

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      style={[styles.track, { backgroundColor: colors.surfaceSecondary, borderRadius: theme.radii.md, padding: 3 }]}>
      {items}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  flex: { flex: 1 },
});
