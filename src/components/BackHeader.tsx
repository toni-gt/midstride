import Ionicons from '@expo/vector-icons/Ionicons';
import { Href, useRouter } from 'expo-router';
import { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui';
import { colors, space } from '@/theme';

/** Back button + title for pushed screens. Falls back to `fallback` when opened directly. */
export function BackHeader({ title, fallback, right }: { title: string; fallback: Href; right?: ReactNode }) {
  const router = useRouter();
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
        style={styles.btn}
        hitSlop={8}
      >
        <Ionicons name="chevron-back" size={24} color={colors.ink} />
      </Pressable>
      <AppText variant="heading" style={{ flex: 1 }} numberOfLines={1} accessibilityRole="header">
        {title}
      </AppText>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.lg, paddingBottom: space.sm, maxWidth: 560, width: '100%', alignSelf: 'center' },
  btn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
