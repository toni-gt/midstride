import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { TAB_BAR_HEIGHT, TAB_BAR_SPACE, tabBarBottom } from '@/components/TabBar';
import { AppText } from '@/components/ui';
import { colors, gradients, space } from '@/theme';

/** Layout for each tab: soft pink wash at the top, big title, scrolls above the floating tab bar. */
export function TabScreen({
  title,
  titleNode,
  onBack,
  titleRight,
  subtitle,
  children,
  floating,
  refreshing,
  onRefresh,
}: {
  title: string;
  /** Replaces the plain title, e.g. a title that opens a menu. */
  titleNode?: ReactNode;
  /** Shows a back button above the title (for screens opened from another one). */
  onBack?: () => void;
  titleRight?: ReactNode;
  subtitle?: string;
  children: ReactNode;
  floating?: ReactNode; // e.g. a call-to-action pinned above the tab bar
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const insets = useSafeAreaInsets();
  // Floating buttons sit clear above the tab bar, with a gap, whatever the phone's bottom inset.
  const floatBottom = TAB_BAR_HEIGHT + tabBarBottom(insets.bottom) + space.md;
  return (
    <View style={{ flex: 1, backgroundColor: colors.blush }}>
      <LinearGradient colors={gradients.header} style={styles.wash} pointerEvents="none" />
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: TAB_BAR_SPACE + (floating ? 100 : space.lg) }]}
          refreshControl={
            onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.salmonDeep} /> : undefined
          }
        >
          {onBack ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={styles.back} hitSlop={8}>
              <Ionicons name="chevron-back" size={24} color={colors.ink} />
            </Pressable>
          ) : null}
          <View style={styles.titleRow}>
            <View style={{ flex: 1 }}>
              {subtitle ? (
                <AppText variant="small" color={colors.inkSoft}>
                  {subtitle}
                </AppText>
              ) : null}
              {titleNode ?? (
                <AppText variant="display" accessibilityRole="header">
                  {title}
                </AppText>
              )}
            </View>
            {titleRight}
          </View>
          {children}
        </ScrollView>
        {floating ? (
          <View pointerEvents="box-none" style={[styles.floating, { bottom: floatBottom }]}>
            {floating}
          </View>
        ) : null}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  wash: { position: 'absolute', top: 0, left: 0, right: 0, height: 280 },
  content: { padding: space.lg, width: '100%', maxWidth: 560, alignSelf: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: space.md, gap: space.md },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  floating: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: space.lg },
});
