import { useRouter, useSegments } from 'expo-router';
import { ReactNode, useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { isOpenRoute, useAccess } from '@/lib/access';
import { useAuth } from '@/lib/auth';
import { colors } from '@/theme';

/**
 * Covers every screen outside the open list (onboarding, paywall, account…) until our server
 * confirms an active subscription or trial, and sends her to the paywall when it doesn't.
 * Deep links, notifications and the back button all pass through here.
 */
export function AccessGuard({ children }: { children: ReactNode }) {
  const segments = useSegments() as string[];
  const router = useRouter();
  const { session, loading } = useAuth();
  const { status } = useAccess();
  const open = isOpenRoute(segments);
  const blocked = !open && (loading || !session || status !== 'active');

  useEffect(() => {
    if (open || loading) return;
    if (!session) router.replace('/welcome');
    else if (status === 'inactive' || status === 'error') router.replace('/paywall');
  }, [open, loading, session, status, router]);

  return (
    <View style={{ flex: 1 }}>
      {children}
      {blocked ? (
        <View style={[StyleSheet.absoluteFill, styles.cover]} accessibilityLabel="Checking your membership">
          <ActivityIndicator color={colors.salmonDeep} size="large" />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { backgroundColor: colors.blush, alignItems: 'center', justifyContent: 'center' },
});
