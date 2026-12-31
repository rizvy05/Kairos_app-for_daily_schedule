import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, readableOn } from '@/theme';
import { asIconName, type IconName } from '@/constants/options';
import { hapticTap } from '@/services/feedback';
import { AppText } from './AppText';

export type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger' | 'dangerSolid' | 'success';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName | string;
  iconRight?: IconName | string;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  disabled = false,
  loading = false,
  fullWidth = false,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const { theme } = useTheme();
  const { colors } = theme;
  const inactive = disabled || loading;

  let backgroundColor: string;
  let borderColor: string | undefined;
  let textColor: string;
  switch (variant) {
    case 'primary':
      backgroundColor = colors.primary;
      textColor = colors.onPrimary;
      break;
    case 'secondary':
      backgroundColor = colors.surface;
      borderColor = colors.border;
      textColor = colors.text;
      break;
    case 'soft':
      backgroundColor = colors.primarySoft;
      borderColor = colors.primaryBorder;
      textColor = colors.primary;
      break;
    case 'ghost':
      backgroundColor = 'transparent';
      textColor = colors.primary;
      break;
    case 'danger':
      backgroundColor = colors.dangerSoft;
      textColor = colors.danger;
      break;
    case 'dangerSolid':
      backgroundColor = colors.danger;
      textColor = readableOn(colors.danger);
      break;
    case 'success':
      backgroundColor = colors.successSoft;
      textColor = colors.success;
      break;
  }

  const height = size === 'sm' ? 38 : size === 'lg' ? 54 : 46;
  const paddingHorizontal = size === 'sm' ? 12 : size === 'lg' ? 20 : 16;
  const fontSize = size === 'sm' ? 13 : size === 'lg' ? 16 : 15;
  const iconSize = size === 'sm' ? 15 : 18;

  const handlePress = () => {
    if (inactive) return;
    hapticTap();
    onPress();
  };

  return (
    <Pressable
      onPress={handlePress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        {
          height,
          paddingHorizontal,
          backgroundColor,
          borderColor: borderColor ?? 'transparent',
          borderWidth: borderColor ? 1 : 0,
          borderRadius: theme.radii.md,
          opacity: inactive ? 0.5 : pressed ? 0.82 : 1,
        },
        fullWidth && styles.fullWidth,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : icon ? (
        <Ionicons name={asIconName(icon)} size={iconSize} color={textColor} />
      ) : null}
      <AppText
        numberOfLines={1}
        style={{ color: textColor, fontSize, lineHeight: fontSize + 5, fontWeight: '700', flexShrink: 1 }}>
        {label}
      </AppText>
      {iconRight && !loading ? <Ionicons name={asIconName(iconRight)} size={iconSize} color={textColor} /> : null}
      {loading ? <View /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  fullWidth: {
    alignSelf: 'stretch',
  },
});
