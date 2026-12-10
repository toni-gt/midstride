import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui';
import { appleAvailable, continueWith, googleAvailable } from '@/lib/socialAuth';
import type { SocialMode, SocialProvider } from '@/lib/socialConfig';
import { colors, radius, space } from '@/theme';

/**
 * "Continue with Apple" (iPhone) and "Continue with Google" (iPhone and Android), with an
 * "or" line under them. Shows nothing where neither is available (web, or not set up yet).
 * Apple's style rules: white button with the Apple logo on a dark screen, same size as the others.
 */
export function SocialButtons({
  mode,
  disabled,
  onDisabledPress,
  onDone,
  onError,
  preview,
  divider = 'below',
}: {
  mode: SocialMode;
  disabled?: boolean;
  /** Tapped while disabled (e.g. she hasn't ticked "I agree" yet). */
  onDisabledPress?: () => void;
  onDone: (name: string | null) => void;
  onError: (message: string) => void;
  /** Screenshots only: show both buttons on web. */
  preview?: boolean;
  /** Where the "or" line goes: under the buttons (sign in) or above them (after the email form). */
  divider?: 'below' | 'above';
}) {
  const [apple, setApple] = useState(!!preview);
  const google = !!preview || googleAvailable();
  const [busy, setBusy] = useState<SocialProvider | null>(null);

  useEffect(() => {
    if (preview) return;
    appleAvailable().then(setApple).catch(() => setApple(false));
  }, [preview]);

  if (!apple && !google) return null;

  const go = async (provider: SocialProvider) => {
    if (disabled) {
      onDisabledPress?.();
      return;
    }
    setBusy(provider);
    try {
      const res = await continueWith(provider, mode);
      if (!res.cancelled) onDone(res.name);
    } catch (e) {
      onError((e as { message?: string })?.message ?? 'Something went wrong. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const orLine = (
    <View style={styles.orRow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.line} />
      <AppText variant="small" color={colors.inkSoft}>
        {divider === 'below' ? 'or use your email' : 'or'}
      </AppText>
      <View style={styles.line} />
    </View>
  );

  return (
    <View style={{ gap: space.sm }}>
      {divider === 'above' ? orLine : null}
      {apple && (Platform.OS === 'ios' || preview) ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continue with Apple"
          accessibilityState={{ disabled: !!disabled || !!busy }}
          onPress={() => go('apple')}
          disabled={!!busy}
          style={({ pressed }) => [styles.btn, styles.apple, (disabled || pressed) && { opacity: disabled ? 0.55 : 0.85 }]}
        >
          {busy === 'apple' ? (
            <ActivityIndicator color="#000" />
          ) : (
            <>
              <Ionicons name="logo-apple" size={22} color="#000" />
              <AppText variant="bodyStrong" color="#000">
                Continue with Apple
              </AppText>
            </>
          )}
        </Pressable>
      ) : null}
      {google ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continue with Google"
          accessibilityState={{ disabled: !!disabled || !!busy }}
          onPress={() => go('google')}
          disabled={!!busy}
          style={({ pressed }) => [styles.btn, styles.google, (disabled || pressed) && { opacity: disabled ? 0.55 : 0.85 }]}
        >
          {busy === 'google' ? (
            <ActivityIndicator color={colors.ink} />
          ) : (
            <>
              <Ionicons name="logo-google" size={20} color={colors.ink} />
              <AppText variant="bodyStrong" color={colors.ink}>
                Continue with Google
              </AppText>
            </>
          )}
        </Pressable>
      ) : null}
      {divider === 'below' ? orLine : null}
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    height: 52,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  apple: { backgroundColor: '#FFFFFF' },
  google: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginVertical: space.xs },
  line: { flex: 1, height: 1, backgroundColor: colors.border },
});
