import { Href, Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { NEEDS_PASSWORD_KEY, PENDING_EMAIL_KEY, PLAN_CHOICE_KEY, storeGet } from '@/onboarding/store';
import { colors } from '@/theme';

// Decides where to send her when the app opens.
//   no account            → welcome
//   guest, no plan        → build it
//   guest with a plan     → confirm-email step if she started it, else her plan (to save it)
//   confirmed, no password→ set password
//   member                → paywall once, then the app
export default function Gate() {
  const { session, loading } = useAuth();
  const [hasPlan, setHasPlan] = useState<boolean | null>(null);

  useEffect(() => {
    if (!session) return;
    supabase
      .from('user_plans')
      .select('id')
      .eq('is_active', true)
      .maybeSingle()
      .then(({ data }) => setHasPlan(!!data));
  }, [session]);

  if (loading || (session && hasPlan === null)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blush }}>
        <ActivityIndicator color={colors.salmonDeep} size="large" />
      </View>
    );
  }
  return <Redirect href={nextStop(!!session, !!session?.user.is_anonymous, !!hasPlan)} />;
}

function nextStop(signedIn: boolean, guest: boolean, hasPlan: boolean): Href {
  if (!signedIn) return '/welcome';
  if (!hasPlan) return '/building';
  if (guest) return storeGet(PENDING_EMAIL_KEY) ? '/check-email' : '/your-plan';
  if (storeGet(NEEDS_PASSWORD_KEY)) return '/set-password';
  return storeGet(PLAN_CHOICE_KEY) ? '/workout' : '/paywall';
}
