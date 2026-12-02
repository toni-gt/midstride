import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { AppText } from '@/components/ui';
import { colors, radius } from '@/theme';

// A scroll wheel for picking one value: the chosen value sits big in the middle band and the
// neighbours shrink and fade above and below. She scrolls (or taps a neighbour) to choose.
// Screen readers get one adjustable control: swipe up or down to change the value.

type Value = number | string;

const ROW = 52; // height of one row

const selectedIndexOf = <T,>(values: readonly T[], value: T) => Math.max(0, values.indexOf(value));
const VISIBLE = 5; // rows on screen (odd, so one sits in the middle)

export function WheelPicker<T extends Value>({
  values,
  value,
  onChange,
  format = (v) => String(v),
  unit,
  label,
  style,
  rows = VISIBLE,
}: {
  values: readonly T[];
  value: T;
  onChange: (v: T) => void;
  format?: (v: T) => string;
  unit?: string; // small word beside the chosen value ("min", "kg")
  label: string; // read by screen readers
  style?: ViewStyle;
  rows?: number;
}) {
  const list = useRef<FlatList<T>>(null);
  const [scrollY] = useState(() => new Animated.Value(selectedIndexOf(values, value) * ROW));
  const pad = ROW * Math.floor(rows / 2);
  const selected = selectedIndexOf(values, value);
  // The row under the band while she scrolls, so the haptic tick and the highlight follow her finger.
  const [live, setLive] = useState(selected);
  const lastTick = useRef(selected);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // When the value changes from outside (or on first show), bring it to the middle.
  useEffect(() => {
    list.current?.scrollToOffset({ offset: selected * ROW, animated: false });
  }, [selected]);

  const indexAt = (y: number) => Math.max(0, Math.min(values.length - 1, Math.round(y / ROW)));

  const settle = (y: number) => {
    const i = indexAt(y);
    setLive(i);
    if (values[i] !== value) onChange(values[i]);
    // Snap exactly onto the row (web has no native snapping).
    if (Math.abs(y - i * ROW) > 1) list.current?.scrollToOffset({ offset: i * ROW, animated: true });
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    scrollY.setValue(y);
    const i = indexAt(y);
    if (i !== lastTick.current) {
      lastTick.current = i;
      setLive(i);
      if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
    }
    // Web fires no momentum-end event: settle once the scrolling stops.
    if (Platform.OS === 'web') {
      if (settleTimer.current) clearTimeout(settleTimer.current);
      settleTimer.current = setTimeout(() => settle(y), 140);
    }
  };

  useEffect(() => {
    const timer = settleTimer;
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const step = (dir: 1 | -1) => {
    const i = Math.max(0, Math.min(values.length - 1, selected + dir));
    if (i !== selected) onChange(values[i]);
  };

  const getItemLayout = useMemo(
    () => (_: ArrayLike<T> | null | undefined, index: number) => ({ length: ROW, offset: ROW * index, index }),
    [],
  );

  return (
    <View
      style={[{ height: ROW * rows }, style]}
      accessible={Platform.OS !== 'web'}
      accessibilityRole={Platform.OS !== 'web' ? 'adjustable' : undefined}
      accessibilityLabel={label}
      accessibilityValue={{ text: `${format(value)}${unit ? ` ${unit}` : ''}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      {/* The band behind the chosen value */}
      <View pointerEvents="none" style={[styles.band, { top: pad }]} />
      <FlatList
        ref={list}
        data={values as T[]}
        keyExtractor={(v) => String(v)}
        getItemLayout={getItemLayout}
        initialScrollIndex={selected}
        showsVerticalScrollIndicator={false}
        snapToInterval={ROW}
        decelerationRate="fast"
        nestedScrollEnabled
        contentContainerStyle={{ paddingVertical: pad }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.y)}
        onScrollEndDrag={(e) => {
          // A slow drag with no fling ends without momentum: settle here instead.
          const v = e.nativeEvent.velocity?.y ?? 0;
          if (Math.abs(v) < 0.05) settle(e.nativeEvent.contentOffset.y);
        }}
        windowSize={7}
        initialNumToRender={rows + 4}
        renderItem={({ item, index }) => {
          const range = [-2, -1, 0, 1, 2].map((d) => (index + d) * ROW);
          const scale = scrollY.interpolate({ inputRange: range, outputRange: [0.62, 0.8, 1, 0.8, 0.62], extrapolate: 'clamp' });
          const opacity = scrollY.interpolate({ inputRange: range, outputRange: [0.25, 0.5, 1, 0.5, 0.25], extrapolate: 'clamp' });
          const on = index === live;
          return (
            <Pressable
              onPress={() => list.current?.scrollToOffset({ offset: index * ROW, animated: true })}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={styles.row}
            >
              <Animated.View style={[styles.rowInner, { opacity, transform: [{ scale }] }]}>
                <AppText style={[styles.value, { color: on ? colors.ink : colors.inkSoft }]}>{format(item)}</AppText>
                {unit && on ? (
                  <AppText variant="small" color={colors.inkSoft} style={styles.unit}>
                    {unit}
                  </AppText>
                ) : null}
              </Animated.View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: ROW,
    borderRadius: radius.lg,
    backgroundColor: colors.pinkSoft,
  },
  row: { height: ROW, alignItems: 'center', justifyContent: 'center' },
  rowInner: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  value: { fontSize: 30, lineHeight: 38, fontWeight: '800' },
  unit: { fontWeight: '600' },
});
