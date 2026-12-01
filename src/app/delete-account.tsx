import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import { BackHeader } from '@/components/BackHeader';
import { AppText, Button, Card, Screen } from '@/components/ui';
import { deleteAccount } from '@/lib/account';
import { useAuth } from '@/lib/auth';
import { useOnboarding } from '@/onboarding/store';
import { useSession } from '@/workout/session';
import { colors, space } from '@/theme';

// Apple guideline 5.1.1(v): members can delete their account from inside the app, right away.
export default function DeleteAccount() {
  const router = useRouter();
  const { session } = useAuth();
  const { reset } = useOnboarding();
  const { clear } = useSession();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      await deleteAccount(session.user.id);
      clear();
      reset();
      router.replace('/welcome');
    } catch (e) {
      setError((e as { message?: string })?.message ?? 'Could not delete your account. Please try again.');
      setBusy(false);
    }
  };

  const manageUrl = Platform.OS === 'android' ? 'https://play.google.com/store/account/subscriptions' : 'https://apps.apple.com/account/subscriptions';

  return (
    <Screen
      footer={
        confirm ? (
          <>
            <Button label="Yes, delete everything" onPress={remove} loading={busy} style={{ backgroundColor: colors.danger }} />
            <Button label="Keep my account" variant="quiet" onPress={() => setConfirm(false)} disabled={busy} />
          </>
        ) : (
          <Button label="Delete my account" variant="secondary" onPress={() => setConfirm(true)} />
        )
      }
    >
      <View style={{ marginHorizontal: -space.lg, marginTop: -space.lg }}>
        <BackHeader title="Delete account" fallback="/settings" />
      </View>
      <AppText color={colors.inkSoft} style={{ marginBottom: space.md }}>
        This permanently deletes your account{session?.user.email ? ` (${session.user.email})` : ''} and everything in it:
      </AppText>
      {['Your plan and all workouts', 'Weights, records and badges', 'Check-ins, weight and waist entries', 'Progress photos', 'Your answers and settings'].map((t) => (
        <AppText key={t} style={{ marginBottom: 4 }}>
          •  {t}
        </AppText>
      ))}
      <AppText color={colors.inkSoft} style={{ marginTop: space.md, marginBottom: space.md }}>
        It happens right away and can’t be undone. Backup copies are erased automatically within 30 days.
      </AppText>
      <Card tone="pink">
        <AppText variant="bodyStrong">Have a subscription?</AppText>
        <AppText variant="small" color={colors.inkSoft} style={{ marginVertical: space.xs }}>
          Deleting your account does not cancel it. Billing continues through {Platform.OS === 'android' ? 'Google Play' : 'Apple'} until you cancel, so
          please cancel first.
        </AppText>
        <Button label="Manage subscription" variant="quiet" onPress={() => Linking.openURL(manageUrl)} />
      </Card>
      {confirm ? (
        <AppText variant="bodyStrong" color={colors.danger} style={{ marginTop: space.md }} accessibilityLiveRegion="polite">
          Are you sure? This can’t be undone.
        </AppText>
      ) : null}
      {error ? (
        <AppText color={colors.danger} style={{ marginTop: space.sm }}>
          {error}
        </AppText>
      ) : null}
    </Screen>
  );
}
