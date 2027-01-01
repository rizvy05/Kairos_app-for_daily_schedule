import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme';
import { splitClockSeconds, pad2 } from '@/utils/date';
import { AppText } from './AppText';

interface HmsClockProps {
  totalSeconds: number;
  /** Font size of the digits; unit columns scale from this. */
  numberSize?: number;
  color?: string;
  /** Color of the colon separators. Defaults to the digit color. */
  accentColor?: string;
  showLabels?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Structured hour / minute / second readout. Used by the full-screen focus timer and
 * the full-screen Focus Shield countdown so both count down in the same visual language.
 */
export function HmsClock({
  totalSeconds,
  numberSize = 48,
  color,
  accentColor,
  showLabels = true,
  style,
}: HmsClockProps) {
  const { theme } = useTheme();
  const { colors } = theme;
  const { hours, minutes, seconds } = splitClockSeconds(totalSeconds);
  const digitColor = color ?? colors.text;
  const lineHeight = Math.round(numberSize * 1.12);
  const unitWidth = Math.max(Math.round(numberSize * 1.34), 44);
  const colonWidth = Math.max(Math.round(numberSize * 0.4), 12);
  const labelSize = Math.max(9, Math.round(numberSize * 0.21));

  const units: { value: number; label: string }[] = [
    { value: hours, label: 'Hours' },
    { value: minutes, label: 'Minutes' },
    { value: seconds, label: 'Seconds' },
  ];

  return (
    <View
      accessible
      accessibilityRole="text"
      style={[styles.row, style]}
      accessibilityLabel={`${hours} hours ${minutes} minutes ${seconds} seconds`}>
      {units.map((unit, index) => (
        <React.Fragment key={unit.label}>
          {index > 0 ? (
            <View style={[styles.colon, { width: colonWidth, height: lineHeight }]}>
              <AppText
                variant="number"
                style={{
                  fontSize: numberSize,
                  lineHeight,
                  color: accentColor ?? digitColor,
                  fontVariant: ['tabular-nums'],
                  includeFontPadding: false,
                }}>
                :
              </AppText>
            </View>
          ) : null}
          <View style={[styles.unit, { width: unitWidth }]}>
            <AppText
              variant="number"
              numberOfLines={1}
              style={{
                fontSize: numberSize,
                lineHeight,
                color: digitColor,
                fontVariant: ['tabular-nums'],
                letterSpacing: -1,
                includeFontPadding: false,
              }}>
              {pad2(unit.value)}
            </AppText>
            {showLabels ? (
              <AppText
                variant="overline"
                color="secondary"
                numberOfLines={1}
                style={[styles.label, { fontSize: labelSize, lineHeight: labelSize + 3 }]}>
                {unit.label}
              </AppText>
            ) : null}
          </View>
        </React.Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center' },
  unit: { alignItems: 'center' },
  colon: { alignItems: 'center', justifyContent: 'center' },
  label: { marginTop: 2, textAlign: 'center', letterSpacing: 0.4, includeFontPadding: false },
});
