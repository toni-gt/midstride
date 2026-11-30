import Ionicons from '@expo/vector-icons/Ionicons';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui';
import { colors, radius, space } from '@/theme';

/** Big −/+ control for weights, reps and seconds. Easier than typing mid-set. */
export function Stepper({
  label,
  value,
  unit,
  onChange,
  step,
  min = 0,
  max = 999,
  format,
}: {
  label: string;
  value: number;
  unit: string;
  onChange: (v: number) => void;
  step: number;
  min?: number;
  max?: number;
  format?: (v: number) => string;
}) {
  const shown = format ? format(value) : String(value);
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v * 10) / 10)));
  return (
    <View
      style={styles.wrap}
      // Native screen readers get one swipe-to-adjust control; web has no "adjustable" role, so it keeps the buttons.
      accessible={Platform.OS !== 'web'}
      accessibilityRole={Platform.OS !== 'web' ? 'adjustable' : undefined}
      accessibilityLabel={label}
      accessibilityValue={{ text: `${shown} ${unit}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? step : -step))}
    >
      <AppText variant="small" color={colors.inkSoft} style={{ textAlign: 'center' }}>
        {label}
      </AppText>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Less ${label.toLowerCase()}`}
          onPress={() => set(value - step)}
          disabled={value <= min}
          style={({ pressed }) => [styles.btn, pressed && { backgroundColor: colors.pinkSoft }, value <= min && { opacity: 0.4 }]}
          hitSlop={6}
        >
          <Ionicons name="remove" size={26} color={colors.salmonDeep} />
        </Pressable>
        <View style={{ alignItems: 'center', flex: 1, minWidth: 0 }}>
          <AppText style={{ fontSize: 28, lineHeight: 34, fontWeight: '800' }} numberOfLines={1} adjustsFontSizeToFit>{shown}</AppText>
          <AppText variant="small" color={colors.inkSoft}>
            {unit}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`More ${label.toLowerCase()}`}
          onPress={() => set(value + step)}
          disabled={value >= max}
          style={({ pressed }) => [styles.btn, pressed && { backgroundColor: colors.pinkSoft }]}
          hitSlop={6}
        >
          <Ionicons name="add" size={26} color={colors.salmonDeep} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.xl, padding: space.sm, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  btn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
