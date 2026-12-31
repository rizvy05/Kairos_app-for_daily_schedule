import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '@/theme';
import { AppText } from './AppText';

interface ProgressBarProps {
  progress: number;
  color?: string;
  height?: number;
  trackColor?: string;
  style?: { marginTop?: number; marginBottom?: number };
}

export function ProgressBar({ progress, color, height = 8, trackColor, style }: ProgressBarProps) {
  const { theme } = useTheme();
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={[
        styles.track,
        { height, backgroundColor: trackColor ?? theme.colors.surfaceSecondary, borderRadius: height / 2 },
        style,
      ]}>
      <View
        style={{
          width: `${clamped * 100}%`,
          height: '100%',
          backgroundColor: color ?? theme.colors.primary,
          borderRadius: height / 2,
        }}
      />
    </View>
  );
}

interface RingProgressProps {
  progress: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  children?: React.ReactNode;
  /** Optional centre text when no children are supplied. */
  label?: string;
  sublabel?: string;
}

export function RingProgress({
  progress,
  size = 180,
  strokeWidth = 12,
  color,
  trackColor,
  children,
  label,
  sublabel,
}: RingProgressProps) {
  const { theme } = useTheme();
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped);

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={trackColor ?? theme.colors.surfaceSecondary}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color ?? theme.colors.primary}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
          fill="none"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={styles.ringCenter}>
        {children ?? (
          <>
            {label ? (
              <AppText variant="heading" align="center">
                {label}
              </AppText>
            ) : null}
            {sublabel ? (
              <AppText variant="caption" color="secondary" align="center">
                {sublabel}
              </AppText>
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { width: '100%', overflow: 'hidden' },
  ringCenter: { alignItems: 'center', justifyContent: 'center', padding: 8 },
});
