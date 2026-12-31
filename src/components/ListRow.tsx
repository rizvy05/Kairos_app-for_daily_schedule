import React, { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { asIconName, type IconName } from '@/constants/options';
import { hapticTap } from '@/services/feedback';
import { AppText } from './AppText';

interface ListRowProps {
  title: string;
  subtitle?: string;
  icon?: IconName | string;
  iconColor?: string;
  iconBackground?: string;
  right?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  showChevron?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: { paddingVertical?: number };
}

/** Reusable settings / summary row. */
export function ListRow({
  title,
  subtitle,
  icon,
  iconColor,
  iconBackground,
  right,
  onPress,
  onLongPress,
  showChevron = false,
  destructive = false,
  disabled = false,
  accessibilityLabel,
  style,
}: ListRowProps) {
  const { theme } = useTheme();
  const { colors } = theme;
  const titleColor = destructive ? colors.danger : colors.text;
  const fg = iconColor ?? (destructive ? colors.danger : colors.primary);
  const bg = iconBackground ?? (destructive ? colors.dangerSoft : colors.primarySoft);

  const content = (
    <>
      {icon ? (
        <View style={[styles.icon, { backgroundColor: bg, borderRadius: theme.radii.md }]}>
          <Ionicons name={asIconName(icon)} size={19} color={fg} />
        </View>
      ) : null}
      <View style={styles.flex}>
        <AppText variant="body" weight="600" style={{ color: titleColor }} numberOfLines={2}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color="secondary" style={{ marginTop: 2 }} numberOfLines={3}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
      {showChevron ? <Ionicons name="chevron-forward" size={18} color={colors.muted} /> : null}
    </>
  );

  if (!onPress && !onLongPress) {
    return <View style={[styles.row, { paddingVertical: theme.layout.compact ? 9 : 11 }, style]}>{content}</View>;
  }

  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        hapticTap();
        onPress?.();
      }}
      onLongPress={onLongPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.row,
        { paddingVertical: theme.layout.compact ? 9 : 11, opacity: disabled ? 0.45 : pressed ? 0.65 : 1 },
        style,
      ]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46 },
  icon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
});
