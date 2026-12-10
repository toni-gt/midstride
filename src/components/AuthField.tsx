import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { AppText } from '@/components/ui';
import { colors, radius, space } from '@/theme';

type IconName = keyof typeof Ionicons.glyphMap;

/** A text field with an icon on the left; password fields get a show/hide eye on the right. */
export function AuthField({
  label,
  icon,
  password,
  ...rest
}: TextInputProps & { label: string; icon: IconName; password?: boolean }) {
  const [focused, setFocused] = useState(false);
  const [shown, setShown] = useState(false);
  return (
    <View style={{ marginBottom: space.md }}>
      <AppText variant="small" color={colors.inkSoft} style={styles.label}>
        {label.toUpperCase()}
      </AppText>
      <View style={[styles.box, focused && { borderColor: colors.salmonDeep }]}>
        <Ionicons name={icon} size={20} color={focused ? colors.salmonDeep : colors.inkSoft} />
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.inkSoft}
          secureTextEntry={password && !shown}
          {...rest}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          style={[styles.input, { outlineStyle: 'none' } as object]}
        />
        {password ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={shown ? 'Hide password' : 'Show password'}
            onPress={() => setShown((s) => !s)}
            hitSlop={10}
          >
            <Ionicons name={shown ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.inkSoft} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { letterSpacing: 1, fontWeight: '600', marginBottom: space.xs },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 54,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    paddingHorizontal: space.md,
  },
  input: { flex: 1, fontSize: 16, color: colors.ink, paddingVertical: 12 },
});
