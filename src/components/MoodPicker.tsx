import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui';
import type { Mood } from '@/lib/feelings';
import { colors, radius, space } from '@/theme';

/** One row of five feelings; tap again to clear. Used before and after a workout. */
export function MoodPicker({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: Mood; label: string; icon: string }[];
  value: Mood | null;
  onChange: (m: Mood | null) => void;
}) {
  return (
    <View style={{ marginBottom: space.lg }}>
      <AppText variant="heading" style={{ marginBottom: space.sm }}>
        {label}
      </AppText>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
        {options.map((o) => {
          const on = value === o.value;
          return (
            <Pressable
              key={o.value + o.label}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={o.label}
              onPress={() => {
                if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
                onChange(on ? null : o.value);
              }}
              style={[styles.item, on && styles.itemOn]}
            >
              <Ionicons name={o.icon as keyof typeof Ionicons.glyphMap} size={22} color={on ? colors.white : colors.salmonDeep} />
              <AppText style={styles.label} color={on ? colors.white : colors.ink} numberOfLines={1} adjustsFontSizeToFit>
                {o.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  item: {
    flex: 1,
    minHeight: 72,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: space.xs,
    paddingHorizontal: 2,
  },
  itemOn: { backgroundColor: colors.salmonDeep, borderColor: colors.salmonDeep },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
});
