import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackHeader } from '@/components/BackHeader';
import { AppText, Button, Card } from '@/components/ui';
import { circleError, cleanCode, joinCircle, setPendingCode } from '@/lib/engagement';
import { ensureNotificationPermission } from '@/lib/reminders';
import { colors, space } from '@/theme';

/** Opened from an invite link: allbody://join/<code>. */
export default function JoinCircle() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clean = cleanCode(code ?? '');
  // If she isn't signed in or a member yet, the app joins this circle for her once she is.
  useEffect(() => {
    if (clean.length === 6) setPendingCode(clean);
  }, [clean]);

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      const c = await joinCircle(clean);
      setPendingCode(null);
      ensureNotificationPermission().catch(() => {});
      router.replace(`/circle/${c.id}`);
    } catch (e) {
      setError(circleError(e));
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.blush }} edges={['top', 'bottom']}>
      <BackHeader title="Join a circle" fallback="/workout" />
      <Card style={{ margin: space.lg }}>
        <AppText variant="heading">A friend invited you to their circle</AppText>
        <AppText color={colors.inkSoft} style={{ marginVertical: space.sm }}>
          You’ll see each other’s week, how many days you promised and showed up, and can cheer each other on. Never your
          weights, body or photos.
        </AppText>
        <AppText style={{ fontSize: 28, lineHeight: 36, fontWeight: '800', letterSpacing: 5, textAlign: 'center', marginVertical: space.sm }}>
          {clean}
        </AppText>
        {error ? <AppText color={colors.danger}>{error}</AppText> : null}
        <Button label="Join the circle" onPress={join} loading={busy} disabled={clean.length !== 6} style={{ marginTop: space.sm }} />
      </Card>
    </SafeAreaView>
  );
}
