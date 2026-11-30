import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path, Polyline, Text as SvgText } from 'react-native-svg';
import { AppText } from '@/components/ui';
import { colors } from '@/theme';

/** Simple trend line with min/max gridlines and first/last dates. Reads well at a glance. */
export function LineChart({
  values,
  dates,
  unit,
  height = 160,
  label,
}: {
  values: number[];
  dates: string[]; // ISO dates, same length as values
  unit: string;
  height?: number;
  label: string; // spoken summary for screen readers
}) {
  const [w, setW] = useState(320);
  if (values.length < 2) return null;
  const padX = 10;
  const gutter = 56; // room on the right for the min/max labels
  const padTop = 14;
  const padBottom = 24;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number) => padX + (i / (values.length - 1)) * (w - padX * 2 - gutter);
  const y = (v: number) => padTop + (1 - (v - min) / span) * (height - padTop - padBottom);
  const pts = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const area = `M${x(0)},${height - padBottom} L${values.map((v, i) => `${x(i)},${y(v)}`).join(' L')} L${x(values.length - 1)},${height - padBottom} Z`;
  const fmt = (d: string) => {
    const [yy, m, dd] = d.split('-').map(Number);
    return new Date(yy, m - 1, dd).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };
  const num = (v: number) => (Math.round(v * 10) / 10).toString();

  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} accessible accessibilityRole="image" accessibilityLabel={label}>
      <Svg width={w} height={height}>
        <Line x1={padX} x2={w - gutter} y1={y(max)} y2={y(max)} stroke={colors.border} strokeDasharray="4 4" />
        <Line x1={padX} x2={w - gutter} y1={y(min)} y2={y(min)} stroke={colors.border} strokeDasharray="4 4" />
        <Path d={area} fill={colors.pinkSoft} opacity={0.7} />
        <Polyline points={pts} fill="none" stroke={colors.salmonDeep} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
        {values.map((v, i) => (
          <Circle key={i} cx={x(i)} cy={y(v)} r={i === values.length - 1 ? 5 : 3} fill={colors.salmonDeep} stroke={colors.white} strokeWidth={i === values.length - 1 ? 2 : 0} />
        ))}
        <SvgText x={w - 2} y={y(max) + 4} fontSize={12} fill={colors.inkSoft} textAnchor="end">
          {`${num(max)} ${unit}`}
        </SvgText>
        {max !== min ? (
          <SvgText x={w - 2} y={y(min) + 4} fontSize={12} fill={colors.inkSoft} textAnchor="end">
            {`${num(min)} ${unit}`}
          </SvgText>
        ) : null}
        <SvgText x={padX} y={height - 6} fontSize={12} fill={colors.inkSoft}>
          {fmt(dates[0])}
        </SvgText>
        <SvgText x={w - gutter} y={height - 6} fontSize={12} fill={colors.inkSoft} textAnchor="end">
          {fmt(dates[dates.length - 1])}
        </SvgText>
      </Svg>
    </View>
  );
}

export function ChartEmpty({ text }: { text: string }) {
  return (
    <AppText color={colors.inkSoft} style={{ marginVertical: 8 }}>
      {text}
    </AppText>
  );
}
