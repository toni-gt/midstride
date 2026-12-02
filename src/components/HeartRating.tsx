import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui';
import { colors, space } from '@/theme';

export const RATING_WORDS = ['', 'Not for me', 'Could be better', 'It’s okay', 'I like it', 'I love it!'];

/** One to five hearts. */
export function HeartRating({ value, onChange, size = 36 }: { value: number | null; onChange: (v: number) => void; size?: number }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={styles.row} accessibilityRole="radiogroup">
        {[1, 2, 3, 4, 5].map((n) => {
          const on = value != null && n <= value;
          return (
            <Pressable
              key={n}
              accessibilityRole="radio"
              accessibilityState={{ selected: value === n }}
              accessibilityLabel={`${n} out of 5. ${RATING_WORDS[n]}`}
              onPress={() => onChange(n)}
              hitSlop={6}
              style={({ pressed }) => [styles.heart, pressed && { transform: [{ scale: 0.9 }] }]}
            >
              <Ionicons name={on ? 'heart' : 'heart-outline'} size={size} color={on ? colors.salmonDeep : colors.rose} />
            </Pressable>
          );
        })}
      </View>
      <AppText variant="small" color={colors.inkSoft} style={{ minHeight: 18 }}>
        {value ? RATING_WORDS[value] : 'Tap a heart'}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm, marginBottom: 4 },
  heart: { padding: 2 },
});
