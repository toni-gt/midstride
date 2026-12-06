import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, shadow } from '@/components/ui';
import { colors, radius, space } from '@/theme';

type IconName = keyof typeof Ionicons.glyphMap;

export const TAB_ICONS: Record<string, [IconName, IconName]> = {
  workout: ['barbell', 'barbell-outline'],
  exercises: ['body', 'body-outline'],
  library: ['albums', 'albums-outline'],
  progress: ['stats-chart', 'stats-chart-outline'],
  settings: ['settings', 'settings-outline'],
};

/** Space screens leave at the bottom so content can scroll above the floating bar. */
export const TAB_BAR_SPACE = 112;

/** The bar's own height (padding + item + border), without the safe-area space under it. */
export const TAB_BAR_HEIGHT = 68;

/** Gap between the tab bar's bottom edge and the screen edge. */
export const tabBarBottom = (insetBottom: number) => Math.max(insetBottom, space.md);

// Floating pill tab bar. Labels stay visible: icons alone are harder to read at 45+.
export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { paddingBottom: tabBarBottom(insets.bottom) }]}>
      <View style={[styles.bar, shadow]} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const focused = index === state.index;
          const { options } = descriptors[route.key];
          const label = typeof options.title === 'string' ? options.title : route.name;
          const [on, off] = TAB_ICONS[route.name] ?? ['ellipse', 'ellipse-outline'];
          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              onPress={onPress}
              style={styles.item}
            >
              <View style={[styles.iconPill, focused && { backgroundColor: colors.salmonDeep }]}>
                <Ionicons name={focused ? on : off} size={22} color={focused ? colors.white : colors.inkSoft} />
              </View>
              <AppText
                numberOfLines={1}
                style={{ fontSize: 12, lineHeight: 16, fontWeight: focused ? '700' : '500' }}
                color={focused ? colors.salmonDeep : colors.inkSoft}
              >
                {label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingHorizontal: space.md },
  bar: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 528,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingVertical: space.sm,
    paddingHorizontal: space.xs,
    borderWidth: 1,
    borderColor: colors.border,
  },
  item: { flex: 1, alignItems: 'center', gap: 2, minHeight: 50, justifyContent: 'center' },
  iconPill: { width: 48, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
