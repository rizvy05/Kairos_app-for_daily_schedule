import React, { type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme';
import { hapticTap } from '@/services/feedback';

export interface CardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  onLongPress?: () => void;
  padding?: number;
  disabled?: boolean;
  accessibilityLabel?: string;
}

/** Themed surface card using the user's card style, radius and density preferences. */
export function Card({ children, style, onPress, onLongPress, padding, disabled = false, accessibilityLabel }: CardProps) {
  const { theme } = useTheme();
  const base = [
    theme.card,
    { borderRadius: theme.radii.lg, padding: padding ?? theme.layout.cardPadding },
    style,
  ];

  if (onPress || onLongPress) {
    return (
      <Pressable
        onPress={
          onPress
            ? () => {
                if (disabled) return;
                hapticTap();
                onPress();
              }
            : undefined
        }
        onLongPress={onLongPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled }}
        style={({ pressed }) => [base, pressed && { opacity: 0.86 }, disabled && { opacity: 0.55 }]}>
        {children}
      </Pressable>
    );
  }

  return <View style={base}>{children}</View>;
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const { theme } = useTheme();
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.divider }, style]} />;
}
