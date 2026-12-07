import { useRouter } from 'expo-router';
import { forgetPushToken } from '@/lib/push';
import { PrefsScreen } from '@/components/PrefsScreen';
import { SettingsGroup, SettingsRow } from '@/components/SettingsRow';
import { AppText, Card } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { clearLocalData } from '@/lib/account';
import { supabase } from '@/lib/supabase';
import { PENDING_EMAIL_KEY, storeGet, useOnboarding } from '@/onboarding/store';
import { colors, space } from '@/theme';

export default function AccountPrefs() {
  const router = useRouter();
  const { session } = useAuth();
  const { reset } = useOnboarding();
  const guest = !!session?.user.is_anonymous;
  const pendingEmail = storeGet(PENDING_EMAIL_KEY);

  const signOut = async () => {
    await forgetPushToken();
    await supabase.auth.signOut();
    clearLocalData();
    reset();
    router.replace('/welcome');
  };

  return (
    <PrefsScreen
      title="My account"
      icon="card-account-details-star-outline"
      tint="blossom"
      intro={
        guest
          ? 'Your plan is saved on this phone only. Add your email so you don’t lose it if you change phones.'
          : 'Your sign-in details and account options.'
      }
    >
      {!guest ? (
        <Card>
          <AppText variant="small" color={colors.inkSoft}>
            Signed in as
          </AppText>
          <AppText variant="bodyStrong">{session?.user.email}</AppText>
        </Card>
      ) : null}

      <SettingsGroup style={{ marginTop: space.sm }}>
        {guest ? (
          pendingEmail ? (
            <SettingsRow
              icon="email-heart-outline"
              tint="rose"
              label="Confirm your email"
              sub={`We sent a link to ${pendingEmail}`}
              onPress={() => router.push({ pathname: '/check-email', params: { email: pendingEmail, mode: 'link' } })}
            />
          ) : (
            <SettingsRow icon="cloud-check-outline" tint="rose" label="Save my plan to an email" sub="Keep your plan and progress safe" onPress={() => router.push('/create-account')} />
          )
        ) : (
          <SettingsRow icon="logout" tint="lilac" label="Sign out" onPress={signOut} />
        )}
        <SettingsRow icon="trash-can-outline" label="Delete account" sub="Permanently delete your account and data" danger onPress={() => router.push('/delete-account')} last />
      </SettingsGroup>
    </PrefsScreen>
  );
}
