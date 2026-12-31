import React from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { asIconName, type IconName } from '@/constants/options';
import { hapticTap } from '@/services/feedback';

interface IconButtonProps {
  icon: IconName | string;
  onPress: () => void;
  accessibilityLabel: string;
  color?: string;
  backgroundColor?: string;
  size?: number;
  iconSize?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  color,
  backgroundColor,
  size = 40,
  iconSize,
  disabled = false,
  style,
  testID,
}: IconButtonProps) {
  const { theme } = useTheme();
  const { colors } = theme;
  return (
    <Pressable
      testID={testID}
      onPress={() => {
        if (disabled) return;
        hapticTap();
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      hitSlop={6}
      style={({ pressed }) => [
        styles.base,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: backgroundColor ?? colors.surfaceSecondary,
          opacity: disabled ? 0.4 : pressed ? 0.65 : 1,
        },
        style,
      ]}>
      <Ionicons name={asIconName(icon)} size={iconSize ?? Math.round(size * 0.5)} color={color ?? colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
});
