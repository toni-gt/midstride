import { LinearGradient } from 'expo-linear-gradient';
import { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { TAB_BAR_HEIGHT, TAB_BAR_SPACE, tabBarBottom } from '@/components/TabBar';
import { AppText } from '@/components/ui';
import { colors, gradients, space } from '@/theme';

/** Layout for each tab: soft pink wash at the top, big title, scrolls above the floating tab bar. */
export function TabScreen({
  title,
  titleRight,
  subtitle,
  children,
  floating,
  refreshing,
  onRefresh,
}: {
  title: string;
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
          <View style={styles.titleRow}>
            <View style={{ flex: 1 }}>
              {subtitle ? (
                <AppText variant="small" color={colors.inkSoft}>
                  {subtitle}
                </AppText>
              ) : null}
              <AppText variant="display" accessibilityRole="header">
                {title}
              </AppText>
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
  floating: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: space.lg },
});
