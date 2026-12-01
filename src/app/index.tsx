import { Href, Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { NEEDS_PASSWORD_KEY, PENDING_EMAIL_KEY, PLAN_CHOICE_KEY, storeGet, storeSet } from '@/onboarding/store';
import { colors } from '@/theme';

// Decides where to send her when the app opens.
//   no account                 → welcome
//   no plan yet                → build it
//   no trial / plan choice yet → paywall (no registration needed: Apple guideline 5.1.1)
//   just confirmed her email   → set password
//   otherwise                  → the app (guests included; saving to an email is optional)
export default function Gate() {
  const { session, loading } = useAuth();
  const [hasPlan, setHasPlan] = useState<boolean | null>(null);

  useEffect(() => {
    if (!session) return;
    (async () => {
      // A guest who tapped the confirmation link becomes a full account once her session refreshes.
      if (session.user.is_anonymous && storeGet(PENDING_EMAIL_KEY)) {
        const { data } = await supabase.auth.refreshSession();
        if (data.session && !data.session.user.is_anonymous) {
          storeSet(PENDING_EMAIL_KEY, null);
          storeSet(NEEDS_PASSWORD_KEY, '1');
        }
      }
      const { data } = await supabase.from('user_plans').select('id').eq('is_active', true).maybeSingle();
      setHasPlan(!!data);
    })();
  }, [session]);

  if (loading || (session && hasPlan === null)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blush }}>
        <ActivityIndicator color={colors.salmonDeep} size="large" />
      </View>
    );
  }
  return <Redirect href={nextStop(!!session, !!hasPlan)} />;
}

function nextStop(signedIn: boolean, hasPlan: boolean): Href {
  if (!signedIn) return '/welcome';
  if (!hasPlan) return '/building';
  if (storeGet(NEEDS_PASSWORD_KEY)) return '/set-password';
  return storeGet(PLAN_CHOICE_KEY) ? '/workout' : '/paywall';
}
