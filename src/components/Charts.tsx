import React, { useState } from 'react';
import { ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';
import { useTheme, mixHex, readableOn } from '@/theme';
import { AppText } from './AppText';

export interface ChartDatum {
  label: string;
  value: number;
  color?: string;
}

interface BarChartProps {
  data: ChartDatum[];
  height?: number;
  color?: string;
  formatValue?: (value: number) => string;
  /** Show the numeric value above every bar (automatic when there are few bars). */
  showValues?: boolean;
}

/** Vertical bar chart drawn with plain views (works on every platform, no layout thrash). */
export function BarChart({ data, height = 140, color, formatValue, showValues }: BarChartProps) {
  const { theme } = useTheme();
  const { colors } = theme;
  const max = Math.max(1, ...data.map((d) => d.value));
  const display = showValues ?? data.length <= 8;
  const labelEvery = data.length > 14 ? Math.ceil(data.length / 7) : data.length > 9 ? 2 : 1;
  const barColor = color ?? colors.primary;

  return (
    <View accessibilityRole="image" accessibilityLabel={data.map((d) => `${d.label}: ${d.value}`).join(', ')}>
      <View style={[styles.barRow, { height }]}>
        {data.map((datum, index) => {
          const ratio = Math.max(0, Math.min(1, datum.value / max));
          const showLabel = display || index === data.length - 1;
          return (
            <View key={`${datum.label}-${index}`} style={styles.barColumn}>
              <View style={styles.barArea}>
                {datum.value > 0 && showLabel ? (
                  <AppText variant="caption" color="muted" style={{ fontSize: 9, lineHeight: 12, marginBottom: 3 }} numberOfLines={1}>
                    {formatValue ? formatValue(datum.value) : String(Math.round(datum.value))}
                  </AppText>
                ) : null}
                <View
                  style={{
                    width: '68%',
                    maxWidth: 26,
                    height: Math.max(datum.value > 0 ? 3 : 0, ratio * (height - 22)),
                    borderRadius: 5,
                    backgroundColor: datum.color ?? barColor,
                  }}
                />
              </View>
            </View>
          );
        })}
      </View>
      <View style={[styles.barRow, { marginTop: 5 }]}>
        {data.map((datum, index) => (
          <View key={`${datum.label}-label-${index}`} style={styles.barColumn}>
            <AppText
              variant="caption"
              color="muted"
              align="center"
              numberOfLines={1}
              style={{ fontSize: 9.5, lineHeight: 13 }}>
              {index % labelEvery === 0 || index === data.length - 1 ? datum.label : ''}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

interface LineChartProps {
  data: ChartDatum[];
  height?: number;
  color?: string;
  showArea?: boolean;
  showDots?: boolean;
}

/** Responsive line chart with soft area fill, rendered with SVG. */
export function LineChart({ data, height = 160, color, showArea = true, showDots = true }: LineChartProps) {
  const { theme } = useTheme();
  const { colors } = theme;
  const [width, setWidth] = useState(300);
  const stroke = color ?? colors.primary;

  const onLayout = (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.width;
    if (next > 0 && Math.abs(next - width) > 1) setWidth(next);
  };

  const padX = 8;
  const padTop = 12;
  const padBottom = 22;
  const innerW = Math.max(1, width - padX * 2);
  const innerH = Math.max(1, height - padTop - padBottom);
  const max = Math.max(1, ...data.map((d) => d.value));
  const count = data.length;

  const points = data.map((datum, index) => {
    const x = count <= 1 ? padX + innerW / 2 : padX + (index / (count - 1)) * innerW;
    const y = padTop + innerH - (Math.max(0, datum.value) / max) * innerH;
    return { x, y };
  });

  const linePoints = points.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPath =
    points.length > 0
      ? `M ${points[0].x} ${padTop + innerH} L ${points.map((p) => `${p.x} ${p.y}`).join(' L ')} L ${points[points.length - 1].x} ${padTop + innerH} Z`
      : '';
  const labelEvery = count > 12 ? Math.ceil(count / 6) : count > 7 ? 2 : 1;

  if (count === 0) {
    return (
      <View style={{ height, alignItems: 'center', justifyContent: 'center' }}>
        <AppText variant="caption" color="muted">
          No data yet
        </AppText>
      </View>
    );
  }

  return (
    <View onLayout={onLayout}>
      <Svg width={width} height={height}>
        {[0.25, 0.5, 0.75, 1].map((ratio) => (
          <Line
            key={ratio}
            x1={padX}
            x2={width - padX}
            y1={padTop + innerH * (1 - ratio)}
            y2={padTop + innerH * (1 - ratio)}
            stroke={colors.divider}
            strokeWidth={1}
            strokeDasharray="3 5"
          />
        ))}
        {showArea && areaPath ? <Path d={areaPath} fill={stroke} fillOpacity={0.12} /> : null}
        <Polyline
          points={linePoints}
          fill="none"
          stroke={stroke}
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {showDots
          ? points.map((point, index) =>
              index === points.length - 1 || count <= 10 ? (
                <Circle
                  key={index}
                  cx={point.x}
                  cy={point.y}
                  r={index === points.length - 1 ? 4 : 2.5}
                  fill={colors.card}
                  stroke={stroke}
                  strokeWidth={2}
                />
              ) : null,
            )
          : null}
      </Svg>
      <View style={{ flexDirection: 'row', paddingHorizontal: padX }}>
        {data.map((datum, index) => (
          <View key={`${datum.label}-${index}`} style={{ flex: 1 }}>
            <AppText variant="caption" color="muted" align="center" numberOfLines={1} style={{ fontSize: 9.5, lineHeight: 13 }}>
              {index % labelEvery === 0 || index === count - 1 ? datum.label : ''}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

interface DonutChartProps {
  data: ChartDatum[];
  size?: number;
  strokeWidth?: number;
  centerLabel?: string;
  centerSub?: string;
}

/** Donut chart with a segment legend underneath. */
export function DonutChart({ data, size = 156, strokeWidth = 22, centerLabel, centerSub }: DonutChartProps) {
  const { theme } = useTheme();
  const { colors } = theme;
  const total = data.reduce((sum, item) => sum + Math.max(0, item.value), 0);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const cx = size / 2;
  const cy = size / 2;
  let cumulative = 0;

  return (
    <View style={{ alignItems: 'center', gap: 14 }}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
          <Circle cx={cx} cy={cy} r={radius} stroke={colors.surfaceSecondary} strokeWidth={strokeWidth} fill="none" />
          {total > 0
            ? data.map((item, index) => {
                const value = Math.max(0, item.value);
                if (value <= 0) return null;
                const fraction = value / total;
                const dash = Math.max(0, fraction * circumference - 2);
                const offset = -cumulative * circumference;
                cumulative += fraction;
                return (
                  <Circle
                    key={`${item.label}-${index}`}
                    cx={cx}
                    cy={cy}
                    r={radius}
                    stroke={item.color ?? colors.primary}
                    strokeWidth={strokeWidth}
                    fill="none"
                    strokeDasharray={`${dash} ${circumference}`}
                    strokeDashoffset={offset}
                    strokeLinecap="butt"
                    transform={`rotate(-90 ${cx} ${cy})`}
                  />
                );
              })
            : null}
        </Svg>
        <View style={{ alignItems: 'center', paddingHorizontal: strokeWidth }}>
          {centerLabel ? (
            <AppText variant="subheading" align="center" numberOfLines={1}>
              {centerLabel}
            </AppText>
          ) : null}
          {centerSub ? (
            <AppText variant="caption" color="secondary" align="center" numberOfLines={1}>
              {centerSub}
            </AppText>
          ) : null}
        </View>
      </View>
      <View style={{ width: '100%', gap: 8 }}>
        {data.map((item, index) => (
          <View key={`${item.label}-legend-${index}`} style={styles.legendRow}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: item.color ?? colors.primary }} />
            <AppText variant="small" style={{ flex: 1 }} numberOfLines={1}>
              {item.label}
            </AppText>
            <AppText variant="small" color="secondary">
              {total > 0 ? `${Math.round((Math.max(0, item.value) / total) * 100)}%` : '0%'}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

export interface HeatCell {
  key: string;
  level: 0 | 1 | 2 | 3 | 4;
  label?: string;
}

interface HeatmapProps {
  /** Columns of days; typically 12 columns × 7 days. */
  columns: HeatCell[][];
  /** Labels under columns (same length as columns). */
  columnLabels?: string[];
  cellSize?: number;
}

/** GitHub-style consistency heatmap with a five-step scale derived from the theme accent. */
export function Heatmap({ columns, columnLabels, cellSize = 16 }: HeatmapProps) {
  const { theme } = useTheme();
  const { colors } = theme;
  const gap = 4;
  const levelColor = (level: HeatCell['level']): string => {
    if (level <= 0) return colors.surfaceSecondary;
    return mixHex(colors.surfaceSecondary, colors.primary, 0.25 + (level / 4) * 0.75);
  };

  return (
    <View style={{ gap: 6 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap, paddingBottom: 2 }}>
        {columns.map((column, colIndex) => (
          <View key={colIndex} style={{ gap }}>
            {column.map((cell) => (
              <View
                key={cell.key}
                accessible
                accessibilityLabel={cell.label ?? `${cell.key}: level ${cell.level}`}
                style={{ width: cellSize, height: cellSize, borderRadius: 4, backgroundColor: levelColor(cell.level) }}
              />
            ))}
          </View>
        ))}
      </ScrollView>
      {columnLabels ? (
        <ScrollView horizontal scrollEnabled={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap }}>
          {columnLabels.map((label, index) => (
            <AppText key={`${label}-${index}`} variant="caption" color="muted" align="center" style={{ width: cellSize, fontSize: 9, lineHeight: 12 }}>
              {label}
            </AppText>
          ))}
        </ScrollView>
      ) : null}
      <View style={[styles.legendRow, { justifyContent: 'flex-end', marginTop: 2 }]}>
        <AppText variant="caption" color="muted">
          Less
        </AppText>
        {([0, 1, 2, 3, 4] as const).map((level) => (
          <View key={level} style={{ width: 11, height: 11, borderRadius: 3, backgroundColor: levelColor(level) }} />
        ))}
        <AppText variant="caption" color="muted">
          More
        </AppText>
      </View>
    </View>
  );
}

/** Tiny horizontal proportion bar for distributions / breakdowns. */
export function BreakdownBar({ segments, height = 10 }: { segments: { value: number; color: string }[]; height?: number }) {
  const { theme } = useTheme();
  const total = segments.reduce((sum, item) => sum + Math.max(0, item.value), 0);
  return (
    <View style={{ flexDirection: 'row', height, borderRadius: height / 2, overflow: 'hidden', backgroundColor: theme.colors.surfaceSecondary }}>
      {total > 0
        ? segments.map((segment, index) =>
            segment.value > 0 ? (
              <View key={index} style={{ flex: segment.value, backgroundColor: segment.color }} />
            ) : null,
          )
        : null}
    </View>
  );
}

/** Used by ring/legend chips for readable text on data colours. */
export function contrastText(color: string): string {
  return readableOn(color);
}

const styles = StyleSheet.create({
  barRow: { flexDirection: 'row', alignItems: 'flex-end' },
  barColumn: { flex: 1, alignItems: 'center' },
  barArea: { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
