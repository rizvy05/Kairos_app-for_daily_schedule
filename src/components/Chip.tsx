import React from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, readableOn } from '@/theme';
import { asIconName, type IconName } from '@/constants/options';
import { AppText } from './AppText';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName | string;
  /** Optional custom accent colour (e.g. priority, project colour). */
  color?: string;
  size?: 'sm' | 'md';
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  accessibilityLabel?: string;
}

export function Chip({
  label,
  selected = false,
  onPress,
  icon,
  color,
  size = 'md',
  style,
  disabled = false,
  accessibilityLabel,
}: ChipProps) {
  const { theme } = useTheme();
  const { colors } = theme;
  let backgroundColor: string = colors.surfaceSecondary;
  let borderColor: string = colors.border;
  let foreground: string = colors.textSecondary;

  if (selected) {
    if (color) {
      backgroundColor = color;
      borderColor = color;
      foreground = readableOn(color);
    } else {
      backgroundColor = colors.primary;
      borderColor = colors.primary;
      foreground = colors.onPrimary;
    }
  } else if (color) {
    borderColor = color;
    foreground = colors.text;
  }

  const height = size === 'sm' ? 30 : 36;
  const fontSize = size === 'sm' ? 12 : 13;

  const content = (
    <>
      {icon ? <Ionicons name={asIconName(icon)} size={size === 'sm' ? 13 : 15} color={foreground} /> : null}
      <AppText numberOfLines={1} style={{ color: foreground, fontSize, lineHeight: fontSize + 4, fontWeight: '600' }}>
        {label}
      </AppText>
    </>
  );

  const baseStyle = [
    styles.chip,
    {
      height,
      paddingHorizontal: size === 'sm' ? 10 : 12,
      backgroundColor,
      borderColor,
      borderRadius: theme.radii.full,
      opacity: disabled ? 0.45 : 1,
    },
    style,
  ];

  if (!onPress) return <Pressable disabled style={baseStyle}>{content}</Pressable>;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [baseStyle, pressed && { opacity: 0.75 }]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
});
