import React from 'react';
import { Text, type TextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/theme';
import { TEXT_STYLES, type TextVariant } from '@/theme/tokens';

export type TextColorToken =
  | 'text'
  | 'secondary'
  | 'muted'
  | 'accent'
  | 'onAccent'
  | 'primary'
  | 'onPrimary'
  | 'danger'
  | 'success'
  | 'warning'
  | 'info'
  | 'card';

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  color?: TextColorToken;
  weight?: TextStyle['fontWeight'];
  align?: TextStyle['textAlign'];
}

/** Themed text primitive. Every piece of text in KAIROS renders through this component. */
export function AppText({
  variant = 'body',
  color = 'text',
  weight,
  align,
  style,
  children,
  ...rest
}: AppTextProps) {
  const { theme } = useTheme();
  const token = TEXT_STYLES[variant];
  const scale = theme.typography.scale;
  const c = theme.colors;
  const colorMap: Record<TextColorToken, string> = {
    text: c.text,
    secondary: c.textSecondary,
    muted: c.muted,
    accent: c.accent,
    onAccent: c.onAccent,
    primary: c.primary,
    onPrimary: c.onPrimary,
    danger: c.danger,
    success: c.success,
    warning: c.warning,
    info: c.info,
    card: c.card,
  };
  return (
    <Text
      {...rest}
      style={[
        {
          fontSize: Math.round(token.fontSize * scale * 10) / 10,
          lineHeight: Math.round(token.lineHeight * scale),
          fontWeight: weight ?? token.fontWeight,
          letterSpacing: token.letterSpacing,
          textTransform: token.uppercase ? 'uppercase' : undefined,
          color: colorMap[color],
          fontFamily: theme.typography.fontFamily,
          textAlign: align,
        },
        style,
      ]}>
      {children}
    </Text>
  );
}
