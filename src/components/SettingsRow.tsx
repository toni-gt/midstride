import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View, ViewStyle } from 'react-native';
import { AppText, shadow } from '@/components/ui';
import { colors, radius, space, TAP } from '@/theme';

export type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

// Soft pastel bubbles for settings icons. Each pair keeps the icon readable on its tint (3:1+).
export const TINTS = {
  rose: { bg: 'rgba(240,165,147,0.16)', fg: '#F0A593' },
  blossom: { bg: 'rgba(244,143,177,0.16)', fg: '#F48FB1' },
  lilac: { bg: 'rgba(196,160,230,0.16)', fg: '#C9A6EC' },
  peach: { bg: 'rgba(255,176,140,0.16)', fg: '#FFB38C' },
  mint: { bg: 'rgba(111,207,159,0.16)', fg: '#6FCF9F' },
  sky: { bg: 'rgba(130,180,235,0.16)', fg: '#8CBBF0' },
  gold: { bg: 'rgba(242,196,107,0.16)', fg: '#F2C46B' },
} as const;
export type Tint = keyof typeof TINTS;

export function IconBubble({ icon, tint = 'rose', size = 36 }: { icon: IconName; tint?: Tint; size?: number }) {
  const t = TINTS[tint];
  return (
    <View style={[styles.bubble, { width: size, height: size, borderRadius: size * 0.34, backgroundColor: t.bg }]}>
      <MaterialCommunityIcons name={icon} size={size * 0.56} color={t.fg} />
    </View>
  );
}

/** A rounded white card that holds a group of rows, separated by hairlines. */
export function SettingsGroup({ title, children, style }: { title?: string; children: ReactNode; style?: ViewStyle }) {
  return (
    <View style={[{ marginBottom: space.lg }, style]}>
      {title ? (
        <AppText variant="small" color={colors.inkSoft} style={styles.groupTitle} accessibilityRole="header">
          {title.toUpperCase()}
        </AppText>
      ) : null}
      <View style={styles.group}>{children}</View>
    </View>
  );
}

/** One tappable row: icon bubble, label (and optional sub-label), value or action on the right, chevron. */
export function SettingsRow({
  icon,
  tint,
  label,
  sub,
  value,
  action,
  onPress,
  last,
  danger,
  external,
  accessibilityLabel,
  checked,
}: {
  icon: IconName;
  tint?: Tint;
  label: string;
  sub?: string;
  value?: string;
  action?: string; // small pill on the right, e.g. "Manage"
  checked?: boolean; // shows a tick instead of a chevron (for pick-one lists)
  onPress?: () => void;
  last?: boolean;
  danger?: boolean;
  external?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={checked !== undefined ? 'radio' : external ? 'link' : 'button'}
      accessibilityState={checked !== undefined ? { selected: checked } : undefined}
      accessibilityLabel={accessibilityLabel ?? [label, sub, value].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.blush }]}
    >
      <IconBubble icon={icon} tint={danger ? 'rose' : tint} />
      <View style={[styles.rowBody, !last && styles.divider]}>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong" color={danger ? colors.danger : colors.ink}>
            {label}
          </AppText>
          {sub ? (
            <AppText variant="small" color={colors.inkSoft} numberOfLines={2}>
              {sub}
            </AppText>
          ) : null}
        </View>
        {value ? (
          <AppText variant="small" color={colors.inkSoft} numberOfLines={1} style={{ maxWidth: '45%' }}>
            {value}
          </AppText>
        ) : null}
        {action ? (
          <View style={styles.pill}>
            <AppText variant="small" color={colors.salmonDeep} style={{ fontWeight: '700' }}>
              {action}
            </AppText>
          </View>
        ) : checked !== undefined ? (
          checked ? <Ionicons name="checkmark-circle" size={24} color={colors.salmonDeep} /> : <View style={styles.radioOff} />
        ) : (
          <Ionicons name={external ? 'open-outline' : 'chevron-forward'} size={external ? 16 : 18} color={colors.inkSoft} />
        )}
      </View>
    </Pressable>
  );
}

/** A row with an on/off switch. */
export function SettingsSwitch({
  icon,
  tint,
  label,
  sub,
  value,
  onChange,
  last,
  disabled,
}: {
  icon: IconName;
  tint?: Tint;
  label: string;
  sub?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  last?: boolean;
  disabled?: boolean;
}) {
  return (
    <View style={[styles.row, disabled && { opacity: 0.5 }]}>
      <IconBubble icon={icon} tint={tint} />
      <View style={[styles.rowBody, !last && styles.divider]}>
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong">{label}</AppText>
          {sub ? (
            <AppText variant="small" color={colors.inkSoft}>
              {sub}
            </AppText>
          ) : null}
        </View>
        <Switch
          value={value}
          onValueChange={onChange}
          disabled={disabled}
          accessibilityLabel={label}
          trackColor={{ false: colors.border, true: colors.salmon }}
          thumbColor={value ? colors.salmonDeep : colors.inkSoft}
          ios_backgroundColor={colors.border}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: { alignItems: 'center', justifyContent: 'center' },
  groupTitle: { fontWeight: '700', letterSpacing: 0.6, marginLeft: space.sm, marginBottom: space.xs },
  group: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...shadow,
    shadowOpacity: 0.06,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingLeft: space.lg, minHeight: TAP + 12 },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingRight: space.lg, paddingVertical: space.md, alignSelf: 'stretch' },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  radioOff: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.border },
  pill: { borderWidth: 1.5, borderColor: colors.salmon, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 4 },
});
