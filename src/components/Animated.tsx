import React, { type ReactNode } from 'react';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useTheme } from '@/theme';

interface FadeInViewProps {
  children: ReactNode;
  delay?: number;
  /** Slide up slightly while fading in. */
  rise?: boolean;
  style?: object;
}

/** Theme-respecting enter animation. Renders a plain view when animations are disabled. */
export function FadeInView({ children, delay = 0, rise = true, style }: FadeInViewProps) {
  const { theme } = useTheme();
  if (!theme.motion) return <>{children}</>;
  return (
    <Animated.View
      entering={(rise ? FadeInDown : FadeIn).delay(Math.min(delay, 400)).duration(320)}
      exiting={FadeOut.duration(150)}
      style={style}>
      {children}
    </Animated.View>
  );
}
